<?php
/* Peak Sponsor Desk (2026-10-21, Matthew: "my job is to build this out"; "its own interface ... just making it into what we need soley to do
 * this job"). Brandon's team works the sponsor leads and the expo leads: who to reach, every call, voicemail, email and text, tours at
 * Peak, proposals and quotes, signed sponsors, a report.
 *
 * 2026-11-17 rebuild (Matthew: "treat it like a pipeline similiar to sixfold ... there no a spot to select emailed ... whatever we do with
 * the peak sponsor deck needs to happen in the expo section as well"): both lists are pipelines with the same tools.
 *   Sponsors: To contact, Called, Left voicemail, Emailed, Texted, Meeting / tour booked, Proposal sent, Signed; Not now (a day to come
 *             back), Lost (a reason).
 *   Expo:     To contact, Contacted, Tour booked, Quote sent, Booked; Not now, Lost.
 * Every touch is logged (how, who, when, how it went, a note, a follow-up) and moves a company along while it is still being reached. Each
 * company has an owner (one of the sellers) or is Open. The records live in desk.sqlite; the append-only logs stay the permanent record
 * (desk-store.php explains). The expo leads stay a world of their own: their own log, their own counts, never in the sponsor views.
 *
 * Sign-in: a 6-digit code per person, kept hashed. admin = Matthew; seller = Brandon, Nneka, Lance, Cai: the same screens and powers; expo =
 * the Expo leads only, enforced here; Claude Check reads and saves nothing. Who can sign in is changed on the server only:
 *   php desk.php addaccount "Name" admin|seller|expo|research|outreach|apps   (prints the code once)
 *   php desk.php setrole "Name" research|outreach|seller|expo|admin|apps   (the same code; their sign-ins take the new role at once)
 * apps (2026-12-05, Tyler and Cammie; Matthew: "go with B and create their accounts"): the Peak app's home screen and the apps in their list
 * (setapps), no sponsor desk: every desk action answers 403 (handleIn, for the page and php desk.php as), the desk page sends it home.
 *   php desk.php setapps "Name" qr,numbers,emails,posts|none   (2026-12-05: the apps beside the desk on the home screen; desk-qr.php; numbers = Peak numbers)
 *     9 Dec 2026: with a level, emails:view|full and posts:view|full|draft (plain = view): what the home screen's handoff gives in those apps
 *   php desk.php setdesk "Name" leads=all|mine props=all|credited|own   (9 Dec 2026: Leads' Everyone switch; every proposal read only, or
 *                                                       the ones credited to them; desk-qr.php deskSee)
 *   php desk.php removeaccount "Name" [--go]           (9 Dec 2026: someone who left; code and sign-ins end, their cards and history stay)
 *   php desk.php numbersimport < numbers.json [--dry-run]   (2026-12-05: Peak numbers from the cloud machine, desk-numbers.php; counts only)
 *   php desk.php homeapp emails|posts on|off           (2026-12-05: the Member emails & texts and Posts tiles; on since 5 Dec night, view only
 *                                                       for everyone but admins, through a one-use handoff: desk-qr.php homeGo)
 * research (2026-11-21, Claire; Matthew: "start her on ... the peak lead research"): looks companies up and writes down what she finds,
 * and nothing else (RESEARCH_OK below, enforced here for the page and for php desk.php as).
 * outreach (2026-11-24, Claire, then Bria; Matthew: "she contacts on my behalf"): research and a little more, all of it Matthew's
 * (OUTREACH_OK; desk-outreach.php explains).
 *   php desk.php newcode "Name"                          (a lost code: a new one, same role)
 * Look-ups (2026-10-24): php desk.php rescan [15] (hourly, from the morning-email cron) | scan <lead id> [--hunter]
 *   and after adding (2026-11-24, lookup.php): php desk.php lookups [n] | lookups --backfill [--dry-run]   (the 5-minute run starts it)
 * The records: php desk.php rebuild | check
 * The Peak email sender (2026-11-17): php desk.php servicekey "Peak email" (prints its key once) | emailed sponsor|expo <id> <to> [subject]
 *   | replied sponsor|expo <id> <from> [note] | bounced sponsor|expo <id> <to> [note]   (HTTP: actions emailed / emailreply / emailbounce
 *   with the X-Desk-Key header)
 *
 * 2026-11-18 (Matthew: "Lets add some stuff to the peak desk that we use in sixfold that works well for us in terms of reaching out to
 * clients"): message templates (admins edit them), the call-tries rule (4 tries; 3 since 7 Dec 2026; then a last message and Not now for 60 days), Priority 5 on
 * Today, duplicate warnings when a company or contact is added, Don't contact per person, a private calendar feed per person, and an
 * end-of-day email to the desk team (OFF until an admin turns it on in More, Settings):
 *   php desk.php eod [--dry-run] [--force]   (the hourly rescan also runs it: it sends once, 6 pm Colorado time, Monday to Friday)
 *
 * 2026-11-18 (Matthew: "we need a way to edit contacts that we add ... cai added a contact and she spelt the email wrong ... we all do"):
 * Edit and Remove on every person on a card, both lists, for everyone with a desk login (actions contactedit / contactdel; rows
 * contactedit / contactdel and xcontactedit / xcontactdel). A person is found by their person key (plus n when two share one). An edit keeps
 * their Don't contact mark (carried to the new key) and the company's email marks; desk-store.php explains. From the server:
 *   php desk.php contactdel sponsor|expo <id> <person key> [--dnc-off] [--dry-run] [--by "Name"]
 *
 * 2026-11-19 (Matthew: "when for example, cai books a tour ... send an email automatically to that persons email ... so they have an email
 * notification that they can connect to their calendar"): tour confirmation emails with a calendar invite, sent through the Peak email
 * sender, OFF until an admin turns them on in More, Settings. tour-mail.php explains (actions tourpreview, tourmail, tourmailset, tourmailtest).
 *
 * 2026-11-19 (Matthew for Cai: "a box in the peak desk app ... she can fill it out with whatever she wants to say click send and it will send
 * it to the prospect" and "they can click a link and book a time slot based on the availability"): Write an email on every card
 * (desk-email.php: actions dmpreview, dmsend, dmretry, dmset; myset for a person's signature and reply address) and booking links on one
 * shared schedule (book-lib.php, the public page book.php: actions booklink, bookgeneric, bookset). Both OFF until an admin turns them on.
 *
 * 2026-11-19 evening (Matthew set up the shared mailbox Peak Partnerships): every Peak email goes out as Peak Partnerships
 * <partnerships@peakpickleball.us> (set in Outbox; shown read only in More, Settings), and the Peak email sender reads replies, bounces,
 * auto-replies and STOP from its Inbox onto the card: the reply's own words, its attachments by name, for everyone with a desk sign-in, with
 * a Reply button that answers in the same thread (desk-email.php). The page never gets a message's id or mailbox, only the touch's key.
 *
 * 2026-11-20 (Matthew: "I think the inbox tab is better but i dont think we currently have any notification that an email reply has
 * happened"): the Inbox tab (every email in Peak Partnerships' Inbox, read every 5 minutes: Reply, Attach to a company, Claim, Done) and
 * alerts (Web Push to the desk app per device, an optional email heads-up), desk-inbox.php explains (actions inbox, inboxone, inboxfile,
 * inboxclaim, inboxdone, inboxattach, inboxreply, inboxback, inboxhide, inboxanswered, pushkey, pushsub, pushunsub, alertset, alerttest).
 *   php desk.php alerts      deliver the alerts that are due (the 5-minute and the hourly runs do this)
 *   php desk.php staffmail   try the staff emails waiting in staff-mail-queue.json again (desk-staffmail.php; the 5-minute run starts it)
 *   php desk.php inboxcount  how many emails are To answer, Waiting on them, Done, Other and removed (counts only; and My leads' apart)
 *
 * 2026-11-24 (Matthew: "build the my leads section and just make sure responses that are from my emails come there"): My leads, for
 * Matthew's own login only (actions myleads, mytoin = Send to the Inbox, myback = Bring back, myoutcome = his Outcome line). Every Inbox
 * action answers 404 to anyone else for one of his emails, and no card shows them its words; desk-inbox.php explains. */
declare(strict_types=1);
define('DESK', 1);
/* what php desk.php as may run (12 Dec 2026, access review; see the 'as' command): reads, a card's own work (cards, contacts, touches, stages,
   owners, follow-ups, notes, tours, to-dos, templates, Remove and Bring back, and the old names of those), the Inbox's own sorting (never a
   send, a download or a setting), Local advertisers, website ticks, Hiring (never Remove or an email), the QR maker's buttons (never Remove
   or the image), the outreach preview, and the contract and proposal previews */
const DESK_AS_OK = ['data', 'inbox', 'inboxone', 'myleads', 'tourpreview', 'dmpreview', 'eodpreview', 'numbers', 'thlist', 'ctprep', 'ctpdfprev', 'dealcopy',
    'add', 'back', 'cform', 'contact', 'contactdel', 'contactedit', 'del', 'dnc', 'golfmove', 'next', 'note', 'notedel', 'owner', 'rename', 'scan', 'site', 'stage', 'templates',
    'todo', 'tododel', 'tododone', 'touch', 'touchdel', 'tour', 'tourdel', 'tourmove', 'tourout', 'otplset', 'folds', 'adseen',
    'status', 'lead', 'leaddel', 'leadback', 'xstage', 'xnote', 'xnotedel', 'xnext', 'xcontact', 'xlead', 'xdel', 'xback',
    'inboxclaim', 'inboxdone', 'inboxattach', 'inboxback', 'inboxhide', 'inboxanswered', 'inboxunfile',
    'sglist', 'sgmine', 'sglookup', 'sgkeep', 'sgreject', 'sgundo', 'sgedit', 'weblist', 'webtoggle', 'opreview', 'owarm',
    'hireadd', 'hireedit', 'hirest', 'ivbook', 'ivquick', 'ivmove', 'ivoff', 'ivout', 'ivpreview',
    'qrlist', 'qrone', 'qrnew', 'qredit', 'qrpause', 'qrresume', 'qrback', 'qrfrom', 'qrstyle', 'qrcard', 'qrcardnew', 'qrcardedit'];   /* 16 Dec: business cards, the maker's buttons */
const BUILD = '2026-12-12.2';   /* 12 Dec .2 (access review): Matthew's words recorded on J.A.R.V.I.S. sends (via, go), shown in Activity; the 'as' path an allow-list */   /* 12 Dec .1 (Matthew: "all the email people that claire writes down as having a bad email move them over to my traverse prospects section and out of the peak desk. So make a new section for website leads"): the Websites box is off the Peak desk's page; Claire's "Website needs work" tick (Keep, Reject, a card's switch, her fixes and Undo) hands the company to the Traverse Prospect Desk's Website leads through one append-only file beside both desks' data (desk-websites.php webHand); nothing is emailed. Before: 2026-12-11.6 */ /* 11 Dec .6 (Matthew: "make sure its an ach payment that will automatically withdrawl starting on the 4th month date at the fixed rate $1000"; month 1 counts from the Operational Start Date): an agreement of its own may carry a monthly series (php desk.php dealmonthly; desk-ach.php): the Operational Start Date on the deal (Matthew, Tyler or Brandon: desk dealopstart, Contracts ccstart) makes nine $1,000 ACH payments on the 7th from month 4; the authorization covers the series; an earlier fee-only authorization gets a series form on the same link. Before: 2026-12-11.5 */ /* 11 Dec .5 (Matthew: Zenith and Sky Vending, "by pass the depost, by pass the welcome email and immediately send them the contract ... tyler ... will counter sign then we will send an ach for the 2400"): one proposal may carry an agreement of its own (php desk.php dealcustom; desk-contracts.php item 8): Send to sign, the signing page, the PDF, the countersign and the signed copy use its words and title, no Terms tick, no logo, no welcome or receipt, its own countersigner, and the autopay link for its one payment. Before: 2026-12-11.4 */ /* 11 Dec .4 (Matthew: "Make sure each tab in the homepage has a button to bring them back to the home page and make sure its in the same spot across the board"): the shared Home button, top left, on every page a home tile opens. Before: 2026-12-11.3 */ /* 11 Dec .3 (Matthew: "Give brandon Contracts at a glance. Give bria contracts at a glance. Give scott contracts at a glance. Maybe we should make a tour spots just like we have for every other bubble ... I think contract and contracts at a glance should be combined. Dont give bria access to the pdfs though"; "I dont need the inbox tab on the peak homepage, same with expo leads"): one Contracts tile and page (Peak contracts at a glance with To sign on top) for Matthew, Tyler, Brandon, Scott and Bria; the signed PDFs for Matthew, Tyler, Brandon and Scott only; a read-only Tours tile and page for Matthew, Scott, Bria and Brandon; no Inbox or Expo leads tile on Matthew's home. Before: 2026-12-11.2 */ /* 11 Dec .2: research notes fold at the bottom of Activity */ /* 11 Dec .1 (Matthew: Claire's duplicate rejects show companies "advertising multiples times a day or multiples times a week ... can you move their rating up. or leave some sort or notation"): Repeat advertisers (desk-suggest.php): a card's ad sightings counted (times, days, where), one note by J.A.R.V.I.S. kept up to date, a Repeat advertiser ×N badge on the card, To contact and the Leads board, and hot-rank.json re-sorted with repeat advertisers first; a finder sighting of a company on the desk, Keep, a sighting added by hand, or Claire's Reject as a duplicate (its sightings onto the card it doubles) update it; php desk.php repeatads [--go] the one-off. Before: 2026-12-10.10 */ /* 10 Dec .10 (Matthew: "Make the design studio have the same ability to create content as the post calendar. Essentially it needs to do what the post calendar does but just for images that cammie can use to things like flyers print etc"; and "Its not just christmas cards but any type of command I ask jarvis to do in the design studio it should be able to create content like the post calendar does."): J.A.R.V.I.S. (Claude Sonnet 5.5) designs anything freely as cleaned HTML and CSS (design-lib.php), drawn by Chrome on the cloud computer through a render queue (tools/design-render.mjs): social PNGs, print PDFs with 0.125 in bleed and 300 dpi PNGs; every version kept; real photos only; the no-photo hint never covers the words; costs under a cent say "under $0.01". desk-design.php explains */
// 2026-12-10.9:   /* 10 Dec .9 (Matthew: "yes add the daily cap and newest first."; and "Open the 1-3 stars for cammie and tyler on the peak homepage."): Review replies posts at most 75 replies a Colorado day (all of them; the batch shows "N left today", ticks at most that, stops cleanly at the limit; one at a time at the limit a 4-5 star reply waits for tomorrow, a 1-3 star one still goes with a warning; the limit is Matthew's in More, Settings), newest review first, and the team switch On means Tyler and Cammie only (Scott Wilson out), 1-3 star reviews only, enforced in desk-reviews.php and the server tool, with their home tile counting the 1-3 star ones. Before: 2026-12-10.8 */   /* 10 Dec .8 (Matthew: "under tours calendar where theres book a tour, make it also book and interview. and send confirmation to whoever i book too."; and "cai also i think got her hiring access removed after all the updates we did so I think she might need that back."): on the Tours calendar, + Book a tour is + Book a tour or interview for the Hiring people (hrMay), with Tour / Interview at the top of the form. Tour is as before, with its confirmation email. Interview takes the person (name, email, phone optional, role) and the interview (day, time, length, where, who interviews), makes their Hiring candidate or reuses the one with that email, and books it as Hiring does (ivquick in desk-hiring.php, the ivbook code), with the interview confirmation to them. Both say on screen whether the confirmation went, or why not (no email, off in Settings, a failure with its Retry); the switches are never overridden. The Hiring home tile for everyone Hiring lets in (Matthew, Brandon Long, Cai Silva, Bria, Lance), theirs opening Hiring under Your profile. Before: 2026-12-10.7 */   /* 10 Dec .7 (Matthew: "take the image builder we just built out of demo for me so i can test it out"): the Design studio is real for Matthew: a saved library (designs, folders, rename, move, delete with a 30-day bin) on the server, photo uploads drawn again (no EXIF/GPS), Peak's Drive photos read only (a copy the cloud computer makes), J.A.R.V.I.S. edits the design (Haiku 5.5; never makes or changes a picture), Send to Posts makes a draft in Peak Posts (drafter sign-in, unscheduled; Posts held). Cammie's switch (design-team.json) off. Before: 2026-12-10.6 */   /* 10 Dec .6 (Matthew, from Cammie's ask for a graphic-design builder: "Build me a demo first and let me look at it visually and then we can decide on a full push"): the Design studio DEMO (desk-design.php, design/), Matthew only */
// 2026-12-10.5:   /* 10 Dec .5 (Matthew: "just fix all the problems that need fixing. You have my permission to fix everything"; and "all the build that are complete with cammie and tyler keep hidden until I can review it myself"): every email to Peak's own people (the countersign request, the Adopt your signature request, the email alert heads-ups, the end-of-day email) goes from Peak Partnerships through Microsoft Graph inside Peak's tenant (desk-staffmail.php smSend; it was the Traverse website's Gmail and Tyler's countersign email landed in Junk), tried again three times at once, then queued and retried by the 5-minute run for 24 hours (php desk.php staffmail), Matthew told through J.A.R.V.I.S.; never the Traverse mailbox instead (the booking heads-up to Matthew's own Gmail stays there). Contracts in the Peak app hidden behind Matthew's switch (contracts-team.json, More, Settings; missing = Off): Off, only Matthew has the tile, the to-sign line and the page, and the countersign email leaves out the app line. Before: 2026-12-10.4 */   /* 10 Dec .4 (Matthew: "Add to the peak homedesk for tyler a way to view the contracts and whats pending and allow him to sign from the contract section"): Contracts in the Peak app (desk-cosign.php, contracts/): a home tile with how many wait on your signature, To sign (Open & sign: the countersign page for the countersigner's own session only), Signed (View PDF) and Out for signature; Tyler, Matthew, Brandon and Scott (read only); the countersign email adds "Or sign in the Peak app: Contracts." Before: 2026-12-10.3 */   /* 10 Dec .3 10 Dec .3 (Matthew: "yes draft the new terms version. Add them to the 4 that havent signed yet, add the amendment date to the contract but dont email them anything new. We will have tyler sign natalies as is"): the Sponsorship Terms dated 10 December 2026 (Tyler's revisions) are the ones new agreements go with (CT_TERMS, the long 2026-12-10 address; /t/k5zget stays on 3 Dec); the four open links (Minuteman Press, Castle Rock Hormone Health, Traveling Toms, Active Nutrition) moved to them, marked amended 12/10/2026, and onto agreement v6 (Signs: "the actual cost", no "with no markup"); no emails. Natalie Ball's signed link stays on 9 Dec. Before: 2026-12-10.2 */ /* 10 Dec .2 (Matthew: "build it out for cammie tyler and scott ... keep it hidden then I will let you know when to unlock it"): Review replies for Peak's team, HIDDEN: one switch in More › Settings (Matthew's own login only; never php desk.php as, never X-View-As, never Claude Check), peak-reviews-data/reviews-team.json, missing = Off. Off: Tyler, Cammie and Scott Wilson get nothing, as before. On: those three (exact names, nobody else) get the tile and the whole page (edit, Redraft, Skip, Approve & post, the 5-star batch); tickets in their own name, gbp-reviews.php accepts them only while the switch is on; the post log shows "Posted by <name>". The nightly alert stays Matthew's. And (Matthew: "yes add the alert when a sponsor signs"): when a sponsor signs online and it waits on Peak's countersigner, one alert (ct-tosign:<cid>, once) to the seller and Matthew: "Signed by <name>: <company>, <$total>. Waiting on <countersigner> to countersign"; not when Peak's adopted signature makes it final at once (Signed online covers that, unchanged). Before: 2026-12-10.1 */ /* 10 Dec .1 (Matthew: "yes build it", see when Tyler opens the countersign link): the countersign page records each open in csViews (device code, bot flag; never in the sponsor's views), the proposal shows "Countersign link sent to Tyler <time>" and "Opened by Tyler <time>" or "Not opened yet", and the first real open alerts Matthew once (cs-open). Before: 2026-12-09.10 */ /* 10 Dec .10 (Matthew: "yes build the 5 star button"; and "with the reviews add some excitement in the text where its needed"): Review replies get a 5-star batch view: every waiting 5-star review in one list with its draft in a box and a tick box (ticked to start), Untick all / Tick all, one "Post N ticked replies" with one confirm; a batch ticket (rvbatch: his own login, the SHA-256 of each exact text, 10 minutes, each review once) then rvbatchpost one by one, paced about a second apart, Google asked again first (replied or not 5 stars any more: skipped), stops at Google's first refusal with the rest left waiting, each logged in posts.jsonl. 1-4 stars stay one at a time. Drafts for 4-5 stars are warmer and more upbeat (1-3 stay calm). Before: 2026-12-09.9 */ /* 9 Dec .9 (Matthew: Peak's Google review replies; he approves every reply, nothing posts by itself): Review replies (reviews/, desk-reviews.php; Matthew's own login, Claude Check looks): each waiting review with J.A.R.V.I.S.'s draft, an editable box, Approve & post (the only way a reply reaches Google, through a one-use ticket to assistant-private/gbp-reviews.php), Skip, Redraft; 1-3 stars at the top; every post logged. Before: 2026-12-09.8 */ /* 9 Dec .8 (Matthew for Claire: fix mistakes after Keep or Reject): Undo on the toast for 10 seconds after every Keep or Reject, and My recent decisions under Suggested (her own of the last 7 days; an admin sees everyone's, with who; Claude Check looks): bring a rejected one back (to Suggested, or straight to Keep), Undo Keep (the card comes off the desk the Remove way, only when nobody worked it and Keep made it), fix the note and the reject reason, tick or untick Website needs work (in or out of Websites); suggest.log undo, reopen, edit (desk-suggest.php sgmine, sgundo, sgedit). Change terms is Matthew's own login only (Matthew: "only you and i need to be able to change terms"). Websites: no tick on a removed card. Before: 2026-12-09.7 */ /* 9 Dec .7 (Matthew: "Let's make it so that we can change prices and duration within the app"): Change terms on a proposal (admins; J.A.R.V.I.S. on his words): the price, the months, the start, how what was paid applies (in order, or carried into the next payment), a required Why / who asked kept on the version and in its history; the open agreement link keeps its address and shows the new version (the old text, its views and when replaced kept; "Updated <date>: ..." on the page; a signature records its version); a signed one is signed again; Email them the updated agreement (off). Finder doubles: a sighting of a company with a live card goes onto the card, never into Suggested. Inbox auto-filing: a reply about a step the card already passed, and calendar answers, file onto the card (Filed for you). Before: 2026-12-09.6 */ /* 9 Dec .6 (Matthew: Claire's "Website needs work" box): a tick box on Suggested's Keep and Reject forms and a toggle on a company card keep the company in Websites, a list for Matthew's own website-fixing outreach, seen only by Matthew and Claire (desk-websites.php); Reject + ticked still rejects and stays out of Hot leads; no emails send from it. Before: 2026-12-09.5 */ /* 9 Dec .5 (Matthew: the desk had no way to rename a company card; "Platt Floral" is Platte Floral): Rename this company / organisation on a card, both lists, admins and the card's owner (rename row; the old name kept in the card's Activity as Company renamed), and php desk.php rename sponsor|expo <id> "<new name>". Before: 2026-12-09.4 */ /* 9 Dec .4 (Matthew: everyone signs in once on the Peak home screen; "nobody but me" sees Surge, Sixfold or Traverse in Emails and Posts; per person "view" or "full"): access per person as settings: setapps with levels (emails:view|full, posts:view|full|draft) carried in the signed home handoff and mapped to Peak-only roles by Outbox and Posts; setdesk leads=all (Scott, Brandon: Leads' Everyone) and props=all|credited (Bria, Lance: every proposal read only; Cai: the ones credited to her); the expo account's proposals are expo and golf quotes only, no sponsor ones; Hiring: Scott off, Bria and Lance on; removeaccount (Chris Hale); Claude Check gets the handoff, view only. Before: 2026-12-09.3 */ /* 9 Dec .3 (Nneka via Matthew: "all outdoor golf courses in the area" on the expo side, "a different tab then the expo leads for her"): Golf courses, expo cards with list golf on a tab of their own (counts, the course's facts and source, Move to Expo leads: golfmove), loaded by php desk.php golfload (tools/finders/golf-courses.cjs, tools/load-golf.sh), never on the sponsor side or the expo blast. Before: 2026-12-09.2 */ /* 9 Dec .2 (Matthew: "It needs to be fixed where it displays what step we are waiting on"): a proposal's label names the step it waits on (Deposit link to send, Waiting on deposit, Welcome letter to send, Agreement to send, Waiting on their signature, Waiting on Peak to countersign, Invoice the rest, Waiting on autopay setup, Active), no Ready for payment and no Paid before signing. Before: 2026-12-09.1 */ /* 9 Dec (Matthew): Tours splits Toured: say how it went from No date yet (both lists); last active and first sign-in per person, Matthew only (More, Settings; people-active.json). Before: 2026-12-08.3 */ /* 8 Dec .3 (Matthew): the welcome and agreement go by themselves once the deposit is in (a switch on each proposal, on by default for new ones; desk-auto.php, php desk.php autoclose from the 5-minute run every 15 minutes, 7 am to 7 pm), J.A.R.V.I.S. tells Matthew of each deposit and online signature, who makes proposals is a per-person switch (Lance and Chris Hale off, Nneka on) and a proposal someone else made is read only, the new lead ranking sorts To contact, the Inbox shows the owner, Home's To contact closed by default and by person only in the Report (All time, Monthly, Weekly; the emails Yearly, Monthly, Weekly). Before: 2026-12-08.2 */ /* 8 Dec .2 (Matthew): Forward carries the email's files (all by default, a chip each with an x to take one off; as many as fit in one email, about 2 MB together, through the Peak email sender's new files on pmDeskSend; the rest named "not attached (too large), still on the email in the Inbox"; only the forwarded email's own files, fetched by the server), and To contact's columns back (Matthew: "why did the rows disappear in the columns?"): a header row of column names that sorts, each company its own box with its values in the same grid columns, the two-line card on a phone. Before: 2026-12-08.1 */ /* 8 Dec (Matthew): Compose and Forward in the Inbox (from Peak Partnerships, as Reply; to a card's address it is logged on that card, anywhere else kept under Sent; desk-inbox.php inCompose), To contact as one card a company (bordered, rounded, a gap between, Hot and Warm bars), Home's by person folded under Proposals out, and Leads without the List chips (Removed a quiet link). Before: 2026-12-07.7 */ /* 7 Dec night (Matthew: "put the by person numbers back on home"; To contact: "There needs to be a better division of the companies. there's no actual division"; Hot folded into To contact as tabs; the Inbox: "Have mine for the inbox build out like the gmail versions ... having it open up like gmail will prevent the smaller text boxes"). Before: 2026-12-07.6 */ /* 7 Dec: Home (your own work; To contact as a sortable table), Leads as stage tiles and a list (your own; Matthew's Mine / Everyone), proposals private, the Inbox like Gmail, See through their eyes, a No answer follows up two days on, 3 tries (Matthew's ten decisions of 7 Dec). Before: 2026-12-07.5 */ /* 7 Dec: J.A.R.V.I.S. may void a signing link as Matthew, only with his words and only when its proposal was removed (his tests) (Matthew: "yes change the rule so you can void test links"). Before: 2026-12-07.4 */ /* 7 Dec: intro-price runs as their own repeating invoices, hand payments into QuickBooks, Local advertisers per person; ACH autopay (Matthew: "I want everything to be automated"; Nathan: invoices with the payment, one screen): a signed sponsor turns on autopay at /peak-autopay/ (bank details straight to Intuit's tokenization, an on-screen ACH authorization kept with name, time, IP, device, words and version), php desk.php achrun pulls each payment after the deposit every 28 days by eCheck against its own QuickBooks invoice and records the payment on it, returns alert and are tried once more, autopay sponsors never also get the repeating invoice; Matthew's switch (default off) and production guard; desk-ach.php, autopay.php. Before: 2026-12-07.2 */ /* 6 Dec: unanswered replies (Matthew: "build the alert first"; PLE Chiropractic waited 3+ days): a lead's email on a card nobody answered in 1 business day alerts whoever its reply alert went to, in 2 Matthew too; Matthew's own only he, once; "Waiting 1 day" / "Waiting 2 days" on the Inbox (desk-inbox.php unScan, inWaiting). Before: 2026-12-06.2 */ /* 6 Dec: Close × on a sheet (Make a proposal and every other form) asks "Close and lose what you typed?" once something was typed or changed (Matthew: "add the are you sure check on the proposal close"). Before: 2026-12-06.1 */ /* 6 Dec: on a phone the Home link is hidden and the Peak mark (already the way home, now named "Back to the Peak home screen") carries the ‹ arrow, so Sponsors / Expo leads keep their full words. Before: 2026-12-05.6 */ /* 5 Dec night: Member emails & texts and Posts open VIEW ONLY from the home screen (Matthew: "remove the coming soon, let them have view and read only access to the post and emails", "I just wanna keep it simple"): no extra codes, the tile asks the desk for a one-use handoff (homego: signed with a key only the server holds, 60 seconds, named person, viewer on Peak only) and posts it to the app, which makes its own view-only session; admins keep their own sign-ins; desk-qr.php homeGo. Before: 2026-12-05.4 */ /* 5 Dec night: the home screen Matthew picked (mock-up B, "go with B and create their accounts but use cammies and tylers design for everyone. I just wanna keep it simple"): a rounded navy top, one summary card for everyone (paying members, dues this week, reviews to reply to), a 2-column grid of square app tiles, Coming soon tiles; the Peak apps account (role apps: the home screen and its apps, no sponsor desk). Before:  5 Dec evening: the home screen facelift (Matthew: "do 1, 2, 3 and 5 for the home page"): live counts on each tile per person and role (desk-qr.php homeCounts: follow-ups due and late, tours today, Inbox to answer; QR scans yesterday; paying members), the navy welcome band, large tiles with the Off apps in a Coming soon row, a theme button and the initial's menu. Before: 2026-12-05.2 */ /* 5 Dec later: Peak numbers (Matthew: "yes build peak numbers first"): numbers/ on the home screen, the Sunday report's figures live (last 7 days against the 7 before, 30 days, a 12-week trend, each source's as-of day), sent nightly from the cloud machine (numbersimport) with Sponsors counted live here; admins, and setapps numbers. desk-numbers.php. Before: 2026-12-05.1 */ /* 5 Dec: the Peak app (Matthew: "Make a Complete Peak App ... launch to a homescreen"): home/ with a tile per app the person may use, and the QR maker (qr/; Peak's own dynamic codes on links.peakpickleball.us/q/, scans counted, the QRCG codes imported as "Printed with QRCG"), desk-qr.php, qr-lib.php, qr-go.php; per-person apps (setapps) and the Member emails & texts and Posts tiles, off for now (homeapp). Before: 2026-12-04.16 */ /* 4 Dec night: the expo-only Inbox (Matthew: "yes build her an expo only inbox", Nneka now expo-only): an expo account sees, opens, claims, answers and attaches only the emails on Expo leads' cards (desk-inbox.php inExpoIids); every other email is 404 to it. Before: 2026-12-04.15 */ /* 4 Dec night: a removed proposal can't be countersigned (the Brandon test); each visit to a signing link keeps a scrambled device code, and an admin marks visits as ours so Opened shows only the sponsor's (ctviewsours; J.A.R.V.I.S. on Matthew's words). Before: 2026-12-04.14 */ /* 4 Dec night (Matthew, Travelin Toms: "build the special terms box"): an admin's intro price (the first payments lower, monthly plan) and special terms on a proposal, on the agreement under their own heading ({special_terms}); a seller's new version keeps them; a note in the send-to-sign email above the link. Before: 2026-12-04.13 */ /* 4 Dec night: the fee reads per payment (every 28 days), no "first month"; an admin corrects the day of a recorded payment (dealpayday; J.A.R.V.I.S. only on Matthew's words; the old day kept) (Matthew: "yes fix the date and change it to per payment"). Before: 2026-12-04.12 */ /* 4 Dec night: payments every 28 days after the deposit is taken, not the 1st of the month (agreement and signing page; Matthew, Brandon), and Use the newest agreement for an open link (ctretpl: same link, no email; J.A.R.V.I.S. only on Matthew's words). Before: 2026-12-04.11 */ /* 4 Dec night: J.A.R.V.I.S. may remove a proposal as Matthew, even one with a payment on it (his test proposals), only with his words; hidden, never deleted (Matthew: "yes remove the two test proposals"). Before: 2026-12-04.10 */ /* 4 Dec night: J.A.R.V.I.S. may change the agreement's wording as Matthew, only with his words for that change (kept on the version and in the deals log) (Matthew: "go ahead and change that rule"). Before: 2026-12-04.9 */ /* 4 Dec night: the signing page's summary shows the deposit taken (or the first payment, invoiced once signed) and then the monthly amount, no total and no Terms box up top; the Terms stay linked at the tick by the signature (Matthew). Before: 2026-12-04.8 */ /* 4 Dec evening: J.A.R.V.I.S. closes a sponsor for Matthew (Matthew: "give you more control"): as Matthew's login only, php desk.php as builds the proposal, records a payment he reports, marks a welcome sent outside the desk, and sends the welcome or the contract only with --go "<his words>" (kept on the contract, in the log, and shown on the proposal). Before: 2026-12-04.7 */ /* 4 Dec evening: Peak's look on the agreement (Matthew: "add peak logos and colors"): Peak's logo, Peak Cyan and Navy on the contract PDF and the signing page (ct-logo.php); Preview the contract (ctpdfprev) on step 3 and in Send to sign. Before: 2026-12-04.6 */ /* 4 Dec evening: Close this sponsor, step 2 "Already sent it" (Matthew, Castle Rock: the welcome went from Outlook on 3 Dec): marks the welcome sent with no email, so Send to sign opens. Before: 2026-12-04.5 */ /* 4 Dec night: Local advertisers private (Matthew: "Only allow me to see it for now. And Claire."): while ads-team.json is off (the default) the 'ads' cards, Suggested and + Local advertiser exist only for Matthew's own login and Claire's accounts; a card someone already owns or worked stays theirs; Matthew's switch in More, Settings. Before: 2026-12-04.4 */ /* 4 Dec night: Suggested facelift (Matthew: "it all kind of just blends"): each find its own card, two columns on a computer, the name big, Keep and Reject as clear buttons, a short intro and the count; page only. Before: 2026-12-04.3 */ /* 4 Dec later still: Suggested, Keep looks the company up first (its own website only: website, phone, a general email, address, social pages; never Hunter, never a person) and Claire adds it to the pipeline with that data and her note; Reject takes a note too (Matthew: notes on both, and pull data before the pipeline). Before: */ /* 4 Dec later: Suggested, Claire's review queue for the automatic lead finders (the sponsor-page watcher and the news reader on the cloud machine, daily 6:15 am): php desk.php adseen-auto now files each find under Suggested, never on a card; Keep is the Local advertisers add, Reject is remembered (desk-suggest.php). Before: */ /* 4 Dec: the private calendar link guard (no desk email may carry a My calendar link: action=calfeed or a webcal: link to the desk) and tour hosts by schedule (sponsor weekly hours Brandon, expo weekly hours Nneka, the rest Scott when his calendar shows him free; the invite to that host). Before: */ /* 3 Dec night: Close this sponsor (Matthew: deposit, half the first month by default; the welcome email, Blake's, one tap after a preview; Send to sign; once signed the rest of the first month invoiced by QuickBooks, or a reminder and an alert while it isn't connected), desk-deals.php dlClose. Before: 3 Dec late: Peak's signature (None, A person countersigns, Automatic signature adopted once through the signer's own emailed link; void on a signer change or switching it off) and the signed copy always emailed once final, desk-contracts.php. Before: 3 Dec: Peak's own one-page agreement is the contract template (ST4C Holdings LLC dba Peak Pickleball; Tyler Somogye, General Manager; new fields for the term's end, the fee, the first payment with a deposit already in and the rest invoiced on signing, the Sponsorship Terms), the signing page's Terms link and second tick (the Terms version kept per contract, on the signed record and the PDF), Send to sign once part of the first payment is in, and Online signing live (OFF: only Matthew's own login sends), desk-contracts.php. Before: 2 Dec night: Local advertisers (Brandon via Matthew): Claire's accounts add a company with where we saw it (adseen, onto the card already there), Hot and Warm columns first on the Leads board until someone reaches them, php desk.php adseen-auto for collectors later. Before: 2 Dec night: Scott's calendar drives every booking link (Graph getSchedule free/busy, staffed hours, 15-minute gaps; Scott on the invite and his own invite; falls back to the weekly hours and tells Matthew), book-lib.php. Before: 2 Dec late: the facelift (Matthew): everything closed to start and kept per account (folds), the Inbox as conversations (our own team's email is our answer; Done shows 30 days; the bounce check), the Leads board's columns, Tours as a calendar, More for Matthew only and Your profile. Before: 2 Dec: a tour shows their calendar's answer to the invite (Confirmed, Declined, Maybe, Waiting for a reply), from the Accepted / Declined / Tentative emails on the Inbox (Matthew; tour-mail.php trRsvpSync). Before: 1 Dec night: 1 Dec night: interview confirmation emails in Hiring, and candidates' answers kept out of the shared Inbox (Cai: "can we set up an automatic email confirmation like we have with the sponsors"; desk-hiring.php). Before: 1 Dec late: the close order (pay, then the welcome package and a receipt, then Send to sign; Brandon) and the contact and owner on Add a company. Before: 1 Dec: Hiring (candidates and their interviews on the tours calendar, desk-hiring.php; Cai: "so we aren't using multiple calendars"). Before: 30 Nov night: contracts (Send to sign from a proposal, the public signing page, the signed PDF, the welcome package OFF until Matthew approves it), desk-contracts.php. Before: 30 Nov late: 30 Nov late: a Make a proposal button up top (Who is it for?, then the builder), a Proposals page, and a small Proposals line on a card (Matthew: "I just want a proposal button up top so he can just go right there"). Before: 30 Nov: Proposal is its own section high on a sponsor card, and the sellers see "proposal" where they saw "deal" (Matthew: "it just needs to be a make proposal section as a standalone and not a part of a tour"). Before: 30 Nov: the deal builder in three short steps (Matthew: "lets simplify how building a deal functions for brandon"). Before: 30 Nov: sponsor deals (build a deal, sign on the tablet, take payment through QuickBooks), desk-deals.php. Before: 30 Nov: automatic emails read as Matthew's, a card owned by "Peak email" is open to take, the email numbers to admins only. Before: 30 Nov: the look changes (one-row phone bar, Leads opens on the list, a louder Next to reach). Before: 30 Nov: slim reload after a save (dataSlim), 44px buttons on touch screens, the chat button above the phone's tab bar */
const DESK_URL = 'https://traverseplatforms.com/peak-desk-28d38d/';
const EOD_HOUR = 18;   /* the end-of-day email: 6 pm Colorado time */
/* what the research account may do (2026-11-21, handleIn explains) */
/* the fixed parts of the data, fingerprinted as one (dataSlim, 30 Nov) */
const SEED_KEYS = ['stages', 'path', 'reach', 'starters', 'questions', 'venues', 'venueNote', 'built', 'from', 'offer', 'better'];
const DESK_TRAINING = ['call' => ['Peak Call Center Training Packet', 'peak-call-center-packet.pdf'], 'tour' => ['Peak Tour & Closing Packet', 'peak-tour-closing-packet.pdf']];   /* 7 Dec: the training PDFs (trainfile) */
const RESEARCH_OK = ['data', 'note', 'site', 'scan', 'contact', 'contactedit', 'cform', 'jvlist', 'adseen', 'sglist', 'sglookup', 'sgkeep', 'sgreject', 'sgmine', 'sgundo', 'sgedit', 'weblist', 'webtoggle'];   /* sgmine, sgundo, sgedit: My recent decisions and Undo (9 Dec .8; her own decisions only, sgMayChange) */ /* weblist, webtoggle: Websites, Claire's box (9 Dec; webMay still limits it to Matthew and Claire) */ /* adseen: a local advertiser and where we saw them (2 Dec); sg*: Suggested, the finders' review queue (4 Dec) */
$LOCAL = PHP_SAPI === 'cli-server' || PHP_SAPI === 'cli';
require __DIR__ . '/desk-store.php';
if (!is_dir(DATA_DIR)) { if ($LOCAL) @mkdir(DATA_DIR, 0770, true); else { http_response_code(500); exit('{"ok":false,"error":"No data folder."}'); } }
require __DIR__ . '/scan.php';
require __DIR__ . '/lookup.php';      /* the look-up after a company is added (2026-11-24) */
require __DIR__ . '/tour-mail.php';   /* tour confirmation emails (2026-11-19) */
require __DIR__ . '/book-lib.php';    /* booking links on one shared schedule (2026-11-19) */
require __DIR__ . '/desk-email.php';  /* Write an email on a card (2026-11-19) */
require __DIR__ . '/desk-outreach.php';  /* the outreach accounts (Claire, Bria) reach out for Matthew (2026-11-24) */
require __DIR__ . '/desk-deals.php';     /* sponsor deals: build, sign, pay (2026-11-30) */
require __DIR__ . '/desk-qbo.php';       /* QuickBooks Online for the deals' payments (2026-11-30) */
require __DIR__ . '/desk-contracts.php'; /* contracts: send to sign, sign online, the welcome package (2026-11-30) */
require __DIR__ . '/desk-ach.php';       /* ACH autopay: payments after the deposit pulled every 28 days, invoiced and paid in QuickBooks (2026-12-07) */
require __DIR__ . '/desk-websites.php';   /* Websites: Claire's "Website needs work" box, Matthew and Claire only (2026-12-09) */
require __DIR__ . '/desk-suggest.php';   /* Suggested: the automatic lead finders' review queue (2026-12-04) */
require_once __DIR__ . '/desk-hiring.php';    /* Hiring: candidates and their interviews on the tours calendar (2026-12-01) */
require_once __DIR__ . '/desk-qr.php';        /* the Peak app's home screen tiles and the QR maker (2026-12-05) */
require_once __DIR__ . '/desk-numbers.php';   /* Peak numbers: the weekly report's figures, live (2026-12-05) */
require_once __DIR__ . '/desk-reviews.php';   /* Review replies: Peak's Google reviews, Matthew approves every reply (2026-12-09) */
require_once __DIR__ . '/desk-cosign.php';    /* Contracts in the Peak app: To sign, Signed, Out for signature (2026-12-10) */
require_once __DIR__ . '/desk-tours-home.php'; /* Tours on the Peak home screen, read only (2026-12-11) */
require_once __DIR__ . '/desk-design.php';    /* Design studio, Matthew only (2026-12-10 .6 demo, real from .7) */
require_once __DIR__ . '/desk-brief.php';     /* J.A.R.V.I.S.'s sign-in brief: 1-3 lines from the person's own data (2026-12-14) */
require_once __DIR__ . '/desk-agreement.php';  /* My agreements: Matthew's own services agreement with Peak, Scott signs then Matthew (2026-12-17) */
require_once __DIR__ . '/desk-commissions.php'; /* My commissions: Matthew's own page and home tile, from Peak's QuickBooks, read only (2026-12-17) */

