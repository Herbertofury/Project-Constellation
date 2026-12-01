#!/usr/bin/env python3
"""Compare complete baseline/candidate source ZIP builds on one exact Git tree."""
import argparse
import datetime
import hashlib
import json
import math
import os
from pathlib import Path
import platform
import shutil
import statistics
import subprocess
import tempfile
import time


def run(args, root):
    return subprocess.run(args, cwd=root, check=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE).stdout


def summarize(values):
    ordered = sorted(values)
    return {"min": min(values), "median": statistics.median(values), "max": max(values),
            "mean": statistics.mean(values), "p95": ordered[math.ceil(len(values) * .95) - 1],
            "p99": ordered[math.ceil(len(values) * .99) - 1]}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--repo", type=Path, default=Path(__file__).resolve().parents[1])
    parser.add_argument("--baseline", default="7059856cb0a49a5329894b31e6df357771861434")
    parser.add_argument("--commit", help="Exact source corpus; defaults to the baseline commit")
    parser.add_argument("--pairs", type=int, default=7)
    parser.add_argument("--output", type=Path, default=Path("docs/SOURCE-PACKAGING-PERFORMANCE-0.27.0.json"))
    parser.add_argument("--logs", type=Path, default=Path("logs/release-0.27.0/source-packaging"))
    args = parser.parse_args()
    if args.pairs < 3:
        parser.error("Use at least three complete interleaved pairs.")
    root = args.repo.resolve()
    logs = args.logs if args.logs.is_absolute() else root / args.logs
    output = args.output if args.output.is_absolute() else root / args.output
    logs.mkdir(parents=True, exist_ok=True)
    baseline = run(["git", "rev-parse", "--verify", f"{args.baseline}^{{commit}}"], root).decode().strip()
    commit = run(["git", "rev-parse", "--verify", f"{args.commit or baseline}^{{commit}}"], root).decode().strip()
    sources = {"baseline": run(["git", "show", f"{baseline}:tools/source-archive.mjs"], root),
               "candidate": (root / "tools/source-archive.mjs").read_bytes()}
    node = shutil.which("node")
    if not node or not hasattr(os, "wait4"):
        raise RuntimeError("This reproducible measurement requires Node and POSIX wait4 resource accounting.")
    raw, hashes = [], set()
    with tempfile.TemporaryDirectory(prefix="pc-source-benchmark-") as temporary:
        stage = Path(temporary)
        scripts = {}
        for kind, source in sources.items():
            scripts[kind] = stage / f"{kind}.mjs"
            scripts[kind].write_bytes(source)
        for pair in range(1, args.pairs + 1):
            order = ["baseline", "candidate"] if pair % 2 else ["candidate", "baseline"]
            for position, kind in enumerate(order, 1):
                prefix = logs / f"pair-{pair:02}-{kind}"
                metrics_file = Path(str(prefix) + ".metrics.json")
                archive = stage / f"pair-{pair:02}-{kind}.zip"
                command = [node, str(scripts[kind]), str(root), commit, str(archive)]
                started = time.perf_counter_ns()
                stdout_file, stderr_file = Path(str(prefix) + ".stdout.json"), Path(str(prefix) + ".stderr.log")
                with stdout_file.open("wb") as stdout, stderr_file.open("wb") as stderr:
                    child = subprocess.Popen(command, cwd=root, stdout=stdout, stderr=stderr)
                    _, status, usage = os.wait4(child.pid, 0)
                    child.returncode = os.waitstatus_to_exitcode(status)
                elapsed = (time.perf_counter_ns() - started) / 1_000_000_000
                if child.returncode:
                    raise RuntimeError(f"{kind} pair {pair} failed; inspect {prefix}.stderr.log")
                receipt = json.loads(stdout_file.read_bytes())
                metrics = {"maxRssKiB": usage.ru_maxrss / (1024 if platform.system() == "Darwin" else 1),
                           "userSeconds": usage.ru_utime, "systemSeconds": usage.ru_stime}
                metrics_file.write_text(json.dumps(metrics) + "\n")
                hashes.add(receipt["sha256"])
                row = {"pair": pair, "order": position, "kind": kind, "wallSeconds": elapsed,
                       **metrics, "files": receipt["files"], "archiveBytes": archive.stat().st_size,
                       "archiveSha256": receipt["sha256"]}
                raw.append(row)
                print(json.dumps(row), flush=True)
                # All measured work, including archive hashing, was completed by
                # the subprocess. Only our disposable benchmark output is removed.
                archive.unlink()
    if len(hashes) != 1 or len({row["files"] for row in raw}) != 1:
        raise RuntimeError("Baseline and candidate source archives are not exactly equivalent.")
    tree_records = run(["git", "ls-tree", "-r", "-l", "-z", commit], root).split(b"\0")
    blob_bytes = sum(int(record.split(b"\t", 1)[0].split()[-1]) for record in tree_records if record)
    summary = {kind: {"wallSeconds": summarize([row["wallSeconds"] for row in raw if row["kind"] == kind]),
                      "maxRssKiB": summarize([row["maxRssKiB"] for row in raw if row["kind"] == kind])}
               for kind in sources}
    baseline_wall = summary["baseline"]["wallSeconds"]["median"]
    candidate_wall = summary["candidate"]["wallSeconds"]["median"]
    evidence = {
        "schema": "project-constellation-source-packaging-performance-v1",
        "measuredAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "baselineCommit": baseline,
        "sourceHashes": {kind: hashlib.sha256(source).hexdigest() for kind, source in sources.items()},
        "corpus": {"commit": commit, "tree": run(["git", "rev-parse", f"{commit}^{{tree}}"], root).decode().strip(),
                   "commitTimestamp": int(run(["git", "show", "-s", "--format=%ct", commit], root)),
                   "files": raw[0]["files"], "blobBytes": blob_bytes,
                   "archiveBytes": raw[0]["archiveBytes"], "archiveSha256": next(iter(hashes))},
        "environment": {"platform": platform.platform(), "machine": platform.machine(), "cpuCount": os.cpu_count(),
                        "node": run([node, "--version"], root).decode().strip(),
                        "git": run(["git", "--version"], root).decode().strip(),
                        "zip": run(["zip", "-v"], root).decode().splitlines()[:3]},
        "method": {"pairs": args.pairs, "order": "alternating baseline/candidate and candidate/baseline",
                   "work": "fresh Node process through full Git staging, compression, source hash, output and temporary-source cleanup",
                   "cache": "no in-process warmup or prefetch; filesystem caches are uncontrolled and shared; not a cold-disk claim",
                   "rss": "POSIX wait4 maximum resident set size for the command, normalized to KiB; not a simultaneous process-tree sum",
                   "percentiles": "nearest-rank empirical p95/p99; seven samples do not estimate a population tail",
                   "parity": "every complete archive has the same SHA-256, file count and byte size in this run",
                   "rawLogs": str(args.logs)},
        "summary": summary,
        "medianSpeedup": baseline_wall / candidate_wall,
        "medianTimeReductionPercent": (1 - candidate_wall / baseline_wall) * 100,
        "raw": raw,
        "correctnessEvidence": "tests/source-archive-roundtrip.test.mjs; logs/release-0.27.0/continuity/source-archive-roundtrip.log",
        "scope": "Equivalent Git object extraction and bounded hashing; no source contents, formats, providers or assets removed",
        "rollback": "Keep the Windows UTF-8 ZIP writer when reverting only the Git batching optimization. A whole packaging rollback must reconcile the exact-source call and both directory-archive awaits, root yazl dependency/lockfile and matching archive tests; rerun byte, Unicode, mode and failure-cleanup gates before publishing."
    }
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_text(json.dumps(evidence, indent=2) + "\n")
    print(json.dumps({"medianSpeedup": evidence["medianSpeedup"], "output": str(output)}), flush=True)


if __name__ == "__main__":
    main()
