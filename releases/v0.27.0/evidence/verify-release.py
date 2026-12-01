#!/usr/bin/env python3
"""Read-only comparison of a staged release ZIP, live release JSON and Git source.

No downloads, extraction, checkout changes or release mutations are performed.
The only persistent write is --output; the source ZIP is spooled temporarily.
Actual target execution is reported by the bundled runtime/setup receipts and
the separately reviewed same-source workflow gates, not inferred from packaging.
"""
import argparse
import contextlib
import datetime
import hashlib
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys
import tempfile
import threading
import time
import zipfile

CHUNK = 1024 * 1024
MAX_JSON = 4 * CHUNK
MAX_SOURCE_ZIP = 512 * CHUNK
EXTENSION_ID = "geljambmkfjkhodgkpjhnmfojkpcamig"
RUNTIME_CHECKS = ("nativeComputerUse", "nativeComputerTools", "integratedElectron",
                  "packagedPortable", "gracefulShutdown")
SETUP_CHECKS = ("install", "repair", "diagnostics", "rollback", "rollback-manager-repair",
                "uninstall", "setup-gui", "owner-gui", "native-hub-lifecycle",
                "idle-and-corrupt-state-diagnostics", "integrations-restored")


def require(value, message):
    if not value:
        raise ValueError(message)


def json_bytes(raw, label):
    require(len(raw) <= MAX_JSON, f"{label}: JSON exceeds the bounded metadata limit")
    def pairs(rows):
        result = {}
        for key, value in rows:
            require(key not in result, f"{label}: duplicate JSON key {key!r}")
            result[key] = value
        return result
    def constant(value):
        raise ValueError(f"{label}: invalid JSON constant {value}")
    return json.loads(raw.decode("utf-8-sig"), object_pairs_hook=pairs, parse_constant=constant)


def read_json(path):
    with path.open("rb") as handle:
        return json_bytes(handle.read(MAX_JSON + 1), path.name)


def digest_file(path):
    digest = hashlib.sha256()
    size = 0
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(CHUNK), b""):
            digest.update(chunk)
            size += len(chunk)
    return {"bytes": size, "sha256": digest.hexdigest()}


def expected_names(version):
    return {
        f"Constellation-{version}-Firefox-Sensor.zip",
        f"Constellation-{version}-Linux-Browser-Hub.zip",
        f"Constellation-{version}-Windows-Setup.exe",
        "MONITOR-ARTIFACT-RECEIPT.json",
        f"Project-Constellation-v{version}-Extension.zip",
        f"Project-Constellation-v{version}-Task-Recovery.zip",
        f"Project-Constellation-v{version}-Windows-Desktop-Setup.exe",
        f"Project-Constellation-v{version}-Windows-Portable.zip",
        f"Project-Constellation-v{version}-source.zip",
        f"RELEASE-RECEIPT-v{version}.json", f"SHA256SUMS-v{version}.txt",
        "Task-Recovery-README.md", "WINDOWS-RUNTIME-BUILD-RECEIPT.json",
        "WINDOWS-RUNTIME-RECEIPT.json", f"v{version}-release-notes.md",
        "windows-setup-acceptance.json", "windows-setup-receipt.json",
    }


def safe_zip_members(archive, label, maximum):
    infos = archive.infolist()
    require(0 < len(infos) <= maximum, f"{label}: unexpected entry count")
    found = {}
    for item in infos:
        name = item.filename
        parts = name.split("/")
        require(name and not name.startswith(("/", "-")) and not re.search(r"[\x00-\x1f\x7f\\:]", name)
                and all(part not in ("", ".", "..") for part in parts), f"{label}: unsafe ZIP path {name!r}")
        require(not item.is_dir() and not item.flag_bits & 1, f"{label}: directory or encrypted entry {name}")
        file_type = stat.S_IFMT(item.external_attr >> 16)
        require(file_type in (0, stat.S_IFREG), f"{label}: non-regular ZIP entry {name}")
        require(name not in found, f"{label}: duplicate ZIP path {name}")
        require(item.file_size >= 0, f"{label}: invalid uncompressed size")
        found[name] = item
    return found