/* owner-signin/owner.php beside public_html (12 Dec 2026): his passkey sign-in on the Traverse home opens this app as him (handle()).
   OWNER_SIGNIN: the tests' copy (command line and php's test server only) */
function deskOwnerLib(): bool {
    static $ok = null; if ($ok !== null) return $ok;
    $f = (in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('OWNER_SIGNIN') : '') ?: dirname(__DIR__, 3) . '/owner-signin/owner.php';
    if (is_file($f)) require_once $f;
    return $ok = function_exists('ownAnchor') && function_exists('ownMintOk');
}
function codeHash(string $c): string { return hash('sha256', 'peakdesk|' . $c); }
function keyHash(string $c): string { return hash('sha256', 'peakdesk-service|' . $c); }
/* how long a sign-in lasts: 60 days, a rolling year for Matthew (2026-11-13, his account only) */
function sesDays(string $name): int { return strcasecmp($name, 'Matthew Sharpe') === 0 ? 365 : 60; }
function sesCookie(string $tok, string $name, int $now): void {
    setcookie('peakdesk', $tok, ['expires' => $now + sesDays($name) * 86400, 'path' => '/', 'httponly' => true, 'samesite' => 'Lax', 'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off']);
}
/* More (2026-12-02, Matthew: "No one should be able to see the More section other than me"): Matthew's own login (an admin), and nobody
   else, admins included. The test server may name others (DESK_MORE_OWNERS, a comma list, only on the command line or the test server). */
function moreOk(string $me, string $role): bool {
    if ($role !== 'admin') return false;
    if (strcasecmp(trim($me), 'Matthew Sharpe') === 0) return true;
    $t = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('DESK_MORE_OWNERS') : '';
    return $t !== '' && in_array(strtolower(trim($me)), array_map(fn($x) => strtolower(trim($x)), explode(',', $t)), true);
}
/* what is open on the page (2026-12-02, Matthew: "Make everything closed by default ... Save what's open to each account and keep it open
   between sessions"): each person's open and closed tiles, sections and columns, kept on the server (people-settings.json, folds), so it
   follows them from device to device. Nothing saved = closed. */
const FOLD_MAX = 600;
function foldsOf(string $name): array { $f = jread('people-settings.json', [])[strtolower(trim($name))]['folds'] ?? []; return is_array($f) ? $f : []; }
function foldsSave(string $name, array $set): array {
    $lk = fopen(DATA_DIR . '/people-settings.lock', 'c'); flock($lk, LOCK_EX);
    try {
        $all = jread('people-settings.json', []); $k = strtolower(trim($name));
        $cur = is_array($all[$k]['folds'] ?? null) ? $all[$k]['folds'] : [];
        foreach ($set as $key => $v) { $key = (string) $key; if (!preg_match('/^[A-Za-z0-9._:|-]{1,90}$/', $key)) continue; unset($cur[$key]); $cur[$key] = $v ? 1 : 0; }
        if (count($cur) > FOLD_MAX) $cur = array_slice($cur, -FOLD_MAX, null, true);   /* the oldest go first */
        $all[$k] = (is_array($all[$k] ?? null) ? $all[$k] : ['name' => $name]) + ['name' => $name]; $all[$k]['folds'] = $cur;
        if (!jwrite('people-settings.json', $all)) return ['error' => 'It could not be saved.'];
        return $cur;
    } finally { flock($lk, LOCK_UN); fclose($lk); }
}
/* last active (9 Dec 2026, Matthew: "yeah add the last active time"): each signed-in desk or Peak home request notes the person's latest
   moment and what they used (desk, home, QR codes, Peak numbers; Member emails or Posts when opened through the home handoff, in homeGo) in
   people-active.json, at most once a minute a person (a request within ACT_EVERY seconds of the last write reads the file and stops). Only
   the latest moment, never page by page. First sign-in: kept the first time a person is seen; before that it is seeded from sessions.json
   and home-go.log. Matthew alone reads it (action active, More, Settings). Never through J.A.R.V.I.S. (php desk.php as is not noted). */
