# SEO reports for clients

A report is what a client reads about their website: a summary, numbers before and now, finished work, what comes
next and questions for them. It belongs to an SEO project (`models/SeoProject.ts`, `reports[]`).

## From the tracker to the client

1. **In.** SEO, a project, Reports, New report. An Excel tracker (`.xlsx`) with the columns Status and What, a finished
   report as Markdown (`.md`; in a Claude Doc: Export, Markdown), the tasks of the workspace, or empty. It is always a draft.
2. **Check and publish.** The editor says what is missing. A number without a figure under "Now" stops the publishing.
3. **Send.** Email goes out through the mail account in Settings, with the words the person sees and can change.
   WhatsApp gets a ready message; the person sends it from their own phone and tells the ERP.
4. **Back.** The list shows when it was sent, how often it was opened and what the client answered. An answer also
   makes a notification.

## Addresses

| Address | Who | Shows |
| --- | --- | --- |
| `/seo/<client>/<key>` | whoever has the link | published reports, newest first; `?report=REP-…` opens one of them |
| `/seo/<client>?report=<id>` | signed in to the ERP | a preview, drafts too; a stranger gets a page that says nothing |
| `/seo/<client>/manage?tab=reports` | signed in to the ERP | the list and the editor |

The key is random (`shareKey`) and made with the first publishing. "New link" replaces it and closes the old one.

## Rules to keep

- The client gets only what `lib/seo/clientReport.ts` picks: name, address of the website and the published words. Tasks,
  baselines, email addresses and the scores of AI search never leave the ERP.
- The page never speaks or signs for the client. Only what they typed stands as their answer (`keepAnswers`).
- The headings "What has improved" and "What has not improved yet" follow the figures (`changeOf`). Within 10% is "About
  the same". Nobody sorts them by hand.
- Everything that is stored goes through `cleanContent`: only http and https addresses become links.
- The two actions at the end of `app/actions/seoReportActions.ts` are open to the internet. They work only with the right
  key, a published report and plain text, and answers are limited per visitor.
- A report from before December 2026 has no `content`. A client does not see it, whatever its status says. Opening it
  in the editor makes a draft from what it had.

## Reading files

`lib/seo/xlsxCells.ts` reads values and links from the `.xlsx` itself, with a limit on size. `lib/seo/readReport.ts`
finds the sheet for the client first ("Project Status"), then other lists. Of a sheet "Baseline" it takes the start values
a client understands, and leaves "Now" empty: comparing needs two periods of the same length, and only a person knows them.
