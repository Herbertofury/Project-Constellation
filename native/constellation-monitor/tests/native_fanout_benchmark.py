#!/usr/bin/env python3
"""Compare full native snapshot delivery to one or sixteen browser profiles.

Uses actual native-stdio hosts, the loopback broker, durable observations and
complete 96-session/192-incident snapshots. Linux procfs supplies process CPU
and peak resident memory; all recipients must receive and verify the final
snapshot before a workload completes. No fixture data or public limit is cut.
"""
import argparse
import hashlib
import json
import os
import platform
import struct
import subprocess
import tempfile
import time
from pathlib import Path

from native_ack_benchmark import Sensor, percentiles


class FleetSensor(Sensor):
    def read(self):
        try:
            while header := self.process.stdout.read(4):
                if len(header) != 4:
                    raise RuntimeError("truncated native header")
                length, = struct.unpack("=I", header)
                if not 0 < length <= 1_000_000:
                    raise RuntimeError("invalid native frame length")
                raw = self.process.stdout.read(length)
                if len(raw) != length:
                    raise RuntimeError("truncated native body")
                message = json.loads(raw)
                received = time.perf_counter_ns()
                if message.get("kind") == "snapshot" and "id" not in message:
                    with self.changed:
                        self.broadcasts += 1
                        self.latest_snapshot = message["data"]
                        self.broadcast_revision = message["data"]["revision"]
                        self.changed.notify_all()
                else:
                    self.responses.put((message, received))
        except Exception as error:
            self.responses.put(error)


def usage(pid):
    fields = Path(f"/proc/{pid}/stat").read_text().rpartition(")")[2].split()
    ticks = os.sysconf("SC_CLK_TCK")
    status = dict(line.split(":", 1) for line in Path(f"/proc/{pid}/status").read_text().splitlines())
    return {"cpuMs": (int(fields[11]) + int(fields[12])) * 1000 / ticks,
            "peakRssKiB": int(status["VmHWM"].split()[0])}


def close_fleet(sensors, directory):
    for sensor in sensors:
        sensor.process.stdin.close()
    for sensor in sensors:
        try:
            sensor.process.wait(timeout=5)
        except subprocess.TimeoutExpired:
            sensor.process.kill()
            sensor.process.wait()
            raise
        sensor.reader.join(timeout=2)
        assert sensor.process.returncode == 0, sensor.process.stderr.read().decode("utf-8", "replace")
    deadline = time.monotonic() + 5
    while (directory / "endpoint.json").exists():
        if time.monotonic() >= deadline:
            raise RuntimeError("broker did not stop after its final sensor")
        time.sleep(.01)


