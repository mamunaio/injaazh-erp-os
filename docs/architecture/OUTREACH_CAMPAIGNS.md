# Campaigns in Outreach

A campaign is one to several mails to a list of people. MongoDB is the queue: each person has a row in
`outreach_recipients` with the step they are at and when the next mail is due. Nothing is sent by the page itself.

## What sends

`POST /api/outreach/cron/send` reads the mail accounts, sends what is due, and notes the run in `outreach_jobs`.
The Campaigns page and the last step of the wizard say so when that job has not run for 16 minutes.

One job every 5 minutes is enough. It runs inside the hosted app, where `APP_URL` and `CRON_SECRET` are set:

```bash
npm run outreach:send
```

On Altare: Team, Apps, Cron jobs, New cron job, a command in the app `injaazh-erp`, schedule `*/5 * * * *`.
The free plan allows this (5 minutes is its shortest interval). The log of each run shows only numbers. An address and
the header `Authorization: Bearer <CRON_SECRET>` work from any other scheduler too.

`/api/outreach/cron/sync-replies` still exists for reading mail without sending. It is not needed next to the job.

"Send batch" on a campaign sends at once, also outside its hours. "Send queued emails" keeps the hours.

## Who gets it

`lib/outreach/audience.ts` decides, for the preview, the launch and the start of a draft alike. A cold campaign leaves out:

- addresses on "Do not contact"
- people who wait in another campaign that is not finished
- people who ever wrote back, and leads from "Connected" to "Lost"
- people who had any mail from the ERP, unless "Write to them again" is ticked

Client updates only leave out "Do not contact".

## Rules to keep

- An account set to "Clients only" never sends cold mail. The wizard, the server and the queue all check
  (`mayUseSender`), because the use of an account can change while a campaign runs.
- `personalize.ts` fills in the words, for the queue, the mailbox and every preview. The name of a company is never used
  as a person's name, and details of a lead are escaped. A launch is refused while a word would leave a hole.
- Before a follow-up the account is read. If that fails, its follow-ups wait. First mails go on.
- A follow-up comes from the account that wrote first.
- Someone who wrote in another conversation, or whose lead moved on, is taken out before the next mail.
- `sendingStep` is set before a mail is handed over and cleared after. A row where it is still set is not sent again.
- Trouble with the account (password, limit, mail called spam) stops the account, not the person: `senderProblem`.
  Only a wrong address goes on "Do not contact" (`isBadAddress`).
- Opening an unsubscribe link only shows a button. Mail filters open every link. The one-click POST of mail programs works.
- Deleting a campaign keeps the rows of people who were mailed, so their unsubscribe links and answers still work.
- An ERP on a PC does not send campaigns with links, since those would point to `localhost`.
- Every cold mail ends with the name and postal address in `lib/companyInfo.ts` (`POSTAL_LINE`), which US law asks for in
  commercial mail. It cannot be switched off. Client updates and single mails do not get it.
- Open tracking and click counting start off, since both can move a mail to Promotions. They can be ticked per campaign.
