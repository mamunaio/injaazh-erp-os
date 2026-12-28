# End-to-end tests (Playwright)

These tests drive a production build in Chromium against a **throwaway local MongoDB**.
They never touch the real database: `tests/e2e/fixtures.ts` refuses any URI that is
not local (`localhost`/`127.0.0.1`) or whose database name lacks `e2e`/`test`.

In CI they run automatically (`.github/workflows/ci.yml`, job `e2e`).

## Run locally

Needs Docker (for MongoDB).

```bash
docker run -d --name injaazh-e2e-mongo -p 27017:27017 mongo:7
```

```powershell
$env:MONGODB_URI = "mongodb://127.0.0.1:27017/injaazh_e2e"
$env:NEXTAUTH_URL = "http://localhost:3100"
npm run build
npm run test:e2e:seed
npm run test:e2e
```

Shell variables take priority over `.env`, so the app under test uses the local database.

| Spec | Covers |
| --- | --- |
| `auth.spec.ts` | registration closed, login redirect, wrong password, security headers |
| `leadgen-dashboard.spec.ts` | dashboard panels, period filter, SOP saved, LinkedIn lead from accepted to message sent, viewer read-only |
| `work-timer.spec.ts` | one timer on every page, time away asked about, saved to Timesheets, team page for the owner only |
| `page-skeletons.spec.ts` | the menu stays usable while a page loads, Lead Gen keeps its tabs |
| `controls.spec.ts` | the shared dropdown, calendar, question before a delete and message: keyboard, Escape, colours |
| `copilot.spec.ts` | answers with cards, changes only after a press, undo, rights per role, no contact details sent to the AI (`ai-mock.mjs` stands in for the providers) |
| `find-leads.spec.ts` | found leads over made-up websites: what was read and where, doubtful findings kept out, its place in the menu, adding to Prospects, from there to a campaign mail and its answer, rights per role |
| `outreach-campaigns.spec.ts` | one campaign from launch to last follow-up: accounts, names, daily limit, bounce, unsubscribe page, an answer that stops it, who is left out next time |
| `outreach.spec.ts` | the mailbox: send, replies and answers in one conversation, lead status with undo, star, reminder, done, drafts, search, dangerous mail, suppression list, phone, the sounds for sent and new mail, rights per role (`mail-mock.mjs` stands in for the mail account) |
| `seo-reports.spec.ts` | an SEO report from the tracker file to the client: draft, preview, publish, private link, email, WhatsApp text, the client's answer, a new link, rights per role (`xlsx-file.ts` makes the sample tracker) |
