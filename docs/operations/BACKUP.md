# Database backup and restore

The GitHub Actions workflow [`db-backup.yml`](../../.github/workflows/db-backup.yml) backs up the
MongoDB database every day. It is planned for 03:17 (Asia/Dhaka), but GitHub starts it when it has
room, in practice between 07:00 and 09:00. You can also start it by hand under
**Actions → Database backup → Run workflow**.

Each run makes one file, `injaazh-db-<date>.archive.gz.gpg`:

- a `mongodump` gzip archive of every collection, with its indexes. Uploaded files are
  included, because they live in GridFS (the `uploads.*` collections, and
  `receipts.*` for the receipts of daily expenses);
- encrypted with AES-256 (gpg, symmetric) before it is written to disk.

It is kept as a workflow artifact for **30 days**, together with a `.sha256` checksum.

> The repository is public, so anyone signed in to GitHub can download the artifacts.
> The passphrase is the only protection. Keep it long and random, and store it outside GitHub
> as well (in a password manager). Without it no backup can be opened.

### What is not in the backup

- **`ENCRYPTION_KEY` / `JWT_SECRET`** and the other environment settings of the host. The passwords
  of connected mail accounts are stored encrypted with `ENCRYPTION_KEY` (or `JWT_SECRET` when that is
  not set). With another value everything else works, but each mail account has to be connected again.
  Keep a copy of the settings in a password manager.
- **Work timer pictures**, which live in Backblaze (see [SCREENSHOTS.md](SCREENSHOTS.md)).
- Anything entered after the last backup, so up to a day of work.

## One-time setup

1. **Read-only database user.** In MongoDB Atlas, go to Database Access → Add New Database User,
   with the built-in role *Read any database* (or `backup`). Don't reuse the app's user.
2. **Network access.** GitHub runners have no fixed IP address. In Atlas → Network Access the
   cluster must allow `0.0.0.0/0`, which the app's host needs as well. Access is then
   protected by the user's password.
3. **Secrets.** In GitHub, go to Settings → Secrets and variables → Actions → New repository secret:
   - `BACKUP_MONGODB_URI`: the connection string for the read-only user, with the database name
     (`mongodb+srv://backup-user:...@cluster.../injaazh_os`).
   - `BACKUP_PASSPHRASE`: at least 32 characters. To make one:
     `node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`
4. Run the workflow by hand once and check that an artifact appears.

If the secrets are missing, the job skips itself with a warning instead of failing.

## Restore

You need [MongoDB Database Tools](https://www.mongodb.com/try/download/database-tools)
(`mongorestore`) and `gpg` (it comes with Git for Windows). On Windows run the commands in
**Git Bash**, not PowerShell. If `mongorestore` is not found there, add the `bin` folder of the
Database Tools to `PATH` and open Git Bash again.

1. Sign in to GitHub, open **Actions → Database backup**, pick a run, download its artifact and
   unzip it. Open Git Bash in that folder.
2. Check that the file is intact:

   ```bash
   sha256sum -c injaazh-db-<date>.sha256
   ```

3. Decrypt it. gpg asks for the passphrase:

   ```bash
   gpg --output injaazh-db.archive.gz --decrypt injaazh-db-<date>.archive.gz.gpg
   ```

4. **Test the restore on a separate database first.** Never test on production. The
   **Database restore test** workflow does this with the newest backup. By hand, with a MongoDB on
   your own computer (`--nsFrom/--nsTo` change the database name while restoring):

   ```bash
   mongorestore --uri="mongodb://127.0.0.1:27017" --archive=injaazh-db.archive.gz --gzip \
     --nsFrom='injaazh_os.*' --nsTo='injaazh_restore_test.*'
   ```

5. Only to replace production after data loss:

   1. **Switch off the `outreach-send` job** at the host (Altare → Jobs) and stop the app. The
      backup does not know about mail that was sent after it was made, so a running campaign would
      send that mail a second time.
   2. **Save the damaged database first**: run **Database backup** by hand and wait for its artifact.
      It may still hold work that is newer than the backup you are about to restore.
   3. Restore with a user that has write access. `backup-user` can only read. `--drop` replaces
      every collection that is in the backup:

      ```bash
      mongorestore --uri="<production URI with a write user>" --archive=injaazh-db.archive.gz --gzip --drop
      ```

      To bring back a single collection and leave the rest alone, add for example
      `--nsInclude='injaazh_os.dailyexpenses'` **and take the database name out of the URI**
      (`...mongodb.net/`, not `...mongodb.net/injaazh_os`). With a name in the URI `--nsInclude` is
      ignored and everything is replaced.
   4. The last line must say `0 document(s) failed to restore`. Start the app, sign in and look
      around.
   5. Under Outreach, pause every campaign that sent mail after the backup, because the ERP no longer
      knows who got it. Only then switch `outreach-send` on again.

Delete the decrypted `injaazh-db.archive.gz` when you are done. It holds all ERP data in plain form.

## Also worth having

- **Atlas backups.** Paid Atlas tiers (Flex, M10 and up) take their own snapshots and can restore
  to a point in time. The free M0 tier has none, which is why this workflow exists.
- **Restore test.** [`db-restore-test.yml`](../../.github/workflows/db-restore-test.yml) restores the
  newest daily backup into a throwaway database on the 2nd of every month and compares it with the
  live one, which it only reads. Start it by hand under **Actions → Database restore test**. Its
  logs are public, so it prints counts only. First done on 26 December 2026: 66 collections, 835
  documents and 264 indexes came back complete, in 2 seconds. There were no uploaded files in the
  database yet, so those have not been tested with real data.
- **After 60 quiet days** GitHub switches off scheduled workflows in a public repository. If nothing
  was committed for two months, look under Actions whether the daily backup still runs.
