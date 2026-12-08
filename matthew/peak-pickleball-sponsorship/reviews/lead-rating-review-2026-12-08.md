# Peak Sponsor Desk: lead rating review and re-rank

8 December 2026. Data: the desk and the Outbox as of 10:25 am MT today.

## How ranking worked before

- **To contact on the desk** sorted by how a call would reach someone first (a direct line, then a main line, then phone and email, then email only), then by each list's own research score, then by name. The lists score on different scales (Local fit 7-9, Batch 2 out of 10, the big-sponsor list out of 9), and the 179 Local advertisers had no desk score at all, so they sat at the bottom of the table.
- **The Hot leads email list** used the 7 Dec ranking (hot-rank.json, 159 Local advertisers, scored 0-100 on local sponsor spend, fit with Peak's players, distance, size and named contacts).
- Neither used anything we had learned from calls, emails or tours.

## What the results show

188 sponsor companies have been contacted so far (11 of them were added on the desk by a seller and came in already talking).

| Result (highest reached) | Companies |
|---|---|
| Signed | 0 (3 agreements out, none signed yet) |
| Proposal | 3 |
| Tour booked | 10 |
| Answered a call (no tour yet) | 49 |
| Replied by email only | 0 |
| No response | 125 |

Calls against emails, on the researched lists:

- **Calls:** 115 companies phoned, 47 answered or called back (41%). One of them has gone on to a tour so far (TOR Wellness Center).
- **Emails:** 84 companies emailed, 3 real replies (4%), and 2 of those 3 had also answered a call. Only one company came from email alone: Mind Quest Puzzles and Games replied to the automatic email and booked a tour. Not counted as replies: 2 out-of-office notes and 4 bounces.
- **Three tours had no logged first contact.** Strength for Humans, Bad Daddy's and Castle Rock Hormone Health went straight to a tour. Castle Rock then got a proposal. Whoever booked them did not log the call or visit first.
- **Added on the desk:** 11 cards, which produced 6 tours and 2 real proposals. These came in through people and walk-ins, not the lists.
- 3 said "not now" on a call: Lakeside Auto Brokers and Basil & Barley (no budget left this year) and Life Enhancing Chiropractic (no reason given).

What went with a response (researched lists, companies someone phoned or that answered):

- **Sector:** Auto (6 of 8 answered), Fitness and sport (7 of 11) and Food and drink (4 of 6) answered most. Health and wellness answered less often (28 of 77) but produced 3 of the 4 cold-list tours and the only cold-list proposal. Money, law and insurance answered least (2 of 8).
- **Distance:** 3 to 6 mi answered most (25 of 41). Under 3 mi answered less (16 of 54) but produced 3 of the 4 tours. Neither pattern is strong.
- **Phone on the card:** almost every responder had one. Only 1 of the 8 companies called with no phone of their own on the card answered.
- **Seen advertising (Hot/Warm):** no signal yet. The 12 Local advertisers emailed since yesterday have not replied.
- **Expo:** 38 organisers emailed. 2 replied and 1 booked a tour, all from Priority 1. Priority 2 and 3 have no responses (13 contacted). The expo priority order already matches this, so I left it as is.

## The new weights

What each result is worth (Matthew's rule, call over email):

- signed 10
- proposal 6
- tour 4
- answered a call or called back 2
- replied by email 1
- no response 0

Auto-replies, out-of-office notes, bounces and replies to tour confirmations count as no response.

New score for each company in To contact:

- **Base:** each list's own research score on one 0-100 scale:
  - Local advertisers: the 7 Dec score. The 32 not scored then get 55 if Hot, 45 if Warm.
  - Batch 2: 4-10 becomes 35-80.
  - Local list: fit 7-9 becomes 55-75. This list has had the most tours.
  - Big-sponsor list: 35-45. These are emailed only and slow.
- **Sector nudge, at most ±8 points:** how that sector's contacted companies did against the average. Each group is pulled toward the average as if it had 8 extra average companies, so a sector with 2 or 3 results barely moves. Today's nudges run from -2.3 to +3.0.
- **Distance nudge, at most ±5 points,** worked out the same way. Today it runs from -2.1 to +2.7.
- **Reach:**
  - a phone on the card: +6, because a call answer is worth twice an email reply, and calls get answered about 10 times as often
  - email only: 0
  - neither: -6
- **Already tried with no response:** -15. This applies when the same phone, website or name was tried before with nothing back. The company stays on the list. Two are hit today: Ride Co Bike Shop and USAA.

The nudges are deliberately small. 4 cold-list tours and 1 proposal are too few to rank on, so the research score still does most of the work.

## Top 15 after the re-rank

"Desk" is the old position in the To contact table. "7 Dec" is the old Hot leads rank. A dash means the company was not ranked then.

| New | Company | List | Desk (old) | 7 Dec (old) |
|---|---|---|---|---|
| 1 | Fast Fit Foods | Local advertisers | 226 | 5 |
| 2 | Kissing Camels Family Dentistry | Local advertisers | 236 | 2 |
| 3 | Patrali Roofing | Local advertisers | 252 | 8 |
| 4 | Perkins Motors | Local advertisers | 253 | 10 |
| 5 | Peak Vista Community Health Centers | Batch 2 | 58 | - |
| 6 | Gold Hill Mesa | Local advertisers | 230 | 11 |
| 7 | Olsen Plumbing and Heating | Local advertisers | 40 | 17 |
| 8 | Animal ER Care | Local advertisers | 200 | 16 |
| 9 | McDivitt Law | Local advertisers | 242 | 14 |
| 10 | South Colorado Motors | Local advertisers | 269 | 19 |
| 11 | AMC Kitchen and Bath | Local advertisers | 192 | 20 |
| 12 | Envision Radiology | Local advertisers | 224 | 18 |
| 13 | Gaddie Electric | Local advertisers | 229 | 21 |
| 14 | Floor & Decor | Local list | 61 | - |
| 15 | Total Body Works Personal Training | Local advertisers | 278 | 24 |

The top 50 now has 25 Local advertisers, 21 Batch 2 and 4 Local list companies. Before, the advertisers were all at the bottom of the table.

## Where the new ranks are used

- **Applied now:** hot-rank.json on the server ranks all 355 companies in To contact. The Hot leads email list reads it, so the Local advertisers go out in the new order.
- **The detail:** rerank.json on the server holds the score and its parts for each company.
- **Backup:** the old file is saved as hot-rank.json.before-rerank-20261208.
- **Not yet on the desk screen:** the To contact Rank column and its "best first" sort still use the old rule (call route, then list score). It is a small change in the desk page, which another builder is working on today, so I did not make it.
- **Re-running:** `python3 tools/peak-rerank.py` shows the numbers, and `--apply` writes them. Re-run it as more calls and tours come in.

## Still unknown

- No sponsor has signed, so nothing here says who actually pays.
- 4 tours and 1 proposal from the cold lists is too few to trust any trait. The sector and distance nudges are hints.
- Call outcomes only say "talked". They do not say whether we reached the owner or a front desk.
- Three tours have no logged first contact, so we can't tell which channel won them. Logging the call before booking would fix this.
- The Local advertisers have had one day of email and no calls, so we know nothing yet about how they respond.
- Distance is missing for most Local advertisers on the desk, so the distance nudge only applies to the Batch 2 and Local lists.

## The Peak digest

The only "Peak digest" in Matthew's Peak Outlook is CourtReserve's Pulse Digest. It was sent today, 8 Dec, at 10:09 am MT, with data through Monday 7 Dec. It covers players and memberships:

- 126 regulars could move to a membership, about $36,724 a year
- 44 paying players have gone quiet, $2,197 a month at risk

It has nothing on sponsors, so none of its numbers are used here. I left it unread.