const ACT_EVERY = 60;
const ACT_WHAT = ['desk' => 'Waypoint', 'home' => 'Base Camp', 'qr' => 'QR Maker', 'numbers' => 'Benchmark', 'reviews' => 'Reviews', 'contracts' => 'Contracts', 'tours' => 'Tours', 'design' => 'Design studio', 'emails' => 'Dispatch', 'posts' => 'Marketing Calendar'];   /* 16 Dec 2026: the new app names (Matthew; keys unchanged) */
function actWhat(string $action): string {
    if ($action === 'me') return 'home';
    if (in_array($action, QR_ACTIONS, true)) return 'qr';
    if (in_array($action, NUMBERS_ACTIONS, true)) return 'numbers';
    if (in_array($action, RV_ACTIONS, true)) return 'reviews';
    if (in_array($action, CC_ACTIONS, true)) return 'contracts';
    if (in_array($action, TH_ACTIONS, true)) return 'tours';
    if (in_array($action, DS_ACTIONS, true)) return 'design';
    return 'desk';
}
/** the earliest time this person is known to have signed in or opened an app (sessions.json, home-go.log), or null */
function actSeed(string $name): ?int {
    $k = strtolower(trim($name)); $t = null;
    foreach ((array) jread('sessions.json', []) as $s) if (strtolower(trim((string) ($s['name'] ?? ''))) === $k && (int) ($s['at'] ?? 0) > 0) $t = $t === null ? (int) $s['at'] : min($t, (int) $s['at']);
    foreach (logRows('home-go.log') as $r) if (strtolower(trim((string) ($r['by'] ?? ''))) === $k && (int) ($r['at'] ?? 0) > 0) $t = $t === null ? (int) $r['at'] : min($t, (int) $r['at']);
    return $t;
}
/** note a person's latest moment; $what = an ACT_WHAT key, '' for a sign-in (first sign-in only); $force: write even within the minute */
function actNote(string $name, string $what, bool $force = false): void {
    static $seen = null;
    try {
        $name = trim($name); if ($name === '') return; $k = strtolower($name); $now = time();
        $seen ??= jread('people-active.json', []);
        $cur = is_array($seen[$k] ?? null) ? $seen[$k] : null;
        if ($cur && ($what === '' || (!$force && $now - (int) ($cur['at'] ?? 0) < ACT_EVERY))) return;   /* cheap: nothing to write */
        $lk = @fopen(DATA_DIR . '/people-active.lock', 'c'); if (!$lk) return; flock($lk, LOCK_EX);
        try {
            $all = jread('people-active.json', []); if (!is_array($all)) $all = [];
            $cur = is_array($all[$k] ?? null) ? $all[$k] : null;
            if ($cur && ($what === '' || (!$force && $now - (int) ($cur['at'] ?? 0) < ACT_EVERY))) { $seen = $all; return; }
            $first = $cur['first'] ?? null; if (!$first) { $s = actSeed($name); $first = $s === null ? $now : min($s, $now); }
            $all[$k] = ['name' => $name, 'first' => (int) $first] + ($what !== '' ? ['at' => $now, 'what' => $what] : array_intersect_key($cur ?? [], ['at' => 1, 'what' => 1]));
            if (jwrite('people-active.json', $all)) $seen = $all;
        } finally { flock($lk, LOCK_UN); fclose($lk); }
    } catch (Throwable $e) { error_log('peak desk active: ' . $e->getMessage()); }
}
/** every desk account with its last moment and first sign-in, most recent first (Matthew only: the caller checks) */
function actOut(): array {
    $all = jread('people-active.json', []); $o = [];
    foreach ((array) (jread('accounts.json', ['codes' => []])['codes'] ?? []) as $a) {
        $n = trim((string) ($a['name'] ?? '')); $k = strtolower($n); if ($n === '' || isset($o[$k])) continue;
        $x = is_array($all[$k] ?? null) ? $all[$k] : [];
        $w = (string) ($x['what'] ?? '');
        $o[$k] = ['name' => $n, 'role' => (string) ($a['role'] ?? ''), 'at' => isset($x['at']) ? (int) $x['at'] : null, 'what' => $w === '' ? '' : (ACT_WHAT[$w] ?? $w),
            'first' => isset($x['first']) ? (int) $x['first'] : actSeed($n)];
    }
    $o = array_values($o); usort($o, fn($a, $b) => ($b['at'] ?? 0) <=> ($a['at'] ?? 0) ?: strcasecmp($a['name'], $b['name']));
    return $o;
}
/* ---- the command line ---- */
if (PHP_SAPI === 'cli') {
    [$cmd, $name, $role] = [$argv[1] ?? '', $argv[2] ?? '', $argv[3] ?? 'seller'];
    $json = fn($v) => print(json_encode($v, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) . "\n");
    if ($cmd === 'addaccount' && $name !== '' && in_array($role, ['admin', 'seller', 'expo', 'research', 'outreach', 'apps'], true)) {
        $acc = jread('accounts.json', ['codes' => []]);
        do { $code = (string) random_int(100000, 999999); } while (isset($acc['codes'][codeHash($code)]));
        $acc['codes'][codeHash($code)] = ['name' => clean($name, 40), 'role' => $role, 'at' => time()];
        jwrite('accounts.json', $acc); echo "Code for $name ($role): $code\n"; exit(0);
    }
    /* a fresh code for someone who lost theirs (2026-11-13, Matthew): their old code stops working, their role stays, their sign-ins stay */
    if ($cmd === 'newcode' && $name !== '') {
        $acc = jread('accounts.json', ['codes' => []]); $old = null;
        foreach ($acc['codes'] as $h => $a) if (strcasecmp((string) $a['name'], $name) === 0) { $old = $a; unset($acc['codes'][$h]); }
        if (!$old) { fwrite(STDERR, "No account named $name.\n"); exit(1); }
        do { $code = (string) random_int(100000, 999999); } while (isset($acc['codes'][codeHash($code)]));
        $acc['codes'][codeHash($code)] = ['name' => $old['name'], 'role' => $old['role'], 'at' => time()] + (isset($old['apps']) ? ['apps' => $old['apps']] : []) + (isset($old['desk']) ? ['desk' => $old['desk']] : []);   /* 5 Dec: their apps go with them; 9 Dec: and what they see on the desk */
        jwrite('accounts.json', $acc); echo "New code for {$old['name']} ({$old['role']}): $code\n"; exit(0);
    }
    /* a new role for someone, same code (2026-11-24, Claire research -> outreach): accounts.json and their open sign-ins; prints no code */
    if ($cmd === 'setrole' && $name !== '' && in_array($role, ['admin', 'seller', 'expo', 'research', 'outreach', 'apps'], true)) {
        $acc = jread('accounts.json', ['codes' => []]); $n = 0; $was = [];
        foreach ($acc['codes'] as $h => $a) if (strcasecmp((string) $a['name'], $name) === 0) { $was[] = (string) $a['role']; $acc['codes'][$h]['role'] = $role; $n++; }
        if (!$n) { fwrite(STDERR, "No account named $name.\n"); exit(1); }
        $ses = jread('sessions.json', []); $s = 0; foreach ($ses as $h => $x) if (strcasecmp((string) ($x['name'] ?? ''), $name) === 0) { $ses[$h]['role'] = $role; $s++; }
        if (!jwrite('accounts.json', $acc) || ($s && !jwrite('sessions.json', $ses))) { fwrite(STDERR, "Not saved.\n"); exit(1); }
        echo "$name: " . implode(', ', array_unique($was)) . " -> $role ($n code" . ($n === 1 ? '' : 's') . ", $s sign-in" . ($s === 1 ? '' : 's') . ")\n"; exit(0);
    }
    /* a person's apps beside the desk (2026-12-05, desk-qr.php): qr = the QR maker, emails = Member emails & texts, posts = Posts (those two show
       only while an admin has them on: homeapp). A comma list; "none" clears it. Same code, same role; prints no code. */
    if ($cmd === 'setapps' && $name !== '') {
        /* 9 Dec 2026: Member emails & texts and Posts with a level (desk-qr.php APP_LEVELS): emails:view|full, posts:view|full|draft; plain = view */
        $want = strtolower(trim((string) ($argv[3] ?? ''))); [$list, $bad] = appsParse($want === 'none' || $want === '' ? [] : explode(',', $want));
        if ($bad) { fwrite(STDERR, 'Unknown app: ' . implode(', ', $bad) . ' (known: qr, numbers, emails:view|full, posts:view|full|draft, or none)' . "\n"); exit(1); }
        $acc = jread('accounts.json', ['codes' => []]); $n = 0; $was = [];
        foreach ($acc['codes'] as $h => $a) if (strcasecmp((string) $a['name'], $name) === 0) { $was = (array) ($a['apps'] ?? []); $acc['codes'][$h]['apps'] = $list; $n++; }
        if (!$n) { fwrite(STDERR, "No account named $name.\n"); exit(1); }
        if (!jwrite('accounts.json', $acc)) { fwrite(STDERR, "Not saved.\n"); exit(1); }
        echo "$name apps: " . (implode(',', $was) ?: 'none') . ' -> ' . (implode(',', $list) ?: 'none') . "\n"; exit(0);
    }
    /* what a person sees on the desk (9 Dec 2026, Matthew; desk-qr.php deskSee): leads=all|mine props=all|credited|own, either or both; prints no code */
    if ($cmd === 'setdesk' && $name !== '') {
        $set = []; foreach (array_slice($argv, 3) as $kv) { [$k, $v] = array_pad(explode('=', strtolower(trim((string) $kv)), 2), 2, '');
            if (!isset(DESK_SEE[$k]) || !in_array($v, DESK_SEE[$k], true)) { fwrite(STDERR, "Not known: $kv (leads=all|mine, props=all|credited|own, matt=hide|show)\n"); exit(1); } $set[$k] = $v; }
        if (!$set) { fwrite(STDERR, "Say what: leads=all|mine and/or props=all|credited|own\n"); exit(1); }
        $acc = jread('accounts.json', ['codes' => []]); $n = 0; $was = deskSee($name);
        foreach ($acc['codes'] as $h => $a) if (strcasecmp((string) $a['name'], $name) === 0) { $d = is_array($a['desk'] ?? null) ? $a['desk'] : []; foreach ($set as $k => $v) $d[$k] = $v;
            foreach (['leads' => 'mine', 'props' => 'own'] as $k => $def) if (($d[$k] ?? '') === $def) unset($d[$k]);
            if ($d) $acc['codes'][$h]['desk'] = $d; else unset($acc['codes'][$h]['desk']); $n++; }
        if (!$n) { fwrite(STDERR, "No account named $name.\n"); exit(1); }
        if (!jwrite('accounts.json', $acc)) { fwrite(STDERR, "Not saved.\n"); exit(1); }
        $now = deskSee($name); echo "$name desk: leads {$was['leads']} -> {$now['leads']}, proposals {$was['props']} -> {$now['props']}\n"; exit(0);
    }
    /* someone who has left (9 Dec 2026, Matthew: Chris Hale "no longer with Peak"): their code stops working and their sign-ins end at once.
       Nothing else changes: their cards keep them as owner, their touches, tours and proposals stay as they are (the record). Prints how
       many cards they own. --go to do it; without it, what it would do. */
    if ($cmd === 'removeaccount' && $name !== '') {
        $acc = jread('accounts.json', ['codes' => []]); $n = 0; $who = $name;
        foreach ($acc['codes'] as $h => $a) if (strcasecmp((string) $a['name'], $name) === 0) { $who = (string) $a['name']; if (in_array('--go', $argv, true)) unset($acc['codes'][$h]); $n++; }
        if (!$n) { fwrite(STDERR, "No account named $name.\n"); exit(1); }
        if ($who === 'Matthew Sharpe') { fwrite(STDERR, "Not Matthew's own account.\n"); exit(1); }
        $ses = jread('sessions.json', []); $s = 0; foreach ($ses as $h => $x) if (strcasecmp((string) ($x['name'] ?? ''), $who) === 0) { if (in_array('--go', $argv, true)) unset($ses[$h]); $s++; }
        $own = []; foreach (['sponsor', 'expo'] as $w) { $own[$w] = 0; foreach (recsAll($w, false) as $R) if ((string) ($R['owner'] ?? '') === $who && empty($R['off'])) $own[$w]++; }
        if (in_array('--go', $argv, true) && (!jwrite('accounts.json', $acc) || ($s && !jwrite('sessions.json', $ses)))) { fwrite(STDERR, "Not saved.\n"); exit(1); }
        echo (in_array('--go', $argv, true) ? 'Removed' : 'Would remove') . " $who: $n code" . ($n === 1 ? '' : 's') . ", $s sign-in" . ($s === 1 ? '' : 's') . " ended; owns {$own['sponsor']} sponsor and {$own['expo']} expo cards (kept, not reassigned)\n"; exit(0);
    }
    /* the home screen's Member emails & texts and Posts tiles (2026-12-05: off for now; admins see them marked Off) */
    if ($cmd === 'homeapp' && in_array($name, ['emails', 'posts'], true) && in_array($argv[3] ?? '', ['on', 'off'], true)) {
        $c = jread('home-apps.json', ['apps' => []]); $c['apps'][$name] = ['on' => $argv[3] === 'on', 'at' => time()];
        if (!jwrite('home-apps.json', $c)) { fwrite(STDERR, "Not saved.\n"); exit(1); }
        echo "$name: " . $argv[3] . "\n"; exit(0);
    }
    /* Website review for Cammie (2026-12-16, desk-qr.php): php desk.php sitereviewteam on|off|status   Matthew's switch (missing = off) */
    if ($cmd === 'sitereviewteam' && in_array($name, ['on', 'off', 'status'], true)) {
        if ($name !== 'status' && !srTeamSet($name === 'on', 'command line')) { fwrite(STDERR, "Not saved.\n"); exit(1); }
        $v = srTeamView(); echo 'Website review for ' . implode(', ', $v['who']) . ': ' . ($v['on'] ? 'on' : 'off') . ($v['by'] !== '' ? ' (set by ' . $v['by'] . ', ' . date('j M Y H:i', $v['at']) . ')' : ' (never set)') . "\n"; exit(0);
    }
    /* the QRCG import (2026-12-05, desk-qr.php qrImport): the payload on stdin, from tools/qr-import.mjs on the cloud machine; counts only */
    /* Peak numbers (2026-12-05, desk-numbers.php numbersImport): the summary on stdin, from tools/numbers-export.mjs on the cloud machine; counts only */
    /* the home screen's summary card as one person sees it (5 Dec night, desk-qr.php homeSummary): read only, counts only, no code printed */
    if ($cmd === 'homesummary' && $name !== '') {
        $who = null; foreach (jread('accounts.json', ['codes' => []])['codes'] as $a) if (strcasecmp((string) ($a['name'] ?? ''), $name) === 0) $who = (string) $a['name'];
        if ($who === null) { fwrite(STDERR, "No account named $name.\n"); exit(1); }
        $json(['name' => $who, 'summary' => homeSummary($who)]); exit(0);
    }
    if ($cmd === 'numbersimport') {
        $p = json_decode((string) stream_get_contents(STDIN), true); if (!is_array($p)) { fwrite(STDERR, "No summary on stdin.\n"); exit(1); }
        try { $json(numbersImport($p, in_array('--dry-run', $argv, true))); } catch (RuntimeException $e) { fwrite(STDERR, 'Refused: ' . $e->getMessage() . "\n"); exit(1); }
        exit(0);
    }
    if ($cmd === 'qrimport') {
        $p = json_decode((string) stream_get_contents(STDIN), true); if (!is_array($p) || !isset($p['codes'])) { fwrite(STDERR, "No import on stdin.\n"); exit(1); }
        $json(qrImport($p, in_array('--dry-run', $argv, true))); exit(0);
    }
    /* 11 Dec 2026 (Matthew: Zenith and Sky Vending's placement agreement v8 through the desk, no deposit, no welcome, Tyler countersigns, ACH for the
       $2,400): an agreement of its own on ONE proposal (desk-contracts.php item 8). From the server only, never through as; his words kept. */
    /* 11 Dec 2026, late (Matthew: "make sure its an ach payment that will automatically withdrawl starting on the 4th month date at the fixed
       rate $1000"): an agreement of its own's monthly series (desk-ach.php explains), from the server only, never through as; his words kept.
         php desk.php dealmonthly <did> --go "<his words>" < {"amount":100000,"n":9,"day":7,"from":4,"fee":"Monthly Placement Fee","feeRef":"Section 6"}
       Its words and its contract stay as they are (nothing voided); the signed copy, the autopay page and the authorization then cover it. */
    if ($cmd === 'dealmonthly' && $name !== '') {
        $p = json_decode((string) stream_get_contents(STDIN), true); if (!is_array($p)) { fwrite(STDERR, "No series on stdin.\n"); exit(1); }
        $gi = array_search('--go', $argv, true); $go = $gi !== false ? trim((string) ($argv[$gi + 1] ?? '')) : '';
        if (mb_strlen($go) < 3) { $json(['ok' => false, 'error' => 'needs Matthew\'s words: --go "<what he said>"']); exit(1); }
        $m = ['amount' => (int) ($p['amount'] ?? 0), 'n' => (int) ($p['n'] ?? 0), 'day' => (int) ($p['day'] ?? 0), 'from' => (int) ($p['from'] ?? 0), 'fee' => clean($p['fee'] ?? '', 60), 'feeRef' => clean($p['feeRef'] ?? '', 40)];
        $r = dlLock(function () use ($name, $m, $go) {
            $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$name] ?? null; if (!$D || !empty($D['off']) || !dlCustom($D)) return ['ok' => false, 'error' => 'No proposal with an agreement of its own by that id.'];
            if (!empty($D['ach']['plan']) && array_filter((array) $D['ach']['plan'], fn($p) => (int) $p['k'] > 0)) return ['ok' => false, 'error' => 'Its autopay already has later payments.'];
            $all['deals'][$name]['custom']['monthly'] = $m + ['by' => 'Matthew Sharpe', 'at' => time(), 'go' => mb_substr($go, 0, 300)];
            if (!dlCustomMonthly($all['deals'][$name])) return ['ok' => false, 'error' => 'amount (cents) > 0, n 1-36, day 1-28, from 1-24, and a fee name are needed.'];
            if (!dlW('deals.json', $all)) return ['ok' => false, 'error' => 'Not saved.'];
            dlLog(['t' => 'ct-monthly', 'did' => $name, 'amount' => $m['amount'], 'n' => $m['n'], 'day' => $m['day'], 'from' => $m['from'], 'by' => 'Matthew Sharpe', 'go' => mb_substr($go, 0, 300)]);
            return ['ok' => true, 'did' => $name, 'monthly' => dlCustomMonthly($all['deals'][$name])];
        });
        $json($r); exit(empty($r['ok']) ? 1 : 0);
    }
    if ($cmd === 'ctcustomtext' && $name !== '') {   /* 12 Dec 2026: new words on an open custom link, same link (desk-contracts.php ctCustomText) */
        $p = json_decode((string) stream_get_contents(STDIN), true); if (!is_array($p)) { fwrite(STDERR, "No {text, line} on stdin.\n"); exit(1); }
        $gi = array_search('--go', $argv, true); $go = $gi !== false ? trim((string) ($argv[$gi + 1] ?? '')) : '';
        $r = ctCustomText($name, $p, 'Matthew Sharpe', $go); $json($r); exit(empty($r['ok']) ? 1 : 0);
    }
    if ($cmd === 'dealcustom' && $name !== '') {
        $p = json_decode((string) stream_get_contents(STDIN), true); if (!is_array($p)) { fwrite(STDERR, "No agreement on stdin.\n"); exit(1); }
        $gi = array_search('--go', $argv, true); $go = $gi !== false ? trim((string) ($argv[$gi + 1] ?? '')) : '';
        $r = ctCustomSet($name, $p, 'Matthew Sharpe', $go); $json($r); exit(empty($r['ok']) ? 1 : 0);
    }
    /* QuickBooks' repeating invoice for a signed sponsor from the server (15 Dec 2026, Matthew: "Yes, do all of it"; desk-qbo.php qbDealRecur):
         php desk.php dealrecur <did> --preview  (read only)  |  php desk.php dealrecur <did> --go "<his words>"  |  php desk.php qbrecurlist <did> (read only)
       Never through as (that path still refuses dealrecur). */
    if ($cmd === 'dealrecur' && $name !== '') {
        $gi = array_search('--go', $argv, true); $go = $gi !== false ? trim((string) ($argv[$gi + 1] ?? '')) : ''; $dry = in_array('--preview', $argv, true);
        if (!$dry && mb_strlen($go) < 3) { $json(['ok' => false, 'error' => 'needs --preview, or Matthew\'s words: --go "<what he said>"']); exit(1); }
        $r = qbDealRecur(['did' => $name], 'Matthew Sharpe (server)', $dry, $dry ? '' : $go); $json($r); exit(empty($r['ok']) ? 1 : 0);
    }
    /* 17 Dec 2026: My commissions as the page shows it (php desk.php commissions [--fresh]): reads QuickBooks (read only) at most every 10 minutes */
    /* 17 Dec 2026: My agreements (desk-agreement.php). php desk.php agrnew [--replace] < agreement.md: the agreement goes in and its signing link is
       printed (nothing is emailed). php desk.php agrlink: the newest one's state and link */
    if ($cmd === 'agrnew') { $r = agNew((string) stream_get_contents(STDIN), $name !== '' && $name !== '--replace' ? $name : 'agreement.md', 'Matthew Sharpe (server)', in_array('--replace', $argv, true)); $json($r); exit(empty($r['ok']) ? 1 : 0); }
    if ($cmd === 'agrlink') { $r = agLatest(); $json($r ? ['ok' => true, 'id' => $r['id'], 'state' => agState($r), 'link' => agUrl($r), 'until' => agDay((int) $r['exp'])] : ['ok' => false, 'error' => 'none yet']); exit($r ? 0 : 1); }
    if ($cmd === 'commissions') { $json(cmBuild(cmFetch($name === '--fresh'))); exit(0); }
    if ($cmd === 'qbrecurlist' && $name !== '') { $r = qbRecurList($name); $json($r); exit(empty($r['ok']) ? 1 : 0); }
    /* a key for a program on this server that writes to the desk (the Peak email sender); kept hashed, printed once */
    if ($cmd === 'servicekey' && $name !== '') {
        $sk = jread('service-keys.json', []); $key = bin2hex(random_bytes(24));
        foreach ($sk as $h => $x) if (strcasecmp((string) $x['name'], $name) === 0) unset($sk[$h]);
        $sk[keyHash($key)] = ['name' => clean($name, 40), 'at' => time()]; jwrite('service-keys.json', $sk);
        echo "Key for $name: $key\n"; exit(0);
    }
    /* the hourly run: the end-of-day email first (it only sends when it is on and due), then the look-ups */
    /* 7 Dec 2026: the hourly run also makes ACH autopay's daily run, once a day from 6 am Colorado time (desk-ach.php achRunDaily) */
    if ($cmd === 'rescan') { try { acKick(); } catch (Throwable $x) { echo 'autoclose: ' . $x->getMessage() . "\n"; } try { $ar = achRunDaily(time()); if ($ar !== null && ($ar['pulled'] || $ar['paid'] || $ar['declined'] || $ar['errors'])) echo date('Y-m-d H:i') . ' ach: ' . json_encode($ar) . "\n"; } catch (Throwable $x) { echo 'ach: ' . $x->getMessage() . "\n"; }
        try { $sm = smRetry(); if ($sm['sent'] || $sm['gaveup'] || $sm['dropped']) echo date('Y-m-d H:i') . ' staffmail: ' . json_encode($sm) . "\n"; } catch (Throwable $x) { echo 'staffmail: ' . $x->getMessage() . "\n"; }
        try { cmRefresh(); } catch (Throwable $x) { echo 'commissions: ' . $x->getMessage() . "\n"; }   /* 17 Dec: My commissions reads Peak's QuickBooks again (read only) */
        try { $e = eodRun(time()); if ($e['sent'] || $e['failed']) echo date('Y-m-d H:i') . ' eod: ' . $e['said'] . "\n"; } catch (Throwable $x) { echo 'eod: ' . $x->getMessage() . "\n"; } exit(rescanDue(max(1, min(60, (int) ($name ?: 15))))); }
    if ($cmd === 'eod') {
        $now = ctype_digit((string) getenv('DESK_NOW')) ? (int) getenv('DESK_NOW') : time();   /* the tests pick the hour */
        if (in_array('--dry-run', $argv, true)) { $m = eodText($now); echo 'Due: ' . (eodDue($now) ?: 'yes') . "\nTo: " . (implode(', ', eodConf()['to']) ?: '(nobody yet)') . "\nSubject: " . $m['subject'] . "\n\n" . $m['text'] . "\n"; exit(0); }
        $e = eodRun($now, in_array('--force', $argv, true)); echo $e['said'] . "\n"; exit($e['failed'] ? 1 : 0);
    }
    if ($cmd === 'scan' && $name !== '') {
        $L = recs('sponsor')[$name] ?? null; if (!$L) { fwrite(STDERR, "No such lead.\n"); exit(1); }
        $json(scanAndSave($L, in_array('--hunter', $argv, true) ? 'hunter' : 'site')); exit(0);
    }
    /* the look-ups after adding (2026-11-24, lookup.php): the queue; --backfill queues the hand-added companies never looked up first */
    if ($cmd === 'lookups') {
        if (in_array('--backfill', $argv, true)) { $b = lkBackfill(in_array('--dry-run', $argv, true)); echo date('c') . ' backfill: ' . count($b) . " queued\n"; foreach ($b as $x) echo "  {$x['w']} {$x['id']} {$x['name']} (added by {$x['by']})\n"; if (in_array('--dry-run', $argv, true)) exit(0); }
        $r = lkRun(max(1, min(50, (int) (ctype_digit($name) ? $name : 10)))); if (!in_array('--quiet', $argv, true)) $json($r); exit(0);
    }
    /* a company's own phone corrected (2026-11-24): php desk.php phonefix sponsor|expo <id> "<new phone>" --why "..." [--src "..."] [--note "..."] [--by "Name"] [--dry-run]
       One phonefix row and, with --note, a note. The wrong number is gone from the card (Matthew: it must not show anywhere); the log
       keeps the rows before it, as it keeps everything. */
    if ($cmd === 'phonefix' && in_array($name, ['sponsor', 'expo'], true) && ($argv[3] ?? '') !== '' && ($argv[4] ?? '') !== '') {
        $opt = function (string $k, int $n) use ($argv) { $i = array_search($k, $argv, true); return $i !== false ? clean($argv[$i + 1] ?? '', $n) : ''; };
        $by = $opt('--by', 60) ?: 'Desk admin'; [$cid, $ph] = [(string) $argv[3], clean($argv[4], 40)];
        if (digits10($ph) === '') { fwrite(STDERR, "That phone does not look right.\n"); exit(1); }
        $res = withLock(function () use ($name, $cid, $ph, $by, $opt, $argv) {
            sync($name, true); $R = recs($name)[$cid] ?? null; if (!$R) return ['ok' => false, 'error' => 'No such lead.'];
            if (digits10((string) ($R['phone'] ?? '')) === digits10($ph)) return ['ok' => true, 'same' => true];
            $now = time(); $rows = [['t' => 'phonefix', 'id' => $cid, 'phone' => $ph, 'why' => $opt('--why', 300), 'src' => $opt('--src', 600), 'by' => $by, 'at' => $now]];
            if ($opt('--note', 1000) !== '') $rows[] = ['t' => W($name)['T']['note'], 'id' => $cid, 'note' => $opt('--note', 1000), 'by' => $by, 'at' => $now];
            if (in_array('--dry-run', $argv, true)) return ['ok' => true, 'dry' => true, 'rows' => $rows];
            commit($name, $rows); return ['ok' => true, 'rows' => $rows];
        });
        $json($res); exit($res['ok'] ? 0 : 1);
    }
    /* a company card renamed (9 Dec 2026, Matthew: Platt Floral is Platte Floral): php desk.php rename sponsor|expo <id> "<new name>" [--by "Name"] [--dry-run]
       One rename row; the old name stays in the card's history. Another card already called that is refused, as on the page. */
    if ($cmd === 'rename' && in_array($name, ['sponsor', 'expo'], true) && ($argv[3] ?? '') !== '' && ($argv[4] ?? '') !== '') {
        $by = ($i = array_search('--by', $argv, true)) !== false ? clean($argv[$i + 1] ?? '', 60) : ''; $by = $by !== '' ? $by : 'Desk admin';
        [$cid, $nw] = [(string) $argv[3], clean($argv[4], 100)];
        $res = withLock(function () use ($name, $cid, $nw, $by, $argv) {
            sync($name, true); $X = recs($name); $R = $X[$cid] ?? null; if (!$R) return ['ok' => false, 'error' => 'No such card.'];
            if ($nw === '') return ['ok' => false, 'error' => 'Give the new name.'];
            if ($nw === (string) $R['name']) return ['ok' => true, 'same' => true, 'name' => $nw];
            foreach (recsAll($name) as $k => $r) if ($k !== $cid && strtolower(trim((string) $r['name'])) === strtolower(trim($nw))) return ['ok' => false, 'error' => 'Another card is already called that (' . $k . ').'];
            $rows = [['t' => W($name)['T']['rename'], 'id' => $cid, 'name' => $nw, 'by' => $by, 'at' => time()]];
            if (in_array('--dry-run', $argv, true)) return ['ok' => true, 'dry' => true, 'was' => (string) $R['name'], 'rows' => $rows];
            commit($name, $rows); return ['ok' => true, 'was' => (string) $R['name'], 'name' => $nw];
        });
        $json($res); exit($res['ok'] ? 0 : 1);
    }
    /* ACH autopay (2026-12-07, desk-ach.php): the daily run. Makes each due payment's QuickBooks invoice, debits the bank on file by eCheck,
       records the payment once Intuit says it succeeded, alerts on returns. Production pulls nothing while Matthew's switch is off. */
    if ($cmd === 'achrun') { $json(achRun()); exit(0); }
    /* Cammie's Design studio (11 Dec 2026 phase 5, desk-design.php dsUnlock): php desk.php dsunlock   opens it if Matthew armed it and her
       Posts brand guide interview is finished (the 5-minute run does the same); otherwise says where it stands and changes nothing */
    if ($cmd === 'dsunlock') { $m = dsUnlock(); $v = dsTeamView(); echo $m !== null ? "opened for Cammie; Matthew told\n" : 'no change: switch ' . ($v['on'] ? 'on' : 'off') . ', ' . ($v['arm'] ? 'armed' : 'not armed') . ', interview ' . ($v['interview'] ? 'finished' : 'not finished') . "\n"; exit(0); }
    /* the welcome and agreement by themselves after the deposit (2026-12-08, desk-auto.php): the 5-minute run starts this in the background
       (acKick); --no-qb skips asking QuickBooks; DESK_AC_SLEEP (the tests: 0) is the wait before the second pass (75 s) */
    /* the new close (13 Dec 2026, desk-closeflow.php): Scott's full agreement or the short form into contracts.json, a new version (the old
       ones stay): php desk.php cfload full|sf <file> --go "<Matthew's words>" */
    /* 13 Dec 2026: the agreement's fields for one proposal as they would merge now (read only; checks the deposit's first-payment terms) */
    if ($cmd === 'ctvals' && $name !== '') { $x = ctDealFor($name); if (isset($x['error'])) { $json($x); exit(1); } [$D, $ver, $R] = $x; $A = ctAll(); $f = function_exists('acFields') ? acFields($D, $R) : ctFromCard($R, $A); $json(ctVals($D, $ver, $f, ctConf($A), ctNow())); exit(0); }
    if ($cmd === 'cfload') { $gi = array_search('--go', $argv, true); $r = cfLoad((string) ($argv[2] ?? ''), (string) ($argv[3] ?? ''), $gi !== false ? (string) ($argv[$gi + 1] ?? '') : '');
        echo json_encode($r), "\n"; exit(isset($r['error']) ? 1 : 0); }
    if ($cmd === 'autoclose') { $sl = getenv('DESK_AC_SLEEP'); $r = acRun(!in_array('--no-qb', $argv, true), $sl !== false && $sl !== '' ? (int) $sl : 75);
        if (!in_array('--quiet', $argv, true) || $r['welcome'] || $r['agree'] || $r['stop'] || $r['errors']) echo (in_array('--quiet', $argv, true) ? date('Y-m-d H:i') . ' ' : ''), json_encode($r), "\n"; exit(0); }
    /* 14 Dec 2026 (Matthew: "if i click send 75 do i need to stay on the page for all 75 to finish", then yes: the batch on the server): the
       5-star batch's worker, php desk.php rvbatchrun <ticket>. Started by his Post tap (desk-reviews.php rvBatchKick); it only runs a batch
       ticket his own confirm wrote, one worker per batch (its lock), and posts nothing a batch ticket does not allow (rvBatchRun) */
    if ($cmd === 'rvbatchrun') exit(rvBatchRun($name));
    /* who makes proposals (2026-12-08): php desk.php propmake "Name" on|off (More has the same switch) */
    if ($cmd === 'propmake' && $name !== '' && in_array($argv[3] ?? '', ['on', 'off'], true)) {
        $who = null; foreach (jread('accounts.json', ['codes' => []])['codes'] as $a) if (strcasecmp((string) ($a['name'] ?? ''), $name) === 0) $who = (string) $a['name'];
        if ($who === null) { fwrite(STDERR, "No account named $name.\n"); exit(1); }
        if (!prMakersSet($who, $argv[3] === 'on')) { fwrite(STDERR, "Not saved.\n"); exit(1); } echo "$who makes proposals: " . $argv[3] . "\n"; exit(0); }
    /* 10 Dec .5: staff emails (desk-staffmail.php) waiting to be tried again: the 5-minute run starts this in the background (smKick) */
    if ($cmd === 'staffmail') { $r = smRetry(); if ($r['sent'] || $r['gaveup'] || $r['dropped']) echo date('Y-m-d H:i') . ' staffmail: ' . json_encode($r) . "\n"; elseif (!in_array('--quiet', $argv, true)) echo json_encode($r) . "\n"; exit(0); }
    if ($cmd === 'alerts') { $now = ctype_digit((string) getenv('DESK_NOW')) ? (int) getenv('DESK_NOW') : time();
        /* 6 Dec: the replies nobody has answered in 1 and 2 business days first (desk-inbox.php unScan), then the delivery */
        $un = []; try { $un = unScan($now); } catch (Throwable $x) { error_log('peak desk unanswered: ' . $x->getMessage()); }
        $json(alertsFlush($now) + ['unanswered' => $un]); exit(0); }
    /* the calendar answers already on the Inbox onto their tours (2026-12-02): the same pass the desk makes on load; safe to run again */
    if ($cmd === 'tourrsvp') { $json(['written' => trRsvpSync(true)]); exit(0); }
    /* Scott's calendar (2026-12-02): whether the booking links can read it now (state, why, how many busy blocks; never what they are) */
    /* Local advertisers (2026-12-02; since 2026-12-04 the review queue): the automatic lead finders (tools/finders/, the cloud machine, daily)
       hand their finds here. Reads a JSON list on stdin, [{"name", "site", "kind", "type", "link", "note", "date", "src", "why", "finder"}, ...],
       and files each one under Suggested (desk-suggest.php): Claire keeps or rejects it on the desk. Skipped: a business rejected before, a
       removed company, a sighting already on its card; one already waiting gets the new sighting added; since 9 Dec a new sighting of a
       company with a live card goes onto that card (by J.A.R.V.I.S.), never into Suggested. --dry-run says
       what it would do. Business details only, never a person. */
    if ($cmd === 'adseen-auto') {
        $rows = json_decode((string) stream_get_contents(STDIN), true); if (!is_array($rows)) { fwrite(STDERR, "a JSON list on stdin\n"); exit(2); }
        $json(sgAddMany($rows, in_array('--dry-run', $argv, true))); exit(0);
    }
    /* Suggested's look-ups before the pipeline (4 Dec later, desk-suggest.php): the ones waiting, now; Keep starts it in the background */
    /* Golf courses (9 Dec): load the collected list (tools/finders/golf-courses.cjs) onto the Golf courses tab; --go writes, else a dry run */
    if ($cmd === 'golfload') {
        $in = json_decode((string) stream_get_contents(STDIN), true); if (!is_array($in)) { fwrite(STDERR, "the golf-courses JSON on stdin\n"); exit(2); }
        $json(golfLoad($in, in_array('--go', $argv, true))); exit(0);
    }
    /* finder doubles (9 Dec, one-off): the waiting suggestions of companies with a live card go onto the card and close (desk-suggest.php sgDoubles) */
    if ($cmd === 'sgdoubles') { $json(sgDoubles(in_array('--go', $argv, true))); exit(0); }
    /* repeat advertisers (11 Dec, one-off): Claire's duplicate rejects onto their cards, then every card's note and the ranking (desk-suggest.php rpOneOff) */
    if ($cmd === 'repeatads') { $json(rpOneOff(in_array('--go', $argv, true))); exit(0); }
    /* the Suggested queue's duplicates taken out (11 Dec: the same check the finders' new finds get; desk-suggest.php sgDedupeQueue) */
    if ($cmd === 'sgdedupe') { $json(sgDedupeQueue(in_array('--go', $argv, true))); exit(0); }
    if ($cmd === 'sglookups') { $q = in_array('--quiet', $argv, true); $r = sgRun($q); if (!in_array('--quiet', $argv, true)) $json($r); exit(0); }
    if ($cmd === 'calcheck') { $x = bkCalState(); $json(['on' => $x['on'], 'host' => $x['name'], 'state' => $x['state'], 'why' => $x['why'], 'busyBlocks' => count($x['busy'])]); exit(0); }
    /* the daily missed-lead check (11 Dec, desk-inbox.php inMisses): shared-Inbox emails from a domain an automated email went to; read only */
    if ($cmd === 'inboxmisses') {
        $m = inMisses(); if (empty($m['ok'])) { fwrite(STDERR, $m['error'] . "\n"); exit(1); }
        if (in_array('--json', $argv, true)) { $json($m['misses']); exit(0); }
        if (!$m['misses']) { echo "No misses: no shared-Inbox email from a domain an automated email went to.\n"; exit(0); }
        foreach ($m['misses'] as $x) echo $x['date'], ' | ', $x['from'], ' | ', $x['subject'], ' | claimed: ', $x['claimed'] !== '' ? $x['claimed'] : 'nobody', ' | replied: ', $x['replied'] ? implode(', ', $x['replied']) : 'nobody', "\n";
        exit(0);
    }
    if ($cmd === 'sentlook') { $r = inSentLook(true); $json($r); exit(empty($r['ok']) ? 1 : 0); }   /* 12 Dec: read both Sent Items now (read only) */
    if ($cmd === 'inboxcount') { $json(inCounts() + ['myleads' => inMyCounts()]); exit(0); }
    /* the bounce check (2026-12-02, desk-inbox.php inSweep): every undeliverable notice not checked yet, now (the Inbox runs it when read) */
    if ($cmd === 'inbox-bounces') { $json(['ok' => true] + inSweep(true)); exit(0); }
    if ($cmd === 'rebuild') { foreach (['sponsor', 'expo'] as $w) echo "$w: rebuilt from the lists and " . rebuild($w) . " log rows\n"; exit(0); }
    /* the counts a migration or deploy is checked against */
    if ($cmd === 'check') {
        $o = [];
        foreach (['sponsor', 'expo'] as $w) {
            $R = recs($w); $st = []; $ct = 0; $tc = 0; $own = 0;
            foreach ($R as $r) { $st[$r['stage']] = ($st[$r['stage']] ?? 0) + 1; $ct += count($r['contacts'] ?? []) + count($r['added'] ?? []); $tc += count($r['touches'] ?? []); if ($r['owner'] !== '') $own++; }
            ksort($st);
            $o[$w] = ['companies' => count($R), 'removed' => count(array_filter($R, fn($r) => !empty($r['off']))), 'contacts' => $ct, 'touches' => $tc, 'owned' => $own, 'stages' => $st,
                'tours' => count(toursOf($w)), 'logRows' => count(logRows(W($w)['log']))];
        }
        $json($o); exit(0);
    }
    if (in_array($cmd, ['emailed', 'replied', 'bounced'], true) && in_array($name, ['sponsor', 'expo'], true) && ($argv[3] ?? '') !== '') {
        [$a3, $a4, $a5] = [(string) $argv[3], (string) ($argv[4] ?? ''), (string) ($argv[5] ?? '')];
        $r = $cmd === 'emailed' ? deskEmailed($name, $a3, $a4, $a5) : ($cmd === 'replied' ? deskReplied($name, $a3, $a4, $a5) : deskBounced($name, $a3, $a4, $a5));
        $json($r); exit($r['ok'] ? 0 : 1);
    }
    /* remove one person from a card, from the server (2026-11-18, Matthew's test contact on Coca-Cola): the same row as the card's Remove.
       --dnc-off also takes off a Don't contact mark that only the test set; --dry-run shows the rows and writes nothing. */
    if ($cmd === 'contactdel' && in_array($name, ['sponsor', 'expo'], true) && ($argv[3] ?? '') !== '' && ($argv[4] ?? '') !== '') {
        $bi = array_search('--by', $argv, true); $by = $bi !== false ? clean($argv[$bi + 1] ?? '', 60) : ''; if ($by === '') $by = 'Desk admin';
        [$cid, $ckey] = [(string) $argv[3], (string) $argv[4]];
        $res = withLock(function () use ($name, $cid, $ckey, $by, $argv) {
            sync($name, true); $R = recs($name)[$cid] ?? null; if (!$R) return ['ok' => false, 'error' => 'No such lead.'];
            $now = time(); $row = contactDelRow($name, $R, $ckey, 0, $by, $now); if (!$row) return ['ok' => false, 'error' => 'No such contact on this card.'];
            $rows = [];
            if (in_array('--dnc-off', $argv, true) && isset(($R['dnc'] ?? [])[$ckey])) $rows[] = ['t' => W($name)['T']['dnc'], 'id' => $cid, 'key' => $ckey, 'on' => false, 'why' => '', 'by' => $by, 'at' => $now];
            $rows[] = $row;
            if (in_array('--dry-run', $argv, true)) return ['ok' => true, 'dry' => true, 'rows' => $rows];
            commit($name, $rows); return ['ok' => true, 'rows' => $rows];
        });
        $json($res); exit($res['ok'] ? 0 : 1);
    }
    /* J.A.R.V.I.S. does a person's desk work (2026-11-21, Matthew: "The goal is to have jarvis handle a lot of the tasks that they would reach
       out to me about"): one desk action as that person, through the same code as their button, with their role and its limits:
         php desk.php as "<Name>" <action> < body.json        (prints the action's answer as JSON; exit 0 when ok)
       Every row it writes carries via: "J.A.R.V.I.S." (desk-store.php commit). Never here, whoever asks (exit 3, "REFUSED: ..."): sending any
       email (desk emails, retries, tour confirmations, Inbox replies, tests), the booking-link and tour-confirmation and desk settings, the
       email sender's own calls, prices and money (packages, proposals, signed deals, sponsors added as signed, profit and loss), paid look-ups
       (Hunter), and a person's devices, alerts and calendar link. A tour booked, moved or cancelled through here never emails the visitor. */
    if ($cmd === 'as' && $name !== '' && ($argv[3] ?? '') !== '') {
        $act = (string) $argv[3]; $who = null;
        foreach (jread('accounts.json', ['codes' => []])['codes'] as $a) if (strcasecmp((string) ($a['name'] ?? ''), $name) === 0) $who = $a;
        $refuse = function (string $m) { echo 'REFUSED: ', $m, "\n"; exit(3); };
        if (!$who || (string) $who['name'] === 'Claude Check') $refuse('no desk account named ' . $name);
        $NO = ['dmsend' => 'sending an email', 'dmretry' => 'sending an email', 'osend' => 'sending an email', 'myset' => 'a person\'s email settings', 'tourmail' => 'sending a tour confirmation', 'tourmailtest' => 'sending a test email', 'inboxreply' => 'sending an email reply', 'inboxcompose' => 'sending an email',
            'dmset' => 'the desk email settings', 'bookset' => 'the booking-link rules', 'bookgeneric' => 'the booking links', 'booklink' => 'the booking links', 'tourmailset' => 'the tour confirmation settings', 'settings' => 'the desk settings', 'adsteam' => 'who sees the Local advertisers',
            'emailed' => 'the email sender\'s records', 'emailreply' => 'the email sender\'s records', 'emailbounce' => 'the email sender\'s records',
            'packages' => 'prices and packages', 'proposal' => 'prices in a proposal', 'signed' => 'a signed deal\'s money', 'sponsor' => 'a signed deal\'s money', 'pl' => 'profit and loss',
            'pushsub' => 'a person\'s devices', 'pushunsub' => 'a person\'s devices', 'alertset' => 'a person\'s alerts', 'alerttest' => 'a person\'s alerts', 'callink' => 'a person\'s calendar link', 'pushkey' => 'the alert key',
            'dealsave' => 'prices in a deal', 'dealterms' => 'changing a proposal\'s terms', 'dealapprove' => 'approving a price', 'dealsign' => 'signing a deal', 'dealmail' => 'sending an email', 'dealdel' => 'deals', 'dealset' => 'the deal settings', 'dealpaid' => 'payments', 'dealpayqb' => 'QuickBooks', 'dealpayday' => 'payments', 'dealrestinv' => 'payments', 'dealpay' => 'payments and QuickBooks', 'dealpaycheck' => 'payments and QuickBooks', 'dealpaymail' => 'payments and QuickBooks', 'dealopstart' => 'the Operational Start Date', 'achswitch' => 'automatic ACH pulls', 'achstop' => 'automatic ACH pulls', 'achresume' => 'automatic ACH pulls', 'achrecoff' => 'automatic ACH pulls', 'dealauto' => 'the automatic welcome and agreement', 'propset' => 'who makes proposals', 'qboconnect' => 'QuickBooks', 'qbodisconnect' => 'QuickBooks', 'qboitems' => 'QuickBooks', 'dealsig' => 'a signature', 'dealcopyhtml' => 'a signed agreement', 'mybook' => 'that', 'mytick' => 'that',
            'hiredel' => 'removing a candidate', 'ctsend' => 'sending a contract', 'ctvoid' => 'contracts', 'cthold' => 'contracts', 'ctretpl' => 'contracts', 'ctviewsours' => 'contracts', 'ctpost' => 'sending the signed copy or the welcome package', 'ctdealpost' => 'sending the receipt or the welcome package', 'ctset' => 'the contract settings', 'cttplsave' => 'the sponsorship agreement', 'cttplread' => 'the sponsorship agreement', 'ctfile' => 'a signed agreement', 'ctadopt' => 'Peak’s signature', 'ccopen' => 'signing a contract (the countersigner’s own, in the Peak app)', 'cclist' => 'the Contracts page', 'ccpdf' => 'a signed agreement',
            'comm' => 'Matthew\'s commissions', 'commset' => 'Matthew\'s commissions', 'agr' => 'Matthew\'s agreements', 'agrsign' => 'Matthew\'s agreements', 'agrpdf' => 'Matthew\'s agreements', 'agrsend' => 'Matthew\'s agreements',   /* 17 Dec: desk-commissions.php, his own page only */
            'signin' => 'signing in', 'signout' => 'signing out', 'jvsend' => 'the chat', 'jvclose' => 'the chat', 'jvlist' => 'the chat', 'jvfile' => 'the chat', 'calfeed' => 'the calendar feed', 'inboxfile' => 'downloads'];
        $body = json_decode((string) stream_get_contents(STDIN), true); $body = is_array($body) ? $body : [];
        /* Closing a sponsor for Matthew (4 Dec 2026, Matthew: "Id rather not have to set it up all the time ... give you more control"): as Matthew's
           own login only, J.A.R.V.I.S. may build a proposal (dealsave), record a payment he reports (dealpaid), mark a welcome sent outside the
           desk (ctdealpost outside), and, only with his words for THAT send (--go "<his words>"), send the welcome or the contract to sign
           (ctdealpost, ctsend). His words are kept on the contract and in the deals log. Prices below the floor still wait for his own tap
           (dealapprove stays refused), and the contract settings, Peak's signer and QuickBooks stay his. 4 Dec night (Matthew: "go ahead and
           change that rule"): the agreement's wording too (cttplsave), only with his words for that change, kept on the new version. */
        /* 8 Dec 2026 (Matthew: "I approve changing the Peak desk so J.A.R.V.I.S. can make QuickBooks deposit and first-payment pay links and email them, with my
           words logged on each send"): make the invoice (dealpay) and email its link (dealpaymail) only with his words for that send; whether it is paid (dealpaycheck) any time. */
        /* 8 Dec 2026 evening (Matthew: "You have my permossion to send emails from the desk"): as his own login, J.A.R.V.I.S. may send desk emails
           (answer an inbox email, write a new one, email from a card), each only with his words for that send (--go), logged like the rest. */
        $PREP = ['inboxreply' => true, 'inboxcompose' => true, 'dmsend' => true, 'dealauto' => true, 'dealctf' => false, 'dealpay' => true, 'dealpaymail' => true, 'dealpaycheck' => false, 'dealsave' => false, 'dealpaid' => false, 'ctdealpost' => true, 'ctsend' => true, 'cttplsave' => true, 'dealdel' => true, 'ctretpl' => true, 'dealpayday' => true, 'ctviewsours' => true, 'ctvoid' => true, 'cthold' => true, 'dealterms' => true, 'dealopstart' => true];   /* 9 Dec (Matthew: "change prices and duration within the app"): Change terms, on his words for that change */   /* 7 Dec (Matthew: "yes change the rule so you can void test links"): ctvoid only for a link whose proposal was removed (desk-contracts.php ctVoid), on his words */   /* dealdel: removing a proposal (even one with a test payment on it), on his words (4 Dec night) */
        $gi = array_search('--go', $argv, true); $go = $gi !== false ? trim((string) ($argv[$gi + 1] ?? '')) : '';
        if (strcasecmp($name, 'Matthew Sharpe') === 0 && isset($PREP[$act])) {
            $sends = $PREP[$act] && !($act === 'ctdealpost' && (!empty($body['outside']) || !empty($body['preview'])));
            if ($act === 'dealterms' && mb_strlen($go) < 3) $refuse('changing the terms needs Matthew\'s own words for this change: --go "<what he said>"');
            if ($sends && mb_strlen($go) < 3) $refuse(($act === 'cttplsave' ? 'changing the agreement' : ($act === 'dealdel' ? 'removing a proposal' : ($act === 'dealpayday' ? 'correcting a payment day' : ($act === 'ctretpl' ? 'changing an open link' : ($act === 'ctvoid' ? 'voiding a link' : ($act === 'cthold' ? 'putting a contract on hold or taking it off' : ($act === 'dealauto' ? 'the automatic welcome and agreement' : 'sending'))))))) . ' needs Matthew\'s own words for this ' . ($act === 'send' ? 'send' : ($act === 'ctsend' || $act === 'ctdealpost' ? 'send' : 'change')) . ': --go "<what he said>"');
            define('DESK_PREP', true); if ($sends) define('DESK_GO', mb_substr($go, 0, 300));
        } elseif ($act === 'inboxreply' && in_array('--matthew-said-go', $argv, true) && mb_strlen($go) >= 3) {
            /* 12 Dec 2026 (Matthew: "yes send it as bria", then "allow the change"; Bria asked him to send her Dart Wars reply as her): an Inbox
               reply as a named seller, with that seller's signature, only with Matthew's words for THAT send (--go) and --matthew-said-go */
            define('DESK_PREP', true); define('DESK_GO', mb_substr('Matthew: ' . $go, 0, 300));
        } elseif (isset($NO[$act])) $refuse($NO[$act] . ' stays with Matthew');
        /* 12 Dec 2026 (the week's access review): an allow-list, not only the never list above. What this path is for (jarvis-peak-prompt.md:
           a person's own desk work; jv-look.php: the QR maker and Peak numbers) and nothing else; an action added to the desk later is refused
           here until it is put on this list. Matthew's own --go sends ($PREP) and the seller's Inbox reply on his words are let through above. */
        elseif (!in_array($act, DESK_AS_OK, true)) $refuse('"' . $act . '" is not one of the desk actions J.A.R.V.I.S. runs for a person; it stays with them or Matthew');
        if ($act === 'scan' && !empty($body['hunter'])) $refuse('paid look-ups (Hunter) stay with Matthew');
        if (in_array($act, ['tour', 'tourmove', 'tourdel'], true)) $body['mail'] = false;   /* never an email from here */
        $read = in_array($act, ['data', 'inbox', 'inboxone', 'myleads', 'tourpreview', 'dmpreview', 'eodpreview', 'numbers', 'thlist'], true);   /* numbers: Peak numbers, read only (5 Dec); thlist: Tours on the home, read only (11 Dec) */
        if ($read) foreach ($body as $k => $v) if (is_scalar($v)) $_GET[$k] = (string) $v;
        define('DESK_VIA', 'J.A.R.V.I.S.');
        try { $r = handleIn($act, !$read, $body, (string) $who['name'], (string) $who['role']); $json($r); exit(empty($r['ok']) ? 1 : 0); }
        catch (DeskFail $e) { $json(['ok' => false, 'error' => $e->getMessage(), 'code' => $e->getCode()]); exit(1); }
    }
    fwrite(STDERR, "usage: php desk.php as \"Name\" <action> < body.json | addaccount \"Name\" admin|seller|expo|research|outreach|apps | setrole \"Name\" <role> | setapps \"Name\" qr,numbers,emails:view|full,posts:view|full|draft|none | setdesk \"Name\" leads=all|mine props=all|credited|own matt=hide|show | removeaccount \"Name\" [--go] | homeapp emails|posts on|off | qrimport < payload.json | numbersimport < numbers.json [--dry-run] | homesummary \"Name\" | newcode \"Name\" | servicekey \"Name\" | rescan [n] | scan <lead id> [--hunter] | lookups [n] [--backfill [--dry-run]] | rebuild | check | emailed sponsor|expo <id> <to> [subject] | replied sponsor|expo <id> <from> [note] | bounced sponsor|expo <id> <to> [note] | contactdel sponsor|expo <id> <person key> [--dnc-off] [--dry-run] [--by \"Name\"]\n");
    exit(1);
}