def git(repo, *arguments):
    env = dict(os.environ, GIT_NO_REPLACE_OBJECTS="1", GIT_OPTIONAL_LOCKS="0")
    result = subprocess.run(["git", "-C", str(repo), *arguments], check=True,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=30, env=env)
    require(len(result.stdout) <= 64 * CHUNK, "Git metadata exceeded 64 MiB")
    return result.stdout


def exact_read(handle, size, label):
    parts = []
    remaining = size
    while remaining:
        chunk = handle.read(remaining)
        require(chunk, f"{label}: truncated stream")
        parts.append(chunk)
        remaining -= len(chunk)
    return b"".join(parts)


def verify_source(spool, repo, source, tree, version):
    resolved = git(repo, "rev-parse", "--verify", "--end-of-options", f"{source}^{{commit}}").decode().strip()
    require(resolved == source, "Expected source does not resolve to the exact commit")
    require(git(repo, "rev-parse", f"{source}^{{tree}}").decode().strip() == tree,
            "Expected source tree does not match the Git commit")
    raw = git(repo, "ls-tree", "-r", "-z", "--full-tree", source)
    require(raw.endswith(b"\0"), "Truncated Git tree listing")
    entries = {}
    for record in raw[:-1].split(b"\0"):
        header, name = record.split(b"\t", 1)
        mode, kind, object_id = header.decode("ascii").split(" ")
        name = name.decode("utf-8")
        require(mode in ("100644", "100755") and kind == "blob", f"Unsupported Git entry {name}")
        require(re.fullmatch(r"[a-f0-9]{40}|[a-f0-9]{64}", object_id), "Invalid Git object ID")
        require(name not in entries, "Duplicate Git tree path")
        entries[name] = {"mode": mode, "object": object_id}
    spool.seek(0)
    files = {}
    captures = {}
    total = 0
    stderr_tail = bytearray()
    timed_out = threading.Event()
    with zipfile.ZipFile(spool) as archive:
        infos = safe_zip_members(archive, "source ZIP", 20000)
        require(set(infos) == set(entries),
                f"Source ZIP paths differ: missing={sorted(set(entries)-set(infos))[:10]}, extra={sorted(set(infos)-set(entries))[:10]}")
        env = dict(os.environ, GIT_NO_REPLACE_OBJECTS="1", GIT_OPTIONAL_LOCKS="0")
        child = subprocess.Popen(["git", "-C", str(repo), "cat-file", "--batch"],
                                 stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=subprocess.PIPE, env=env)
        def drain_stderr():
            for chunk in iter(lambda: child.stderr.read(4096), b""):
                if len(stderr_tail) < 8192:
                    stderr_tail.extend(chunk[:8192-len(stderr_tail)])
        def expire():
            timed_out.set()
            with contextlib.suppress(ProcessLookupError):
                child.kill()
        drain = threading.Thread(target=drain_stderr, daemon=True)
        drain.start()
        deadline = threading.Timer(300, expire)
        deadline.daemon = True
        deadline.start()
        try:
            for name, entry in sorted(entries.items()):
                item = infos[name]
                expected_mode = int(entry["mode"], 8)
                require(item.external_attr >> 16 == expected_mode,
                        f"Source ZIP mode differs for {name}: {oct(item.external_attr >> 16)} != {oct(expected_mode)}")
                child.stdin.write((entry["object"] + "\n").encode("ascii"))
                child.stdin.flush()
                header = child.stdout.readline(257)
                match = re.fullmatch(rb"([a-f0-9]{40}|[a-f0-9]{64}) blob (0|[1-9][0-9]*)\n", header)
                require(match and match[1].decode() == entry["object"], f"Invalid Git blob header for {name}")
                size = int(match[2])
                require(size == item.file_size, f"Source ZIP size differs for {name}")
                total += size
                require(total <= 2 * 1024 * CHUNK, "Source content exceeds 2 GiB bound")
                blob_hash = hashlib.new("sha1" if len(entry["object"]) == 40 else "sha256")
                blob_hash.update(f"blob {size}\0".encode())
                sha = hashlib.sha256()
                capture = bytearray() if name in ("package.json", "desktop/package.json") else None
                with archive.open(item) as archived:
                    remaining = size
                    while remaining:
                        take = min(CHUNK, remaining)
                        actual = exact_read(archived, take, f"source ZIP {name}")
                        original = exact_read(child.stdout, take, f"Git blob {name}")
                        require(actual == original, f"Source ZIP bytes differ from Git object: {name}")
                        sha.update(actual)
                        blob_hash.update(actual)
                        if capture is not None:
                            require(len(capture) + len(actual) <= MAX_JSON, "Package metadata is too large")
                            capture.extend(actual)
                        remaining -= take
                    require(archived.read(1) == b"", f"Unexpected source ZIP trailing bytes: {name}")
                require(exact_read(child.stdout, 1, "Git terminator") == b"\n", "Invalid Git blob terminator")
                require(blob_hash.hexdigest() == entry["object"], f"Git blob identity mismatch: {name}")
                files[name] = {**entry, "bytes": size, "sha256": sha.hexdigest()}
                if capture is not None:
                    captures[name] = json_bytes(capture, name)
            child.stdin.close()
            require(child.stdout.read(1) == b"", "Unexpected trailing Git batch output")
            code = child.wait(timeout=10)
            require(code == 0 and not timed_out.is_set(), f"Git batch failed: {stderr_tail.decode(errors='replace')}")
        finally:
            deadline.cancel()
            if child.poll() is None:
                child.kill()
            child.wait(timeout=10)
            drain.join(timeout=2)
            for stream in (child.stdin, child.stdout, child.stderr):
                with contextlib.suppress(OSError):
                    stream.close()
    for name in ("package.json", "desktop/package.json"):
        require(captures.get(name, {}).get("version") == version, f"Git {name} version does not match release")
    return files, captures


