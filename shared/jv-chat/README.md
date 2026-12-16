# J.A.R.V.I.S. in the apps (built 2026-11-21, TASKS JV-APPS)

**App names (16 Dec 2026, white label):** Waypoint = the Peak desk, Base Camp = the homes, Dispatch = the Emails apps, Benchmark = Peak numbers, Logbook = Home Base, Marketing Calendar = Posts. The prompts in `traverse/ops/jarvis-*-prompt.md` carry the list; the app keys below (`peak`, `emails`, ...) are unchanged.

Matthew, 21 Nov 2026: "I need Jarvis built into the post application, I need it built into the peak application. That way everyone has
access to a version of Jarvis they can use to make changes that they need. Also go ahead and build Jarvis into the Houston version." Then,
for Peak: "I need cai brandon and nneka to be able to make changes to the peak application ... not spend time fixing working as the
middleman between everyone".

The Sixfold field app's J.A.R.V.I.S. chat (rounds.php help.log, help-watch.sh) made app-neutral, for apps that are not the field app.

| File | What | On the server |
|---|---|---|
| `jv-lib.php` | the chat's store: help.log rows, photos, voice notes, PDFs; who sees what; the watcher's side (next, reply, transcript, attach, final-since) | a copy beside each app's API: `public_html/peak-desk-28d38d/api/jv-lib.php`, `post-calendar-tools/jv-lib.php` |
| `jv.php` | the watcher's tool over SSH: `php jv.php <peak\|posts> next\|count\|reply\|transcript\|attach\|final-since`, and `posts act` (below) | `jv-tools/jv.php` (beside public_html) |
| `jv-chat.js` | the page's chat: the floating globe, window, photos, voice notes, Earlier, Clear, Refresh now | `jv-chat.js` beside each page (minified) |
| `fonts/` | Rajdhani, JetBrains Mono, Inter (woff2, OFL) for the chat's look | `public_html/jv-help-5e1c2a/fonts/`, once for every app (`fonts/upload.sh <label>`) |

Each app keeps its own chat in its own data folder: `peak-desk-data/jarvis/`, `post-calendar-data/jarvis/` (help.log, help-files/<ticket>/).
Your own conversations; the app's admin (Matthew) sees everyone's. The watchers (`traverse/ops/help-watch.sh` on the laptop,
`help-watch-cloud.sh` on the cloud machine) find waiting chats through `api/help-pending.php?a=peak|posts|emails|hire` and handle them in `one_app`.
Replies go through `traverse/ops/jv-reply.sh <peak|posts|emails|hire|c-slug> <ticket> <status>`; status `matthew` also alerts Matthew in his own
J.A.R.V.I.S. desk (`jarvis-status.sh alert`).

## The three, and what each J.A.R.V.I.S. may do

