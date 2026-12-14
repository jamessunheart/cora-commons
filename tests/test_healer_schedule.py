import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path


HEALER = Path(__file__).resolve().parents[1] / "heal.py"


class HealerScheduleTests(unittest.TestCase):
    def test_scheduled_dry_run_plans_restart_without_executing_it(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory).resolve()
            inputs = root / "inputs"
            state = root / "state"
            inputs.mkdir()
            state.mkdir()

            worker_id = "example-worker"
            workers = inputs / "workers.json"
            workers.write_text(
                json.dumps([{"id": worker_id, "state": "crashed"}]), encoding="utf-8"
            )
            marker = state / "restart-ran"
            command = [
                sys.executable,
                "-c",
                "import pathlib, sys; pathlib.Path(sys.argv[1]).touch()",
                str(marker),
            ]
            config = inputs / "restart_commands.json"
            config.write_text(json.dumps({worker_id: command}), encoding="utf-8")
            self.assertFalse(marker.exists())

            result = subprocess.run(
                [sys.executable, str(HEALER), "--workers", str(workers), "--config", str(config)],
                cwd=state,
                capture_output=True,
                text=True,
                timeout=10,
            )

            self.assertEqual(result.returncode, 0, result.stderr)
            self.assertEqual(result.stdout.splitlines(), ['Dry-run | Stuck workers (1): ["example-worker"]'])
            report = json.loads((state / "heal.json").read_text(encoding="utf-8"))
            self.assertEqual(report["stuck"], [worker_id])
            self.assertEqual(report["actions"], [{"id": worker_id, "command": command}])
            self.assertFalse(marker.exists())


if __name__ == "__main__":
    unittest.main()
