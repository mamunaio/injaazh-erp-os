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

## PDF and Print

Both use one paper copy of the sheet (`ReportDocument` with `paper`), so they look the same and break into the same pages:

- `lib/seo/paper.ts` holds the page: US Letter for a target location in the US or Canada, A4 elsewhere, the margins, and
  the size of the text. Print gets it as CSS, the PDF as measures.
- Nothing can be pressed on paper, so page addresses are written out and open questions say how to answer.
- `data-block` and `data-keep` (PDF) stand beside the `break-` styles (Print). Change them together. Short tables stay
  whole, and a heading or the end of the report never stands alone.
- `lib/seo/pdf.ts` draws what the browser laid out as real text with Geist (`reportFont.ts`), so it is sharp, small and
  searchable, and links can be pressed. Bangla words are placed as pictures. It knows text, top and left borders, images
  and lucide icons made of straight lines: anything else added to the paper copy needs a line there.
- The requirements PDF (`lib/requirements/pdf.ts`) is separate; only the page splitting (`paginate`) is shared.

## Reading files

`lib/seo/xlsxCells.ts` reads values and links from the `.xlsx` itself, with a limit on size. `lib/seo/readReport.ts`
finds the sheet for the client first ("Project Status"), then other lists. Of a sheet "Baseline" it takes the start values
a client understands, and leaves "Now" empty: comparing needs two periods of the same length, and only a person knows them.