def check_artifact(record, expected, actual, name_key="file", size_key="bytes"):
    require(isinstance(record, dict) and record.get(name_key) == expected, f"Artifact receipt name mismatch: {expected}")
    require(type(record.get(size_key)) is int and record[size_key] > 0 and record[size_key] == actual[expected]["bytes"],
            f"Artifact receipt size mismatch: {expected}")
    require(record.get("sha256") == actual[expected]["sha256"], f"Artifact receipt hash mismatch: {expected}")


def check_identity(receipt, version, source, tree=None, snake=False):
    require(isinstance(receipt, dict) and receipt.get("version") == version, "Receipt version mismatch")
    require(receipt.get("source_commit" if snake else "sourceCommit") == source, "Receipt source commit mismatch")
    if tree is not None:
        require(receipt.get("source_tree" if snake else "sourceTree") == tree, "Receipt source tree mismatch")


def verify(args):
    version, source, tree = args.version, args.source, args.tree
    require(re.fullmatch(r"[a-f0-9]{40}|[a-f0-9]{64}", source), "Expected source must be a full object ID")
    require(re.fullmatch(r"[a-f0-9]{40}|[a-f0-9]{64}", tree), "Expected tree must be a full object ID")
    require(re.fullmatch(r"[0-9]+\.[0-9]+\.[0-9]+", version), "Version must be an exact numeric release version")
    expected = expected_names(version)
    require(len(expected) == 17, "Internal release inventory is inconsistent")
    release = read_json(args.release_json)
    require(release.get("tag_name") == f"v{version}" and release.get("target_commitish") == source,
            "Live release tag/target does not match the expected source")
    require(release.get("draft") is False and release.get("prerelease") is True and release.get("published_at"),
            "Live release is not a published prerelease")
    assets = release.get("assets")
    require(isinstance(assets, list) and len(assets) == 17, "Live release does not have exactly 17 assets")
    live = {}
    for asset in assets:
        name = asset.get("name")
        require(name in expected and name not in live, "Duplicate or unexpected live asset name")
        require(asset.get("state") == "uploaded" and type(asset.get("size")) is int and asset["size"] > 0,
                f"Live asset is incomplete: {name}")
        require(re.fullmatch(r"sha256:[a-f0-9]{64}", asset.get("digest") or ""), f"Live SHA-256 digest missing: {name}")
        live[name] = asset
    actual, metadata = {}, {}
    source_name = f"Project-Constellation-v{version}-source.zip"
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.SpooledTemporaryFile(max_size=16 * CHUNK, dir=args.output.parent) as source_spool:
        with zipfile.ZipFile(args.artifact_zip) as outer:
            infos = safe_zip_members(outer, "staged artifact ZIP", 17)
            require(set(infos) == expected, "Staged artifact ZIP does not contain the exact 17 release filenames")
            require(sum(item.file_size for item in infos.values()) <= 4 * 1024 * CHUNK, "Release exceeds 4 GiB bound")
            for name, item in sorted(infos.items()):
                require(item.file_size <= 1024 * CHUNK, f"Artifact exceeds 1 GiB bound: {name}")
                is_metadata = name.endswith(".json") or name.startswith("SHA256SUMS-")
                require(not is_metadata or item.file_size <= MAX_JSON, f"Metadata too large: {name}")
                require(name != source_name or item.file_size <= MAX_SOURCE_ZIP, "Source ZIP too large")
                sha, size, buffered = hashlib.sha256(), 0, bytearray()
                with outer.open(item) as handle:
                    for chunk in iter(lambda: handle.read(CHUNK), b""):
                        sha.update(chunk)
                        size += len(chunk)
                        require(size <= item.file_size, f"ZIP member exceeds declared size: {name}")
                        if is_metadata:
                            buffered.extend(chunk)
                        if name == source_name:
                            source_spool.write(chunk)
                require(size == item.file_size == live[name]["size"], f"Live/staged size mismatch: {name}")
                require(f"sha256:{sha.hexdigest()}" == live[name]["digest"], f"Live/staged digest mismatch: {name}")
                actual[name] = {"bytes": size, "sha256": sha.hexdigest(), "assetId": live[name].get("id")}
                if is_metadata:
                    metadata[name] = bytes(buffered)
        sums_name = f"SHA256SUMS-v{version}.txt"
        rows = metadata[sums_name].decode("ascii").splitlines()
        require(len(rows) == 16, "Checksum manifest must contain exactly 16 lines")
        sums = {}
        for line in rows:
            match = re.fullmatch(r"([a-f0-9]{64})  ([^/\\]+)", line)
            require(match is not None, "Invalid checksum line")
            digest, name = match.groups()
            require(name in expected - {sums_name} and name not in sums, "Unexpected/duplicate checksum entry")
            require(actual[name]["sha256"] == digest, f"Checksum mismatch: {name}")
            sums[name] = digest
        require(set(sums) == expected - {sums_name}, "Checksum manifest is incomplete")
        receipts = {name: json_bytes(raw, name) for name, raw in metadata.items() if name.endswith(".json")}
        unified_name = f"RELEASE-RECEIPT-v{version}.json"
        unified = receipts[unified_name]
        require(unified.get("schema") == "project-constellation-unified-release-v2", "Unknown unified receipt schema")
        check_identity(unified, version, source, tree)
        require(unified.get("product") == "Project Constellation" and unified.get("extensionId") == EXTENSION_ID,
                "Product or stable extension identity mismatch")
        build = unified.get("extensionBuild", {})
        require(build.get("version") == version and build.get("mode") == "production" and build.get("extensionIdStable") is True,
                "Matching stable production extension build is absent")
        rows = unified.get("artifacts")
        require(isinstance(rows, list) and len(rows) == 15, "Unified receipt must contain exactly 15 artifact entries")
        receipt_names = set()
        for record in rows:
            name = record.get("name")
            require(name in expected - {sums_name, unified_name} and name not in receipt_names,
                    "Unexpected/duplicate unified receipt artifact")
            check_artifact(record, name, actual, "name", "size")
            receipt_names.add(name)
        require(receipt_names == expected - {sums_name, unified_name}, "Unified receipt inventory is incomplete")
        verification = unified.get("verification", {})
        require(verification.get("sourceClean") is True and verification.get("artifactBytesVerified") is True,
                "Unified receipt does not attest clean source and verified bytes")
        runtime = receipts["WINDOWS-RUNTIME-RECEIPT.json"]
        original = receipts["WINDOWS-RUNTIME-BUILD-RECEIPT.json"]
        for receipt in (runtime, original):
            check_identity(receipt, version, source, tree)
            require(receipt.get("schema") == "project-constellation-windows-runtime-v1" and receipt.get("sourceDirty") is False,
                    "Windows runtime schema/clean-source check failed")
            require(str(receipt.get("platform", "")).startswith("windows-"), "Runtime acceptance was not executed on Windows")
            for check in RUNTIME_CHECKS:
                require(receipt.get(check) == "PASS", f"Windows runtime acceptance missing: {check}")
        expected_runtime = dict(original, portableFile=f"Project-Constellation-v{version}-Windows-Portable.zip",
                                setupFile=f"Project-Constellation-v{version}-Windows-Desktop-Setup.exe",
                                buildArtifacts={"portableFile": original.get("portableFile"), "setupFile": original.get("setupFile")},
                                buildReceipt="WINDOWS-RUNTIME-BUILD-RECEIPT.json")
        require(runtime == expected_runtime, "Staged Windows receipt differs beyond the exact filename relabel")
        require(verification.get("windowsRuntime") == runtime, "Unified and standalone Windows runtime receipts differ")
        for kind in ("portable", "setup"):
            name = runtime[f"{kind}File"]
            check_artifact({"file": name, "bytes": runtime.get(f"{kind}Size"), "sha256": runtime.get(f"{kind}Sha256")}, name, actual)
        setup = receipts["windows-setup-receipt.json"]
        acceptance = receipts["windows-setup-acceptance.json"]
        check_identity(setup, version, source, tree)
        check_identity(acceptance, version, source)
        require(setup.get("sourceDirty") is False and setup.get("acceptanceFixture") is False
                and acceptance.get("acceptanceFixture") is False, "Dirty source or fixture setup cannot be released")
        require(setup.get("computerLinkIncluded") is True and setup.get("embeddedPayloadVerified") is True
                and setup.get("monitorBuiltFromSource") is True, "Setup source-built embedded payload acceptance is missing")
        setup_name = f"Constellation-{version}-Windows-Setup.exe"
        check_artifact(setup.get("artifact"), setup_name, actual)
        check_artifact(acceptance.get("artifact"), setup_name, actual)
        require(acceptance.get("platform") == "win32" and acceptance.get("passed") is True, "Actual Windows setup acceptance failed")
        checks = acceptance.get("checks")
        require(isinstance(checks, list) and checks and all(isinstance(x, dict) and x.get("passed") is True for x in checks),
                "Setup acceptance has failed or invalid checks")
        check_names = [x.get("name") for x in checks]
        require(len(set(check_names)) == len(check_names) and set(SETUP_CHECKS) <= set(check_names),
                "Setup acceptance has duplicate or missing required checks")
        require(verification.get("windowsSetupAcceptance") == acceptance, "Unified and standalone setup acceptance differ")
        monitor = receipts["MONITOR-ARTIFACT-RECEIPT.json"]
        check_identity(monitor, version, source, snake=True)
        require(monitor.get("source_dirty") is False and monitor.get("build", {}).get("version") == version
                and monitor.get("build", {}).get("mode") == "production", "Monitor receipt is not a clean matching production build")
        for name in (f"Constellation-{version}-Firefox-Sensor.zip", f"Constellation-{version}-Linux-Browser-Hub.zip"):
            records = [record for record in monitor.get("artifacts", []) if record.get("file") == name]
            require(len(records) == 1, f"Monitor artifact receipt missing/duplicated: {name}")
            check_artifact(records[0], name, actual)
        source_files, source_metadata = verify_source(source_spool, args.repo, source, tree, version)
        for public_name, source_path in ((f"v{version}-release-notes.md", f"docs/v{version}-release-notes.md"),
                                         ("Task-Recovery-README.md", "tools/chatgpt-ui-rescue/browser-companion/README.md")):
            require(source_files.get(source_path, {}).get("sha256") == actual[public_name]["sha256"],
                    f"Published documentation differs from accepted source: {public_name}")
        expected_desktop = {"electron": source_metadata["desktop/package.json"]["devDependencies"]["electron"],
                            "electronBuilder": source_metadata["desktop/package.json"]["devDependencies"]["electron-builder"]}
        require(unified.get("desktop") == expected_desktop, "Unified desktop dependency pins differ from accepted source")
        for record in setup.get("compiledSources", []):
            source_row = source_files.get(record.get("path"))
            require(source_row and source_row["bytes"] == record.get("bytes") and source_row["sha256"] == record.get("sha256"),
                    f"Setup compiled source differs from Git: {record.get('path')}")
    source_index = json.dumps(source_files, sort_keys=True, separators=(",", ":")).encode()
    return {
        "schema": "project-constellation-independent-release-readback-v1", "result": "PASS",
        "observedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "version": version, "sourceCommit": source, "sourceTree": tree,
        "liveRelease": {"id": release.get("id"), "url": release.get("html_url"), "tag": release["tag_name"],
                        "target": release["target_commitish"], "publishedAt": release["published_at"], "prerelease": True},
        "inputArtifactZip": digest_file(args.artifact_zip), "inputLiveReleaseJson": digest_file(args.release_json),
        "verificationScriptSha256": digest_file(Path(__file__))["sha256"],
        "exactAssetCount": 17, "checksumEntries": 16, "unifiedReceiptArtifacts": 15,
        "assets": actual,
        "sourceArchive": {"files": len(source_files), "bytes": sum(row["bytes"] for row in source_files.values()),
                          "executablePaths": sorted(name for name, row in source_files.items() if row["mode"] == "100755"),
                          "fileIndexSha256": hashlib.sha256(source_index).hexdigest(),
                          "gitBlobBytesCompared": True, "gitBlobObjectIdsRecomputed": True, "exactModesCompared": True},
        "acceptance": {"windowsRuntimeChecks": list(RUNTIME_CHECKS), "windowsSetupChecks": check_names,
                       "setupCompiledSourceEntriesCompared": len(setup.get("compiledSources", [])),
                       "monitorProductionReceiptAndBothPublishedArtifactBytes": True},
        "qualifications": ["Read-only comparison against saved live GitHub release JSON; no second asset download was needed.",
                           "Live tag resolution and same-source workflow completion are separately recorded by the release owner.",
                           "Monitor packaging receipts do not independently certify target runtime; actual native workflow gates remain the execution evidence.",
                           "Owner account OAuth, physical audio, browser enabling and signing limitations remain as stated in the release receipts."],
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--artifact-zip", type=Path, required=True)
    parser.add_argument("--release-json", type=Path, required=True)
    parser.add_argument("--source", required=True)
    parser.add_argument("--tree", required=True)
    parser.add_argument("--repo", type=Path, required=True)
    parser.add_argument("--version", default="0.27.0")
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    require(not args.output.exists(), "Refusing to replace an existing verification receipt")
    started = time.monotonic()
    try:
        result = verify(args)
        code = 0
    except Exception as error:
        result = {"schema": "project-constellation-independent-release-readback-v1", "result": "FAIL",
                  "sourceCommit": args.source, "sourceTree": args.tree, "version": args.version,
                  "error": f"{type(error).__name__}: {error}"}
        code = 1
    result["elapsedSeconds"] = round(time.monotonic() - started, 6)
    args.output.parent.mkdir(parents=True, exist_ok=True)
    with args.output.open("x", encoding="utf-8") as handle:
        json.dump(result, handle, indent=2, sort_keys=True)
        handle.write("\n")
    print(json.dumps({"result": result["result"], "receipt": str(args.output), "elapsedSeconds": result["elapsedSeconds"],
                      **({"error": result["error"]} if code else {"assets": 17, "sourceFiles": result["sourceArchive"]["files"]})}))
    return code


if __name__ == "__main__":
    sys.exit(main())