/* ---- the web ---- */
const VA_READS = ['data', 'tourpreview', 'dmpreview', 'eodpreview', 'numbers'];   /* 7 Dec: the POSTs that only read, allowed while seeing someone's desk */
/* 13 Dec 2026: the home screen's own apps, where an apps account (Tyler, Cammie) is seen too (see X-View-As in handle) */
function vaApps(): array { return array_merge(QR_ACTIONS, NUMBERS_ACTIONS, RV_ACTIONS, CC_ACTIONS, DS_ACTIONS, TH_ACTIONS, ['howto']); }
final class DeskFail extends Exception {}
final class DeskLocked extends Exception { public function __construct(string $m, public array $claim) { parent::__construct($m); } }
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store'); header('X-Content-Type-Options: nosniff');
function out(array $a): void { echo json_encode($a, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE); exit; }
function fail(string $m, int $code = 400): void { throw new DeskFail($m, $code); }
$action = (string) ($_GET['action'] ?? '');
$isPost = $_SERVER['REQUEST_METHOD'] === 'POST';
$body = $isPost ? (json_decode((string) file_get_contents('php://input'), true) ?: []) : [];
try { out(handle($action, $isPost, is_array($body) ? $body : [])); }
catch (DeskFail $e) { http_response_code($e->getCode() ?: 400); out(['ok' => false, 'error' => $e->getMessage()]); }
catch (Throwable $e) { error_log('peak desk: ' . $e->getMessage() . ' @' . $e->getFile() . ':' . $e->getLine()); http_response_code(500); out(['ok' => false, 'error' => 'The desk hit a problem. Try again.']); }