- **Peak Sponsor Desk** (Cai, Brandon, Nneka, Lance, Bria, Chris Hale; Matthew): a working session (Sonnet) with `traverse/ops/jarvis-peak-prompt.md`. Desk
  data as that person through `php desk.php as "<name>" <action>` (the button's own code; rows marked `via: J.A.R.V.I.S.`), bug fixes and
  normal changes (a field, a filter, a column, a template, wording, a small feature): tested with desk-test.mjs, deployed with
  `matthew/peak-pickleball-sponsorship/tools/deploy-desk.sh`, committed. To Matthew: sending email or texts, the blasts and Outbox, booking
  rules, deleting, prices and packages, accounts, drastic changes, other companies. `desk.php as` refuses those itself (REFUSED, exit 3).
- **Post calendar** (Jen and the client approvers; editors): a restricted session (Sonnet, no settings, no MCP) with
  `traverse/ops/jarvis-posts-prompt.md` whose only tool is `./jv-posts.sh` → `jv.php posts act <ticket> list|show|edit|date|undate|photo`,
  run as the person who wrote (their account's role and clients, re-read each time; only while that chat is being worked on): a draft's
  words, date and photo. It can never approve, publish, remove, or touch holds, roll forward, pins or connections; an edit to an approved
  post drops it to draft for the person's own tap. Pinned posts, rolling and held clients keep their dates.
- **Houston Lawn (test) install** (`c-houston-lawn-test`, Matthew only): from read-only to a working session with
  `traverse/ops/jarvis-houston-prompt.md`: that install's data, backup before each write, no code changes (shared by every edition); money,
  prices, accounts, payment connections, sending and deleting go to Matthew. Its chat is still the field app's (help-*.php --install=).

Matthew's own conversations (every message in them his) get his treatment in all three: Opus, `jarvis-matthew-prompt.md`, no app limits
(his standing rules still hold: approving a post stays his tap). Everyone else: Sonnet, 40 sessions a day per app (`JARVIS_APP_DAY_CAP`).

## Every app (9 Dec 2026, Matthew: "Every application should have access to jarvis")

Each message now carries a **mode** the app sets from the sign-in (never from the page):
- `ask`: J.A.R.V.I.S. answers and looks; any change becomes a request to Matthew (status `matthew`, his alert).
- `act`: the person's own buttons, through `jv.php <app> tool <ticket> <action> < body` (only while that chat is being worked on).
- none: the older working sessions (Peak desk accounts, the post calendar's `posts act`).

`jv.php <app> look <ticket> [what]` reads only what that person may see; `tool` is refused for ask mode. Both live in `jv-look.php`
(deployed beside jv.php). The cloud watcher runs ask/act tickets in `tool_session` (Sonnet; its only tool is `./jv-app.sh look|tool`;
prompt = the app's prompt + `traverse/ops/jarvis-app-tool-prompt.md`). The laptop watcher passes them to Matthew. The prompts are read from ~/workspace when it has them, else from the copies in ~/jarvis/ops (copy them there on each change while the one-history sync is stopped).

| App | Who has the chat | Level |
|---|---|---|
| Peak desk | desk accounts | working session (as before) |
| Peak desk, home, QR maker, Peak numbers | apps role (Tyler, Cammie) | act: QR codes only (`qrlist/qrone/qrnew/qredit/qrpause/qrresume/qrback/qrfrom/qrstyle`; never remove) |
| Peak desk, home | research, outreach (Claire, Bria) | ask |
| Posts (all four) | accounts and drafters | act (`posts act`, as before) |
| Posts (all four) | viewers, Peak home handoffs | ask (`look` = their own posts) |
| Emails (all four, `emails`, `emails-jarvis-data/`, one log tagged per company) | viewers | ask |
| Emails | editors | act, but no tool yet: changes go to Matthew |
| Hiring desk (`hire`, `hiring-data/jarvis/`) | everyone but the owner | ask (`look` = counts for their own locations) |
| Traverse home, Documents | Matthew only | a button to his own J.A.R.V.I.S. app |

Never through J.A.R.V.I.S. for anyone but Matthew: sending email, starting/pausing/restarting lists, approving or publishing posts,
contracts, agreements, payments, proposal money, settings, codes, other people's access. Peak Posts stays demo-only.

## Tests
- Peak: `node matthew/peak-pickleball-sponsorship/tests/desk-test.mjs --page dist/index.html` (the J.A.R.V.I.S. section: chat, who sees
  what, `as` and its refusals, jv.php, the screen).
- Post calendar: `node traverse/post-calendar/test/pc-test.mjs` (chat, scope, `posts act` and its refusals) and `pc-ui-test.mjs` (the button
  and window at phone size).
- Watchers: `bash traverse/ops/help-watch-cloud.sh --guard-test` (on the VM) and `bash traverse/ops/jarvis-cloud.sh test` (section 11b).
- Emails: `node assistant/outbox/tests/company-apps-test.mjs`. Hiring desk: `node matthew/hiring-system/tests/hiring-test.mjs`.

## The look (14 Dec 2026)
Matthew: "Go with the same as mine look plus the floating globe launcher" (mockup A with C's launcher, `design/mockups-2026-12-14-jarvis-chat/`).
The open chat is his own J.A.R.V.I.S. screen as a panel, always dark whatever the app: his palette, the Rajdhani wordmark, JetBrains Mono
labels, Inter text, corner brackets, grid and scanlines, his globe as a small SVG in the header, and the globe "standing by" in the empty
space above a short conversation. While a message is `new` or `working` the panel thinks: the globe speeds up, a scan line runs down, and
the thinking row types "Waiting"/"Working" with a cursor and a bar. Closed, it is the floating globe with a ripple ring, a green dot when a
reply is waiting, and a speech tag (hello once a visit, "a reply is waiting" when there is one, and on hover; it fades, never stays over the
page). The status line is the app's own name (`app:` in each mount: Peak Sponsor Desk, Peak, Peak numbers, Peak QR codes, Review replies,
Post calendar, Hiring desk; Emails uses its page title "Emails · <company>"). Reduced motion holds everything still. Nothing on the server
changed. The host caches .js for a year, so the Peak pages and the Hiring desk load `jv-chat.js?v=<date>`: bump it when the file changes.

## Quick buttons and the sign-in brief (14 Dec 2026, build jv-chips-brief)
Matthew: staff go to J.A.R.V.I.S. first instead of him. Two mount options in `jv-chat.js`:
- `chips`: quick buttons, an array or a function of `{role, mode, brief}`. `'text'` (or `{label, send}`) sends it exactly as if typed;
  `{label, fill}` puts `fill` in the box to finish (shown with a pencil and "…"). In an empty conversation they sit under the greeting;
  once a conversation is on, in a scrolling row above the input. 44 px targets. Each app offers only what that sign-in's J.A.R.V.I.S. can do:
  Peak desk accounts: Who should I call next? / What's due today? / Log a call… / Draft a follow-up…; Peak research and outreach (their
  J.A.R.V.I.S. does not discuss the desk): Something's not working…; the home, QR maker, Peak numbers and Review replies pages by role and
  tiles; Posts by mode (act approver: What's waiting on me? / Draft a post… / Move a post…; act drafter or editor: Which posts need changes?
  / Draft a post… / Change a post's words…; ask: What's coming up this week? / What's waiting for approval?); Emails: What's waiting for
  approval? / What blanks still need filling? / How do the automations work? (`jv.php emails look` now gives each automation's `blanks`);
  Hiring: Where do things stand? / How does the Call Hub work? / How do I book an interview? (the owner: his own set).
- `brief`: an action name (`jvbrief`) or a function. Each app's `jvbrief` is a read-only GET under the app's own sign-in and who-sees-what,
  no AI call: `{ok, lines: [1-3 plain lines], tag, role, mode}`. Shown under the greeting in an empty conversation ("For you today") and as
  the launcher's hello once a visit ("Hi Claire, 2 follow-ups due today"). No lines: the normal greeting.
  - Peak (`api/desk-brief.php`): follow-ups due today and overdue on their own companies, tours today on their own (never in Matthew's),
    companies someone on the desk gave them in the last 3 days (the owner rows at the end of the world's log), Inbox emails to answer (their
    Home tile's count), contracts waiting on their signature, reviews waiting (the review team: 1-3 stars only). Outreach: its follow-ups only.
  - Posts (`api/cal.php`): dated drafts waiting for an approver's approval (newsletters only on Matthew's own sign-in), open change requests.
  - Emails (`auto/api.php`): automations waiting for THEIR approval (where they can approve), blanks left (where they can edit or approve).
  - Hiring (`api/hire.php`): today's interviews at their locations, new applicants to process and people on the Call Hub list (callers and
    admins); counts only, never a name.

## Memory (15 Dec 2026)
Matthew: "can you make it so that jarvis retains the conversations with people so it remembers what people says so that they can reference
stuff from previous conversations". Before each session the cloud watcher (`help-watch-cloud.sh`, `history_of`) asks the server for the
writer's own earlier conversations and adds them to the prompt as "Your earlier conversations with <name>":
`php jv-tools/jv.php <peak|posts|emails|hire> history <ticket>` and, for the Sixfold app and the client installs,
`php sixfold-tools/help-history.php <ticket> [--install=c-<slug>]` (`traverse/ops/help-history.php`). Both use `jv-history.php`
(deployed to `jv-tools/` beside `jv.php`), which holds the rules and the limits:
- **Whose:** only conversations in which every message a person wrote is theirs (name; the Hiring desk's account id too; Matthew = the
  app's owner role, as `only_matthew`). Never another person's, Matthew's included; a conversation with two writers gets none.
- **Which:** this app and, in Posts and Emails (four companies, one log), this company only. Not the brand guide build. Newest first.
- **Limits:** `JVH_CONVS` 15 conversations, `JVH_DAYS` 90 days, `JVH_CHARS` ~12,000 characters; a message of theirs up to 1,200, a reply
  up to 700; over the limit, replies are cut to 160 first, then the oldest conversations go.
- **Left out:** codes, keys, tokens and link query strings (`jvhScrub`); photos, voice notes and PDFs are listed, never their contents or
  transcripts. Clear keeps a conversation under Earlier, so it is not a delete and the conversation stays in memory; no chat deletes one.
- View-as never writes a chat message (every app refuses the chat under X-View-As), so the writer in the log is always the real person.
- Not used: Matthew's own J.A.R.V.I.S. desk (his working session has his memory) and the brand guide build. `JARVIS_HISTORY=0` turns it off.
- The chat's empty state says "J.A.R.V.I.S. remembers your earlier chats in this app." (`memory: false` in a mount hides it).
- Tests: `bash shared/jv-chat/tests/jv-history-test.sh`, `traverse/post-calendar/test/ads-test.mjs` ("memory": Posts, view-as, the Peak
  home handoff) and `traverse/ops/tests/cloud-test.sh` section 11e.
