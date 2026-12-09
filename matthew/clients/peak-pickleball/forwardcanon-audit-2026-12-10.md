# ForwardCanon: site audit, how it is built, and could we build it

For Matthew, for Thursday 10 Dec 2026 at Peak Pickleball with Cord Wilson and Nneka. Checked 9 Dec 2026 from the public site only. No forms sent, no account made, nobody contacted.

## One-page summary

**What it is.** ForwardCanon (forwardcanon.com, ForwardCanon LLC, a Colorado company) keeps one lasting record of a person's, team's or business's context, called a "Canon". AI tools read it and suggest changes. A person approves each change before it is saved. Every fact points back to its source.

**Where it stands.** Further along than the site lets on. Behind the marketing pages there is real working code: sign-in with two-step login, a Stripe checkout, a live connection point that AI tools plug into, and a private storage space per customer. Most of it is switched off or in pilot. The site itself still says account creation, agent connections, trial and checkout are "still being developed".

**The 5 things that matter most**

1. **The contact forms still send nothing.** Both forms (Canon Specialist, Business Engineer) say "Form preview: submissions are not delivered yet." The Canon Specialist page also shows a fake phone number, "+1 000-000-0000". A visitor who wants to talk has only an email link.
2. **www.forwardcanon.com is still broken.** It now gives Cloudflare error 522 (it was 523 on 1 Dec). Anyone who types "www" sees an error page.
3. **The pitch is long and abstract.** The homepage is about 7,900 words (7,800 on 1 Dec). It never names an AI tool. The code is built for ChatGPT, but the page does not say so.
4. **Pricing is clear on numbers but heavy on rules.** Prices are unchanged. There are now also "Canon View" add-ons (+$15 per person, +$50 per team space). The pricing block says "there is no plan to select here", so a visitor can read prices but cannot buy.
5. **Analytics is fixed.** Microsoft Clarity is gone. No tracking scripts load, and the privacy policy now says it uses no analytics. The privacy policy and terms are detailed and name the real providers (Cloudflare, Clerk, Stripe, GitHub).

**How it is built (short).** Cloudflare runs the site and the server code. Clerk handles sign-in. Stripe handles payments. Each customer's Canon is saved as files in a private GitHub repository. ChatGPT is the first AI tool it connects to, through an "MCP server" (explained below). The pages are hand-written HTML with no big framework.

**Could we build it?** A version for one person, like Matthew's own J.A.R.V.I.S. memory, is a few days to two weeks. A version good enough for a small paying pilot (sign-in, an MCP server that ChatGPT and Claude can use, team permissions, approvals, a simple web page) is roughly **2 to 4 months** of Matthew working with Claude part-time. A version a business would trust with its data is **6 to 12 months** or more. Cord is several months ahead.

**My read.** Helping Cord is the better move than building a rival. The space is crowded with the AI companies themselves, and a rival product would strain the Peak relationship. Matthew's best offers are: a real user who already runs this kind of setup, launch fixes for the site, and plain-English selling to small businesses.

## His app, explained simply

Every time you talk to an AI like ChatGPT, it forgets most of what you told it last time, so you keep explaining yourself over and over. ForwardCanon is a notebook about you or your business that the AI is allowed to read. The AI looks in the notebook before it answers, so it already knows your stuff. When the AI learns something new, it can't just scribble in the notebook. It has to ask "can I add this?" and a person says yes or no. The notebook remembers every change and where each fact came from, so you can always check it.

## Cord's text: what it likely means

Cord's message before the meeting was about two things. These are our guesses, so ask him.

**1. "A few button pushes" in CourtReserve.** These are settings Peak already pays for but hasn't switched on, so nothing has to be built. He helped set up Peak's systems from the start, so he knows what's switched off. Likely candidates, matching what Tyler said nobody is sure about:

- whether CourtReserve tries a failed card payment again by itself;
- a cancellation reason members have to fill in when they leave;
- the check-in kiosk;
- waitlists for full sessions;
- automatic reminders before bookings;
- gift cards, which he's already looking at.

**Ideas to bring:** write down each setting he names. Check each one with Tyler before anyone turns it on, because some of them email or text members. Where a setting sends a message, we already have the wording and the welcome emails to line it up with.

**2. "Peak's Self-Cannibalization Problem."** This probably means Peak's cheaper options eat its better-paying ones:

- Open Play, drop-ins and unlimited plans fill courts that could be sold at higher rates;
- regulars get enough play without ever upgrading;
- the busy hours get crowded, which pushes people away.