function handle(string $action, bool $isPost, array $body): array {
    /* the Peak email sender: a key instead of a sign-in (2026-11-17) */
    $key = (string) ($_SERVER['HTTP_X_DESK_KEY'] ?? '');
    if ($key !== '' && in_array($action, ['emailed', 'emailreply', 'emailbounce'], true)) {
        if (!$isPost) fail('POST required', 405);
        $svc = jread('service-keys.json', [])[keyHash($key)] ?? null; if (!$svc) fail('That key did not work.', 401);
        return service($action, $body, (string) $svc['name']);
    }
    /* a person's calendar (2026-11-18, Sixfold's walk feed): Google and Apple fetch it themselves, so the link carries the person and a token */
    if ($action === 'calfeed') calFeed((string) ($_GET['p'] ?? ''), (string) ($_GET['t'] ?? ''));
    /* the sponsor's copy of a signed agreement (2026-11-30): the link in the email a seller sends on a tap carries its own signed token */
    if ($action === 'dealcopy') dlCopyServe((string) ($_GET['d'] ?? ''), (string) ($_GET['token'] ?? ''));
    if ($isPost && ($_SERVER['HTTP_X_DESK'] ?? '') !== '1') fail('Bad request.', 400);   /* a plain form post from another site cannot set this header */

    /* ---- sign-in ---- */
    $ip = (string) ($_SERVER['REMOTE_ADDR'] ?? '');
    if ($action === 'signin') {
        if (!$isPost) fail('POST required', 405);
        $tries = jread('tries.json', []); $now = time();
        $mine = array_values(array_filter($tries[$ip] ?? [], fn($t) => $t > $now - 900));
        if (count($mine) >= 10) fail('Too many tries. Wait 15 minutes.', 429);
        /* the whole desk pauses after 100 wrong codes in an hour from anywhere, so many addresses can't share the guessing (security check 2026-10-25) */
        $recent = 0; foreach ($tries as $k => $ts) { $tries[$k] = array_values(array_filter((array) $ts, fn($t) => $t > $now - 3600)); if (!$tries[$k]) unset($tries[$k]); else $recent += count($tries[$k]); }
        if ($recent >= 100) fail('Sign-in is paused for a while after too many wrong codes. Try again later.', 429);
        $code = preg_replace('/\D/', '', (string) ($body['code'] ?? ''));
        $acc = jread('accounts.json', ['codes' => []]); $a = $acc['codes'][codeHash($code)] ?? null;
        if (!$a || strlen($code) !== 6) { $mine[] = $now; $tries[$ip] = $mine; jwrite('tries.json', $tries); fail('That code did not work.', 401); }
        $tok = bin2hex(random_bytes(24)); $ses = jread('sessions.json', []);
        foreach ($ses as $k => $s) if (($s['at'] ?? 0) < $now - sesDays((string) ($s['name'] ?? '')) * 86400) unset($ses[$k]);
        $ses[hash('sha256', $tok)] = ['name' => $a['name'], 'role' => $a['role'], 'at' => $now]; jwrite('sessions.json', $ses);
        sesCookie($tok, (string) $a['name'], $now);
        if (deskOwnerLib()) ownClearOut('peak-desk');   /* 12 Dec 2026: signed in here with a code, the "signed out here" mark goes */
        actNote((string) $a['name'], '');   /* 9 Dec: first sign-in, if not known yet */
        return ['ok' => true, 'name' => $a['name'], 'role' => $a['role']];
    }
    $ses = jread('sessions.json', []); $tokH = hash('sha256', (string) ($_COOKIE['peakdesk'] ?? '')); $me = $ses[$tokH] ?? null;
    /* Passkey (12 Dec 2026, Matthew: "being able to sign into the homepage should make it so no codes are needed"): his Face ID / fingerprint
       sign-in on the Traverse home (owner-signin/owner.php, anchor passkey) opens the Peak app as his own account with no code: a session on
       his one admin account here, tagged with that passkey sign-in, which ends when it ends (Sign out everywhere, the passkey removed). Only
       Matthew Sharpe's own account; nobody else's sign-in changes. Signing out here leaves the "signed out here" mark, so he is not signed
       straight back in from this browser for 12 hours or until he signs in here with his code. */
    if ($me && !empty($me['pk']) && !(deskOwnerLib() && ownMintOk($me))) { unset($ses[$tokH]); jwrite('sessions.json', $ses); $me = null; }
    if (!$me && $action !== 'signout' && deskOwnerLib() && ownAnchor('peak-desk', ['peak-desk', 'jarvis']) === 'passkey') {
        $mine = array_values(array_filter((array) (jread('accounts.json', ['codes' => []])['codes'] ?? []), fn($a) => is_array($a) && ($a['name'] ?? '') === 'Matthew Sharpe' && ($a['role'] ?? '') === 'admin'));
        $tag = ownMintTag();
        if (count($mine) === 1 && $tag) {
            $now = time(); $tok = bin2hex(random_bytes(24)); $tokH = hash('sha256', $tok);
            $me = $ses[$tokH] = ['name' => 'Matthew Sharpe', 'role' => 'admin', 'at' => $now] + $tag; jwrite('sessions.json', $ses);
            sesCookie($tok, 'Matthew Sharpe', $now); $_COOKIE['peakdesk'] = $tok;
        }
    }
    if (!$me) fail('Signed out.', 401);
    /* 30 Nov (review item 5): a session ends on time (60 days, Matthew a year from his last use), not only at someone's next sign-in */
    if ((int) ($me['at'] ?? 0) < time() - sesDays((string) ($me['name'] ?? '')) * 86400) {
        unset($ses[$tokH]); jwrite('sessions.json', $ses); setcookie('peakdesk', '', ['expires' => 1, 'path' => '/']); fail('Signed out.', 401);
    }
    /* Matthew stays signed in (2026-11-13: "i also need to stay logged in"): a year from his last use, renewed at most once a day */
    if (sesDays((string) $me['name']) > 60 && (int) ($me['at'] ?? 0) < time() - 86400) {
        $ses[$tokH]['at'] = time(); jwrite('sessions.json', $ses); sesCookie((string) $_COOKIE['peakdesk'], (string) $me['name'], time());
    }
    $ME = (string) $me['name']; $ROLE = (string) ($me['role'] ?? '');
    if ($action !== 'signout' && $action !== 'homego') actNote($ME, actWhat($action));   /* 9 Dec: last active (the real sign-in, before See through their eyes); homeGo notes its app */
    if ($action === 'signout') { unset($ses[$tokH]); jwrite('sessions.json', $ses); setcookie('peakdesk', '', ['expires' => 1, 'path' => '/']);
        if (inIsOwner($ME) && deskOwnerLib()) ownSignedOut('peak-desk');   /* 12 Dec 2026: his passkey does not sign him straight back in here */
        return ['ok' => true]; }
    /* See through their eyes (7 Dec 2026, Matthew: "See through their eyes", Matthew only). His page sends X-View-As: <account> and the desk
       answers as that person: their role, their scope, their Home, Leads, Inbox and proposals. Only when the real sign-in is Matthew's; the
       header means nothing on anyone else's. Look only: every POST but the reads below is refused (409, why viewing); "Make changes" on the
       page sends its POSTs without the header, so they run as Matthew himself. Never through J.A.R.V.I.S. (php desk.php as has no header). */
    /* 11 Dec 2026 (Matthew: "give me the ability inside my home page to view other people's home pages similar to how I do with other
       applications"): viewaslist?home=1 is the Peak home's picker: everyone with a Peak sign-in, the Peak apps accounts (Tyler, Cammie...)
       included; and X-View-As on an apps account answers the home screen's own read (me) only, look only, like the desk. */
    $REAL = $ME;
    if ($action === 'viewaslist') {
        if (!inIsOwner($ME) || defined('DESK_VIA')) fail('Only Matthew sees through other people\'s eyes.', 403);
        $home = (string) ($_GET['home'] ?? '') === '1';
        $L = []; foreach ((array) (jread('accounts.json', ['codes' => []])['codes'] ?? []) as $a) { $n = (string) ($a['name'] ?? ''); $r = (string) ($a['role'] ?? '');
            if ($n === '' || ($r === APPS_ROLE && !$home) || inIsOwner($n)) continue; $L[strtolower($n)] = ['name' => $n, 'role' => $r]; }
        ksort($L); return ['ok' => true, 'people' => array_values($L)];
    }
    $VA = trim((string) ($_SERVER['HTTP_X_VIEW_AS'] ?? ''));
    if ($VA !== '' && inIsOwner($ME)) {
        /* 13 Dec 2026 (Matthew: "build in an options so that I can click on apps in their homepage so i can see what they see inside the apps"):
           an apps account (Tyler, Cammie) is seen in its apps too (QR codes, Peak numbers, Review replies, Contracts, Tours, the Design
           studio); the desk itself still answers it 403 (handleIn), as it does them. Look only as before: every POST but VA_READS is 409 */
        $who = null; foreach ((array) (jread('accounts.json', ['codes' => []])['codes'] ?? []) as $a) if (strcasecmp((string) ($a['name'] ?? ''), $VA) === 0 && (($a['role'] ?? '') !== APPS_ROLE || $action === 'me' || in_array($action, vaApps(), true))) { $who = $a; break; }
        if (!$who) fail('There is no desk account called ' . mb_substr($VA, 0, 40) . '.', 404);   /* an apps account (Tyler, Cammie...) has a Peak home and its apps, no desk */
        if ($isPost && !in_array($action, VA_READS, true)) {
            if ($action === 'folds') return ['ok' => true, 'saved' => false, 'viewing' => true];   /* what is open on their page is theirs: never saved from here */
            http_response_code(409); return ['ok' => false, 'why' => 'viewing', 'error' => 'You are looking at ' . $who['name'] . '\'s desk: look only. Turn on Make changes to do this as yourself.'];
        }
        define('DESK_VIEWER', $ME); $ME = (string) $who['name']; $ROLE = (string) $who['role'];
    }
    /* 17 Dec 2026: My commissions (desk-commissions.php), Matthew's own sign-in only: never while seeing someone's home, never anyone else (403) */
    if (in_array($action, CM_ACTIONS, true)) return cmAction($action, $isPost, $body, $REAL, $ME);
    /* 17 Dec 2026: My agreements (desk-agreement.php), Matthew's own sign-in only, the same way (403 for everyone else, See someone's home, J.A.R.V.I.S.) */
    if (in_array($action, AG_ACTIONS, true)) return agAction($action, $isPost, $body, $REAL, $ME);
    if ($action === 'me') return ['ok' => true, 'name' => $ME, 'role' => $ROLE, 'tiles' => homeTiles($ME, $ROLE), 'summary' => homeSummary($ME), 'build' => BUILD]
        + (defined('DESK_VIEWER') ? ['viewing' => true] : []) + (inIsOwner($REAL) && !defined('DESK_VIA') ? ['canView' => true] : []);   /* 11 Dec: the home's See someone's home, Matthew only */   /* 5 Dec: the home screen's tiles and (5 Dec night) its summary card */
    /* 14 Dec 2026 (build jv-chips-brief): the chat's sign-in brief, read only, the person's own (desk-brief.php); the page only, never php desk.php as */
    if ($action === 'jvbrief') { if ($isPost) fail('GET only.', 405); return jvBrief($ME, $ROLE); }
    if ($action === 'homego') return homeGo($isPost, $body, $ME, $ROLE);   /* 5 Dec night: a view-only handoff to Member emails & texts or Posts (desk-qr.php); the page only, never php desk.php as */
    if ($action === 'homedocs') return homeDocs($isPost, $ME);   /* 9 Dec: Documents, Matthew only (desk-qr.php homeDocs); the page only, never php desk.php as */
    if ($action === 'homesitereview') return homeSiteReview($isPost, $ME);   /* 16 Dec: Website review, Cammie's handoff into the mock while Matthew's switch is on (desk-qr.php); the page only */
    if ($action === 'srteam') return srTeamAction($isPost, $body, $ME);   /* 16 Dec: Matthew's Website review switch for Cammie, his own login only (desk-qr.php) */
    if (in_array($action, RV_ACTIONS, true)) return rvAction($action, $isPost, $body, $ME, $ROLE);   /* 9 Dec: Review replies (desk-reviews.php); the page only, never php desk.php as */
    if (in_array($action, CC_ACTIONS, true)) return ccAction($action, $isPost, $body, $ME, $ROLE);   /* 10 Dec: Contracts in the Peak app (desk-cosign.php); the page only, never php desk.php as */
    if (in_array($action, DS_ACTIONS, true)) return dsAction($action, $isPost, $body, $ME, $ROLE);   /* 10 Dec .6/.7: the Design studio (desk-design.php), Matthew only; the page only, never php desk.php as */
    return handleIn($action, $isPost, $body, $ME, $ROLE);
}
/* everything after the sign-in: the page's calls, and (2026-11-21) J.A.R.V.I.S. doing a person's desk work from the server (php desk.php as) */
function handleIn(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (in_array($action, RV_ACTIONS, true)) fail('Review replies are on Matthew’s own page only, never through J.A.R.V.I.S.', 403);   /* 9 Dec: J.A.R.V.I.S. drafts, never posts */
    if (in_array($action, CC_ACTIONS, true)) fail('Contracts in the Peak app are the person’s own, from the page, never through J.A.R.V.I.S.', 403);   /* 10 Dec: signing is the countersigner's own */
    if (in_array($action, DS_ACTIONS, true)) fail('The Design studio is Matthew’s own, from the page, never through J.A.R.V.I.S.', 403);   /* 10 Dec .6/.7 */
    if (in_array($action, CM_ACTIONS, true)) fail('My commissions is Matthew’s own page, never through J.A.R.V.I.S.', 403);   /* 17 Dec */
    if (in_array($action, AG_ACTIONS, true)) fail('My agreements is Matthew’s own page, never through J.A.R.V.I.S.', 403);   /* 17 Dec */
    if (in_array($action, TH_ACTIONS, true)) return thAction($action, $isPost, $body, $ME, $ROLE);   /* 11 Dec: Tours on the home screen, read only (desk-tours-home.php) */
    /* last active (9 Dec 2026): Matthew's own login only, never while seeing someone's desk, never through J.A.R.V.I.S. */
    if ($action === 'active') {
        if (!moreOk($ME, $ROLE) || defined('DESK_VIA') || defined('DESK_VIEWER')) fail('Only Matthew sees when people were last active.', 403);
        return ['ok' => true, 'people' => actOut()];
    }
    /* the QR maker (2026-12-05, desk-qr.php): admins and the people given the app, whatever their desk role; 403 for everyone else */
    if (in_array($action, QR_ACTIONS, true)) return qrAction($action, $isPost, $body, $ME, $ROLE);
    /* the Peak apps account (2026-12-05 night, Tyler and Cammie): the home screen and its apps, no sponsor desk. Peak numbers (numbersAction
       checks the app) and the QR maker (above) are all it may reach: the data, the Inbox, tours and booking, the chat, files, settings,
       alerts and the calendar are 403, from the page and through php desk.php as */
    /* 2026-12-09 (Matthew: "yes add jarvis to the peak homepage for everyone"): and the J.A.R.V.I.S. chat, from the page only (never through
       php desk.php as). Its conversations are marked act: the session may use only the QR maker's own buttons as them (jv-tools/jv-look.php) */
    if (in_array($ROLE, [APPS_ROLE, 'research', 'outreach'], true) && in_array($action, ['jvlist', 'jvsend', 'jvclose', 'jvfile'], true) && !defined('DESK_VIA')) return jvAction($action, $isPost, $body, $ME, $ROLE);   /* research and outreach (Claire, Bria): ask mode */
    /* How to use (12 Dec 2026, Matthew: "in each app that weve built there needs to be a how to use pdf with pictures"): the guides as PDFs from
       the desk data (howto/, never served on their own). seller: every sign-in; admin (the Peak home and its tools): admins and the Peak apps account */
    if ($action === 'howto') {
        /* 13 Dec 2026 (Matthew: QR codes, Review replies and the Design studio each get their own guide): qr, reviews, design, for any sign-in */
        $k = (string) ($_GET['k'] ?? 'seller'); $f = ['seller' => 'peak-desk-how-to.pdf', 'admin' => 'peak-admin-how-to.pdf', 'qr' => 'peak-qr-how-to.pdf', 'reviews' => 'peak-reviews-how-to.pdf', 'design' => 'peak-design-how-to.pdf'][$k] ?? '';
        if ($k === 'admin' && !in_array($ROLE, ['admin', APPS_ROLE], true)) fail('That guide is for Peak admins.', 403);
        $path = DATA_DIR . '/howto/' . $f;
        if ($f === '' || !is_file($path)) { http_response_code(404); header_remove('Content-Type'); header('Content-Type: text/plain; charset=utf-8'); echo 'Not found.'; exit; }
        header_remove('Content-Type'); header('Content-Type: application/pdf'); header('Cache-Control: private, no-store'); header('X-Content-Type-Options: nosniff');
        header('Content-Disposition: inline; filename="' . $f . '"'); header('Content-Length: ' . filesize($path)); readfile($path); exit;
    }
    if ($ROLE === APPS_ROLE && !in_array($action, NUMBERS_ACTIONS, true)) fail('This account has the Peak apps only, not the sponsor desk.', 403);
    /* who makes proposals (2026-12-08, Matthew): a switch per person in More, his own login only (never through J.A.R.V.I.S.) */
    if ($action === 'propset') {
        if (!moreOk($ME, $ROLE) || defined('DESK_VIA')) fail('Only Matthew changes who makes proposals, on his own desk login.', 403);
        if (!$isPost) fail('POST required', 405);
        $who = null; foreach (prMakersOut() as $p) if (strcasecmp($p['name'], trim((string) ($body['who'] ?? ''))) === 0) $who = $p['name'];
        if ($who === null) fail('No such person on the desk.', 404);
        if (!prMakersSet($who, !empty($body['on']))) fail('Not saved.', 500);
        return ['ok' => true, 'propMakers' => prMakersOut()];
    }
    /* Local advertisers private (2026-12-04, Matthew): the switch is his own, on his own login (never through J.A.R.V.I.S.) */
    if ($action === 'adsteam') {
        if (!inIsOwner($ME) || defined('DESK_VIA')) fail('Only Matthew opens this up, on his own desk login.', 403);
        if (!$isPost) fail('POST required', 405);
        /* 7 Dec 2026: per person too ("who"); either one can come alone, the other stays as it was */
        $t = adsTeam(); $who = $t['who'];
        if (array_key_exists('who', $body)) { $ok = adsPeople(); $who = [];
            foreach ((array) $body['who'] as $n) foreach ($ok as $p) if (strcasecmp(trim((string) $n), $p) === 0) $who[$p] = 1;
            $who = array_keys($who); }
        $a = ['on' => array_key_exists('on', $body) ? !empty($body['on']) : $t['on'], 'who' => $who, 'by' => $ME, 'at' => time()]; if (!jwrite('ads-team.json', $a)) fail('Not saved.', 500);
        return ['ok' => true, 'ads' => $a];
    }
    /* while it is off, the Local advertisers cards do not exist for anyone but Matthew and Claire's accounts (recs() leaves them out), and
       nobody else adds one or works the Suggested finds */
    $adsSee = adsSees($ME, $ROLE); adsHide($adsSee ? null : adsHiddenIds($ME));
    /* 28 Dec 2026 (Matthew on Valeria Mena: "Make sure she cant see my leads"): setdesk matt=hide leaves his cards out on the server, the same
       way as the hidden Local advertisers: the data, every action on them (No such lead.), counts, tours, proposals, deals, contracts */
    if (!inIsOwner($ME) && deskSee($ME)['matt'] === 'hide') adsHide(($GLOBALS['DESK_ADS_HIDE'] ?? []) + mattIds());
    if (!$adsSee && ($action === 'adseen' || in_array($action, SG_ACTIONS, true))) fail('Local advertisers are not open to this account yet.', 403);
    /* Peak numbers (2026-12-05, desk-numbers.php): admins and the people given the app; 403 for everyone else. After the line above, so
       its Sponsors counts leave out the Local advertisers this person can't see */
    if (in_array($action, NUMBERS_ACTIONS, true)) return numbersAction($action, $isPost, $ME, $ROLE);
    /* what is open on the page (2026-12-02): every account keeps its own; the read-only Claude Check keeps nothing */
    if ($action === 'folds') {
        if (!$isPost) fail('POST required', 405);
        if ($ME === 'Claude Check' || defined('DESK_VIA')) return ['ok' => true, 'saved' => false];
        $x = foldsSave($ME, is_array($body['set'] ?? null) ? array_slice($body['set'], 0, 60, true) : []); if (isset($x['error'])) fail($x['error'], 500);
        return ['ok' => true, 'saved' => true, 'n' => count($x)];
    }
    /* the research account (2026-11-21, Claire): she sees the sponsor and expo cards, adds or corrects a website (site), a phone or a general
       email (contact, contactedit), adds notes ("Looked up: ..." is a note) and runs the free look-up of a company's own website (scan, never
       Hunter). Nothing else, from the page or through J.A.R.V.I.S. (php desk.php as comes through here with her role): no touches, stages,
       owners, follow-ups, tours, proposals, prices, emails or texts, the Inbox, removing anything, Don't contact, templates, settings, alerts,
       the booking link or the chat (jvlist only answers her own, which is none). */
    if ($ROLE === 'research') {
        if (!in_array($action, RESEARCH_OK, true)) fail('This account looks companies up and notes what it finds. ' . ($action === '' ? '' : 'That is for the sellers.'), 403);
        if ($action === 'scan' && !empty($body['hunter'])) fail('Paid look-ups (Hunter) are not part of this account.', 403);
    }
    /* the outreach account (2026-11-24, Claire and Bria, for Matthew): the research actions, plus logging touches, follow-ups, Don't contact, a warm
       reply and desk emails from Matthew's approved templates (desk-outreach.php). Everything else is refused, as for research. */
    if ($ROLE === 'outreach') {
        if (!in_array($action, OUTREACH_OK, true)) fail('This account looks companies up and reaches out for Matthew. ' . ($action === '' ? '' : 'That is for the sellers.'), 403);
        if ($action === 'scan' && !empty($body['hunter'])) fail('Paid look-ups (Hunter) are not part of this account.', 403);
        if (in_array($action, OT_OWN, true)) return otAct($action, $isPost, $body, $ME);
    }
    /* the outreach templates (2026-11-24, Claire and Bria): Matthew approves them, on his own login, on the page (not through the chat) */
    if ($action === 'otplset') {
        if (!inIsOwner($ME) || defined('DESK_VIA')) fail('Only Matthew approves these, on his own desk login.', 403);
        if (!$isPost) fail('POST required', 405);
        return otSet(clean($body['k'] ?? '', 20), !empty($body['on']), $ME);
    }
    /* J.A.R.V.I.S. (2026-11-21, Matthew: "I need cai brandon and nneka to be able to make changes to the peak application"): the chat. Your
       own conversations; an admin sees everyone's. Every account with a desk sign-in may use it (Claude Check only looks). */
    /* Training (7 Dec 2026, Matthew: "Can we add these as pdfs into a training section of the app?"): the Surge training packets as PDFs, for
       every desk sign-in but the research-only one (RESEARCH_OK leaves it out). The files sit in the desk data (training/, never served on
       their own); only these names are given out. */
    if ($action === 'trainfile') {
        $k = (string) ($_GET['k'] ?? ''); $f = DESK_TRAINING[$k][1] ?? ''; $path = DATA_DIR . '/training/' . $f;
        if ($f === '' || !is_file($path)) { http_response_code(404); header_remove('Content-Type'); header('Content-Type: text/plain; charset=utf-8'); echo 'Not found.'; exit; }
        header_remove('Content-Type'); header('Content-Type: application/pdf'); header('Cache-Control: private, no-store'); header('X-Content-Type-Options: nosniff');
        header('Content-Disposition: inline; filename="' . $f . '"'); header('Content-Length: ' . filesize($path)); readfile($path); exit;
    }
    if (in_array($action, ['jvlist', 'jvsend', 'jvclose', 'jvfile'], true)) return jvAction($action, $isPost, $body, $ME, $ROLE);
    /* sponsor deals (2026-11-30): sellers and admins build, sign and take payment; admins set the floor, catalog, terms and QuickBooks; Matthew's
       own book (mybook) answers to his login only (desk-deals.php dlAction holds the rules) */
    /* 7 Dec 2026: a proposal or contract by id that is not this person's to see is 404 (desk-deals.php prGate, proposals are private) */
    if (in_array($action, array_merge(DL_SELLER, DL_ADMIN, ['dealsig', 'dealcopyhtml', 'qboitems', 'mybook', 'mytick', 'achswitch', 'dealopstart']), true)) { prGate($action, $body, $ME, $ROLE); return dlAction($action, $isPost, $body, $ME, $ROLE); }
    /* contracts (2026-11-30, desk-contracts.php): Send to sign, void, the signed copy and the welcome package (sellers and admins); the agreement
       template and the after-signing settings (admins) */
    /* 13 Dec 2026, the new close (desk-closeflow.php): the in-person step's three bubbles, the go-over view, the short form, Use the classic close */
    if (in_array($action, CF_ACTIONS, true)) { prGate($action, $body, $ME, $ROLE); return cfAction($action, $isPost, $body, $ME, $ROLE); }
    if (in_array($action, array_merge(CT_SELLER, CT_ADMIN, ['ctfile', 'ctpdfprev']), true)) { prGate($action, $body, $ME, $ROLE); return ctAction($action, $isPost, $body, $ME, $ROLE); }
    /* Hiring (2026-12-01, Cai; desk-hiring.php): candidates and interviews, only the people hrPeople() names; J.A.R.V.I.S. as one of them, never Remove */
    if (in_array($action, HR_ACTIONS, true)) return hrAction($action, $isPost, $body, $ME, $ROLE);
    /* Suggested (2026-12-04, desk-suggest.php): the finders' review queue; Claire's accounts and the admins, never a seller */
    if (in_array($action, SG_ACTIONS, true)) return sgAction($action, $isPost, $body, $ME, $ROLE);
    if (in_array($action, WEB_ACTIONS, true)) return webAction($action, $isPost, $body, $ME, $ROLE);   /* Websites (9 Dec): Matthew and Claire only */

    /* which list an action works on; the old desk's action names still work (a page left open from before) */
    $ALIAS = ['status' => ['stage', 'sponsor'], 'lead' => ['add', 'sponsor'], 'leaddel' => ['del', 'sponsor'], 'leadback' => ['back', 'sponsor'],
        'xstage' => ['stage', 'expo'], 'xnote' => ['note', 'expo'], 'xnotedel' => ['notedel', 'expo'], 'xnext' => ['next', 'expo'], 'xcontact' => ['contact', 'expo'],
        'xlead' => ['add', 'expo'], 'xdel' => ['del', 'expo'], 'xback' => ['back', 'expo']];
    $BOTH = ['touch', 'touchdel', 'stage', 'owner', 'next', 'note', 'notedel', 'contact', 'add', 'del', 'back', 'tour', 'tourdel', 'tourmove', 'tourout', 'emailed', 'emailreply', 'emailbounce', 'golfmove', 'rename',
        'dnc', 'templates', 'contactedit', 'contactdel', 'tourmail', 'cform'];
    $SPONSOR = ['site', 'scan', 'proposal', 'signed', 'sponsor', 'todo', 'tododone', 'tododel', 'packages', 'pl', 'adseen'];
    $legacy = isset($ALIAS[$action]);
    if ($legacy) { [$op, $w] = $ALIAS[$action]; if ($action === 'status') $body['stage'] = $body['status'] ?? ''; }
    else { $op = $action; $w = ($body['world'] ?? '') === 'expo' ? 'expo' : 'sponsor'; }
    if (in_array($op, $SPONSOR, true)) $w = 'sponsor';
    /* the expo-only account (2026-11-13): the Expo leads and nothing else, read or write */
    if ($ROLE === 'expo' && !in_array($action, ['data', 'callink', 'myset', 'booklink', 'pushkey', 'pushsub', 'pushunsub', 'alertset', 'alerttest', 'inbox', 'inboxone', 'inboxfile', 'inboxclaim', 'inboxdone', 'inboxattach', 'inboxreply', 'inboxcompose', 'inboxback', 'inboxhide', 'inboxanswered', 'inboxunfile'], true) && $w !== 'expo') fail('This account is for the Expo leads only.', 403);   /* the Inbox: its own expo emails only (4 Dec, below) */

    if ($action === 'data') return dataSlim(dataOut($ME, $ROLE), $isPost ? $body : ['seedv' => (string) ($_GET['seedv'] ?? '')]);
    /* the Inbox (2026-11-20): sellers and admins; Claude Check may look (it is never marked read for it) and never acts */
    $INBOX = ['inbox', 'inboxone', 'inboxfile', 'inboxclaim', 'inboxdone', 'inboxattach', 'inboxreply', 'inboxcompose', 'inboxback', 'inboxhide', 'inboxanswered', 'inboxunfile'];
    if (in_array($action, $INBOX, true) && !in_array($ROLE, ['admin', 'seller', 'expo'], true)) fail('The Inbox is for the sellers and admins.', 403);
    /* the expo-only Inbox (2026-12-04, Matthew: "yes build her an expo only inbox"): an expo account sees and acts on the emails on Expo
       leads' cards only (desk-inbox.php inExpoIids); any other email is 404 to it, and it attaches an email to an Expo lead only */
    if ($ROLE === 'expo' && in_array($action, $INBOX, true)) {
        foreach ([(string) ($_GET['iid'] ?? ''), (string) ($body['iid'] ?? ''), (string) ($body['fwd'] ?? '')] as $giid) if ($giid !== '' && !inExpoSees($giid)) fail('No such email.', 404);
        if ($action === 'inboxattach' && ($body['w'] ?? '') !== 'expo') fail('This account is for the Expo leads only.', 403);
    }
    /* My leads (2026-11-24): an email there is Matthew's alone; to anyone else it does not exist */
    if (in_array($action, $INBOX, true)) foreach ([(string) ($_GET['iid'] ?? ''), (string) ($body['iid'] ?? ''), (string) ($body['fwd'] ?? '')] as $giid) if ($giid !== '' && !inSees($giid, $ME)) fail('No such email.', 404);   /* both: the saves act on the body's id (29 Nov review) */
    $MY = ['myleads', 'mytoin', 'myback', 'myoutcome'];
    if (in_array($action, $MY, true)) {
        if (!inIsTeam($ME)) fail('My leads is Matthew’s and Claire’s.', 403);
        if ($action === 'myleads') return inMyList((string) ($_GET['f'] ?? 'open'), $ME);
        if (!$isPost) fail('POST required', 405);
        $iid = (string) ($body['iid'] ?? '');
        $x = match ($action) { 'mytoin' => inToInbox($iid, clean($body['to'] ?? '', 60), (string) ($body['note'] ?? ''), $ME), 'myback' => inBringBack($iid, $ME), default => inOutcome($iid, $body, $ME) };
        if (empty($x['ok'])) fail((string) $x['error'], (int) ($x['code'] ?? 400));
        unset($x['code']); return $x;
    }
    if ($action === 'inbox') return inList((string) ($_GET['f'] ?? 'open'), $ME, !empty($_GET['old']), $ROLE);
    if ($action === 'inboxone') { $x = inOpen((string) ($_GET['iid'] ?? ''), $ME, $ME !== 'Claude Check', $ROLE); if (empty($x['ok'])) fail($x['error'], (int) $x['code']); return $x; }
    if ($action === 'inboxfile') { inFile((string) ($_GET['iid'] ?? ''), (int) ($_GET['n'] ?? -1)); }
    /* alerts: the desk's public Web Push key (made the first time someone turns alerts on) */
    if ($action === 'pushkey') { $v = alVapid($ME !== 'Claude Check'); if (!$v) fail('The alert key is not made yet.', 503); return ['ok' => true, 'publicKey' => $v['publicKey']]; }
    /* the end-of-day email as it would go now (admins; read only, so Claude Check may look): nothing is sent */
    /* a tour confirmation as it would go (2026-11-19): read only, nothing is sent. sample: the Settings preview, with the words being edited */
    if ($action === 'tourpreview') {
        if (!empty($body['sample'])) {
            if (!moreOk($ME, $ROLE)) fail('Only an admin sees this.', 403);
            [$R, $t] = tmSample($ME, strtolower(clean($body['email'] ?? '', 160)));
        } else {
            $R = recs($w)[(string) ($body['id'] ?? '')] ?? null; if (!$R || !empty($R['off'])) fail('No such lead.', 404);
            $d = (string) ($body['date'] ?? ''); $tm = (string) ($body['time'] ?? '');
            if (!okDay($d) || !okTime($tm)) fail('Pick the day and the time first.');
            $t = ['date' => $d, 'time' => $tm, 'mins' => tmMins($body['mins'] ?? 30), 'who' => clean($body['who'] ?? '', 120), 'email' => strtolower(clean($body['email'] ?? '', 160)), 'by' => $ME];
        }
        $words = null;
        if (moreOk($ME, $ROLE) && is_array($body['words'] ?? null)) { $words = tmWordsIn($body['words']); $e = tmCheckWords($words); if ($e !== '') fail($e); }
        return tmPreview($w, $R, $t, $ME, $words);
    }
    /* a desk email as it would go (2026-11-19): read only, nothing is sent */
    if ($action === 'dmpreview') {
        $R = recs($w)[(string) ($body['id'] ?? '')] ?? null; if (!$R || !empty($R['off'])) fail('No such lead.', 404);
        $x = dmPreview($w, $R, $body, $ME); if (empty($x['ok'])) fail($x['error']); return $x;
    }
    if ($action === 'eodpreview') { if (!moreOk($ME, $ROLE)) fail('Only an admin sees this.', 403); $m = eodText(time()); return ['ok' => true, 'subject' => $m['subject'], 'text' => $m['text'], 'due' => eodDue(time()), 'conf' => eodConf()]; }
    if ($ME === 'Claude Check') fail('This account only looks, so nothing is saved.', 403);   /* read-only check account (2026-10-26): everything below saves */
    if (!$isPost) fail('POST required', 405);
    /* desk-wide settings (2026-11-18): the end-of-day email, admins only */
    if ($action === 'settings') {
        if (!moreOk($ME, $ROLE)) fail('Only an admin changes the settings.', 403);
        $to = []; foreach ((array) ($body['to'] ?? []) as $e) { $e = strtolower(clean($e, 160)); if ($e === '') continue; if (!filter_var($e, FILTER_VALIDATE_EMAIL)) fail('“' . $e . '” does not look like an email.'); $to[$e] = 1; }
        if (count($to) > 12) fail('Twelve people at most.');
        $on = !empty($body['on']); if ($on && !$to) fail('Add at least one email before turning it on.');
        $s = jread('desk-settings.json', []); $s['eod'] = ['on' => $on, 'to' => array_keys($to), 'by' => $ME, 'at' => time()];
        if (!jwrite('desk-settings.json', $s)) fail('The setting could not be saved.', 500);
        return ['ok' => true, 'eod' => eodConf()];
    }
    /* my calendar link (2026-11-18); new: true makes a new one and the old link stops working */
    if ($action === 'callink') { $L = calLink($ME, !empty($body['new'])); if (!$L) fail('The link could not be made.', 500); return ['ok' => true] + $L; }
    /* my signature and reply address for desk emails, and my booking link (2026-11-19) */
    if ($action === 'myset') { $x = dmMineSave($ME, $body); if (isset($x['error'])) fail($x['error']); return ['ok' => true, 'mine' => $x]; }
    if ($action === 'booklink') { $L = bkLink($ME, !empty($body['new'])); if (!$L) fail('Only someone who can own companies on the desk has a booking link.', 403); return ['ok' => true] + $L; }
    /* the desk-wide switches and the shared schedule (admins) */
    if ($action === 'bookgeneric') { if (!moreOk($ME, $ROLE)) fail('Only an admin sees this.', 403); $L = bkGeneric(!empty($body['new'])); if (!$L) fail('The link could not be made.', 500); return ['ok' => true] + $L; }
    if ($action === 'dmset' || $action === 'bookset') {
        if (!moreOk($ME, $ROLE)) fail('Only an admin changes the settings.', 403);
        $key = $action === 'dmset' ? 'deskmail' : 'book'; $s = jread('desk-settings.json', []); $cur = is_array($s[$key] ?? null) ? $s[$key] : []; $now = time();
        if ($action === 'bookset') { $c = bkConfIn($body, bkConf()); if (isset($c['error'])) fail($c['error']); foreach (['week', 'xweek', 'mins', 'notice', 'ahead', 'blocked', 'meet', 'cal', 'hosts'] as $k) $cur[$k] = $c[$k]; @unlink(DATA_DIR . '/cal-busy.json'); }
        if ($action === 'dmset' && array_key_exists('pixel', $body)) $cur['pixel'] = !empty($body['pixel']);
        if (array_key_exists('on', $body)) {
            $on = !empty($body['on']);
            if ($on && empty($cur['on']) && $action === 'dmset') { $mb = tmMailbox(); if (!$mb['ok']) fail('It can\'t go on yet: ' . $mb['why'] . '.'); }
            if ($on !== !empty($cur['on'])) { $cur['on'] = $on; }
        }
        $cur['by'] = $ME; $cur['at'] = $now; $s[$key] = $cur; if (!jwrite('desk-settings.json', $s)) fail('The setting could not be saved.', 500);
        @file_put_contents(DATA_DIR . '/' . $key . '-settings.log', jline(['at' => $now, 'by' => $ME] + $cur), FILE_APPEND | LOCK_EX);
        return ['ok' => true, 'deskmail' => dmOut(true, $ME), 'book' => bkOut(true, $ME)];
    }
    /* the Inbox's actions and my alerts (2026-11-20) */
    if (in_array($action, ['inboxclaim', 'inboxdone', 'inboxattach', 'inboxreply', 'inboxback', 'inboxhide', 'inboxanswered', 'inboxunfile'], true)) {
        $iid = (string) ($body['iid'] ?? '');
        $x = match ($action) { 'inboxclaim' => inClaim($iid, !empty($body['on']), $ME, $ROLE, !empty($body['take'])), 'inboxdone' => inDone($iid, !empty($body['on']), $ME),
            'inboxback' => inBack($iid, $ME), 'inboxhide' => inHide($iid, !empty($body['on']), $ME), 'inboxanswered' => inAnswered($iid, !empty($body['on']), $ME, $ROLE), 'inboxunfile' => inUnfile($iid, $ME),
            'inboxattach' => inAttach($iid, (string) ($body['w'] ?? ''), (string) ($body['id'] ?? ''), $ME), default => inReply($iid, $body, $ME, $ROLE) };
        if (empty($x['ok'])) { if (isset($x['claim'])) { http_response_code((int) $x['code']); return ['ok' => false, 'error' => $x['error'], 'claim' => $x['claim']]; } fail((string) $x['error'], (int) ($x['code'] ?? 400)); }
        unset($x['code']); return $x;
    }
    if ($action === 'pushsub') { $x = alSubAdd($ME, is_array($body['subscription'] ?? null) ? $body['subscription'] : [], clean($body['device'] ?? '', 40), !empty($body['phone'])); if (!$x['ok']) fail($x['error']); return ['ok' => true, 'alerts' => alOut($ME)]; }
    if ($action === 'pushunsub') { alSubDrop($ME, (string) ($body['endpoint'] ?? ''), preg_match('/^[0-9a-f]{16}$/', (string) ($body['id'] ?? '')) ? (string) $body['id'] : ''); return ['ok' => true, 'alerts' => alOut($ME)]; }
    if ($action === 'alertset') { $x = alSave($ME, $body); if (isset($x['error'])) fail($x['error']); return ['ok' => true, 'alerts' => alOut($ME)]; }
    if ($action === 'alerttest') { $x = alTest($ME); return $x + ['alerts' => alOut($ME)]; }
    /* Write an email (2026-11-19): Send, and Retry of one that did not go */
    /* the claim lock (2026-11-23): to an address whose newest open Inbox email someone else has claimed, only an admin sends (take: true,
       and the claim becomes theirs) */
    $inLock = function (string $to) use ($ME, $ROLE, $body) {
        $L = inLockFor($to, $ME); if (!$L) return null;
        if ($ROLE === 'admin' && !empty($body['take'])) return $L;
        throw new DeskLocked(inLockMsg((string) $L['claim']['by']), $L['claim']);
    };
    if ($action === 'dmsend') {
        $R = recs($w)[(string) ($body['id'] ?? '')] ?? null; if (!$R || !empty($R['off'])) fail('No such lead.', 404);
        try { $L = $inLock((string) ($body['to'] ?? '')); } catch (DeskLocked $e) { http_response_code(409); return ['ok' => false, 'error' => $e->getMessage(), 'claim' => $e->claim]; }
        $x = dmSend($w, $R, $body, $ME); if (empty($x['ok'])) fail($x['error']);
        if ($L) inClaim($L['iid'], true, $ME, $ROLE, true);
        return $x;
    }
    /* Compose and Forward from the Inbox (2026-12-08, desk-inbox.php inCompose): the claim lock as a card's email has it */
    if ($action === 'inboxcompose') {
        try { $L = $inLock((string) ($body['to'] ?? '')); } catch (DeskLocked $e) { http_response_code(409); return ['ok' => false, 'error' => $e->getMessage(), 'claim' => $e->claim]; }
        $x = inCompose($body, $ME, $ROLE); if (empty($x['ok'])) fail((string) $x['error'], (int) ($x['code'] ?? 400));
        if ($L) inClaim($L['iid'], true, $ME, $ROLE, true);
        unset($x['code']); return $x;
    }
    if ($action === 'dmretry') {
        $R = recs($w)[(string) ($body['id'] ?? '')] ?? null; $ref = (string) ($body['ref'] ?? ''); if (!$R || !isset($R['dmails'][$ref])) fail('No such email.', 404);
        if (!dmConf()['on']) fail('Desk emails are off.');
        try { $inLock((string) ($R['dmails'][$ref]['to'] ?? '')); } catch (DeskLocked $e) { http_response_code(409); return ['ok' => false, 'error' => $e->getMessage(), 'claim' => $e->claim]; }
        return ['ok' => true, 'ref' => $ref] + dmDeliver($w, (string) $R['id'], $ref, $ME);
    }
    if (!in_array($op, $BOTH, true) && !in_array($op, $SPONSOR, true) && !in_array($action, ['tourmailset', 'tourmailtest'], true)) fail('Unknown action.', 404);
    if (in_array($op, ['emailed', 'emailreply', 'emailbounce'], true)) return service($op, $body + ['world' => $w], $ME);
    /* tour confirmation emails (2026-11-19): the switch and the wording (admins), a test to an address an admin types, and Retry / Send now */
    if ($action === 'tourmailset') {
        if (!moreOk($ME, $ROLE)) fail('Only an admin changes the settings.', 403);
        $s = jread('desk-settings.json', []); $cur = is_array($s['tourmail'] ?? null) ? $s['tourmail'] : []; $now = time();
        if (!empty($body['reset'])) { unset($cur['words']); $cur['wby'] = $ME; $cur['wat'] = $now; }
        elseif (is_array($body['words'] ?? null)) {
            $wd = tmWordsIn($body['words']); $e = tmCheckWords($wd); if ($e !== '') fail($e);
            if ($wd !== tmConf()['words']) { $cur['words'] = $wd === tmDefaults() ? null : $wd; if ($cur['words'] === null) unset($cur['words']); $cur['wby'] = $ME; $cur['wat'] = $now; }
        }
        if (array_key_exists('on', $body)) {
            $on = !empty($body['on']);
            if ($on && empty($cur['on'])) { $mb = tmMailbox(); if (!$mb['ok']) fail('It can\'t go on yet: ' . $mb['why'] . '.'); }
            if ($on !== !empty($cur['on'])) { $cur['on'] = $on; $cur['by'] = $ME; $cur['at'] = $now; }
        }
        $s['tourmail'] = $cur; if (!jwrite('desk-settings.json', $s)) fail('The setting could not be saved.', 500);
        @file_put_contents(DATA_DIR . '/tourmail-settings.log', jline(['at' => $now, 'by' => $ME, 'on' => !empty($cur['on']), 'custom' => isset($cur['words'])]), FILE_APPEND | LOCK_EX);
        return ['ok' => true, 'tourmail' => tmOut(true)];
    }
    if ($action === 'tourmailtest') {
        if (!moreOk($ME, $ROLE)) fail('Only an admin sends a test.', 403);
        $to = strtolower(clean($body['email'] ?? '', 160)); if (!filter_var($to, FILTER_VALIDATE_EMAIL)) fail('Type the address to send the test to.');
        $words = is_array($body['words'] ?? null) ? tmWordsIn($body['words']) : null; if ($words !== null && ($e = tmCheckWords($words)) !== '') fail($e);
        $x = tmTest($w, $ME, $to, $words); if (empty($x['ok'])) fail('The test did not send: ' . ($x['why'] ?? 'no answer') . '.');
        return ['ok' => true, 'to' => $to];
    }
    if ($op === 'tourmail') {
        $tid = (string) ($body['tid'] ?? ''); $t = tmTourAny($w, $tid); if (!$t) fail('No such tour.', 404);
        if (!tmConf()['on']) fail('Tour confirmation emails are off.');
        $st = tmState($t); if (!in_array($st['s'], ['failed', 'stale', 'none'], true)) return ['ok' => true, 'mail' => ['state' => $st['s'] === 'sent' ? 'dup' : $st['s'], 'why' => $st['text'], 'to' => (string) ($t['email'] ?? '')]];
        if (!empty($t['off']) && !isset($t['tmSent'])) fail('No invite went out for that tour, so there is nothing to cancel.');
        return ['ok' => true, 'mail' => tmSend($w, $tid, $ME, !empty($t['off']))];
    }
    if (in_array($op, ['tour', 'tourmove', 'tourdel'], true)) {
        $res = withLock(fn() => act($op, $w, $body, $ME, $legacy));
        if (!empty($res['ok'])) $res['mail'] = tmAfter($op, $w, $op === 'tour' ? (string) $res['tid'] : (string) ($body['tid'] ?? ''), array_key_exists('mail', $body) ? !empty($body['mail']) : null, $ME);
        return $res;
    }
    if ($op === 'templates' && !moreOk($ME, $ROLE) && !defined('DESK_VIA')) fail('Only Matthew changes the templates (More, Settings).', 403);   /* J.A.R.V.I.S. may change one for a seller who asks (2026-11-21) */
    /* Packages and Profit & loss are admins only (2026-11-20, Matthew: More shows sellers only My email & booking link, My calendar, Look) */
    /* rename a company card (9 Dec 2026): admins and the card's owner only */
    if ($op === 'rename' && $ROLE !== 'admin' && (string) ((recs($w)[(string) ($body['id'] ?? '')] ?? [])['owner'] ?? '') !== $ME) fail('Only an admin or the card’s owner renames a company.', 403);
    if (in_array($op, ['packages', 'pl'], true) && !moreOk($ME, $ROLE)) fail('Only an admin changes ' . ($op === 'pl' ? 'profit and loss' : 'the packages') . '.', 403);
    return withLock(fn() => act($op, $w, $body, $ME, $legacy));
}

/* ---- J.A.R.V.I.S. (2026-11-21) ---- */
function jvBoot(): void {
    static $done = false; if ($done) return; $done = true;
    $e = in_array(PHP_SAPI, ['cli', 'cli-server'], true) ? (string) getenv('JV_LIB') : '';
    require_once ($e !== '' ? $e : (is_file(__DIR__ . '/jv-lib.php') ? __DIR__ . '/jv-lib.php' : dirname(__DIR__, 4) . '/shared/jv-chat/jv-lib.php'));
    jvInit(DATA_DIR . '/jarvis', 'peak');
}
function jvAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    jvBoot();
    $all = $ROLE === 'admin' && $ME !== 'Claude Check';
    if ($action === 'jvfile') { $x = jvServeFile($ME, $all, (string) ($_GET['id'] ?? ''), (string) ($_GET['f'] ?? '')); fail($x['error'], (int) $x['code']); }
    if ($action === 'jvlist') return ['ok' => true, 'admin' => $all, 'tickets' => jvList($ME, $all)];
    if (!$isPost) fail('POST required', 405);
    if ($ME === 'Claude Check') fail('This account only looks, so nothing is sent.', 403);
    if ($action === 'jvclose') { $x = jvClose($ME, $all, (string) ($body['id'] ?? '')); if (isset($x['error'])) fail($x['error'], (int) $x['code']); return ['ok' => true]; }
    $x = jvSend($ME, $all, $body, ['role' => $ROLE] + ($ROLE === APPS_ROLE ? ['mode' => 'act'] : (in_array($ROLE, ['research', 'outreach'], true) ? ['mode' => 'ask'] : []))); if (isset($x['error'])) fail($x['error'], (int) $x['code']);
    return $x;
}

/* ---- Golf courses (2026-12-09; desk-store.php GOLF_LIST has the why) ----
   A golf course is an expo-world org with list 'golf' and what the collection found: its town, miles from Peak, address, access (public,
   private, municipal, military, resort, semi-private, only where a source says so, with what said so) and a source line. */
function golfOrg(array $org, array $b): array {
    $acc = strtolower(clean($b['access'] ?? '', 20));
    $srcs = []; foreach ((array) ($b['srcs'] ?? []) as $u) { $u = clean($u, 300); if (preg_match('#^https?://[^\s]+$#i', $u)) $srcs[] = $u; }
    $mi = $b['miles'] ?? null;
    return array_merge($org, ['list' => GOLF_LIST, 'cat' => 'Golf courses', 'town' => clean($b['town'] ?? '', 60), 'addr' => clean($b['addr'] ?? '', 160),
        'access' => in_array($acc, GOLF_ACCESS, true) ? $acc : '', 'accessSrc' => clean($b['accessSrc'] ?? '', 240), 'miles' => is_numeric($mi) ? round((float) $mi, 1) : null,
        'route' => clean($b['src'] ?? '', 900), 'srcs' => array_slice(array_values(array_unique($srcs)), 0, 6), 'checked' => okDay((string) ($b['checked'] ?? '')) ? (string) $b['checked'] : '',
        'osm' => preg_match('#^(node|way|relation)/\d+$#', (string) ($b['osm'] ?? '')) ? (string) $b['osm'] : '']);
}
/** php desk.php golfload [--go] < golf-courses.json: each course added the normal way (an xlead row, its phone and general email as an
    xcontact row, one commit per course under the desk's lock), by GOLF_BY, so nobody owns them. Skips a name already in the expo world
    (live or removed) and anything already loaded. Never emails, never queues a look-up. Without --go: what it would add. */
