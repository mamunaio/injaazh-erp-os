# Hostinger Deployment Notes (Business plan, Node.js web app)

## 1. Environment variables (hPanel → Websites → Node.js → Environment variables)

Set these before the first build. `NEXT_PUBLIC_*` values are baked in at build time, so
changing them needs a rebuild. The server refuses to start in production if a required
value is missing (see `lib/env.ts`).

| Variable | Required | Notes |
| --- | --- | --- |
| `MONGODB_URI` | yes | MongoDB Atlas connection string. In Atlas → Network Access, allow the Hostinger server IP. |
| `JWT_SECRET` | yes | 32+ random characters. |
| `NEXTAUTH_URL` | yes | Your real domain, e.g. `https://erp.example.com`. localhost only logs a warning, but reset links would then be broken. |
| `APP_URL` | recommended | Same domain (used by CORS). |
| `NEXT_PUBLIC_APP_URL` | recommended | Same domain (outreach tracking links). |
| `CRON_SECRET` | yes | 32+ random characters, see below. |
| `ENCRYPTION_KEY` | recommended | 32+ characters; falls back to `JWT_SECRET`. |
| `NEXT_PUBLIC_SENTRY_DSN` | recommended | Sentry error monitoring; off when empty. Needs a rebuild after changing. |
| `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` | optional | Upload source maps to Sentry during the build. |
| `GEMINI_API_KEY`, `SMTP_*`, `MAX_UPLOAD_SIZE` | optional | See `.env.example`. |

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## 2. Scheduled jobs (hPanel → Advanced → Cron Jobs)

The Outreach module needs two jobs. Both must send the secret in the `Authorization`
header; the old `?secret=` query parameter is no longer accepted.

Every 5 minutes (`*/5 * * * *`), send the email queue:

```bash
curl -fsS -m 55 -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" https://YOUR_DOMAIN/api/outreach/cron/send > /dev/null
```

Every 10 minutes (`*/10 * * * *`), sync IMAP replies:

```bash
curl -fsS -m 110 -X POST -H "Authorization: Bearer YOUR_CRON_SECRET" https://YOUR_DOMAIN/api/outreach/cron/sync-replies > /dev/null
```

Replace `YOUR_CRON_SECRET` with the same value as the `CRON_SECRET` env variable, and
`YOUR_DOMAIN` with the app's domain. Check that it works once from a terminal: a `401`
means the secret does not match.

## 3. File uploads

Uploads are stored in MongoDB GridFS (bucket `uploads`) and served by the authenticated
route `/api/files/<id>`. Nothing is written to `public/uploads`, so files survive
redeploys. Keep an eye on Atlas storage: every uploaded file counts toward it.

## 4. Brute-force protection

Login, 2FA, password-reset, registration, mobile login and AI chat are rate limited
through the `ratelimits` MongoDB collection (entries expire on their own via a TTL index).
Client IPs come from `X-Forwarded-For`, which Hostinger's proxy sets.

## 5. Error monitoring (Sentry)

1. Create a free account at sentry.io and a new **Next.js** project.
2. Copy the project's DSN into `NEXT_PUBLIC_SENTRY_DSN` and rebuild.
3. Only error details and stack traces are sent: user info, cookies, headers, query strings and
   request bodies are switched off in `sentry.server.config.ts` and `instrumentation-client.ts`.

## 6. Accounts

Public self-registration is disabled. Owners and admins create team members in
Settings → Team; `/register` redirects to `/login`.
