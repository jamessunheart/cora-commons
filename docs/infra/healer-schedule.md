# Schedule the worker healer

Each invocation of `heal.py` reads one worker snapshot. The default dry-run prints
the stuck worker IDs and writes a restart plan to `heal.json` in the current
working directory. It executes no restart commands. Start with a manual dry-run,
then choose either the systemd timer or the cron entry to repeat the check.

## Prepare the example

Use Python 3.11 or newer. The healer uses only the Python standard library.
All deployment paths and the account name below are placeholders. Adapt them
consistently in the commands and the service file before installation.

| Placeholder | Required access for the unprivileged account `example-healer` |
| --- | --- |
| `/opt/example/cora-commons/heal.py` | Read the script and traverse the checkout. |
| `/opt/example/venv/bin/python` | Execute the interpreter. |
| `/opt/example/inputs` | Traverse the directory and read both JSON files. Limit changes to the command map and its directory to a trusted operator. |
| `/opt/example/state` | Create this directory beforehand and allow the account to create temporary files and directories and replace the report here. |

Save this synthetic snapshot as `/opt/example/inputs/workers.json`. A crashed
worker can omit its heartbeat. For other workers, supply `last_heartbeat` with
a UTC offset or `Z`. A heartbeat older than ten minutes qualifies as stuck.

```json
[{"id": "example-worker", "state": "crashed"}]
```

Save this trusted map as `/opt/example/inputs/restart_commands.json`. Each
worker ID maps to an argument list. This example command only prints a message.

```json
{
  "example-worker": ["/opt/example/venv/bin/python", "-c", "print('Synthetic restart of example-worker')"]
}
```

## Check the plan manually

Run as the account that will own the schedule, so the check also tests its
permissions.

```bash
cd /opt/example/state && /opt/example/venv/bin/python /opt/example/cora-commons/heal.py --workers /opt/example/inputs/workers.json --config /opt/example/inputs/restart_commands.json
```

Expect one line of output:

```text
Dry-run | Stuck workers (1): ["example-worker"]
```

Read the report with `cat /opt/example/state/heal.json`. Check the UTC
`checked_at` timestamp, the `stuck` IDs, and the exact argument list in each
entry of `actions`. Each successful planning run replaces the previous report.

For a deliberate manual execution, review the plan and trusted command map
first. The following invocation rereads both inputs and builds a fresh plan,
so check that the inputs still describe the actions you intend.

```bash
cd /opt/example/state && /opt/example/venv/bin/python /opt/example/cora-commons/heal.py --workers /opt/example/inputs/workers.json --config /opt/example/inputs/restart_commands.json --apply
```

Apply runs the configured argument lists directly, in snapshot order. With
the example inputs, expect the apply summary followed by the synthetic restart
message. A worker that still appears stuck can be selected again on the next run.

## Schedule with systemd

Use the [service](../../deploy/cora-healer.service) and
[timer](../../deploy/cora-healer.timer) together. As a system administrator,
copy the adapted files into the host's system unit directory with their original
filenames. Then reload the units and enable the timer:

```bash
systemctl daemon-reload
systemctl enable --now cora-healer.timer
systemctl list-timers --all cora-healer.timer
```

The timer starts the one-shot dry-run service every two minutes. To inspect a
run immediately and review its output:

```bash
systemctl start cora-healer.service
systemctl status cora-healer.timer
journalctl -u cora-healer.service -n 20
```

The service normally returns to inactive after each successful check. Look for
the dry-run summary in the journal and a fresh timestamp in the report. To stop
future checks and disable startup at boot, run `systemctl disable --now cora-healer.timer`.

## Schedule with cron

As an alternative, add this one line to the example account's user crontab.
It runs every two minutes with the same report directory as the service.

```cron
*/2 * * * * cd /opt/example/state && /opt/example/venv/bin/python /opt/example/cora-commons/heal.py --workers /opt/example/inputs/workers.json --config /opt/example/inputs/restart_commands.json
```

Cron can start a second run if the first takes longer than the interval.
Use one scheduler per report directory to avoid competing report updates.

## Troubleshooting

- **Timer fires but the report is missing or old.** Read the service journal.
  Verify the working directory exists, the interpreter is executable, both inputs
  are readable, and the scheduled account can write in the state directory.
- **The healer rejects an input.** Check stderr for the file or worker ID.
  Use valid JSON, unique worker IDs, and a configured command for each stuck
  worker. Keep both inputs distinct from the report, including through links.
  Input validation errors leave any previous report in place.
- **Dry-run succeeds but manual apply fails.** Apply checks that every configured
  executable is available. If a launched command fails, execution stops before
  later commands. The report records the plan before execution. Check the exit
  status and stderr to determine which action failed before retrying.