function golfLoad(array $in, bool $go): array {
    $C = $in['courses'] ?? null; if (!is_array($C)) return ['ok' => false, 'error' => 'no courses in the file'];
    $out = ['ok' => true, 'go' => $go, 'added' => [], 'skipped' => []];
    withLock(function () use ($C, $go, $in, &$out) {
        sync('expo', true); $have = []; foreach (recsAll('expo') as $r) $have[strtolower(trim((string) $r['name']))] = (string) $r['id'];
        foreach ($C as $c) {
            $n = clean($c['name'] ?? '', 100); $k = strtolower($n);
            if ($n === '') { $out['skipped'][] = ['name' => '', 'why' => 'no name']; continue; }
            if (isset($have[$k])) { $out['skipped'][] = ['name' => $n, 'why' => 'already in the expo world as ' . $have[$k]]; continue; }
            $site = (string) ($c['site'] ?? ''); try { $site = $site === '' ? '' : okSite($site); } catch (Throwable $e) { $site = ''; }
            if ($site !== '' && !preg_match('#^https?://#i', $site)) $site = 'https://' . $site;
            $nid = 'x' . substr(sha1('golf|' . $n), 0, 9);
            $org = golfOrg(['id' => $nid, 'pri' => 2, 'cat' => '', 'name' => $n, 'events' => '', 'venue' => '', 'size' => '', 'last' => '', 'why' => '', 'site' => $site,
                'route' => '', 'srcs' => [], 'checked' => '', 'contacts' => [], 'by' => GOLF_BY], $c + ['checked' => (string) ($in['built'] ?? '')]);
            $em = strtolower(clean($c['email'] ?? '', 120)); if ($em !== '' && !filter_var($em, FILTER_VALIDATE_EMAIL)) $em = '';
            $ph = clean($c['phone'] ?? '', 40); $now = time();
            $rows = [['t' => 'xlead', 'id' => $nid, 'org' => $org, 'by' => GOLF_BY, 'at' => $now]];
            if ($ph !== '' || $em !== '') $rows[] = ['t' => 'xcontact', 'id' => $nid, 'contact' => ['name' => '', 'role' => 'General line', 'email' => $em, 'phone' => $ph, 'notes' => '', 'src' => 'The course\'s own website (golf course list, ' . ($org['checked'] ?: date('Y-m-d')) . ')'], 'by' => GOLF_BY, 'at' => $now];
            if ($go) commit('expo', $rows);
            $have[$k] = $nid; $out['added'][] = ['id' => $nid, 'name' => $n, 'access' => $org['access'], 'phone' => $ph !== '', 'email' => $em !== ''];
        }
    });
    return $out;
}

/* ---- what the page gets ---- */
/** the people typed on Add a company (1 Dec 2026, Brandon: "need to add a section to put more specific info into app for leads we submit.
    Contact name. Owner."): the contact (name, phone, email) and the business's owner (pos "Owner"; not the desk owner, the seller). The same
    person typed in both is one contact marked Owner. Stored as people on the card, so proposals, "Prepared for" and the email pickers find them. */
function addPeople(array $b): array {
    $c = ['name' => clean($b['cname'] ?? '', 80), 'email' => okMail((string) ($b['cemail'] ?? '')), 'phone' => clean($b['cphone'] ?? '', 40), 'pos' => clean($b['cpos'] ?? '', 80)];
    $on = clean($b['oname'] ?? '', 80); $o = [];
    if ($on !== '' && strcasecmp($on, $c['name']) === 0) { $c['pos'] = $c['pos'] === '' ? 'Owner' : $c['pos'] . ', Owner'; $on = ''; }
    if ($c['name'] !== '' || $c['email'] !== '' || $c['phone'] !== '') $o[] = $c;
    if ($on !== '') $o[] = ['name' => $on, 'email' => '', 'phone' => '', 'pos' => 'Owner'];
    return $o;
}
/** someone with this email, phone or name is on the card already */
function personOnCard(array $R, array $c): bool {
    foreach (array_merge($R['contacts'] ?? [], $R['added'] ?? []) as $q) {
        if (!empty($q['of'])) continue;
        if ($c['email'] !== '' && strcasecmp((string) ($q['email'] ?? ''), $c['email']) === 0) return true;
        if ($c['phone'] !== '' && digits10((string) ($q['phone'] ?? '')) !== '' && digits10((string) ($q['phone'] ?? '')) === digits10($c['phone'])) return true;
        if ($c['name'] !== '' && strcasecmp(trim((string) ($q['name'] ?? '')), $c['name']) === 0) return true;
    }
    return false;
}
function people(string $w, array $R): array {
    $o = []; $dnc = $R['dnc'] ?? [];
    /* each person carries its key (Don't contact and "add the new details to" name it); one marked Don't contact shows no email or phone */
    $mk = function (array $c, array $p) use ($dnc): array { $k = personKey($c); $p['key'] = $k; if (!empty($c['ed']['by'])) $p['edBy'] = [(string) $c['ed']['by'], (int) ($c['ed']['at'] ?? 0)]; if ($k !== '' && isset($dnc[$k])) { $p['dnc'] = $dnc[$k]; $p['email'] = ''; $p['phone'] = ''; } return $p; };
    foreach (($R['contacts'] ?? []) as $c) {
        if ($w === 'expo') { $o[] = $mk($c, ['name' => (string) ($c['name'] ?? ''), 'role' => (string) ($c['role'] ?? ''), 'email' => (string) ($c['email'] ?? ''), 'phone' => (string) ($c['phone'] ?? ''), 'best' => !empty($c['best']),
            'src' => 'Venue research' . (!empty($c['sdate']) ? ', source dated ' . $c['sdate'] : ''), 'conf' => (string) ($c['conf'] ?? ''), 'estat' => (string) ($c['estat'] ?? ''), 'other' => (string) ($c['other'] ?? ''), 'notes' => (string) ($c['notes'] ?? ''), 'srcs' => (array) ($c['srcs'] ?? [])]); continue; }
        $hc = is_numeric($c['conf'] ?? null);
        $o[] = $mk($c, ['name' => (string) ($c['name'] ?? ''), 'role' => (string) ($c['pos'] ?? ''), 'email' => (string) ($c['email'] ?? ''), 'phone' => (string) ($c['phone'] ?? ''), 'best' => !empty($c['pick']),
            'src' => ($c['from'] ?? '') === 'peak' ? 'Peak’s sponsor tracker' : ($hc ? 'Hunter' : 'Our research'), 'conf' => $hc ? (int) $c['conf'] . '%' : '']);
    }
    $more = [];
    foreach (($R['added'] ?? []) as $c) {
        if (!empty($c['of'])) { $more[] = $c; continue; }   /* "add the new details to" someone already on the card (the duplicate check) */
        $o[] = $mk($c, ['name' => (string) ($c['name'] ?? ''), 'role' => (string) ($c['role'] ?? $c['pos'] ?? ''), 'email' => (string) ($c['email'] ?? ''), 'phone' => (string) ($c['phone'] ?? ''),
            'best' => false, 'src' => (string) ($c['src'] ?? '') !== '' ? (string) $c['src'] : 'Added on the desk by ' . ($c['by'] ?? 'someone') . (!empty($c['at']) ? ', ' . date('M j', (int) $c['at']) : ''), 'conf' => '', 'notes' => (string) ($c['notes'] ?? ''), 'added' => true]);
    }
    foreach ($more as $c) {
        $hit = false;
        foreach ($o as &$p) {
            if ($p['key'] !== $c['of']) continue; $hit = true;
            $roleF = (string) ($c['role'] ?? '') !== '' ? 'role' : 'pos';
            foreach (['name' => 'name', 'role' => $roleF, 'email' => 'email', 'phone' => 'phone'] as $to => $from) if (($p[$to] ?? '') === '' && (string) ($c[$from] ?? '') !== '' && (empty($p['dnc']) || !in_array($to, ['email', 'phone'], true))) $p[$to] = (string) $c[$from];
            $p['more'] = 'Details added on the desk by ' . ($c['by'] ?? 'someone') . (!empty($c['at']) ? ', ' . date('M j', (int) $c['at']) : '');
        }
        unset($p);
        if (!$hit) $o[] = $mk($c, ['name' => (string) ($c['name'] ?? ''), 'role' => (string) ($c['role'] ?? $c['pos'] ?? ''), 'email' => (string) ($c['email'] ?? ''), 'phone' => (string) ($c['phone'] ?? ''), 'best' => false, 'src' => 'Added on the desk by ' . ($c['by'] ?? 'someone'), 'conf' => '', 'added' => true]);
    }
    /* everyone so far can be edited or removed on the card (2026-11-18): ed, and kn when two share a key (contactAt() finds them the same way) */
    $seen = [];
    foreach ($o as &$p) {
        $p['ed'] = true; $p['kn'] = $seen[$p['key']] = isset($seen[$p['key']]) ? $seen[$p['key']] + 1 : 0;
        if (!empty($p['edBy'])) { $p['src'] .= ' · edited by ' . $p['edBy'][0] . ', ' . date('M j', (int) $p['edBy'][1]); }
        unset($p['edBy']);
    }
    unset($p);
    foreach (($R['scan']['hunter']['people'] ?? []) as $c) $o[] = $mk($c, ['name' => (string) ($c['name'] ?? ''), 'role' => (string) ($c['pos'] ?? ''), 'email' => (string) ($c['email'] ?? ''), 'phone' => (string) ($c['phone'] ?? ''),
        'best' => false, 'src' => 'Hunter, ' . date('M j', (int) ($R['scan']['hunter']['at'] ?? time())), 'conf' => (int) ($c['conf'] ?? 0) . '%']);
    /* a bounced address (2026-12-02, the bounce check): the person shows Bounced (when), from the card's own "Email bounced" touches */
    $bn = []; foreach ($R['touches'] ?? [] as $t) if (($t['out'] ?? '') === 'bounced' && (string) ($t['to'] ?? '') !== '') $bn[strtolower((string) $t['to'])] = max((int) ($t['when'] ?? 0), $bn[strtolower((string) $t['to'])] ?? 0);
    if ($bn) foreach ($o as &$p) { $e = strtolower(trim((string) ($p['email'] ?? ''))); if ($e !== '' && isset($bn[$e])) $p['bounced'] = $bn[$e]; } unset($p);
    return $o;
}
function shape(string $w, array $R, ?array $P = null): array {
    if ($P) $R = inCardHide($R, $P);   /* My leads (2026-11-24): Matthew's own replies and his answers to them, for his eyes only */
    $R['touches'] = array_values($R['touches'] ?? []); usort($R['touches'], fn($a, $b) => $a['when'] <=> $b['when']);
    /* their emails (2026-11-19): where the message is stays on the server; rp = it can be answered with Reply */
    foreach ($R['touches'] as &$t) if (is_array($t['mail'] ?? null)) { $t['mail']['rp'] = empty($t['mail']['auto']) && (($t['mail']['mid'] ?? '') !== '' || ($t['mail']['imid'] ?? '') !== '') ? 1 : 0; unset($t['mail']['mid'], $t['mail']['mb'], $t['mail']['imid']); }
    unset($t);
    $R['last'] = lastTouch($R); $R['tries'] = missCount($R); $R['people'] = people($w, $R);
    if ($w === 'sponsor' && function_exists('rpOf') && ($rp = rpOf($R))) $R['rpt'] = $rp;   /* 11 Dec: Repeat advertiser ×N (desk-suggest.php) */
    /* desk emails (2026-11-19): newest first, with how often the booking link in each was opened */
    if (!empty($R['dmails'])) { $bs = bkStats()['ref']; $R['dmails'] = array_values(array_map(fn($x) => ['re' => is_array($x['re'] ?? null) ? ['k' => (string) ($x['re']['k'] ?? ''), 'subject' => (string) ($x['re']['subject'] ?? '')] : ''] + $x + ['views' => (int) ($bs[$x['ref']]['views'] ?? 0), 'opens' => (int) ($bs[$x['ref']]['opens'] ?? 0), 'clicks' => (int) ($bs[$x['ref']]['clicks'] ?? 0), 'booked' => (int) ($bs[$x['ref']]['booked'] ?? 0)], $R['dmails'])); usort($R['dmails'], fn($a, $b) => $b['at'] <=> $a['at']); }
    unset($R['log']);
    return $R;
}
function worldOut(string $w, ?array $P = null): array {
    $all = recs($w); if ($w === 'sponsor') { $sc = jread('scans.json', []); foreach ($all as $id => &$r) if (isset($sc[$id])) $r['scan'] = $sc[$id]; unset($r); }
    $live = []; $removed = [];
    foreach ($all as $R) { if (!empty($R['off'])) $removed[] = ['id' => $R['id'], 'name' => $R['name'], 'list' => $R['list'] ?? '', 'cat' => $R['cat'] ?? '', 'stage' => $R['stage'], 'at' => $R['off']['at'], 'by' => $R['off']['by'], 'why' => (string) ($R['off']['why'] ?? '')]; else $live[] = shape($w, $R, $P); }
    $C = W($w); $st = []; foreach ($C['stages'] as $k => $v) $st[] = [$k, $v];
    return ['stages' => $st, 'path' => $C['path'], 'reach' => $C['reach'], 'recs' => $live, 'removed' => $removed, 'tours' => array_values(array_map(fn($t) => $t + ['tms' => tmState($t), 'rsv' => trRsvpState($t)], array_filter(toursOf($w), fn($t) => $w !== 'sponsor' || !adsHidden((string) ($t['lead'] ?? ''))))), 'tmFailed' => tmFailed($w), 'owners' => owners($w),
        'week' => counts($w, weekStart()), 'weekFrom' => date('Y-m-d', weekStart()), 'month' => counts($w, monthStart()), 'monthFrom' => date('Y-m-d', monthStart()),
        /* the emails' numbers for the same two periods (2026-11-24): sent, opened, clicked, replied, booked (dmNums, desk-email.php) */
        'mail' => ['week' => dmNums($w, weekStart()), 'month' => dmNums($w, monthStart()), 'year' => dmNums($w, (int) strtotime(date('Y') . '-01-01 00:00:00'))], 'yearFrom' => date('Y') . '-01-01',   /* 8 Dec: Yearly in the Report */ 'team' => counts($w, 0), 'templates' => templatesOf($w), 'starters' => starterTemplates($w),
        /* the outreach accounts (Claire, Bria, 2026-11-24): a row in "by person" and the report from the start, like the sellers */
        'helpers' => otHelpers()];
}
function dataOut(string $ME, string $ROLE): array {
    trRsvpSync();   /* their calendars' answers to the tour invites, from the Inbox onto the tours (2026-12-02, tour-mail.php) */
    $MORE = moreOk($ME, $ROLE);
    /* 7 Dec 2026: leadsAll = Matthew's Mine / Everyone switch on Leads (his own login only); propAll = sees every proposal (prAll)
       9 Dec 2026 (Matthew): leadsAll also for whoever has setdesk leads=all (Scott, Brandon); propSeeAll = every proposal, read only (Bria, Lance) */
    $base = ['ok' => true, 'build' => BUILD, 'me' => ['name' => $ME, 'role' => $ROLE, 'more' => $MORE, 'special' => prAll($ME, $ROLE), 'folds' => (object) foldsOf($ME), 'leadsAll' => $MORE || (in_array($ROLE, ['admin', 'seller'], true) && deskSee($ME)['leads'] === 'all'), 'propAll' => prAll($ME, $ROLE), 'propSeeAll' => prSeeAll($ME, $ROLE)] + (defined('DESK_VIEWER') ? ['viewer' => DESK_VIEWER] : []), 'methods' => METHODS, 'outs' => OUTS, 'mouts' => MOUTS, 'today' => date('Y-m-d'),
        'nextBiz' => noAnswerDay(), 'tries' => ['max' => TRIES_MAX, 'back' => TRIES_BACK_DAYS]];   /* 7 Dec: nextBiz is a No answer's follow-up day (noAnswerDay: two days, a weekend moves on) */
    if ($MORE) $base['eod'] = eodConf();   /* 2 Dec: More's settings, Matthew's login only */
    $base['tourmail'] = tmOut($MORE);
    $base['deskmail'] = dmOut($MORE, $ME); $base['book'] = bkOut($MORE, $ME);
    /* the Inbox's counts for the tab, and my alerts (2026-11-20) */
    if (in_array($ROLE, ['admin', 'seller', 'expo'], true)) $base['inbox'] = inCountsFor($ROLE);   /* expo: its own expo emails' counts (4 Dec) */
    /* My leads (2026-11-24): Matthew's own login only; everyone else's cards never show his My-leads emails */
    $P = null; if (inIsTeam($ME)) $base['myleads'] = inMyCounts(); else $P = inPrivate();   /* 7 Dec: Matthew and Claire */
    $base['alerts'] = alOut($ME);
    /* who Peak's emails go out as (2026-11-19): set in Outbox, shown here read only */
    $mb = tmMailbox(); $base['sendFrom'] = ['email' => $mb['email'] ?: TM_ORGANIZER, 'name' => $mb['name'] ?: TM_FROM_NAME, 'shared' => (bool) ($mb['shared'] ?? false), 'warn' => (string) ($mb['warn'] ?? ''), 'ready' => (bool) $mb['ok']];
    $X = worldOut('expo', $P); $xs = jread('expo-seed.json', []);
    /* 30 Nov (Matthew: the email stats are only for him): the emails' numbers go to an admin's page only; a seller's answer has no 'mail' */
    if ($ROLE !== 'admin') unset($X['mail']);
    $X += ['questions' => $xs['questions'] ?? [], 'venues' => $xs['venues'] ?? [], 'venueNote' => $xs['venueNote'] ?? '', 'built' => $xs['built'] ?? '', 'from' => $xs['from'] ?? ''];
    $base['me']['propMake'] = prMakes($ME, $ROLE);   /* 8 Dec: who makes proposals (a per-person setting, More) */
    if ($MORE) $base['propMakers'] = prMakersOut();
    if ($ROLE === 'expo') {   /* the expo account: the Expo leads and nothing of the sponsors' */
        /* 8 Dec 2026 the expo account made sponsor proposals from here (propSide); 9 Dec 2026 (Matthew: Nneka's proposals are "for expo and golf
           cards", never sponsor ones): no sponsor data at all again; her proposals are the Expo leads' quotes (prMakes is false for expo) */
        return $base + ['expo' => $X];
    }
    $S = worldOut('sponsor', $P); $sd = jread('seed.json', []); if ($ROLE !== 'admin') unset($S['mail']);
    /* the packages go to everyone: a seller's Make a proposal and Mark signed pick from them. Profit & loss, What Peak offers and What we could
       offer are admins only (2026-11-20, Matthew): a seller's page never gets them. The Report is worked out on the page from the cards. */
    $S += ['proposals' => array_values(array_filter(propsOf('sponsor'), fn($p) => !adsHidden((string) ($p['id'] ?? '')))), 'packages' => settingOf('sponsor', 'packages', []), 'hunterLeft' => hunterLeft()];
    /* 8 Dec 2026: the lead ranking of To contact (tools/peak-rerank.py, 8 Dec: every To contact company, id => rank, 1 the best); read only here */
    $hr = jread('hot-rank.json', []); $S['hotRank'] = is_array($hr) ? (object) array_filter(array_map(fn($v) => is_numeric($v) ? (int) $v : (is_array($v) && is_numeric($v['rank'] ?? null) ? (int) $v['rank'] : 0), $hr)) : (object) [];
    if ($MORE) $S += ['pl' => settingOf('sponsor', 'pl', null), 'offer' => $sd['offer'] ?? [], 'better' => $sd['better'] ?? []];   /* More only (2 Dec) */
    if ($ROLE === 'research' || $ROLE === 'outreach') { $S = researchView($S); $X = researchView($X); $S['proposals'] = []; $S['packages'] = []; $S['hunterLeft'] = null; }
    if ($ROLE === 'outreach') { $S = otView('sponsor', $S, $ME); $X = otView('expo', $X, $ME); $base['outreach'] = otOut($ME); }
    if (inIsOwner($ME)) $base['otpl'] = otList(true);   /* the outreach scripts and Matthew's approve switch: his login only */
    /* sponsor deals (2026-11-30): sellers and admins; Matthew's own book only on his own login, never through J.A.R.V.I.S. */
    if (in_array($ROLE, ['admin', 'seller'], true)) { $S['deals'] = array_values(array_filter(dlOut(), fn($d) => !adsHidden((string) ($d['id'] ?? '')))); $base['dealConf'] = dlConfOut($ROLE === 'admin'); $S['contracts'] = array_values(array_filter(ctOut(), fn($c) => !adsHidden((string) ($c['id'] ?? '')))); $base['ctConf'] = ctConfOut($ROLE === 'admin', $ME); }
    /* 7 Dec 2026 (Matthew: proposals are private): a seller gets only the proposals, deals and contracts of companies they have a hand in,
       and on the Expo leads only those quotes (desk-deals.php prView); Matthew, Brandon and the admins get them all */
    $S = prView($S, 'sponsor', $ME, $ROLE); $X = prView($X, 'expo', $ME, $ROLE);
    if (inIsOwner($ME) && !defined('DESK_VIA')) $base['mybook'] = dlMyBook();
    /* Hiring (2026-12-01): the candidates and interviews, only for the people hrPeople() names (Matthew, Brandon, Cai); nobody else gets any of it */
    if (hrMay($ME, $ROLE)) $base['hiring'] = hrOut($ME);
    /* Suggested (2026-12-04): how many finds wait for review, for Claire's accounts and the admins only (the list itself comes with sglist) */
    if (sgSee($ROLE, $ME) && adsSees($ME, $ROLE)) $base['suggest'] = ['n' => sgPending(sgRead())];
    /* Websites (2026-12-09): the count and the cards ticked, for Matthew and Claire only (nobody else gets the key at all) */
    if (($wb = webBase($ME)) !== null) $base['websites'] = $wb;
    /* Local advertisers private (4 Dec): who sees them; the switch for Matthew's own login */
    $at = adsTeam(); $base['ads'] = ['see' => adsSees($ME, $ROLE), 'on' => $at['on']] + (inIsOwner($ME) && !defined('DESK_VIA') ? ['mine' => true, 'by' => $at['by'], 'at' => $at['at'], 'who' => $at['who'], 'people' => adsPeople()] : []);
    return $base + ['sponsor' => $S, 'expo' => $X];
}
/* 30 Nov (review item 9): a save used to reload everything (about 650 KB: every card with its research, and the fixed lists). Now each card
   carries a short fingerprint (_h) of exactly what this person is sent for it, and the page sends back the fingerprints it holds (POST data
   {have: {sponsor: {id: h}, expo: {...}}, seedv}); the answer then carries only the cards that changed, plus every card's id in order
   (ids, delta: 1). The fixed parts (the stages, the starter templates, the questions and venues, what Peak offers) carry one fingerprint
   (seedv) and are left out when the page has them (seedSame: 1). Everything else is small and always sent. The answer is worked out from
   the same dataOut as before, so a role's view (research, outreach, My leads hidden) is what is fingerprinted and nothing extra can leak.
   A plain GET is the full answer, as before (with _h and seedv added). */
function dataSlim(array $D, array $q): array {
    $seed = []; foreach (['sponsor', 'expo'] as $w) if (isset($D[$w])) foreach (SEED_KEYS as $k) if (array_key_exists($k, $D[$w])) $seed[$w][$k] = $D[$w][$k];
    $D['seedv'] = substr(md5((string) json_encode($seed, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)), 0, 12);
    $same = (string) ($q['seedv'] ?? '') === $D['seedv'];
    $have = is_array($q['have'] ?? null) ? $q['have'] : null;
    foreach (['sponsor', 'expo'] as $w) {
        if (!isset($D[$w])) continue;
        foreach ($D[$w]['recs'] as &$r) $r['_h'] = substr(md5((string) json_encode($r, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)), 0, 10);
        unset($r);
        if ($same) { foreach (SEED_KEYS as $k) unset($D[$w][$k]); $D[$w]['seedSame'] = 1; }
        if ($have !== null && is_array($have[$w] ?? null)) {
            $H = $have[$w]; $ids = []; $ch = [];
            foreach ($D[$w]['recs'] as $r) { $ids[] = $r['id']; if ((string) ($H[$r['id']] ?? '') !== $r['_h']) $ch[] = $r; }
            $D[$w]['recs'] = $ch; $D[$w]['ids'] = $ids; $D[$w]['delta'] = 1;
        }
    }
    return $D;
}
/* the research account's view of a list (2026-11-21): the cards, without what only the sellers work with: tours (visitors' names and
   emails), message templates, the desk emails sent and the words of emails received (the Inbox's) */
function researchView(array $V): array {
    $V['tours'] = []; $V['tmFailed'] = []; $V['templates'] = []; $V['starters'] = []; unset($V['mail']);
    foreach ($V['recs'] as &$r) {
        unset($r['dmails']);
        foreach ($r['touches'] as &$t) if (isset($t['mail'])) { $t['note'] = ''; unset($t['mail']); }
        unset($t);
        if (isset($r['last']['mail'])) { unset($r['last']['mail']); $r['last']['note'] = ''; }
    }
    unset($r);
    return $V;
}

/* ---- the Peak email sender's actions (key or a seller's sign-in) ---- */
function service(string $op, array $body, string $by): array {
    $w = ($body['world'] ?? '') === 'expo' ? 'expo' : 'sponsor'; $id = (string) ($body['id'] ?? '');
    $r = $op === 'emailed'
        ? deskEmailed($w, $id, (string) ($body['to'] ?? ''), (string) ($body['subject'] ?? ''), $by, (string) ($body['ref'] ?? ''), (int) ($body['at'] ?? 0))
        : ($op === 'emailbounce' ? deskBounced($w, $id, (string) ($body['to'] ?? ''), (string) ($body['note'] ?? ''), $by, (string) ($body['ref'] ?? ''))
        : deskReplied($w, $id, (string) ($body['from'] ?? ''), (string) ($body['note'] ?? ''), $by, (string) ($body['ref'] ?? ''), !empty($body['stop'])));
    if (!$r['ok']) fail($r['error'], (int) ($r['code'] ?? 400));
    unset($r['code']); return $r;
}

/* ---- the saves: each reads the records (with anything new in the log), checks, writes its rows, reads them in ---- */
function needRec(array $X, string $w, string $id, bool $removedOk = false): array {
    $ok = $w === 'expo' ? preg_match('/^x[0-9a-f]{9}$/', $id) : preg_match('/^[a-z0-9]{6,24}$/', $id);
    if (!$ok || !isset($X[$id])) fail($w === 'expo' ? 'No such expo lead.' : 'No such lead.', 404);
    if (!$removedOk && !empty($X[$id]['off'])) fail($w === 'expo' ? 'That lead was removed. Bring it back first.' : 'That company was removed. Bring it back first.', 409);
    return $X[$id];
}
function needTour(string $w, string $tid): array { foreach (toursOf($w) as $t) if ($t['tid'] === $tid) return $t; fail('No such tour.', 404); return []; }
function okSite(string $site): string {
    $site = clean($site, 160); if ($site !== '' && !preg_match('#^(https?://)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(/\S*)?$#i', $site)) fail('That website does not look right.');
    return $site;
}
function okMail(string $e): string { $e = clean($e, 120); if ($e !== '' && !filter_var($e, FILTER_VALIDATE_EMAIL)) fail('That email does not look right.'); return $e; }
function lines($in): array {   /* package lines for a proposal or a signed deal */
    $lines = [];
    foreach ((array) $in as $x) {
        if (!is_array($x)) continue; $nm = clean($x['name'] ?? '', 100); $pr = (int) round((float) ($x['price'] ?? 0)); $q = max(1, min(50, (int) ($x['qty'] ?? 1)));
        if ($nm === '' || $pr < 0 || $pr > 1000000) continue; $lines[] = ['name' => $nm, 'price' => $pr, 'qty' => $q, 'per' => clean($x['per'] ?? '', 20)];
    }
    return $lines;
}
function money0($v): ?int { return ($v === null || $v === '') ? null : max(0, min(10000000, (int) round((float) preg_replace('/[^\d.]/', '', (string) $v)))); }

/* ---- Local advertisers (2026-12-02) ----
   A company seen marketing locally, with where we saw it: one of AD_SRC, a link or a note, and the day. Onto the company already on the desk
   (the same name, phone, website or email: dupesOf) when there is one, else a new card on the Local advertisers list (list "ads", nobody owns
   it, looked up like any added company). The same sighting twice is kept once. Hot and Warm on the Leads board come from these lines.
   $body: id (a card to add it to), or name (+ site, phone, email, kind) for one that may be new; type, link, note, date. Inside the lock. */
