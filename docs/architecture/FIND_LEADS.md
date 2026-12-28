# Find leads

Sales, Find leads (`/find-leads`), under Lead Gen in the main menu: pick a town, a kind of business and a distance. The ERP takes the
businesses from an open list, reads their websites, and sorts them. Nobody is written to, and nothing goes into
Prospects until someone adds it.

## Where the businesses come from

Overture Maps places, a free and open list that changes once a month (`lib/leadGen/finder/overture.ts`). The files are
read straight from Overture's public storage, no key and no cost. An index of where each region lies is built once a month
(about 55 MB of reading) and kept in `leadgen_place_index`; after that one town takes about 25 MB. Google Maps is not
used, since its terms do not allow collecting results this way. The list has no review counts.

Towns come from GeoNames (`data/usCities.json`, CC BY 4.0): places in the United States with more than about 1,000 people.

## How a search runs

`run.ts` works inside the running ERP, one search at a time and five websites at once. No outside service, no browser and
no scheduled job are needed. Every lead is saved when it is done. A search holds a lease in the database, so the live site
and a PC never work on the same one. After a restart it goes on when someone opens the page. Needs Node.js 22.15 or newer.

One search takes the 500 closest businesses. Measured on a GitHub machine: 230 websites in 70 to 110 seconds with
8 to 12 at once, some 300 to 480 MB of memory for the whole process, and no pause longer than 35 ms for others.

## What it reads

For each website the home page and up to five pages about the people and the contact (`visit.ts`):

- **Owner** (`owner.ts`): only names that the page itself calls owner, founder or president of this business. The words
  and the page are kept with the name.
- **Problem** (`problems.ts`): things the owner can see in a minute, such as a mail link to the template's address, a
  phone link that dials nobody, a contact page that is gone, an expired certificate, or a site that does not open.
- **Email** (`emails.ts`): addresses on its own pages first, then the one in the list. Never verified, so it goes into
  Prospects as "Pending". Domains that take no mail are dropped.

`judge.ts` sorts: **Ready** (owner, email and problem all proven), **Almost ready** (problem and email, a person looks up the
rest), **More to find**, **No problem found**, **Left out** (chains, repeats, closed, somebody else's website).

## From a found lead to a client

"Add to Prospects" makes an email lead with status New. A campaign picks it from "Lead Gen Prospects", `{{gap}}` puts the
problem into the mail, and sending, answers and bounces change the status in Prospects (`lib/outreach/leadGenSync.ts`).
The problem is a whole sentence, so `{{gap}}` belongs on a line of its own and not in the middle of a sentence.

## Rules to keep

- A wrong name or claim is worse than none. `sure` is only for what the page proves. Anything else stays out of the
  form until someone presses "Use".
- "The site does not open" needs two tries, both spellings, and two public name servers. A timeout or a bot check never counts.
- The name of the business has to fit the website, or nothing read there counts as proven.
- `fetchPage.ts` only connects to public addresses on ports 80 and 443, and checks after the name lookup. The list is open
  to anyone, so its web addresses are not trusted.
- Sites that turn programs away, or ask them to stay out in `robots.txt`, are left to a person.
- Adding goes through `lib/leadGen/importRows.ts`, the same rules as a spreadsheet: known businesses, people already
  written to and the do-not-email list are left out.
- Tests use made-up businesses (`tests/helpers/madeUpSites.ts`). This repository is public: no real leads in it.
