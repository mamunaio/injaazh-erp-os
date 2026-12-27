# The mailbox in Outreach

`/outreach` is a mailbox: folders, a list, and the open conversation with the lead's details and a reply box.
Campaigns, templates, results and mail settings are in the same side menu.

## What it holds

Only conversations with people who were mailed from the ERP. When an account is read (IMAP), the ERP looks at the
headers of recent mail and downloads a mail in full only when it answers one of ours, comes from someone we mailed,
or looks like a failed delivery. Everything else in the account stays there. Nothing in the account is changed or marked as read.

| Collection | Holds |
| --- | --- |
| `outreach_conversations` | one row per conversation: person, subject, folder state (unread, starred, done, reminder) |
| `outreach_messages` | every mail, sent and received. `mailKey` is unique, so a mail is kept once however often the account is read |
| `outreach_drafts` | unfinished mail, per user |

Status and reply type of a lead stay in Lead Gen. Attachments are listed by name, the files stay in the mail account.

## Where things are

| File | Does |
| --- | --- |
| `lib/outreach/mailStore.ts` | puts sent and received mail into a conversation |
| `lib/outreach/imapSync.ts` | reads the accounts (inbox and Sent folder), counts first replies and bounces |
| `lib/outreach/mailAlert.ts` | puts a new mail in the bell, and takes it out for whoever opened the conversation |
| `lib/outreach/mailbox.ts` | lists, opens, answers, drafts, stops a queued mail |
| `lib/outreach/text.ts` | words to HTML and back, quoted mail, subjects. Used by server and page |
| `app/api/outreach/mailbox/route.ts` | the only way in from the browser, with the checks on rights |
| `app/outreach/mailbox/` | the page |

## Rules to keep

- Received mail is untrusted. It is shown as text. Its own HTML is only shown by `MailFrame`: a sandboxed frame without
  scripts, with a policy that blocks everything from outside until the reader asks for pictures.
- A reply goes to the address shown above the reply box, never to a new one the server finds meanwhile, and never to a
  suppressed address. It counts for the daily limit of the account.
- New mail starts without open tracking, click counting and an unsubscribe link, because each of them can move a mail to
  Promotions. They are ticked per mail, and a draft remembers them. Campaigns have their own settings and start with all
  three on.
- Replies have no tracking and no unsubscribe link, except to someone who never wrote back
  after a mail that had the link.
- Reading mail needs a role with Outreach in its menu (`lib/access.ts`).

## Sounds

- **Sent:** after New mail and after a reply, once the mail server has taken the mail. Not after a failed one, and not for
  campaigns, which go out from the server.
- **Received:** every mail that is kept gets one notification of the type `mail`, "New mail from …", without the subject or
  the words. `Topbar.tsx` looks for notifications every 15 seconds on every page, shows it with a button that opens
  the conversation, and rings. All tabs show it, one tab rings (`lib/oncePerBrowser.ts`).
- Quiet on purpose: the first look at a newly connected account, mail older than a day, mail from one of the connected
  accounts to another, and mail that came back. That last one is marked "Not delivered" in the mailbox.
- Only roles with Outreach in their menu get the notification.
- Both have a switch and three sounds each in Settings, Sounds. A browser plays nothing before the first click on a page,
  so a sound that is due before that is left out, not saved up.

New mail is read about once a minute while someone has the page open. Campaigns and reading at other times need the job in
[OUTREACH_CAMPAIGNS.md](OUTREACH_CAMPAIGNS.md).