def measure(binary, profiles, temporary_root, updates):
    with tempfile.TemporaryDirectory(prefix="fanout-", dir=temporary_root) as temporary:
        directory = Path(temporary)
        sensors = []
        try:
            started = time.perf_counter_ns()
            for profile in range(profiles):
                sensor = FleetSensor(binary, directory)
                sensors.append(sensor)
                sensor.request("hello", client={"browser": "chrome", "profileId": f"profile-{profile}",
                                                "instanceId": "session", "label": f"Profile {profile} 🛰"})
            startup = (time.perf_counter_ns() - started) / 1_000_000
            broker_pid = json.loads((directory / "endpoint.json").read_bytes())["pid"]
            clock = int(time.time() * 1000) - 10_000
            events = [{"tabId": tab, "documentId": f"document-{tab}", "runId": f"run-{tab}",
                       "url": f"https://chatgpt.com/c/complete-{tab}", "title": f"猫 complete session {tab} 🛰",
                       "status": "error", "reason": "Complete native fleet evidence", "observedAt": clock}
                      for tab in range(96)]
            for status in ("error", "permission_required"):
                for tab, event in enumerate(events):
                    clock += 1
                    event.update(status=status, observedAt=clock)
                    sensors[tab % profiles].request("observe", event=event)
            initial, _ = sensors[0].request("snapshot")
            assert len(initial["sessions"]) == 96 and len(initial["incidents"]) == 192
            assert initial["health"]["connectedBrowsers"] == profiles
            for sensor in sensors:
                sensor.settled(initial["revision"])

            before_broker = usage(broker_pid)
            before_hosts = [usage(sensor.process.pid) for sensor in sensors]
            started = time.perf_counter_ns()
            samples = []
            for update in range(updates):
                tab = update % len(events)
                clock += 1
                events[tab].update(reason=f"Complete updated evidence {update} 🛰", observedAt=clock)
                result, elapsed = sensors[tab % profiles].request("observe", event=events[tab])
                assert result["changed"] is True
                samples.append(elapsed)
            for sensor in sensors:
                sensor.settled(result["revision"])
            complete = (time.perf_counter_ns() - started) / 1_000_000
            after_broker = usage(broker_pid)
            after_hosts = [usage(sensor.process.pid) for sensor in sensors]

            expected = sensors[0].latest_snapshot
            assert len(expected["sessions"]) == 96 and len(expected["incidents"]) == 192
            assert sum(item["resolvedAt"] is None for item in expected["incidents"]) == 96
            assert all(item["connected"] for item in expected["sessions"])
            for sensor in sensors:
                actual = sensor.latest_snapshot
                assert actual["revision"] == result["revision"]
                assert actual["sessions"] == expected["sessions"]
                assert actual["incidents"] == expected["incidents"]
                assert actual["health"]["connectedBrowsers"] == profiles
            saved = json.loads((directory / "state.json").read_bytes())
            assert saved["sessions"] == expected["sessions"]
            assert saved["incidents"] == expected["incidents"]
            return {"profiles": profiles, "startupToFleetHelloMs": startup,
                    "updates": updates, "updateAck": percentiles(samples),
                    "completeDeliveryMs": complete,
                    "brokerCpuMs": after_broker["cpuMs"] - before_broker["cpuMs"],
                    "nativeHostCpuMs": sum(after["cpuMs"] - before["cpuMs"]
                                           for before, after in zip(before_hosts, after_hosts)),
                    "brokerPeakRssKiB": after_broker["peakRssKiB"],
                    "nativeHostPeakRssKiB": sum(after["peakRssKiB"] for after in after_hosts),
                    "snapshotBytes": len(json.dumps(expected, separators=(",", ":"), ensure_ascii=False).encode()),
                    "stateBytes": (directory / "state.json").stat().st_size,
                    "sessions": 96, "incidents": 192, "unresolvedIncidents": 96,
                    "fullDeliveryAndDurabilityVerified": True}
        finally:
            close_fleet(sensors, directory)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--baseline", type=Path, required=True)
    parser.add_argument("--candidate", type=Path, required=True)
    parser.add_argument("--iterations", type=int, default=5)
    parser.add_argument("--updates", type=int, default=96)
    parser.add_argument("--profiles", type=int, nargs="+", default=[1, 16])
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    if platform.system() != "Linux":
        parser.error("this resource measurement uses Linux procfs; runtime tests cover supported platforms separately")
    if not 1 <= args.iterations <= 20 or not 1 <= args.updates <= 1000:
        parser.error("iterations must be 1..20 and updates 1..1000")
    if not all(1 <= profiles <= 16 for profiles in args.profiles):
        parser.error("profile counts must be within the unchanged 1..16 public capacity")
    args.output.parent.mkdir(parents=True, exist_ok=True)
    binaries = {name: getattr(args, name).resolve() for name in ("baseline", "candidate")}
    result = {"schema": "constellation-native-fanout-measurement-v1", "platform": platform.platform(),
              "architecture": platform.machine(), "python": platform.python_version(),
              "workload": {"sessions": 96, "incidents": 192, "updates": args.updates, "profiles": args.profiles},
              "note": "Fresh native/broker processes, normal OS caches, alternating paired order. Completion includes every recipient's final full snapshot and source ACKs. CPU and peak RSS are actual Linux process counters; CPU resolution is the host clock tick. Peak RSS includes setup, and client-side Python JSON decoding is included in wall time. No Windows performance claim or physical cold-cache claim.",
              "harnessSha256": hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
              "binaries": {name: {"sha256": hashlib.sha256(path.read_bytes()).hexdigest(),
                                  "bytes": path.stat().st_size,
                                  "version": subprocess.check_output([str(path), "--version"], text=True).strip()}
                           for name, path in binaries.items()}, "runs": []}
    for profiles in args.profiles:
        for iteration in range(args.iterations):
            order = ("baseline", "candidate") if iteration % 2 == 0 else ("candidate", "baseline")
            for name in order:
                measured = measure(binaries[name], profiles, args.output.parent, args.updates)
                result["runs"].append({"implementation": name, "iteration": iteration + 1, **measured})
                print(json.dumps({"implementation": name, "iteration": iteration + 1,
                                  "profiles": profiles, "completeDeliveryMs": measured["completeDeliveryMs"],
                                  "brokerCpuMs": measured["brokerCpuMs"]}), flush=True)
    result["passed"] = True
    args.output.write_text(json.dumps(result, indent=2) + "\n")
    print(json.dumps({"passed": True, "runs": len(result["runs"]), "output": str(args.output)}))


if __name__ == "__main__":
    main()