function adFail(string $m, int $code, bool $http): array { if ($http) fail($m, $code); return ['ok' => false, 'error' => $m]; }
function adSeen(array $body, string $ME, bool $http = true): array {
    sync('sponsor', true); $X = recs('sponsor'); $now = time();
    $type = (string) ($body['type'] ?? ''); if (!isset(AD_SRC[$type])) return adFail('Pick where you saw them.', 400, $http);
    $link = clean($body['link'] ?? '', 400); $note = clean($body['note'] ?? '', 300); $date = (string) ($body['date'] ?? '');
    if ($link !== '' && !preg_match('#^https?://[^\s<>"]+$#i', $link)) return adFail('The link should start with http:// or https://.', 400, $http);
    if ($link === '' && $note === '') return adFail('Give the link where you saw it, or a short note (like "Gazette, Nov 30, page 4").', 400, $http);
    if (!okDay($date) || $date > date('Y-m-d') || $date < date('Y-m-d', strtotime('-400 days'))) return adFail('Give the day you saw it (today or earlier, within the last year).', 400, $http);
    $seen = ['type' => $type, 'link' => $link, 'note' => $note, 'date' => $date] + (!empty($body['auto']) ? ['auto' => 1] : []);
    $id = (string) ($body['id'] ?? ''); $made = false; $rows = [];
    if ($id !== '') { $R = $X[$id] ?? null; if (!$R || !empty($R['off'])) return adFail('No such company on the desk.', 404, $http); }
    else {
        $name = clean($body['name'] ?? '', 100); if ($name === '') return adFail('Give the company name.', 400, $http);
        $phone = clean($body['phone'] ?? '', 40); $site = (string) ($body['site'] ?? ''); $em = clean($body['email'] ?? '', 120);
        if ($em !== '' && !filter_var($em, FILTER_VALIDATE_EMAIL)) return adFail('That email does not look right.', 400, $http);
        $d = dupesOf($X, $name, $phone, $site, $em); $live = array_values(array_filter($d, fn($x) => !$x['removed']));
        if ($live) $id = $live[0]['id'];
        elseif ($d) return adFail('“' . $d[0]['name'] . '” was taken off the desk earlier. Nothing was added: ask Matthew if it should come back.', 409, $http);
        else {
            $site = okSite($site); if ($site !== '' && !preg_match('#^https?://#i', $site)) $site = 'https://' . $site;
            $id = substr(sha1('ads|' . $name . '|' . microtime()), 0, 10); $made = true;
            $rows[] = ['t' => 'lead', 'id' => $id, 'lead' => ['id' => $id, 'list' => 'ads', 'name' => $name, 'kind' => clean($body['kind'] ?? '', 60), 'score' => null, 'why' => '', 'route' => '', 'phone' => $phone, 'site' => $site, 'by' => $ME], 'by' => $ME, 'at' => $now];
            if ($em !== '') $rows[] = ['t' => 'contact', 'id' => $id, 'contact' => ['name' => '', 'email' => $em, 'phone' => '', 'pos' => 'General email'], 'by' => $ME, 'at' => $now];
        }
    }
    $R = $X[$id] ?? null; $k = adSeenKey($seen);
    if ($R) foreach ($R['seen'] ?? [] as $y) if (adSeenKey($y) === $k) return ['ok' => true, 'id' => $id, 'new' => false, 'merged' => true, 'dup' => true, 'name' => (string) $R['name']];
    $rows[] = ['t' => 'seen', 'id' => $id, 'seen' => $seen, 'by' => $ME, 'at' => $now];
    if (!empty($body['dry'])) return ['ok' => true, 'id' => $made ? '' : $id, 'new' => $made, 'merged' => !$made, 'dup' => false, 'dry' => true, 'name' => $R ? (string) $R['name'] : clean($body['name'] ?? '', 100)];
    commit('sponsor', $rows);
    if ($made && function_exists('lkQueue')) lkQueue('sponsor', $id);   /* looked up like any added company (within about 5 minutes) */
    if (function_exists('rpRefresh')) rpRefresh([$id]);   /* 11 Dec: Repeat advertisers (desk-suggest.php): the count, the note, the rank */
    return ['ok' => true, 'id' => $id, 'new' => $made, 'merged' => !$made && ($body['id'] ?? '') === '', 'dup' => false, 'name' => $R ? (string) $R['name'] : clean($body['name'] ?? '', 100)];
}

function act(string $op, string $w, array $body, string $ME, bool $legacy): array {
    sync($w, true);
    $X = recs($w); $C = W($w); $T = $C['T']; $now = time(); $id = (string) ($body['id'] ?? $body['lead'] ?? '');
    $canOwn = in_array($ME, owners($w), true);
    $sameName = function (string $n) use ($X, $w): void {
        if ($n === '') fail($w === 'expo' ? 'Give the organisation name.' : 'Give the company name.');
        foreach (($w === 'sponsor' && !empty($GLOBALS['DESK_ADS_HIDE']) ? recsAll($w) : $X) as $r) if (strtolower(trim((string) $r['name'])) === strtolower(trim($n)))   /* a hidden card too, with no more than this (4 Dec) */
            fail($w === 'expo' ? (!empty($r['off']) ? 'That lead was removed. Bring it back from Removed.' : 'That organisation is already in the Expo leads.')
                : (!empty($r['off']) ? 'That company was removed. Bring it back from Removed companies.' : 'That company is already on the list.'));
    };
    $newLead = function () use ($body, $ME): array {   /* a sponsor company we add, as a lead or as a sponsor already signed */
        $site = okSite((string) ($body['site'] ?? '')); $n = clean($body['name'] ?? '', 100);
        return ['id' => substr(sha1('added|' . $n . '|' . microtime()), 0, 10), 'list' => 'added', 'name' => $n, 'kind' => clean($body['kind'] ?? '', 60), 'score' => null, 'why' => clean($body['why'] ?? '', 400), 'route' => '', 'phone' => clean($body['phone'] ?? '', 40), 'site' => $site, 'by' => $ME];
    };
    if ($op === 'adseen') return adSeen($body, $ME);
    switch ($op) {
        /* one touch: how they were reached and how it went (2026-11-17) */
        case 'touch': {
            $R = needRec($X, $w, $id); $m = (string) ($body['m'] ?? ''); $o = (string) ($body['out'] ?? '');
            if (!isset(METHODS[$m]) || $m === 'other') fail('Pick how you reached them.');
            if (!in_array($o, MOUTS[$m], true)) fail('Pick how it went.');
            $when = (int) ($body['when'] ?? 0); if ($when === 0) $when = $now; elseif ($when > $now + 600 || $when < $now - 30 * 86400) fail('Pick a time in the last 30 days.');
            $fu = (string) ($body['fu'] ?? ''); if ($fu !== '' && (!okDay($fu) || $fu < date('Y-m-d'))) fail('Pick a follow-up day from today on.');
            /* 7 Dec 2026 (Matthew): a No answer (or a voicemail left) sent with no follow-up at all (J.A.R.V.I.S., an old page) gets the page's
               default, two days on (noAnswerDay). An empty fu is the page's "None" and stays none. */
            if (!array_key_exists('fu', $body) && isNoAnswer($m, $o)) $fu = noAnswerDay();
            $k = newKey(); $touch = ['m' => $m, 'out' => $o, 'note' => clean($body['note'] ?? '', 600), 'when' => $when];
            /* sent from a message template (2026-11-18): which one, kept on the touch */
            $tpl = clean($body['tpl'] ?? '', 40); if ($tpl !== '') { if (!preg_match('/^[a-z0-9-]{1,40}$/', $tpl)) fail('No such template.'); $touch['tpl'] = $tpl; }
            commit($w, touchRows($w, $R, $k, $touch, $ME, $canOwn, $fu, clean($body['fuWhat'] ?? '', 160), $now));
            $R = recs($w)[$id]; return ['ok' => true, 'k' => $k, 'stage' => $R['stage'], 'owner' => $R['owner'], 'tries' => missCount($R)];
        }
        /* undo a touch: gone from the card (the log keeps it); the stage it moved to goes back if nothing has moved it since */
        case 'touchdel': {
            $R = needRec($X, $w, $id); $k = (string) ($body['k'] ?? ''); $t = null; foreach ($R['touches'] as $x) if ($x['k'] === $k) $t = $x;
            if (!$t) fail('No such touch.', 404);
            $rows = [['t' => $T['touchdel'], 'id' => $id, 'k' => $k, 'by' => $ME, 'at' => $now]];
            $h = end($R['hist']) ?: null;
            if ($h && ($h['tk'] ?? '') === $k && $R['stage'] === $h['to'] && isset($t['from'])) $rows[] = rowStage($w, $id, (string) $t['from'], $ME, $now, ['undo' => $k]);
            commit($w, $rows); return ['ok' => true, 'stage' => recs($w)[$id]['stage']];
        }
        case 'stage': {
            $R = needRec($X, $w, $id); $st = stageKey($w, (string) ($body['stage'] ?? '')); if (!isset($C['stages'][$st])) fail('Pick a stage.');
            $why = clean($body['why'] ?? '', 200); $extra = []; $rows = [];
            if ($st === 'notnow') {
                $back = (string) ($body['back'] ?? ''); if ($back === '' && $legacy) $back = date('Y-m-d', strtotime('+30 days'));
                if (!okDay($back) || $back < date('Y-m-d')) fail('Pick the day to come back to them.');
                $extra = ['back' => $back, 'why' => $why];
                $rows[] = rowStage($w, $id, $st, $ME, $now, $extra);
                $rows[] = rowNext($w, $id, ['date' => $back, 'what' => 'Come back to them' . ($why !== '' ? ': ' . $why : '')], $ME, $now);
            } elseif ($st === 'lost') {
                if ($why === '' && $legacy) $why = 'Said no';
                if ($why === '') fail('Say why it was lost.');
                $rows[] = rowStage($w, $id, $st, $ME, $now, ['why' => $why]);
                if (!empty($R['next'])) $rows[] = rowNext($w, $id, null, $ME, $now);
            } else {
                if ($st === $R['stage'] && !in_array($st, ['quote', 'booked'], true)) return ['ok' => true, 'stage' => $st];
                if ($w === 'expo' && $st === 'quote') $extra['quote'] = ['amount' => money0($body['amount'] ?? null), 'note' => clean($body['note'] ?? '', 300)];
                if ($w === 'expo' && $st === 'booked') { $d = (string) ($body['date'] ?? ''); if ($d !== '' && !okDay($d)) fail('Pick the event date.'); $extra['booked'] = ['date' => $d, 'amount' => money0($body['amount'] ?? null), 'note' => clean($body['note'] ?? '', 300)]; }
                $rows[] = rowStage($w, $id, $st, $ME, $now, $extra);
            }
            commit($w, $rows); return ['ok' => true, 'stage' => $st];
        }
        /* who works it: one of the sellers, or nobody (Open) */
        case 'owner': {
            needRec($X, $w, $id); $o = clean($body['owner'] ?? '', 60);
            if ($o !== '' && !in_array($o, owners($w), true)) fail('Pick someone on the desk.');
            commit($w, [rowOwner($w, $id, $o, $ME, $now)]); return ['ok' => true, 'owner' => $o];
        }
        case 'next': {
            needRec($X, $w, $id); $d = (string) ($body['date'] ?? ''); $wh = clean($body['what'] ?? '', 160);
            if ($d !== '' && !okDay($d)) fail('Pick a date.');
            commit($w, [rowNext($w, $id, $d === '' && $wh === '' ? null : ['date' => $d, 'what' => $wh], $ME, $now)]); return ['ok' => true];
        }
        case 'note': {
            needRec($X, $w, $id); $n = clean($body['note'] ?? '', 1000); if ($n === '') fail('Write the note first.');
            commit($w, [['t' => $T['note'], 'id' => $id, 'note' => $n, 'by' => $ME, 'at' => $now]]); return ['ok' => true];
        }
        case 'notedel': {
            $R = needRec($X, $w, $id); $nk = (string) ($body['nk'] ?? ''); if (!in_array($nk, array_column($R['notes'], 'k'), true)) fail('No such note.', 404);
            commit($w, [['t' => $T['notedel'], 'id' => $id, 'nk' => $nk, 'by' => $ME, 'at' => $now]]); return ['ok' => true];
        }
        case 'contact': {
            $R = needRec($X, $w, $id);
            $role = clean($body['role'] ?? $body['pos'] ?? '', 80);
            $c = ['name' => clean($body['name'] ?? '', 80), 'email' => okMail((string) ($body['email'] ?? '')), 'phone' => clean($body['phone'] ?? '', 40)];
            $c = $w === 'expo' ? $c + ['role' => $role, 'notes' => clean($body['notes'] ?? '', 400)] : $c + ['pos' => $role];
            if ($c['name'] === '' && $c['email'] === '' && $c['phone'] === '') fail('Give a name, email or phone.');
            /* Sixfold's doubles (2026-11-18): the same email, phone or name already on this card, or the same email or phone at another company.
               "Add the new details to" (of: their key) fills in what that person lacks; "Keep both" (keep) adds them anyway. */
            $P = people($w, $R + ['scan' => $w === 'sponsor' ? (jread('scans.json', [])[$id] ?? []) : []]);
            $of = clean($body['of'] ?? '', 200);
            if ($of !== '') { if (!in_array($of, array_column($P, 'key'), true)) fail('That contact is not on this card.', 404); $c['of'] = $of; }
            elseif (empty($body['keep'])) {
                $em = strtolower($c['email']); $ph = digits10($c['phone']); $nm = strtolower(trim($c['name'])); $d = [];
                foreach (array_merge($R['contacts'] ?? [], $R['added'] ?? []) as $q) {
                    if (!empty($q['of'])) continue; $k = personKey($q); $why = [];
                    $qe = strtolower(trim((string) (($q['email'] ?? '') ?: ($q['dncEmail'] ?? '')))); $qp = digits10((string) (($q['phone'] ?? '') ?: ($q['dncPhone'] ?? '')));
                    if ($em !== '' && $qe === $em) $why[] = 'the same email'; if ($ph !== '' && $qp === $ph) $why[] = 'the same phone';
                    if ($nm !== '' && strtolower(trim((string) ($q['name'] ?? ''))) === $nm) $why[] = 'the same name';
                    if ($why) { $d[] = ['same' => true, 'key' => $k, 'name' => (string) ($q['name'] ?? '') ?: ($qe ?: 'a contact'), 'why' => implode(', ', $why), 'dnc' => isset(($R['dnc'] ?? [])[$k])]; }
                }
                if (!$d && ($em !== '' || $ph !== '')) foreach (dupesOf($X, '', $c['phone'], '', $c['email'], $id) as $x) $d[] = ['same' => false, 'id' => $x['id'], 'name' => $x['name'], 'why' => $x['why'], 'removed' => $x['removed']];
                if ($d) { http_response_code(409); return ['ok' => false, 'error' => 'That person may already be on the desk.', 'dupes' => array_slice($d, 0, 5)]; }
            }
            commit($w, [['t' => $T['contact'], 'id' => $id, 'contact' => $c, 'by' => $ME, 'at' => $now]]); return ['ok' => true];
        }
        /* edit a person on the card (2026-11-18): any field can be corrected or cleared, checked as when they were added (okMail; a name,
           email or phone left), with the same duplicate warning for a new email, phone or name (keep: save anyway). One row: who, when, the
           person as the card showed them and as they are now. Someone marked Don't contact keeps their hidden email and phone. */
        case 'contactedit': {
            $R = needRec($X, $w, $id); $key = clean($body['key'] ?? '', 200); $n = max(0, (int) ($body['n'] ?? 0));
            $x = contactAt($R, $key, $n); if (!$x) fail('That contact is not on this card any more. Reload and try again.', 404);
            $P = people($w, $R + ['scan' => $w === 'sponsor' ? (jread('scans.json', [])[$id] ?? []) : []]); $shown = null;
            foreach ($P as $p) if (!empty($p['ed']) && $p['key'] === $key && (int) $p['kn'] === $n) $shown = $p;
            $c = $R[$x[0]][$x[1]]; $dn = !empty($c['dnc']) || isset(($R['dnc'] ?? [])[$key]);
            $was = contactVals($w, $shown ? ['name' => $shown['name'], 'role' => $shown['role'], 'email' => $shown['email'], 'phone' => $shown['phone'], 'notes' => $shown['notes'] ?? ''] : $c);
            $nw = $was; $has = fn($f) => array_key_exists($f, $body) && $body[$f] !== null;
            if ($has('name')) $nw['name'] = clean($body['name'], 80);
            if ($has('role') || $has('pos')) $nw['role'] = clean($body['role'] ?? $body['pos'], 80);
            if ($w === 'expo' && $has('notes')) $nw['notes'] = clean($body['notes'], 400);
            if (!$dn) { if ($has('email')) $nw['email'] = okMail((string) $body['email']); if ($has('phone')) $nw['phone'] = clean($body['phone'], 40); }
            else { unset($was['email'], $was['phone'], $nw['email'], $nw['phone']); }
            $em0 = $dn ? (string) ($c['dncEmail'] ?? '') : $nw['email']; $ph0 = $dn ? (string) ($c['dncPhone'] ?? '') : $nw['phone'];
            if ($nw['name'] === '' && $em0 === '' && $ph0 === '') fail('Give a name, email or phone.');
            if ($nw === $was) return ['ok' => true, 'same' => true];
            if (empty($body['keep'])) {
                $ch = fn($f) => isset($nw[$f]) && strtolower(trim((string) $nw[$f])) !== strtolower(trim((string) ($was[$f] ?? '')));
                $em = $ch('email') ? strtolower(trim($nw['email'])) : ''; $ph = $ch('phone') ? digits10($nw['phone']) : ''; $nm = $ch('name') ? strtolower(trim($nw['name'])) : ''; $d = [];
                foreach (contactRefs($R) as $y) {
                    if ($y[0] === $x[0] && $y[1] === $x[1]) continue; $q = $R[$y[0]][$y[1]]; $why = [];
                    $qe = strtolower(trim((string) (($q['email'] ?? '') ?: ($q['dncEmail'] ?? '')))); $qp = digits10((string) (($q['phone'] ?? '') ?: ($q['dncPhone'] ?? '')));
                    if ($em !== '' && $qe === $em) $why[] = 'the same email'; if ($ph !== '' && $qp === $ph) $why[] = 'the same phone';
                    if ($nm !== '' && strtolower(trim((string) ($q['name'] ?? ''))) === $nm) $why[] = 'the same name';
                    if ($why) $d[] = ['same' => true, 'key' => $y[2], 'name' => (string) ($q['name'] ?? '') ?: ($qe ?: 'a contact'), 'why' => implode(', ', $why), 'dnc' => isset(($R['dnc'] ?? [])[$y[2]])];
                }
                if (!$d && ($em !== '' || $ph !== '')) foreach (dupesOf($X, '', $ph, '', $em, $id) as $z) $d[] = ['same' => false, 'id' => $z['id'], 'name' => $z['name'], 'why' => $z['why'], 'removed' => $z['removed']];
                if ($d) { http_response_code(409); return ['ok' => false, 'error' => 'That person may already be on the desk.', 'dupes' => array_slice($d, 0, 5)]; }
            }
            commit($w, [['t' => $T['contactedit'], 'id' => $id, 'key' => $key, 'n' => $n, 'was' => $was, 'now' => $nw, 'by' => $ME, 'at' => $now0 = time()]]);
            $A = recs($w)[$id]; $y = null; foreach (contactRefs($A) as $z) if ($z[0] === $x[0]) { $q = $A[$z[0]][$z[1]]; if (($q['ed']['at'] ?? 0) === $now0 && ($q['ed']['by'] ?? '') === $ME) $y = $z; }
            return ['ok' => true, 'key' => $y ? $y[2] : ''];
        }
        /* remove a person from the card (2026-11-18); the log keeps them */
        /* 2026-11-28 (Matthew): dnc: true (the confirm's tick, on by default) writes their Don't contact first, in the same save, so the
           block outlives the person on the card (the mark stays on the record; contactDelRow then keeps their email and phone out of the row) */
        case 'contactdel': {
            $R = needRec($X, $w, $id); $ck = clean($body['key'] ?? '', 200); $cn = max(0, (int) ($body['n'] ?? 0)); $rows = [];
            if (!empty($body['dnc']) && contactAt($R, $ck, $cn)) foreach (dncKeysOf($R, $ck) as $k) if (!isset(($R['dnc'] ?? [])[$k])) {
                $rows[] = ['t' => $T['dnc'], 'id' => $id, 'key' => $k, 'on' => true, 'why' => 'Removed from the card', 'by' => $ME, 'at' => $now]; $R['dnc'][$k] = ['why' => 'Removed from the card'];
            }
            $row = contactDelRow($w, $R, $ck, $cn, $ME, $now);
            if (!$row) fail('That contact is not on this card any more. Reload and try again.', 404);
            $rows[] = $row; commit($w, $rows); return ['ok' => true, 'dnc' => count($rows) - 1];
        }
        /* Don't contact (2026-11-18): this person asked not to be contacted. Their call, text and email buttons go, and the email sender skips
           them. on: false takes it off again. */
        case 'dnc': {
            $R = needRec($X, $w, $id); $key = clean($body['key'] ?? '', 200); $on = !empty($body['on']);
            $P = people($w, $R + ['scan' => $w === 'sponsor' ? (jread('scans.json', [])[$id] ?? []) : []]);
            if ($key === '' || (!in_array($key, array_column($P, 'key'), true) && !isset(($R['dnc'] ?? [])[$key]))) fail('No such contact on this card.', 404);
            if ($on === isset(($R['dnc'] ?? [])[$key])) return ['ok' => true, 'same' => true];
            $why = clean($body['why'] ?? '', 160); if ($on && $why === '') $why = 'Asked not to be contacted';
            commit($w, [['t' => $T['dnc'], 'id' => $id, 'key' => $key, 'on' => $on, 'why' => $on ? $why : '', 'by' => $ME, 'at' => $now]]); return ['ok' => true];
        }
        /* the message templates (admins; checked in handle): a list, or reset: true for the starters again */
        case 'templates': {
            if (!empty($body['reset'])) { commit($w, [['t' => $T['templates'], 'templates' => [], 'by' => $ME, 'at' => $now]]); return ['ok' => true, 'templates' => starterTemplates($w)]; }
            $ST = []; foreach (starterTemplates($w) as $s) $ST[$s['k']] = $s; $out = []; $seen = [];
            foreach (array_slice((array) ($body['templates'] ?? []), 0, 20) as $x) {
                if (!is_array($x)) continue; $nm = clean($x['name'] ?? '', 60); if ($nm === '') continue;
                $k = preg_replace('/[^a-z0-9-]/', '', strtolower((string) ($x['k'] ?? ''))) ?: substr(preg_replace('/[^a-z0-9]+/', '-', strtolower($nm)) ?? 't', 0, 30);
                while (isset($seen[$k])) $k .= '-2'; $seen[$k] = 1;
                $t = ['k' => substr($k, 0, 40), 'name' => $nm, 'when' => in_array($x['when'] ?? '', ['new', 'voicemail', 'tour', 'proposal', 'quote', 'toured', 'tries', ''], true) ? (string) ($x['when'] ?? '') : '',
                    'text' => mb_substr(trim(str_replace("\r", '', (string) ($x['text'] ?? ''))), 0, 600), 'subject' => clean($x['subject'] ?? '', 160), 'body' => mb_substr(trim(str_replace("\r", '', (string) ($x['body'] ?? ''))), 0, 3000)];
                if ($t['text'] === '' && $t['body'] === '') fail('“' . $nm . '” needs a text or an email.');
                if (deskCalLink($t['text'], $t['subject'], $t['body'])) fail('“' . $nm . '” has a private calendar link in it (a My calendar link). That link is only for one person’s own calendar: take it out (in an email, “Insert my booking link” adds the booking link).');   /* 4 Dec */
                if (preg_match_all('/\{([^}]*)\}/', $t['text'] . $t['subject'] . $t['body'], $mm)) foreach ($mm[1] as $f) if (!in_array($f, ['first', 'company', 'tour', 'me'], true)) fail('“' . $nm . '” has {' . $f . '} in it. The fields are {first}, {company}, {tour} and {me}.');
                $s = $ST[$t['k']] ?? null; $t['starter'] = $s && $s['name'] === $t['name'] && $s['text'] === $t['text'] && $s['subject'] === $t['subject'] && $s['body'] === $t['body'];
                $out[] = $t;
            }
            if (!$out) fail('Keep at least one template.');
            commit($w, [['t' => $T['templates'], 'templates' => $out, 'by' => $ME, 'at' => $now]]); return ['ok' => true, 'templates' => $out];
        }
        case 'add': {
            /* Merge (the duplicate check): what was typed goes onto the company already on the desk, nothing new is made */
            if (!empty($body['merge'])) {
                $mid = (string) $body['merge']; $R = needRec($X, $w, $mid); $rows = [];
                $ph = clean($body['phone'] ?? '', 40); $em = okMail((string) ($body['email'] ?? '')); $cn = $w === 'sponsor' ? '' : clean($body['cname'] ?? '', 80);   /* a sponsor's contact and owner: addPeople below */
                if (($ph !== '' && !in_array(digits10($ph), recPhones($R), true)) || ($em !== '' && !in_array(strtolower($em), recEmails($R), true)) || ($cn !== '' && $em === '' && $ph === ''))
                    $rows[] = ['t' => $T['contact'], 'id' => $mid, 'contact' => ['name' => $cn, 'email' => $em, 'phone' => $ph] + ($w === 'expo' ? ['role' => clean($body['crole'] ?? '', 80), 'notes' => ''] : ['pos' => $cn === '' ? 'Phone given when added again' : '']), 'by' => $ME, 'at' => $now];
                if ($w === 'sponsor') foreach (addPeople($body) as $c) if (!personOnCard($R, $c)) $rows[] = ['t' => $T['contact'], 'id' => $mid, 'contact' => $c, 'by' => $ME, 'at' => $now];
                $site = okSite((string) ($body['site'] ?? '')); if ($site !== '' && (string) ($R['site'] ?? '') === '') $rows[] = ['t' => 'site', 'id' => $mid, 'site' => $site, 'by' => $ME, 'at' => $now];
                $said = array_filter([clean($body['why'] ?? '', 300), clean($body['kind'] ?? $body['cat'] ?? '', 60), clean($body['events'] ?? '', 200)]);
                $rows[] = ['t' => $T['note'], 'id' => $mid, 'note' => 'Added again as “' . clean($body['name'] ?? '', 100) . '” and merged into this one' . ($said ? ': ' . implode(' · ', $said) : '.'), 'by' => $ME, 'at' => $now];
                commit($w, $rows);
                if (array_filter($rows, fn($r) => $r['t'] === 'site')) lkQueue($w, $mid, 'merged with a website');   /* looked up within about 5 minutes */
                return ['ok' => true, 'id' => $mid, 'merged' => true];
            }
            $dupe = function (string $n, string $ph, string $site, string $em) use ($X, $body) {
                if (!empty($body['keep'])) return null; $d = dupesOf($X, $n, $ph, $site, $em); if (!$d) return null;
                http_response_code(409); return ['ok' => false, 'error' => 'This may already be on the desk.', 'dupes' => $d];
            };
            if ($w === 'sponsor') {
                $sameName(clean($body['name'] ?? '', 100));
                if ($d = $dupe(clean($body['name'] ?? '', 100), clean($body['phone'] ?? '', 40), (string) ($body['site'] ?? ''), okMail((string) ($body['cemail'] ?? '')))) return $d;
                $lead = $newLead(); $rows = [['t' => 'lead', 'id' => $lead['id'], 'lead' => $lead, 'by' => $ME, 'at' => $now]];
                foreach (addPeople($body) as $c) $rows[] = ['t' => 'contact', 'id' => $lead['id'], 'contact' => $c, 'by' => $ME, 'at' => $now];   /* the contact and the business owner (1 Dec) */
                if ($canOwn) $rows[] = rowOwner($w, $lead['id'], $ME, $ME, $now);
                commit($w, $rows); lkQueue($w, $lead['id']);   /* looked up within about 5 minutes (2026-11-24), never in this request */
                return ['ok' => true, 'id' => $lead['id']];
            }
            /* an expo lead added by hand: it lives in the Expo leads only */
            $n = clean($body['name'] ?? '', 100); $sameName($n);
            if ($d = $dupe($n, clean($body['phone'] ?? '', 40), (string) ($body['site'] ?? ''), (string) ($body['email'] ?? ''))) return $d;
            $site = okSite((string) ($body['site'] ?? '')); if ($site !== '' && !preg_match('#^https?://#i', $site)) $site = 'https://' . $site;
            $em = okMail((string) ($body['email'] ?? '')); $pri = (int) ($body['pri'] ?? 2); if ($pri < 1 || $pri > 3) $pri = 2;
            $nid = 'x' . substr(sha1('expo-added|' . $n . '|' . microtime()), 0, 9);
            $org = ['id' => $nid, 'pri' => $pri, 'cat' => clean($body['cat'] ?? '', 60), 'name' => $n, 'events' => clean($body['events'] ?? '', 400), 'venue' => clean($body['venue'] ?? '', 160),
                'size' => clean($body['size'] ?? '', 120), 'last' => '', 'why' => clean($body['why'] ?? '', 400), 'site' => $site, 'route' => '', 'srcs' => [], 'checked' => '', 'contacts' => [], 'by' => $ME, 'mine' => true];
            if (($body['list'] ?? '') === GOLF_LIST) $org = golfOrg($org, $body);   /* 9 Dec: a golf course, on the Golf courses tab */
            $c = ['name' => clean($body['cname'] ?? '', 80), 'role' => clean($body['crole'] ?? '', 80), 'email' => $em, 'phone' => clean($body['phone'] ?? '', 40), 'notes' => ''];
            $rows = [['t' => 'xlead', 'id' => $nid, 'org' => $org, 'by' => $ME, 'at' => $now]];
            if ($c['name'] !== '' || $c['email'] !== '' || $c['phone'] !== '') $rows[] = ['t' => 'xcontact', 'id' => $nid, 'contact' => $c, 'by' => $ME, 'at' => $now];
            if ($canOwn) $rows[] = rowOwner($w, $nid, $ME, $ME, $now);
            commit($w, $rows); lkQueue($w, $nid);
            return ['ok' => true, 'id' => $nid];
        }
        /* 9 Dec 2026 (Matthew): rename a company card (both lists). Admins and the card's owner (the check is before act(), where the role is
           known); the same name as another card is refused like Add; the old name stays in the card's history. */
        case 'rename': {
            $R = needRec($X, $w, $id); $nw = clean($body['name'] ?? '', 100);
            if ($nw === (string) $R['name']) fail('That is its name already.');
            if ($nw === '') fail('Give the new name.');
            if (strtolower(trim($nw)) !== strtolower(trim((string) $R['name']))) $sameName($nw);
            if (!empty($body['dry'])) return ['ok' => true, 'dry' => true, 'id' => $id, 'was' => (string) $R['name'], 'name' => $nw];
            commit($w, [['t' => $T['rename'], 'id' => $id, 'name' => $nw, 'by' => $ME, 'at' => $now]]);
            return ['ok' => true, 'id' => $id, 'was' => (string) $R['name'], 'name' => $nw];
        }
        /* 9 Dec 2026: Move to Expo leads, from a golf course's card (Nneka, once it is a real lead). Everything on the card stays. */
        case 'golfmove': {
            if ($w !== 'expo') fail('Unknown action.', 404);
            $R = needRec($X, $w, $id); if (($R['list'] ?? '') !== GOLF_LIST) fail('That one is in the Expo leads already.', 409);
            commit($w, [['t' => $T['golfmove'], 'id' => $id, 'by' => $ME, 'at' => $now]]);
            return ['ok' => true, 'id' => $id, 'list' => ''];
        }
        /* take a company off the desk (2026-10-24); everything stays in the log, and it can come back */
        /* 2026-11-28 (Matthew): dnc: true (the confirm's tick, on by default) marks everyone on the card Don't contact in the same save, each
           with its own row. Bring back leaves those marks: they come off only by Allow contact again. */
        case 'del': {
            $R = needRec($X, $w, $id, !empty($body['addwhy'])); $rows = [];
            /* 16 Dec 2026 (Matthew): why it is removed, required; addwhy: give an earlier removal its reason */
            $why = clean($body['why'] ?? '', 300); if (mb_strlen($why) < 3) fail('Say why you are removing it.');
            if (!empty($body['addwhy'])) { if (empty($R['off'])) fail('It is not removed.'); commit($w, [['t' => $T['del'], 'id' => $id, 'why' => $why, 'addwhy' => 1, 'by' => $ME, 'at' => $now]]); return ['ok' => true]; }
            if (!empty($R['off'])) fail('It is already removed.');
            if (!empty($body['dnc'])) {
                $P = people($w, $R + ['scan' => $w === 'sponsor' ? (jread('scans.json', [])[$id] ?? []) : []]); $seen = [];
                foreach ($P as $p) { $k = (string) ($p['key'] ?? ''); if ($k === '' || isset($seen[$k]) || isset(($R['dnc'] ?? [])[$k])) continue; $seen[$k] = 1;
                    $rows[] = ['t' => $T['dnc'], 'id' => $id, 'key' => $k, 'on' => true, 'why' => 'Removed with the company', 'by' => $ME, 'at' => $now]; }
            }
            $rows[] = ['t' => $T['del'], 'id' => $id, 'why' => $why, 'by' => $ME, 'at' => $now]; commit($w, $rows); return ['ok' => true, 'dnc' => count($rows) - 1];
        }
        case 'back': {
            $R = needRec($X, $w, $id, true); if (empty($R['off'])) fail($w === 'expo' ? 'That lead is in the Expo leads already.' : 'That company is on the desk already.');
            commit($w, [['t' => $T['back'], 'id' => $id, 'by' => $ME, 'at' => $now]]); return ['ok' => true];
        }
        /* tours at Peak, for a sponsor or an expo lead: booking one moves it to its tour stage */
        case 'tour': {
            $R = needRec($X, $w, $id); $d = (string) ($body['date'] ?? ''); $tm = (string) ($body['time'] ?? '');
            if (!okDay($d) || $d < date('Y-m-d')) fail('Pick today or a later day.');
            if (!okTime($tm)) fail('Pick a time.');
            $tid = bin2hex(random_bytes(5)); $em = strtolower(okMail((string) ($body['email'] ?? '')));
            /* 2026-11-19: the contact's email, the length (default 30 minutes) and whether a confirmation email was asked for */
            $rows = [['t' => $T['tour'], 'tid' => $tid, 'id' => $id, 'lead' => $id, 'date' => $d, 'time' => $tm, 'who' => clean($body['who'] ?? '', 120), 'note' => clean($body['note'] ?? '', 400),
                'email' => $em, 'mins' => tmMins($body['mins'] ?? 30), 'mail' => $em !== '' && !empty($body['mail']) && tmConf()['on'], 'by' => $ME, 'at' => $now]];
            $to = forwardTo($w, (string) $R['stage'], $C['tourSt']); if ($to !== '') $rows[] = rowStage($w, $id, $to, $ME, $now);
            if ($canOwn && ownerOpen((string) $R['owner'])) $rows[] = rowOwner($w, $id, $ME, $ME, $now);
            commit($w, $rows); return ['ok' => true, 'tid' => $tid];
        }
        case 'tourdel': { $tid = (string) ($body['tid'] ?? ''); needTour($w, $tid); commit($w, [['t' => $T['tourdel'], 'tid' => $tid, 'by' => $ME, 'at' => $now]]); return ['ok' => true]; }
        case 'tourmove': {
            $tid = (string) ($body['tid'] ?? ''); needTour($w, $tid); $d = (string) ($body['date'] ?? ''); $tm = (string) ($body['time'] ?? '');
            if (!okDay($d) || $d < date('Y-m-d')) fail('Pick today or a later day.');
            if (!okTime($tm)) fail('Pick a time.');
            commit($w, [['t' => $T['tourmove'], 'tid' => $tid, 'date' => $d, 'time' => $tm, 'by' => $ME, 'at' => $now]]); return ['ok' => true];
        }
        /* how a tour went: they came (an in-person touch) or did not show */
        case 'tourout': {
            $tid = (string) ($body['tid'] ?? ''); $t = needTour($w, $tid); $o = (string) ($body['out'] ?? '');
            if (!in_array($o, ['toured', 'noshow'], true)) fail('Pick how it went.');
            $rows = [['t' => $T['tourout'], 'tid' => $tid, 'out' => $o, 'by' => $ME, 'at' => $now]];
            $R = $X[(string) ($t['lead'] ?? '')] ?? null;
            if ($R && empty($R['off'])) {
                $when = (int) strtotime($t['date'] . ' ' . $t['time']); if ($when <= 0 || $when > $now) $when = $now;
                $rows[] = rowTouch($w, (string) $R['id'], newKey(), ['m' => 'inperson', 'out' => $o, 'note' => $o === 'toured' ? 'Came for the tour at Peak' : 'Did not come for the tour', 'when' => $when, 'tid' => $tid], $ME, $now);
            }
            commit($w, $rows); return ['ok' => true];
        }
        /* ---- sponsors only ---- */
        /* 15 Dec 2026: Contact form only (desk-store.php apply explains); anyone who edits the card's contact details: research, outreach,
           sellers, expo, admins. The read-only Claude Check and Matthew looking at someone's desk are refused before this (handleIn). */
        case 'cform': {
            $R = needRec($X, $w, $id); $on = !empty($body['on']);
            if ($on === !empty($R['cform'])) return ['ok' => true, 'on' => $on, 'same' => true];
            commit($w, [['t' => 'cform', 'id' => $id, 'on' => $on, 'by' => $ME, 'at' => $now]]); return ['ok' => true, 'on' => $on];
        }
        case 'site': {
            needRec($X, $w, $id); $site = clean($body['site'] ?? '', 160);
            if (!preg_match('#^(https?://)?[a-z0-9-]+(\.[a-z0-9-]+)*\.[a-z]{2,}(/\S*)?$#i', $site)) fail('That website does not look right.');
            commit($w, [['t' => 'site', 'id' => $id, 'site' => $site, 'by' => $ME, 'at' => $now]]); return ['ok' => true];
        }
        case 'scan': {
            /* look a company up now: its website, or (hunter) the people Hunter knows at its domain */
            $L = needRec($X, $w, $id); $hun = !empty($body['hunter']);
            @set_time_limit(120);
            if ($hun) {
                if (hunterDomain($L) === '') fail('Add their website first: Hunter searches by it.');
                $left = hunterLeft(true); if ($left === null) fail('Hunter is not set up here.'); if ($left < 1) fail('No Hunter searches left this month.');
                $r = scanAndSave($L, 'hunter');   /* a paid search stays under the lock: two at once could pass the same "searches left" check */ if ($r['hunter']['err'] !== '') fail($r['hunter']['err']);
                return ['ok' => true, 'found' => count($r['hunter']['people'])];
            }
            if (siteOf($L) === '' && srcUrl($L) === '') fail('Add their website first.');
            $prev = jread('scans.json', [])[$id] ?? null;
            if ($prev && ($prev['at'] ?? 0) > time() - 60) return ['ok' => true, 'scan' => $prev];   /* looked up a minute ago */
            return ['ok' => true, 'scan' => lockPause(fn() => scanAndSave($L, 'site'))];   /* the fetch runs outside the desk's lock (it saves under scans.lock) */
        }
        case 'proposal': {
            $R = needRec($X, $w, $id); $lines = lines($body['lines'] ?? []);
            if (!$lines) fail('Add at least one package.');
            $pid = bin2hex(random_bytes(5)); $total = array_sum(array_map(fn($x) => $x['price'] * $x['qty'], $lines));
            $rows = [['t' => 'proposal', 'pid' => $pid, 'id' => $id, 'lead' => $id, 'company' => $R['name'], 'to' => clean($body['to'] ?? '', 120), 'lines' => $lines, 'total' => $total, 'note' => clean($body['note'] ?? '', 1200), 'by' => $ME, 'at' => $now]];
            $to = forwardTo($w, (string) $R['stage'], 'proposal'); if ($to !== '') $rows[] = rowStage($w, $id, $to, $ME, $now);
            commit($w, $rows); return ['ok' => true, 'pid' => $pid, 'total' => $total];
        }
        case 'signed':
        case 'sponsor': {
            /* signed: what they bought, from when, for how long (2026-10-24). sponsor: a sponsor we just got, in one step */
            $d = (string) ($body['start'] ?? ''); $m = (int) ($body['months'] ?? 12);
            if ($op === 'sponsor') $sameName(clean($body['name'] ?? '', 100)); else $R = needRec($X, $w, $id);
            if (!okDay($d)) fail('Pick the start date.');
            if ($m < 1 || $m > 60) fail('Give the length in months (1 to 60).');
            $lines = lines($body['lines'] ?? []);
            $sg = ['lines' => $lines, 'total' => array_sum(array_map(fn($x) => $x['price'] * $x['qty'], $lines)), 'start' => $d, 'months' => $m, 'who' => clean($body['who'] ?? '', 120), 'note' => clean($body['note'] ?? '', 600)];
            $rows = [];
            if ($op === 'sponsor') {
                $c = ['name' => clean($body['cname'] ?? '', 80), 'pos' => clean($body['cpos'] ?? '', 80), 'email' => okMail((string) ($body['cemail'] ?? '')), 'phone' => clean($body['cphone'] ?? '', 40)];
                $lead = $newLead(); $id = $lead['id']; $R = ['stage' => 'new', 'owner' => ''];
                $rows[] = ['t' => 'lead', 'id' => $id, 'lead' => $lead, 'by' => $ME, 'at' => $now];
                if ($c['name'] !== '' || $c['email'] !== '' || $c['phone'] !== '') $rows[] = ['t' => 'contact', 'id' => $id, 'contact' => $c, 'by' => $ME, 'at' => $now];
            }
            $rows[] = ['t' => 'signed', 'id' => $id, 'signed' => $sg, 'by' => $ME, 'at' => $now];
            if ($R['stage'] !== 'signed') $rows[] = rowStage($w, $id, 'signed', $ME, $now);
            if ($canOwn && ownerOpen((string) $R['owner'])) $rows[] = rowOwner($w, $id, $ME, $ME, $now);
            commit($w, $rows); return ['ok' => true, 'id' => $id];
        }
        case 'todo': {
            needRec($X, $w, $id); $tx = clean($body['text'] ?? '', 160); if ($tx === '') fail('Write the to-do first.');
            commit($w, [['t' => 'todo', 'id' => $id, 'k' => bin2hex(random_bytes(4)), 'text' => $tx, 'by' => $ME, 'at' => $now]]); return ['ok' => true];
        }
        case 'tododone':
        case 'tododel': {
            $R = needRec($X, $w, $id); $k = (string) ($body['k'] ?? '');
            if (!in_array($k, array_column($R['todos'], 'k'), true)) fail('No such to-do.', 404);
            commit($w, [['t' => $op, 'id' => $id, 'k' => $k, 'done' => !empty($body['done']), 'by' => $ME, 'at' => $now]]); return ['ok' => true];
        }
        case 'packages': {
            /* the seller sets packages too (2026-10-21, Matthew: "brandons code gives as much permissions as mine does other then full control of the
               application"); what stays the admin's is who can sign in (accounts are made on the server only) */
            $pk = [];
            foreach ((array) ($body['packages'] ?? []) as $x) { if (!is_array($x)) continue; $nm = clean($x['name'] ?? '', 80); $pr = (int) round((float) ($x['price'] ?? 0)); if ($nm === '' || $pr < 0 || $pr > 1000000) continue; $pk[] = ['k' => substr(sha1($nm), 0, 6), 'name' => $nm, 'price' => $pr, 'per' => clean($x['per'] ?? 'year', 20), 'note' => clean($x['note'] ?? '', 160)]; }
            if (!$pk) fail('Keep at least one package.');
            commit($w, [['t' => 'packages', 'packages' => $pk, 'by' => $ME, 'at' => $now]]); return ['ok' => true];
        }
        case 'pl': {
            /* profit and loss (2026-10-24): every figure is typed in by someone; the page does the sums */
            $per = fn($v, array $ok, string $def) => in_array($v, $ok, true) ? $v : $def;
            $money = fn($v) => ($v === null || $v === '') ? null : max(0, min(10000000, (int) round((float) $v)));
            $sv = []; foreach (array_slice((array) ($body['services'] ?? []), 0, 40) as $x) { if (!is_array($x)) continue; $nm = clean($x['name'] ?? '', 80); if ($nm === '') continue; $sv[] = ['name' => $nm, 'price' => $money($x['price'] ?? null), 'per' => $per($x['per'] ?? '', ['year', 'month', 'once'], 'year'), 'cost' => $money($x['cost'] ?? null), 'costPer' => $per($x['costPer'] ?? '', ['year', 'month', 'once'], 'year')]; }
            $rn = []; foreach (array_slice((array) ($body['running'] ?? []), 0, 40) as $x) { if (!is_array($x)) continue; $nm = clean($x['name'] ?? '', 80); if ($nm === '') continue; $rn[] = ['name' => $nm, 'amount' => $money($x['amount'] ?? null) ?? 0, 'per' => $per($x['per'] ?? '', ['month', 'year'], 'month')]; }
            commit($w, [['t' => 'pl', 'pl' => ['services' => $sv, 'running' => $rn], 'by' => $ME, 'at' => $now]]); return ['ok' => true];
        }
    }
    fail('Unknown action.', 404); return [];
}

