# Live Postgres backup and restore

This runbook is for the Postgres database used by the published Enhanced Earth app. It does not authorize a publish, a merge, or a restore. Do not paste a real connection string into the repository, a chat, or a ticket.

The Shared Record release adds tables and columns. It does not rewrite the earlier live tables. A code rollback to the earlier live app still needs the database that was live before the publish, if any write after the publish must be undone. Extra tables can stay in place.

## Before publish

1. Confirm the publish target and the database name with the person who operates the live app. Do not guess the host.
2. Export the live database before any new migration runs:

```bash
pg_dump --format=custom --no-owner --file="enhanced-earth-before-publish.dump" "$DATABASE_URL"
```

3. Check that the dump file exists and is not empty:

```bash
test -s enhanced-earth-before-publish.dump
pg_restore --list enhanced-earth-before-publish.dump | head
```

4. Copy the dump off the publish machine to the agreed backup location. Keep the dump private. It can contain member rows.
5. Record the live app commit, the dump time, and the dump checksum. The earlier live rollback commit for this release is `362125accdec1b0fc059a02b4b085954b99d5b4d`.
6. Only after that export exists should a publish apply migrations `029` through `031`, and any later additive migration.

## Restore

Restore only when the operator asks for it, and only onto the database they name.

1. Stop writes to the live app, or take the app offline, so the restore is not racing new rows.
2. Keep the failed database until the restore is checked. Do not drop it first.
3. Create a fresh empty database, or restore into a new database name:

```bash
createdb enhanced_earth_restore
pg_restore --no-owner --dbname="$RESTORE_DATABASE_URL" enhanced-earth-before-publish.dump
```

4. Point the earlier live app at the restored database. Do not run the newer migrations as part of that rollback.
5. Boot the earlier live commit and check that `/`, `/api/world`, `/api/state`, and `/api/export` answer.
6. Compare a few known synthetic or operator-approved rows with the export notes. Do not print private member rows into a public log.
7. If the restore is wrong, leave the previous database in place and stop. Do not publish again from this runbook.

## What this release already checked

A local rollback check applies the earlier live schema, seeds synthetic rows, then applies migrations `029`, `030`, and `031` on that fresh database. It then boots commit `362125a` against that schema and asks the live routes to answer. That check uses a local database only. It does not read or write the live Postgres database.

## Limits

- A dump is only as current as the moment it was taken. Rows written after the dump are not in that file.
- Migrations `029` through `031` only add tables. They are not a substitute for the export.
- This runbook does not move money, publish the app, or restore production by itself.
