# Database backup and restore

The GitHub Actions workflow [`db-backup.yml`](../../.github/workflows/db-backup.yml) backs up the
MongoDB database every day at 03:17 (Asia/Dhaka). You can also start it by hand under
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

## One-time setup

1. **Read-only database user.** In MongoDB Atlas, go to Database Access → Add New Database User,
   with the built-in role *Read any database* (or `backup`). Don't reuse the app's user.
2. **Network access.** GitHub runners have no fixed IP address. In Atlas → Network Access the
   cluster must allow `0.0.0.0/0`, which the Vercel deployment already needs. Access is then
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
(`mongorestore`) and `gpg` (it comes with Git for Windows).

1. Download the artifact from the workflow run and unzip it.
2. Check that the file is intact:

   ```bash
   sha256sum -c injaazh-db-<date>.sha256
   ```

3. Decrypt it. gpg asks for the passphrase:

   ```bash
   gpg --output injaazh-db.archive.gz --decrypt injaazh-db-<date>.archive.gz.gpg
   ```

4. **Test the restore on a separate database first.** Never test on production.
   `--nsFrom/--nsTo` change the database name while restoring:

   ```bash
   mongorestore --uri="mongodb://127.0.0.1:27017" --archive=injaazh-db.archive.gz --gzip \
     --nsFrom='injaazh_os.*' --nsTo='injaazh_restore_test.*'
   ```

5. Only to replace production after data loss: stop the app (or put it in maintenance), then
   restore with a user that has write access. `--drop` replaces every collection that is in the
   backup:

   ```bash
   mongorestore --uri="<production URI with a write user>" --archive=injaazh-db.archive.gz --gzip --drop
   ```

Delete the decrypted `injaazh-db.archive.gz` when you are done. It holds all ERP data in plain form.

## Also worth having

- **Atlas backups.** Paid Atlas tiers (Flex, M10 and up) take their own snapshots and can restore
  to a point in time. The free M0 tier has none, which is why this workflow exists.
- **Test a restore** every few months (step 4). A backup that has never been restored is not
  known to work.