Peak's own cancellation numbers fit this. About a third of people who leave say they're "pausing", and Starter members leave fast (see the Cancellations card in Peak numbers).

**Ideas to bring, if he confirms it:**

- busy-hour and quiet-hour prices, so the cheapest plans don't take the best court times;
- a pause option that costs a little and keeps the member, instead of a full cancel;
- a clear step up from Starter, offered at the moment a regular has used the plan enough to want more;
- a check, before any new discount, of which plan it would pull people away from.

**The tone.** He's being careful: he's an ex-employee, Scott's son and now a member, and he doesn't want to look like he's taking over. It reads as genuine. He also sells a "Business Engineer" service through ForwardCanon, so Peak could become a client of his later. Listen, take his list, and set the longer talk he wants for another day.

## What Cord may suggest, next to what we already have

His exact list isn't known yet; these are our guesses from his text. Where something of ours isn't built yet, the "How we'll do it" column says how we plan to.

| His likely suggestion | What we already have | Built yet? | How we'll do it | Overlap |
|---|---|---|---|---|
| CourtReserve retrying failed card payments | A reminder email and text before an account is suspended | Draft only (failed-payment reminders, 9 Dec) | Four messages: a reminder the day after a declined payment, an optional last reminder on day 7, a notice on the day of suspension, and a cancellation notice 30 days after suspension if still unpaid. Tyler OKs the plan, Cammie the wording. Email first; texts wait until Peak's texting registration is done | They work together: his setting retries the card, ours tells the member |
| A required cancellation reason | The Cancellations card in Peak numbers (889 leavers read from CourtReserve) | The card is built; the front-desk log is a plan (9 Dec) | Every cancel request is entered in CourtReserve while the member is on the phone or at the desk, with a "Cancels On" date and the reason in one set format (how they asked, who took it, date asked, reason). The existing cancellation report then shows every request with no extra tool | Yes: a required reason in CourtReserve makes our card's data better |
| The check-in kiosk | A fix for the front-desk scanners, whose scans land in the wrong window | Planned for one night visit (field sheet, 9 Dec) | One evening after close: create the kiosk in CourtReserve settings, run it on its own PC with a scanner plugged in so scans only go to check-in, and set up the phones the same night. About 2 to 3 hours | Close overlap: ask him before we touch the scanners |
| Automatic booking reminders | The welcome and automation emails that replace Patch | Built; running in test mode (shadow), nothing sending yet | Cammie approves each email. They move over from Patch one at a time in January, then the newsletter and the rest | Risk of double messages: decide which system sends reminders so members don't get both |
| Gift cards | Three options sent to Tyler (Square gift cards, fixing Cord's old tool, or a new tool that works with the card printer) | Not built; waiting on Tyler's pick | We recommended Cord fix his own tool, since he built it. If Peak prefers not, Square online gift cards take about an hour to set up | Direct overlap, and it already points to him |
| Waitlists | Nothing | No | Not planned | His alone |
| Cheap plans eating better-paying ones | The Cancellations card, plus the court rates, annual plans and senior age questions on the Thursday sheet | Numbers are built; no price changes planned | Nothing to build. If he confirms the problem, we bring the numbers and the ideas in the section above | No clash: we have numbers, not a pricing change |
| His product itself, AI memory | Matthew's J.A.R.V.I.S. memory, for his own use | Built and in daily use | Stays for our own use; not sold | Same idea, no competition |

**At the meeting:** when he names a setting, say what we already have next to it. Settle reminders and gift cards on the spot, so the work isn't done twice and members don't get double messages.

## 1. What changed since 1 Dec

| Item | 1 Dec | 9 Dec |
|---|---|---|
| Contact forms | Previews, send nothing | **Same.** Still previews. Placeholder phone "+1 000-000-0000" on the Canon Specialist page |
| www address | Cloudflare 523 | **Still broken.** Now Cloudflare 522 |
| Sign-up | "when released" | **Partly live.** /start now loads a real sign-up form (Clerk, two-step login required). The free trial is still "when released". Not tested, since we do not submit forms |
| Sitemap | None | **Same.** /sitemap.xml gives 404. robots.txt has no sitemap line |
| Microsoft Clarity | Ran, not in privacy policy | **Fixed.** No tracking scripts. Policy says no analytics |
| Homepage length | ~7,800 words | **Same.** ~7,900 words |
| AI tools named | None | **Same on the page.** The code names ChatGPT ("The ChatGPT connection is not configured yet") |
| Prices | $15 / $50 + $15 / $299 / $1,000+ | **Same,** plus Canon View add-ons (+$15 person, +$50 team space) |

## 2. Site audit

**Speed and basics: good.**

The homepage loads in about 0.1 seconds and is 44 KB compressed, with no outside scripts. Every page has a title, description and share-preview tags. The layout stacks cleanly on a phone (screenshot checked). All 17 internal links work.

**Problems**

| Problem | Why it matters | Fix |
|---|---|---|
| www gives error 522; http:// does not move to https:// | People who type www see an error; others land on the unsecured version | One Cloudflare redirect rule; turn on "Always Use HTTPS" |
| Forms send nothing, phone is a placeholder | Interested buyers hit a dead end | Wire the forms to email, or remove them and keep the email link. Remove the fake phone number |
| No sitemap | Slower for Google to find the pages | Add /sitemap.xml and list it in robots.txt |
| ~7,900-word homepage, no AI tool named | Visitors don't quickly see what it does or what it works with | Cut to ~800 words. Show one example. Say "works with ChatGPT" once it is true |
| A full copy of the site is public at review.forwardcanon.com | It is a test copy anyone can open. Its login settings point at production | Put it behind a login (Cloudflare Access) |
| The AI connection settings disagree | The live MCP address names review.forwardcanon.com as its login server, while the main site names itself | Worth a quiet mention to Cord. It may stop ChatGPT logging in on the live site |

**The pitch.** The words are careful and honest. They often say what is not built yet. But they are abstract: "authoritative reality", "Demand → Supply → Supply Optimization → Profit Management". With no worked example or screenshot, a small-business owner would struggle to say what they get.

**Pricing.** The numbers are clear: $15 a month per person; $50 a month per team space plus $15 per person; $299 a month for Business Control; $1,000 a month and up for the Business Engineer retainer. The rules around them are heavy (add-ons, what includes what, "no plan to select here"). A simple three-column table with one "Start" button each would help.

**Trust signals.** For it: a founder page with a real name and story, a named LLC, dated legal pages. Against it: no customers, case studies or logos; no named AI partners; dead forms; a placeholder phone; and the only contact is the founder's own email (a support@ address looks steadier).

**Legal pages.** Privacy policy and terms are version 1.2, effective 8 Oct 2026, and unusually thorough. They name Cloudflare, Clerk, Stripe and GitHub. Colorado law, no forced arbitration, a 30-day export window after service ends.

**Missing for launch:** working forms or a booking link, the www and https fixes, a sitemap, one plain example of a Canon, named AI tools, a simple buy path, a support page, and the trial switched on.

## 3. How it is built

All of this comes from public pages, page code, web headers and public records. Confidence: **High** = seen directly. **Medium** = strong clues. **Low** = a guess.

| Claim | Evidence | Confidence |
|---|---|---|
| Cloudflare hosts the site; server code runs on Cloudflare Workers (Cloudflare's code-hosting); account data in D1 (database), files and backups in R2 (storage) | "server: cloudflare" headers; an error message says "Check the Cloudflare secret"; the privacy policy names D1 and R2 | High |
| Sign-in is Clerk, with two-step login required | The page loads Clerk from clerk.forwardcanon.com; the sign-up page says two-step login is required | High |
| Payments are Stripe (checkout and billing portal) | Page code only allows checkout.stripe.com and billing.stripe.com; the policy names Stripe | High |
| Each customer's Canon is saved as files in a private GitHub repository, made by a "GitHub App" | Error messages: "Workspace preparation needs its one-time GitHub App configuration", "must use main as its default branch"; the policy says "GitHub-managed private repositories" | High |
| Those repositories live in a GitHub organization called ForwardCanon-Workspaces | Public GitHub organization, made 8 Oct 2026, 0 public repositories | Medium (the name matches; the link isn't stated anywhere) |
| A live MCP server answers at forwardcanon.com/mcp, with OAuth login (the standard "log in with" handshake), scope "canon:pilot" | /mcp replies "invalid_token" without a login; public OAuth settings files are present | High |
| ChatGPT is the first (and so far only) AI tool it connects to | Code only allows returning to chatgpt.com connector addresses; no sign of Claude or Gemini | High |
| The AI suggests a change, a person approves it, then it is saved; clashing edits are caught | Messages: "Ask ChatGPT to prepare a fresh proposal", "Canon changed since this draft" | High |
| Team roles, permissions and invitations exist, and permission changes need a fresh two-step login | Messages: "shared_access_denied", "Sign in again with multifactor authentication before changing permissions" | High |
| The pages are hand-written HTML with inline code and styles, no big framework | No React, Next.js or similar in the page code | High |
| Email runs on Microsoft 365, bought through GoDaddy | Mail records point to outlook.com; the SPF (sender check) includes GoDaddy and Microsoft | High |
| No public code, npm package or MCP registry listing | GitHub, npm, PyPI and the official MCP registry searched for "forwardcanon"; nothing public | High |

**In plain words.** A Canon is a set of text files in a private GitHub folder, which keeps every past version. ChatGPT reads them through the MCP connection. To change something, ChatGPT writes a "proposal"; the customer approves it on the ForwardCanon site, and only then is it saved. A careful, safe design, and more work than it looks.

## 4. The product category, in plain words

- **AI memory or "context layer":** a store of facts about you or your business that an AI can look up, so you don't re-explain every chat.
- **MCP (Model Context Protocol):** an open standard plug that lets an AI tool (ChatGPT, Claude and others) talk to an outside service. You build one "MCP server" and any AI tool that speaks MCP can use it.
- **Knowledge graph:** facts stored as things and links between them ("Peak → owned by → Scott"), so the AI can follow connections and see when a fact changed.

**Who else does this (checked 9 Dec 2026)**

| Who | What overlaps | Source |
|---|---|---|
| Claude (Anthropic) | Memory is on by default for Free, Pro, Max and Ultra. Each Project gets its own memory. Experimental import and export. Custom MCP connectors on every plan (Free limited to one) | support.claude.com articles 11817273 and 11175166 |
| ChatGPT (OpenAI) | Saved memories and past-chat reference. Project-only memory in some workspaces. Custom MCP servers for Business, Enterprise and Edu only, on the web | help.openai.com articles 8590148 and 12584461 |
| Notion AI | Search across connected apps (Slack, Drive, GitHub). Agents. A Notion MCP server that Claude, ChatGPT and Gemini can connect to | notion.com/product/ai; developers.notion.com/docs/mcp |
| Glean | Company-wide AI search and agents for large firms. "Users only see what they're allowed to see". A remote MCP server for ChatGPT and Claude. No public price | glean.com; docs.glean.com MCP pages |
| Mem0 | Memory service for developers' AI apps. Free tier, custom pricing above it. MCP integration | mem0.ai/pricing |
| Zep | "Context layer" for AI agents, built on a time-aware knowledge graph. Free, $125/mo, $375/mo, Enterprise. Has an MCP server | getzep.com/pricing |
| Letta | Company from the MemGPT researchers. Agents whose memory keeps building. Sells Letta Code | letta.com |

**Where ForwardCanon is different:** it works across AI vendors, every fact links to its source, a human approves each change with full history, and it sells people-help (Canon Specialist, Business Engineer) on top. **The risk:** Claude and ChatGPT keep adding memory and team features for free or inside plans people already pay for. The developer tools (Mem0, Zep, Letta) are cheaper building blocks for anyone technical.

## 5. Could Matthew build something like it?

**He already has the core idea working for himself.** J.A.R.V.I.S. keeps memory files that Claude sessions read and write across his apps (Peak desk, Posts, Houston). It has a project rules file, an index of memory notes, and separate lanes per company. What it lacks: other people logging in, permissions per person, an MCP server another vendor's AI could use, an approve-before-save step, and source links on every fact.

### Minimal build plan (Matthew with Claude, part-time)

| Step | What | Time |
|---|---|---|
| 1 | MCP server over his existing memory files (read, search, propose a change), so Claude Desktop and ChatGPT can use them | 3 days to 2 weeks |
| 2 | Storage with history: a database or a git repository per customer, with a source link and "confirmed / guessed" on each fact | 1 to 2 weeks |
| 3 | Sign-in and OAuth so ChatGPT and Claude can connect safely for many users | 2 to 4 weeks |
| 4 | Permissions: personal, team and business scopes; who can read, propose or approve | 2 to 4 weeks |
| 5 | A simple web app: view the Canon, approve or reject changes, see history | 2 to 3 weeks |
| 6 | Billing, legal pages, onboarding, backups, a basic security review | 2 to 3 weeks |
| | **Small paid pilot (steps 1 to 6)** | **about 2 to 4 months** |
| | **Something a business would trust with its data** (outside security testing, uptime, support, more AI tools) | **6 to 12+ months** |

### What is hard

- **Permissions.** Every read and every write must check who is asking, for which scope. One mistake leaks a business's data to the wrong person. This is most of the risk.
- **Sync and clashing edits.** Two AI chats change the same fact at once. You need versions and a rule for who wins. Cord's "proposal" plus "Canon changed since this draft" check is the right answer.
- **Security.** An MCP server is a door into private data. Tokens must expire. Text inside a document can try to trick the AI into leaking data or acting on its own ("prompt injection"). OpenAI's own help page warns about this.
- **Data privacy.** Customers' business facts sit on our servers and pass through the AI vendors. That needs a clear policy, deletion and export, and probably a security questionnaire for every business customer.
- **Keeping AI connections working.** ChatGPT's and Claude's connector rules change often. Each vendor needs its own testing.

### Build our own or help Cord

- **Build our own.** For: we own it, it could fold into Traverse or J.A.R.V.I.S. for our clients, and we already run the idea. Against: 2 to 4 months for a pilot and 6 to 12+ to be trusted, on top of Peak, Traverse and Surge work; it competes with the owner's son; the AI vendors are in this market.
- **Help Cord.** For: he has months of careful work done (sign-in, Stripe, MCP, approvals, legal pages); Matthew adds what is missing (small-business selling, plain wording, a real test user); it strengthens the Peak relationship. Against: we don't own it; it depends on Cord's plans and pace; any Peak data needs Scott and Tyler's OK first.

**Suggestion:** offer to help. Be a pilot user with a real setup. Fix the launch basics on the site. Help with plain wording. Maybe sell to small businesses. Keep our own memory system for our own use. Make any business deal a separate, written conversation, not part of Peak work.

## 6. Questions for Cord

1. What works today, end to end? Can someone sign up, connect ChatGPT and save a fact?
2. Which AI tools are next after ChatGPT? Claude? Gemini?
3. Why GitHub for storage? Does the customer own the repository?
4. Who is the first paying customer type: one person, a team, or a business?
5. How does a business's existing data get in: by hand, uploads, or connectors to Drive or email?
6. Who can see a business's Canon? You, staff, the AI vendors?
7. What is the launch date, and what is blocking it?
8. Are you working alone, and are you raising money or self-funding?
9. Where would outside help matter most: selling, the site, testing, or building?
10. Would you want to see how I run memory across my own apps (J.A.R.V.I.S.)?

## Fact-check log

**Verified 9 Dec 2026, fetched directly:**

- forwardcanon.com and its pages: status codes, word counts, page code, headers (www 522; http no redirect; sitemap, /docs, /api, /app, /login, /pricing 404; /start loads Clerk; forms are previews; phone "+1 000-000-0000").
- /privacy and /terms v1.2 (8 Oct 2026); /mcp 401; /.well-known OAuth files; review.forwardcanon.com; DNS records; api.github.com org ForwardCanon-Workspaces (made 2026-10-08, 0 public repos); npm, PyPI and registry.modelcontextprotocol.io (nothing).
- Claude: support.claude.com/en/articles/11817273 and /11175166; claude.com/blog/memory. ChatGPT: help.openai.com/en/articles/8590148 and /12584461. Others: notion.com/product/ai; developers.notion.com/docs/mcp; glean.com; docs.glean.com MCP pages; mem0.ai/pricing; getzep.com/pricing; letta.com.

**Not confirmed or left out:** whether sign-up and the ChatGPT connection work (not tested, by rule); that ForwardCanon-Workspaces is theirs; Mem0's licence, Zep's Graphiti, Notion memory, Glean prices. No people-search; founder details only from forwardcanon.com/about.

**Cord's text section (added 9 Dec evening):** our reading of his message, not confirmed by him. The "about a third say pausing" and Starter figures come from the Peak numbers Cancellations card (CourtReserve cancellation export, pulled 9 Dec 2026). The pricing ideas are suggestions, not tested.

**Overlap table (added 9 Dec evening):** from our own files: failed-payment-reminders-DRAFT-2026-12-09.md, cancellation-log-plan-2026-12-09.md, phone-and-scanner-night-steps-2026-12-09.md, outbox-patch-replacement-plan-2026-11-23.md, the 9 Dec gift card email to Tyler, and the Peak numbers Cancellations card. Cord's suggestions in the first column are guesses until he names them.