/* ---- the end-of-day email (2026-11-18, as Sixfold's 8 pm report): who did what today, the follow-ups due on the next working day, and
   the replies and bookings the Peak email sender brought in. OFF until an admin turns it on and picks who gets it (More, Settings). The
   hourly run (php desk.php rescan, from the server's hourly cron) sends it once, after 6 pm Colorado time, Monday to Friday. It goes out
   from Peak Partnerships (desk-staffmail.php, since 10 Dec .5). DESK_MAIL_FILE (command line only) catches it in a file for the tests. ---- */
function eodConf(): array {
    $e = jread('desk-settings.json', [])['eod'] ?? [];
    return ['on' => !empty($e['on']), 'to' => array_values(array_filter((array) ($e['to'] ?? []), 'is_string')), 'by' => (string) ($e['by'] ?? ''), 'at' => (int) ($e['at'] ?? 0),
        'last' => trim((string) @file_get_contents(DATA_DIR . '/eod-last.txt')), 'hour' => EOD_HOUR];
}
/* '' when it should go now, else why not */
function eodDue(int $now): string {
    $c = eodConf();
    if (!$c['on']) return 'it is off';
    if (!$c['to']) return 'nobody is picked to get it';
    if ((int) date('N', $now) > 5) return 'it is the weekend';
    $h = (int) date('G', $now);
    if ($h < EOD_HOUR) return 'it goes at 6 pm';
    if ($h >= 23) return 'too late tonight; it goes tomorrow at 6 pm';
    if ($c['last'] === date('Y-m-d', $now)) return 'today’s already went';
    return '';
}
function eodText(int $now): array {
    /* Local advertisers private (4 Dec): the end-of-day email goes to the team, so it leaves them all out until Matthew opens them up */
    $keep = $GLOBALS['DESK_ADS_HIDE'] ?? null; adsHide(ADS_OPEN || adsTeam()['on'] ? null : adsHiddenIds(null));   /* 7 Dec: open to everyone */
    try { return eodText0($now); } finally { adsHide($keep); }
}
function eodText0(int $now): array {
    $day = date('Y-m-d', $now); $from = (int) strtotime($day . ' 00:00:00');
    $tom = nextBizDay($day); $isTom = $tom === date('Y-m-d', (int) strtotime('+1 day', $from));
    $WN = ['sponsor' => 'Sponsors', 'expo' => 'Expo leads']; $L = []; $all = 0;
    $L[] = 'Peak desk, end of day: ' . date('l j F', $now);
    $L[] = '';
    $L[] = 'WHO DID WHAT TODAY';
    foreach ($WN as $w => $wn) {
        $C = counts($w, $from); $rows = [];
        foreach ($C as $who => $a) {
            if (in_array($who, ['Peak email', 'Claude Check'], true)) continue;
            $p = [];
            if ($a['calls']) $p[] = $a['calls'] . ' call' . ($a['calls'] === 1 ? '' : 's') . ($a['vms'] ? ' (' . $a['vms'] . ' voicemail' . ($a['vms'] === 1 ? '' : 's') . ')' : '');
            foreach ([['emails', 'email'], ['texts', 'text'], ['other', 'other touch'], ['tours', 'tour'], ['proposals', $w === 'expo' ? 'quote' : 'proposal'], ['signed', $w === 'expo' ? 'booked' : 'signed']] as [$k, $nm])
                if ($a[$k]) $p[] = $a[$k] . ' ' . ($k === 'signed' ? $nm : $nm . ($a[$k] === 1 ? '' : 's'));
            if (!$p) continue;
            $all += $a['calls'] + $a['emails'] + $a['texts'] + $a['other'];
            $rows[] = '  ' . $who . (in_array($who, otHelpers(), true) ? ' (for Matthew)' : '') . ': ' . implode(', ', $p);
        }
        $L[] = $wn; if (!$rows) $L[] = '  Nothing logged today.'; else array_push($L, ...$rows);
    }
    $L[] = '';
    $L[] = 'FOLLOW-UPS DUE ' . strtoupper(($isTom ? 'tomorrow, ' : '') . date('l j M', (int) strtotime($tom)));
    $late = [];
    foreach ($WN as $w => $wn) {
        $by = []; $n = 0; $late[$w] = 0;
        foreach (recs($w, false) as $R) {
            $d = (string) ($R['next']['date'] ?? ''); if ($d === '' || in_array($R['stage'], W($w)['done'], true)) continue;
            if ($d < $day) $late[$w]++;
            if ($d !== $tom) continue;
            $n++; $by[deskWho((string) $R['owner']) ?: 'Open (nobody yet)'][] = (string) $R['name'] . ((string) ($R['next']['what'] ?? '') !== '' ? ' (' . $R['next']['what'] . ')' : '');
        }
        ksort($by); $L[] = $wn . ($n ? ' (' . $n . ')' : '');
        if (!$by) $L[] = '  None.'; else foreach ($by as $who => $cs) $L[] = '  ' . $who . ': ' . implode('; ', $cs);
    }
    if ($late['sponsor'] || $late['expo']) $L[] = 'Still late from before today: ' . ($late['sponsor'] + $late['expo']) . ' (sponsors ' . $late['sponsor'] . ', expo leads ' . $late['expo'] . ').';
    $L[] = '';
    $L[] = 'MATTHEW’S AUTOMATIC EMAILS TODAY';   /* 30 Nov: the sender's work reads as Matthew's (it was FROM THE PEAK EMAIL SENDER TODAY) */
    $sent = ['sponsor' => 0, 'expo' => 0]; $rep = []; $bounce = 0; $book = []; $P = inPrivate();   /* never Matthew's My leads (2026-11-24) */
    foreach ($WN as $w => $wn) {
        $X = recs($w);
        foreach ($X as $R) foreach (inCardHide($R, $P)['touches'] ?? [] as $t) {
            if (($t['by'] ?? '') !== 'Peak email' || (int) $t['when'] < $from || !empty($t['priv'])) continue;   /* 30 Nov: a reply to Matthew's email is his (not in the team's email) */
            if ($t['out'] === 'sent') $sent[$w]++; elseif ($t['out'] === 'replied') $rep[] = '  ' . $R['name'] . ($w === 'expo' ? ' (expo)' : '') . ': ' . $t['note']; elseif ($t['out'] === 'bounced') $bounce++;
        }
        foreach (toursOf($w) as $t) if (!empty($t['auto']) && (int) ($t['at'] ?? 0) >= $from)
            $book[] = '  ' . (string) (($X[(string) ($t['lead'] ?? '')]['name'] ?? '') ?: 'A company') . ($w === 'expo' ? ' (expo)' : '') . ': ' . date('D j M', (int) strtotime((string) $t['date'])) . ', ' . date('g:i a', (int) strtotime((string) $t['date'] . ' ' . (string) $t['time'])) . ((string) ($t['who'] ?? '') !== '' ? ' · ' . $t['who'] : '');
    }
    if (!$sent['sponsor'] && !$sent['expo'] && !$rep && !$book && !$bounce) $L[] = '  Nothing from Matthew’s automatic emails today.';
    else {
        $L[] = '  Emails sent: ' . ($sent['sponsor'] + $sent['expo']) . ' (sponsors ' . $sent['sponsor'] . ', expo leads ' . $sent['expo'] . ')';
        $L[] = '  Replies: ' . count($rep); array_push($L, ...$rep);
        $L[] = '  Times booked: ' . count($book); array_push($L, ...$book);
        if ($bounce) $L[] = '  Bounced: ' . $bounce . ' (the address is dead; find another way in)';
    }
    $L[] = '';
    $L[] = 'Open the desk: ' . DESK_URL;
    $L[] = 'You get this because an admin picked you in the Peak desk (More, Settings). It goes at 6 pm, Monday to Friday.';
    return ['subject' => 'Peak desk, end of day ' . date('D j M', $now) . ': ' . $all . ' touch' . ($all === 1 ? '' : 'es'), 'text' => implode("\n", $L)];
}
/* one email from Peak Partnerships (desk-staffmail.php smSend, 10 Dec .5; was the Traverse website's Gmail); one queued there counts as sent
   (it is tried again by itself, so the hourly run never sends today's twice) */
function deskMail(string $to, string $subject, string $body): array {
    $r = smSend($to, $subject, $body, ['kind' => 'eod']); if (!empty($r['queued'])) $r['ok'] = true; return $r;
}
/* send it when due (or $force: now, if it is on and someone is picked); once a day, under its own lock */
function eodRun(int $now, bool $force = false): array {
    $c = eodConf(); $why = $force && $c['on'] && $c['to'] ? '' : eodDue($now);
    if ($why !== '') return ['sent' => 0, 'failed' => 0, 'said' => 'not sent: ' . $why];
    $lk = fopen(DATA_DIR . '/eod.lock', 'c'); if (!$lk || !flock($lk, LOCK_EX | LOCK_NB)) return ['sent' => 0, 'failed' => 0, 'said' => 'not sent: another run is sending it'];
    try {
        if (!$force && ($why = eodDue($now)) !== '') return ['sent' => 0, 'failed' => 0, 'said' => 'not sent: ' . $why];
        $m = eodText($now); $ok = 0; $bad = [];
        foreach ($c['to'] as $to) { $r = deskMail($to, $m['subject'], $m['text']); if (!empty($r['ok'])) $ok++; else $bad[] = $to . ' (' . ($r['stage'] ?? '?') . ')'; }
        if ($ok) file_put_contents(DATA_DIR . '/eod-last.txt', date('Y-m-d', $now));   /* one went: today's is done (a total failure tries again next hour) */
        $said = 'sent to ' . $ok . ' of ' . count($c['to']) . ($bad ? '; failed: ' . implode(', ', $bad) : '');
        file_put_contents(DATA_DIR . '/eod.log', date('Y-m-d H:i', $now) . ' ' . $said . "\n", FILE_APPEND | LOCK_EX);
        return ['sent' => $ok, 'failed' => count($bad), 'said' => $said];
    } finally { flock($lk, LOCK_UN); fclose($lk); }
}

/* ---- a person's calendar (2026-11-18, Sixfold's walk feed): a private link per person to subscribe to in Google or Apple Calendar. It
   carries the tours of the companies they own or booked, and their follow-ups (all-day), 30 days back to four months ahead. The link holds
   the person's id and a token made from a salt of theirs and the desk's own secret (calfeed.json); "New link" changes the salt and the old
   link stops working. Somebody no longer on the desk gets nothing. No phone numbers or emails go in it. ---- */
function calPid(string $name): string { return substr(sha1('peakdesk-cal|' . strtolower(trim($name))), 0, 12); }
function calTok(string $pid, string $salt, string $secret): string { return substr(hash_hmac('sha256', 'cal|' . $pid . '|' . $salt, $secret), 0, 32); }
function calLink(string $name, bool $renew): ?array {
    $lk = fopen(DATA_DIR . '/calfeed.lock', 'c'); if (!$lk) return null; flock($lk, LOCK_EX);
    try {
        $all = jread('calfeed.json', []); if (empty($all['secret'])) $all['secret'] = bin2hex(random_bytes(16));
        $pid = calPid($name);
        if ($renew || empty($all['p'][$pid]['salt'])) { $all['p'][$pid] = ['name' => $name, 'salt' => bin2hex(random_bytes(8)), 'at' => time()]; if (!jwrite('calfeed.json', $all)) return null; @chmod(DATA_DIR . '/calfeed.json', 0600); }
        return ['p' => $pid, 't' => calTok($pid, (string) $all['p'][$pid]['salt'], (string) $all['secret']), 'at' => (int) $all['p'][$pid]['at']];
    } finally { flock($lk, LOCK_UN); fclose($lk); }
}
function calFeed(string $pid, string $tok): void {
    $nf = function (): void { http_response_code(404); header('Content-Type: text/plain; charset=utf-8'); echo "Not found.\n"; exit; };
    if (!preg_match('/^[0-9a-f]{12}$/D', $pid) || !preg_match('/^[0-9a-f]{32}$/D', $tok)) $nf();
    $all = jread('calfeed.json', []); $p = $all['p'][$pid] ?? null;
    if (!$p || empty($all['secret']) || !hash_equals(calTok($pid, (string) $p['salt'], (string) $all['secret']), $tok)) $nf();
    $name = (string) $p['name']; $role = null;
    foreach (jread('accounts.json', ['codes' => []])['codes'] as $a) if (strcasecmp((string) ($a['name'] ?? ''), $name) === 0) $role = (string) ($a['role'] ?? '');
    if ($role === null || $role === APPS_ROLE) $nf();   /* the Peak apps account has no desk, so no desk calendar (5 Dec night) */
    $from = date('Y-m-d', strtotime('-30 days')); $to = date('Y-m-d', strtotime('+120 days')); $stamp = gmdate('Ymd\THis\Z');
    $L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Peak Pickleball//Peak desk//EN', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', 'X-WR-CALNAME:' . icsEsc('Peak desk · ' . explode(' ', $name)[0]),
        'X-WR-TIMEZONE:America/Denver', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
    $ev = function (array $e) use (&$L, $stamp): void { $L[] = 'BEGIN:VEVENT'; $L[] = 'UID:' . $e['uid'] . '@peak-desk'; $L[] = 'DTSTAMP:' . $stamp; foreach ($e['when'] as $x) $L[] = $x; $L[] = 'SUMMARY:' . icsEsc($e['sum']); if (!empty($e['loc'])) $L[] = 'LOCATION:' . icsEsc($e['loc']); $L[] = 'DESCRIPTION:' . icsEsc($e['desc']); $L[] = 'END:VEVENT'; };
    foreach ($role === 'expo' ? ['expo'] : ['sponsor', 'expo'] as $w) {
        $X = recs($w); $tag = $w === 'expo' ? ' (expo)' : '';
        foreach (toursOf($w) as $t) {
            $R = $X[(string) ($t['lead'] ?? '')] ?? null; $d = (string) ($t['date'] ?? '');
            if (!$R || !empty($R['off']) || $d < $from || $d > $to || ((string) $R['owner'] !== $name && (string) ($t['by'] ?? '') !== $name) || !okDay($d) || !okTime((string) ($t['time'] ?? ''))) continue;
            $st = new DateTime($d . ' ' . $t['time'], new DateTimeZone('America/Denver')); $st->setTimezone(new DateTimeZone('UTC'));
            $ev(['uid' => 'tour-' . preg_replace('/[^a-z0-9]/', '', (string) $t['tid']), 'when' => ['DTSTART:' . $st->format('Ymd\THis\Z'), 'DURATION:PT' . (!empty($t['mins']) ? (int) $t['mins'] . 'M' : '1H')], 'sum' => 'Peak tour' . $tag . ': ' . $R['name'],
                'loc' => 'Peak Pickleball, 1730 Briargate Blvd, Colorado Springs, CO 80920',
                'desc' => implode("\n", array_filter([(string) ($t['who'] ?? '') !== '' ? 'Coming: ' . $t['who'] : '', (string) ($t['note'] ?? ''), 'Booked by ' . ($t['by'] ?? 'someone') . '.', !empty($t['out']) ? ($t['out'] === 'toured' ? 'They came.' : 'They did not show.') : '', 'The rest is on the desk: ' . DESK_URL]))]);
        }
        foreach ($X as $R) {
            $d = (string) ($R['next']['date'] ?? '');
            if (!empty($R['off']) || (string) $R['owner'] !== $name || $d === '' || $d < $from || $d > $to || !okDay($d) || in_array($R['stage'], W($w)['done'], true)) continue;
            $what = (string) ($R['next']['what'] ?? '');
            $ev(['uid' => 'fu-' . $w . '-' . preg_replace('/[^a-z0-9]/', '', (string) $R['id']), 'when' => ['DTSTART;VALUE=DATE:' . str_replace('-', '', $d), 'DTEND;VALUE=DATE:' . date('Ymd', (int) strtotime($d . ' +1 day')), 'TRANSP:TRANSPARENT'],
                'sum' => 'Follow up' . $tag . ': ' . $R['name'] . ($what !== '' && $what !== 'Follow up' ? ' (' . $what . ')' : ''), 'desc' => 'Stage: ' . (W($w)['stages'][$R['stage']] ?? $R['stage']) . '. The rest is on the desk: ' . DESK_URL]);
        }
    }
    /* Hiring (2026-12-01): the interviews they give or booked; the candidate's name and the role, never a phone number or an email */
    if (hrMay($name, (string) $role)) { $HC = hrState()['c']; foreach (hrInterviews() as $i) {
        $d = $i['date']; if ($d < $from || $d > $to || ($i['who'] !== $name && $i['by'] !== $name) || !okDay($d) || !okTime($i['time'])) continue;
        $c = $HC[$i['id']] ?? []; if (!$c || !empty($c['off'])) continue;
        $st = new DateTime($d . ' ' . $i['time'], new DateTimeZone('America/Denver')); $st->setTimezone(new DateTimeZone('UTC'));
        $ev(['uid' => 'interview-' . preg_replace('/[^a-z0-9]/', '', $i['iid']), 'when' => ['DTSTART:' . $st->format('Ymd\THis\Z'), 'DURATION:PT' . (int) $i['mins'] . 'M'], 'sum' => 'Interview: ' . ($c['name'] ?? 'a candidate') . ' (' . ($c['role'] ?? HR_ROLE) . ')',
            'loc' => $i['place'] === 'peak' ? BK_ADDRESS : HR_PLACES[$i['place']] ?? '',
            'desc' => implode("\n", array_filter(['Interviewer: ' . $i['who'] . '.', (string) $i['note'], 'Booked by ' . $i['by'] . '.', $i['out'] === 'done' ? 'Interviewed.' : ($i['out'] === 'noshow' ? 'They did not show.' : ''), 'The rest is on the desk (More, Hiring): ' . DESK_URL]))]);
    } }
    $L[] = 'END:VCALENDAR';
    header('Content-Type: text/calendar; charset=utf-8'); header('Cache-Control: no-cache, private'); header('Content-Disposition: inline; filename="peak-desk.ics"');
    echo implode("\r\n", array_map('icsFold', $L)) . "\r\n";
    exit;
}
