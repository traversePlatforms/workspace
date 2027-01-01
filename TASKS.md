# Matthew — the working register

**Opened 2026-09-29** from a brain dump. Not a plan, a **place to put things** so they stop
living in a notes app. Ordered inside each lane by what unblocks the most, not by urgency.

**How to use it:** each item has an ID. Say *"let's do SX-2"* and we do that one. Tick the box
when it's done; leave the line in place — a finished item is a record of what was decided.

**Four lanes, kept apart** — see [CLAUDE.md](CLAUDE.md). Nothing here blends them; the
cross-cutting section is admin that happens to touch more than one.

**⚑ Two items in the dump were the same thing** — "content plan and schedule" and "posting
schedule" are merged into X-6. Twenty-seven lines in, twenty-six items out.

---

## ⚑ Read this before X-1 (passwords)

**I won't write passwords into this repo**, and you shouldn't either. It's a git repository
*and* it's mirrored to OneDrive, so a plaintext list becomes two synced copies immediately and
a permanent entry in git history that surviving deletion doesn't remove. That's not caution —
it's that a single file would hold every account for three businesses.

**What actually solves it: a password manager with a shared vault per entity.** Bitwarden's
free tier covers this; 1Password Business if you want proper per-person access control. Either
gives you the thing you're really after — Brandon getting into the Sixfold accounts without you
texting him a password.

**What I can build, and what's genuinely missing: an account inventory with no secrets in it.**
Which accounts exist, which entity owns each, which email it's tied to, who has access, whether
2FA is on, and what the recovery method is. That's the document that makes the migration
possible, and right now nobody could list those accounts from memory. That's X-1 below.

---

## Sixfold

- [x] **SX-1 — Equipment list.** ✅ **Given 2026-09-30:** riding mower, aerator, edger, leaf
      blower, power washer, chain saws, axes, PPE gear, two trucks, two trailers. Recorded in
      `operations/gear-checklist.md`. **Three flags came out of it, all still open** — see SX-1b.
- [x] **SX-1a — Port the gear checklist into its printable version. (ticked by Matthew on the Working Register page 28 Oct; synced 16 Nov).** The `.md` and the
      `.src.html` are parallel documents and the designed one has been stale since 2026-09-25:
      **the 7-page PDF has never mentioned the aerator or the riding mower**, and it still lists
      a stump grinder. It is the crew-facing copy. **Do not hand it out until this is done.**
- [x] **SX-1b — Three questions the inventory raised (ticked by Matthew on the Working Register page 28 Oct; synced 16 Nov)**, none of them cosmetic:
      **(1)** ✅ **Answered 2026-09-30: the chipper and grinder are RENTED, not owned.** The
      service list stands; the ownership claim in the gear checklist was false. **What is left is
      the pricing half:** every chipping or stump-grinding quote must carry the rental, fuel and
      collection trip as line costs. **Check the quote engine cannot price either service without
      them** — rentals are precisely what job 2 proved the old rate card was missing.
      **✅ Checked 2026-10-01, and the answer is half good.** The engine *has* the line —
      `hire`, "Equipment hire", billed, tagged `all`, with a **Chipper, 24 h · $320** preset
      sitting right there. **But nothing forces it.** Tick *Chipper feeding* with hire at zero
      and the quote prices out silently, carrying the labour and none of the machine. **What is
      left is a guard**, not a new line: chipping on the sheet with no hire recorded should
      refuse to price, the way the $0 bug now does.
      **(2) What is in “PPE gear”?** The checklist prices PPE per person against named standards.
      With no workers’ comp and no general liability on file, the PPE is the whole protection.
      **▶ In motion 2026-10-01 — Matthew is asking Brandon and Brad what they actually have.**
      **Ask for counts and sizes, not categories** — “we have hard hats” is not an answer the
      checklist can price or a crew can rely on.
      **⏰ REMIND HIM 2026-10-03 to hand over what he has got back.**
      **(3) ✅ Snow, partly answered 2026-10-01. Shovels ARE owned** — the inventory was wrong.
      **A snow blower is believed to be coming from Brandon but Matthew is not certain and
      nobody has confirmed it — unconfirmed until Brandon says so.** His call: the gear will be
      in place by the time that part of Kara’s contract has to be fulfilled.
      **⚑ Still not owned and not covered by either: a spreader, and salt or ice melt.** Five
      visits a month across a winter is not a shovel job. **Work back from November 2026** — if
      the blower is unconfirmed by late October there is still time to rent or subcontract;
      there is not time in December.
      Plus the numbers pricing needs: aerator tine spec and type, mower deck width, trailer
      capacity. And no overseeder is recorded, though 200 lb of seed goes down on 12 October.

- [x] **SX-2 — CLOSED 16 Nov (Sixfold handover): replaced by the quote engine built into the app.** **Finalise the quote program** as far as the information allows. **Now artifact
      version 11, rates v4** (reconciled 2026-10-01) — not v7. Since this line was written: the
      `t30` reprice to 65 man-min, the job-type split, the silent $0 that split introduced, and
      a provenance audit that added a sixth **Timed** badge and moved `dump` and the drive blow
      to `all`. Changelog: [quote-engine.md](sixfold/quotes/quote-engine.md).
      **✅ THE PRICING REFERENCE SET IS SETTLED — Matthew, 2026-10-01**, and it corrects a
      conflation that had been sitting in the file:
      **⚑ There are TWO different $2,250s.** One is the engine’s repriced output for job 2
      (whose real price was $1,500). The other is the **Sedalia** pack’s Option A quote, to a
      **different customer**. They are a coincidence, and treating them as one number is what
      made “the gap has never been resolved” look like a mystery.
      **The references, in his order of authority:**
      • **$1,500 — Kara, tree removal + planting. The PRIMARY one**: the most recent
      **completed** job, so price from it first.
      • **$1,100 — Kara, aeration.** The aeration anchor.
      • **$250/mo — Kara**: mowing, edging, spot treatment, snow removal, aeration revisit. The
      recurring/maintenance anchor.
      • **$2,250 — Sedalia (Shannon). A WARNING, NOT A TARGET** — *“grossly under estimated …
      under priced”*, the work could not be finished, only the $1,125 half was paid. It is
      evidence to price **above** $2,250, not at it.
      **None of this moves a rate** — $100/man-hour and rates v4 stand. It changes what the
      engine gets sanity-checked against. **Cheap to apply: the figures live in
      `quote-engine.md` only, not in the artifact or the live site copy.** Partly blocked by
      SX-1.
- [x] **SX-2a — Put the quote engine on the site, beside the doors app.** ✅ **LIVE 2026-09-30**,
      uploaded and confirmed on the host 2026-10-01. `/summit-de59ae83/` asks for a code, then
      offers **Door rounds** (everyone) or **Quote build** (admins). `api/quote.php`,
      `summit-de59ae83/quote.html`, generated by `build-quote-page.mjs`.
      **Two of the three decisions were taken in the build. (1) Data outside the web root —
      done:** `quote.php` writes to `sixfold-data/quote/`, beside the door JSON. **(3) Admin
      only — done, and as a role not a code:** checked twice, the tile is not rendered for crew
      *and* `quote.php` returns 403, because a crew sign-in produces a valid session so hiding
      the button alone would protect nothing. Brad becomes admin by one line in
      `rounds-codes.php` — which also gives him the doors admin view.
      **⚑ Decision (2), retire the artifact, was NOT taken — carried out to SX-2b.**
      **The cache bit on upload:** both files were correct and the chooser still did not appear,
      because the plain URL served the previous day’s `index.html`. Flush first, then compare
      plain against busted — [DEPLOY-ROUNDS.md](traverse/app/summit-de59ae83/DEPLOY-ROUNDS.md).
      **The original line, kept because the reasoning is the record** — Matthew’s idea
      2026-09-30: `/summit-de59ae83/` asks for a code, then offers **Doors** or **Quote**.
      **The argument is already on record** — doors moved to the site because the Claude artifact
      “needs a Claude seat per crew member, so it is your view, not theirs”. That is truer of a
      quote, which gets built at a kitchen table by whoever is standing there.
      **Smaller than it looks:** the engine is 1,271 lines but touches storage in exactly two
      places — `config/rates-v3` and the `jobs` collection. A small `api/quote.php` on the session
      cookie the doors app already issues replaces both. The CSV export drops the artifact
      `downloads` capability for an ordinary link, which works better. **None of the pricing logic
      changes.**
      **⚑ Three decisions first. (1)** This puts the cost model and saved customer quotes on a
      shared host behind a 6-digit code — heavier than door addresses. Keep the data outside the
      web root the way the door JSON turned out to be. **(2) Retire the artifact rather than run
      both** — the version trap already bit once, when the live tool sat on v2 at $70/man-hour
      while the file said v3 at $100 and every quote in between was 43% low on labour. **(3) Can a
      crew code edit rates, or only build quotes?** The rounds app already separates admin from
      crew.

- [x] **SX-2b — ✅ DECIDED AND DONE 2026-10-03: the artifact is retired.** Matthew left the call to me. Its
      database held ONE saved job (Kara, 15 Sep, $350 on the old $70 rate) and nothing since — the
      door app's quote page is the copy in use. The artifact now shows a "retired, use the door app"
      notice with that job's figures; its database is kept. One source
      (`quote-engine.artifact.html`), one live copy (`quote.html`). A reprice is edit → `node
      sixfold/site/build-quote-page.mjs` → upload → flush, and **`make-bundle.mjs` now refuses to
      build if quote.html is stale** (`build-quote-page.mjs --check`, proven both ways).
      *Original note:* **Three copies of the quote engine can now drift.** Split out of SX-2a
      2026-10-01, because the decision that line called for — *retire the artifact rather than
      run both* — was not taken, and the build added a third copy rather than a second: the
      **artifact** (version 11), **`quote-engine.artifact.html`** as its source, and the
      generated **`summit-de59ae83/quote.html`** on the live host. They are in step today. The
      version trap has already bitten once, when the live tool sat on v2 at $70/man-hour while
      the file said v3 at $100 and every quote built in between was 43% low on labour.
      **A reprice is now four steps, not one:** edit the artifact source → publish → `node
      sixfold/site/build-quote-page.mjs` → upload `quote.html` and flush the cache.
      **The decision is still the decision.** Retiring the artifact leaves one source and one
      live copy. Keeping both means the four steps have to run every time, by someone who
      remembers all four.

- [x] **SX-12 — DONE (ticked by Matthew on the Working Register page 28 Oct; synced 16 Nov). Sedalia (Shannon and Lonnie): unfinished, and the return is a GOODWILL
      arrangement with no date and nothing in writing.** Surfaced 2026-10-01 while correcting
      the pricing references — **it was on nobody’s list.**
      **What happened.** Quoted **$2,250** to haul everything away. In the field it became too
      expensive and there was too much material, so the crew **chipped some on the property
      instead** and could not finish. **Only the $1,125 half has been paid.**
      **⚑ Brandon met Lonnie on the property and Lonnie is letting Sixfold come back later** —
      deliberately giving them room to take other jobs first and build up income for equipment
      and staff. **That is generosity, not a contract.**
      *Provenance: Matthew’s account of Brandon’s account — he was not there and said so.*
      **What this needs, cheapest first:**
      **(1) ▶ ASSIGNED 2026-10-01 — Brandon is writing down what he and Lonnie agreed and
      signing off on it.** Matthew's call, and the right owner: Brandon was the one on the
      property. **Not ticked until the document exists** — an intention to write something
      down protects nothing.
      **Three things it has to say, or it is just a note:** what work is outstanding, roughly
      **when** Sixfold returns, and what is still owed. A date or even a month beats “later”.
      **(2) A date, or at least a month.** Open-ended goodwill has a half-life. It survives
      Brandon; it may not survive Lonnie moving, or a winter passing with no contact.
      **(3) What is left, in hours**, against the cost-up engine at $100/man-hour — not against
      the original quote, which is the number that already failed.
      **(4) Does the paperwork match what was delivered?** Option A was *hauled away*; chips
      were left on her property. **Billing the Option A balance for an Option B outcome is a
      dispute waiting to happen**, and the chips are a deliverable she never agreed to.
      **⚑ Nothing in `sixfold/quotes/` carries either name** — every document says only
      “Sedalia”. Shannon and Lonnie confirmed by Matthew 2026-10-01.

- [x] **SX-3 — ✅ LIVE 2026-10-03, verified. Was: rides with the upload (`quote.html` + `index.html`).** Fire jobs
      in Quote build show the tax-credit ceiling for the price, the county's grant position and the
      insurance rules, with say / don't-say lines, all from `money.json`; the scope draft carries
      them with sources; Quotes to build cards link straight in with address + county. 14 checks.
      *Original:* **SX-3 — Fire-mitigation funding inside the quote generator.** *(Half answered 2026-10-02 by SX-23: the money sheets are on every door card. The quote-build half is still open, and it can reuse `money.json`.)* When a fire quote is
      selected, surface the tax credit / grant / insurer re-score material. **This one is
      genuinely good** — the funding research already exists and currently only lives in a
      pamphlet nobody reads at quote time. Build after SX-2.
- [x] **SX-3a — Kara: get both agreements signed.** **✅ SIGNED (Matthew confirmed 2026-10-06).** **Drafting is done.** Aeration $1,100
      (5pp) and maintenance $250/mo (6pp), both signed-shape, both with a quote and a DocuSign
      packet. Field map and sending rules in `agreements/kara-docusign-setup.md`.
      **⚑ Two things left. (1) is done.**
      **(1) ✅ DONE 2026-10-01 — Matthew changed out the document and the tags.** The stray
      signature tags on the two Notice of Cancellation pages are dealt with.
      **⚑ One check follows from HOW it was done, and it is the one the setup doc insists on.**
      If the DOCUMENT was swapped rather than a tag simply deleted, **every page shifts by one
      and every existing tag moves with it** — so re-open the envelope and confirm no recipient
      tag has landed on **pages 4 and 5**, because a signature box arriving there is the exact
      fault being fixed. A straight tag delete moves nothing and needs no re-check.
      **Either way she was not emailed**, as long as her name, email and routing order were not
      touched — those are what trigger a fresh notification, not a document change.
      **(2) ✅ DONE 2026-10-01 — Matthew spoke to her on the phone about the cancellation
      policy.** 16 CFR 429.1(e) wants it spoken and it was. **⚑ Write it into the job file with
      the date** — the spoken notice only helps later if there is a record that it happened,
      and right now the only record is this line.
      **(3) The one thing left: her signature.** **Wednesday 7 October** keeps the 12 October
      start. Later is not fatal,
      the job just moves. Download the certificate of completion, not just the signed PDF.
      Maintenance has no deadline pressure — first payment 1 Nov, first visit Thu 19 Nov.
- [x] **SX-3b — Brian Skelton, Castle Rock: $400 aeration + overseed + fertilize.** **✅ SIGNED (Matthew confirmed
      2026-10-08). The job is Thursday 15 October.** Added in the 2026-10-06
      tidy-up — the job was in the repo (commits `283e7b4`, `1928cd0`, `6f8ec2c`, all 2026-10-05) but not on
      this list.** Packet `sixfold/quotes/Sixfold-Quote-and-Agreement-Aeration-Brian-Skelton.pdf` (6 pp, quote
      in front), DocuSign sheet `sixfold/agreements/brian-docusign-setup.md`, notes
      `sixfold/agreements/brian-skelton-2026-10-05.notes.md`. **Job Thursday 15 October; last safe signing day
      Friday 9 October** (Sunday 11th and Columbus Day Monday 12th do not count). **Nothing sent.** The
      $100/month maintenance is **ON HOLD** until Matthew has more information — not in the packet. Settled 2026-10-05 (notes, Revision): Sixfold supplies the seed and fertilizer, blows the hard
      surfaces and can water in with the owner's system; the Castle Rock Water note went to the in-person packet. Same spoken-notice and certificate-of-completion rules as
      SX-3a.
- [x] **SX-4 — CLOSED 16 Nov (Sixfold handover): Kara’s jobs are done and the app now sends aftercare and follow-up emails itself.** **Kara end-of-work email**, carrying the relevant packet material. **The only item
      on the list with a real customer waiting.** No template exists — what exists is the
      referral packet (customer-facing) and the job close-out sheet (crew-facing, internal).
- [x] **SX-4a — CLOSED 16 Nov (Sixfold handover): the app’s aftercare and follow-up emails are the standard now.** **Build the end-of-work email standard** as a reference doc (.md + designed .html
      + PDF), so Kara's email is the first use of it rather than a one-off. Covers what every
      close-out email carries: what was done, what was left, what the customer does next, the
      referral ask, the review ask.
- [x] **SX-4b — Business cards for Matthew and Brad.** **✅ ORDERED 2026-10-01.** Print files
      built and verified the same day.
      `Sixfold-Card-Brad-McPherson.pdf` and `Sixfold-Card-Matthew-Sharpe.pdf`, two pages each,
      front then back, from the new `build-card-person.mjs`.
      **Two of the three questions are answered by what he asked for:** **titles** — none, left
      empty on both, Brandon keeps "Owner"; **phone** — individual, Brad (303) 945-1514 and
      Matthew (803) 260-7359.
      **✅ The third is answered too, 2026-10-01, and it splits. Email** — Brandon and Brad keep
      the shared `Contact@SixfoldColorado.com`; **Matthew’s carries `M.Sharpe@SixfoldColorado.com`**
      and the title **Chief Technology Officer**, spelled out — `CTO` read as a hole in the block
      rather than a line of type. Two conventions in one card family, on purpose — a fourth card
      has to be told which one it gets.
      **⚑ The title no longer fits at the card’s tracking, so the tracking is solved for.**
      24 characters at 1.4 pt is 1.71 in against a 1.69 in column and would wrap. `titleTracking()`
      keeps 1.4 pt for anything short (Brandon’s `OWNER`, so **his card stays byte-identical**)
      and otherwise closes it to fill 95% — 1.096 pt here. Title and email now end within
      0.019 in of each other. **The type size did not change**; if it still wants presence, size
      is the lever and that is a change to the scale, not to one line.
      **✅ The mailbox question is closed — confirmed 2026-10-01: `M.Sharpe@` is an ALIAS on
      `Contact@`, not a separate mailbox.** It will not bounce, and it costs no extra Workspace
      seat.
      **⚑ But an alias means the card address lands in the shared inbox.** Academic today —
      Matthew is the only person on the tenant — and **not academic the moment Brandon is added**,
      which is an open item: mail to the address on Matthew’s card becomes readable by whoever
      else is in `Contact@`. Making it a real mailbox later is a Workspace change, not a
      reprint, but it has to happen **before** the second person joins.
      **⚑ Still to do, now that the box is coming. Set "Send mail as" for the alias** (Gmail →
      Settings → Accounts) before the cards are handed out, or a reply to the card address
      arrives from `Contact@` instead. **And check the roots survived the press** — ten
      hairlines at 0.15–0.32 mm, the first thing a digital press drops; if they did not, the
      widths are in the build output and the heaviest few are the fallback.
      **⚑ The contact column has 2.5 mm of slack left**, measured out of the PDF’s own glyph
      positions: the email line ends at 1.894 in and the QR plate starts at 2.121 in, of which
      0.130 in is the designed gap. It fits and does not wrap. A longer address does not.
      **⚑ Matthew’s is ember on Bone — the COLOURWAY, not the old ember-bone card.** That file
      reads `LAND & FIRE`, leads with fire mitigation and has no QR; the README says not to
      migrate those to the new descriptor. His card is the current card recoloured: same
      lockup, same QR, same "Lawn, Land & Fire". **If the fire-led copy is what he actually
      wanted, that is a reversal of the 2026-09-28 descriptor decision — say so and it is two
      lines.**
      **⚑ On a light ground the roots move to the other end of the ramp.** Ten hairlines at
      0.15–0.32 mm; they need the most contrast, which is the lightest stop on Pine (Frost,
      14.46:1) and the DARKEST on Bone (Timber, 12.05:1). Copying the Pine ramp across renders
      fine and the press drops the root system. The build now asserts it.
      **Verified, not eyeballed:** 2 pages each at 3.750 × 2.250 in read out of the PDFs; 10/10
      roots on all three; every ramp stop ≥ 3:1; and **the QR decoded back out of the finished
      PDFs** — all three return the same `linktr.ee/SixFoldColorado` that is on the printed
      cards. Brandon’s is regenerated **only as a regression test** — it is byte-identical to
      the printed card once comments are stripped, which is what proves the other two inherit
      an audited layout. His cards are printed; nothing reorders them.
      Spec and the full trade-offs: `operations/business-card-print/README.md`.

- [x] **SX-10 — One call to Colorado Springs Utilities. (ticked by Matthew on the Working Register page 28 Oct; synced 16 Nov).** Settles three things at once, and
      the first is load-bearing: **(1)** whether the three-day watering limit still stands —
      last confirmed **May 2026**, Denver escalated to a total ban in August, and that figure is
      what the ads and the lawn quotes rest on. **(2)** Whether a contractor may file an
      establishment permit on a customer’s behalf. **(3)** Whether it costs anything — a
      secondary site said $50 and both copies of the utility’s own PDF are silent, so it cannot
      be quoted. `ESTP@csu.org`, or the Conservation Center, 2855 Mesa Rd. Background:
      `sixfold/research/water-restrictions-2026.md`.

- [x] **SX-11 — Message Karen on Nextdoor, 8 October.** **✅ Matthew reached out 2026-10-08.** Next: her reply,
      then book the site visit and quote. ⚑ **A dated commitment**, and the
      only thing on this list with a fixed day rather than a deadline. **Karen, not Kara** —
      different person, and Nextdoor is the channel.
      **✅ Who she is, answered 2026-10-01: a live inbound lead for TREE CLEARING.** She posted
      on Nextdoor about needing trees cleared; Matthew reached out around early September; she
      replied **Sun 27 or Mon 28 Sep** saying she wants Sixfold to come out and quote, but
      needed some time first. **The 8th is the reconnect** — the goal is to book a site visit,
      walk it with a team, and quote. **This is a prospective client, not an errand.**
      **⚑ Find out where she is before the visit is booked.** If the property is inside
      **Colorado Springs city limits** and the trees are **15 ft or taller**, that work needs a
      city tree-contractor licence, which is gated on insurance Sixfold does not carry — see
      the licence note. Out in the county it is not an issue. **One question on the 8th.**
      Tools are ready: the walk sheet, and the quote build at `/summit-de59ae83/`.

- [x] **SX-5 — Yard signs.** **DONE (ticked 6 Nov): printed and in use in the field since 28 Oct (SX-71).** Reuses the brand kit and the cascading mark. Own constraint set:
      read at 20–30 ft from a road, so the QR has to be much bigger than the card's and the
      type is a different scale problem entirely.
- [x] **SX-6 — Giveaway merch** — **CLOSED 6 Nov (Matthew): Brandon wants giveaways tabled for now, and Nevaeh (Surge) makes the shirts, magnets and stickers, so it's hers, off this list.** Was: stickers, magnets, pens. Magnet artwork already exists and is
      unordered; stickers are close to the same file. Pens need a one-colour version of the
      mark, which the cascade is not.
- [x] **SX-7 — PPE branding.** **CLOSED 6 Nov (Matthew): Nevaeh handles it, off this list.** Hi-vis, helmets, hoodies. Needs the single-ink mark from SX-6,
      plus a decision on embroidery vs print — the cascade cannot be embroidered.
- [x] **SX-8 — Loyalty / repeat-customer programme.** Worth doing *after* the first season's
      close-out sheets exist, or it's designed against no data.
- [x] **SX-9 — Territory and lead list from public parcel data.** **✅ DONE — the deliverable
      exists and is in use: 11 towns, 378 neighbourhoods, 15,442 doors, live on the site and
      being knocked.** Ticked 2026-10-01. **The two things still “needed from the meeting” were
      never build work — they are decisions, and they are split out as SX-9f** so this line
      stops looking unfinished when the tool it describes has been working for days.
      Original scope and reasoning: ✅ Scoped 2026-09-29: county
      assessor records, not bought consumer lists. Output is a **door-to-door walk list and a
      territory map**, ranked by lot size and wildfire hazard.
      **⚑ Two things settle before building.** (1) **Cold calling is the regulated half** —
      parcel records carry addresses and owner names but no phone numbers, and appending them
      pulls you into DNC/TCPA territory. Door-knocking does not. (2) **Whose team is walking
      it** — Sixfold's own crew, or Surge's field team with Sixfold as a client? Different
      entities, so it changes what gets built and under whose name.
      **2026-09-29: settled — Sixfold's own crew, nothing to do with Surge's field team.**
      Meeting piece: `sixfold/operations/Sixfold-Door-Territory.pdf`.
      ✅ **The tool is built and working** — `traverse/data-pipeline/door-territory/`. First run on
      Monument at 0.7 mi returned **320 doors to knock across 68 streets**, averaging 0.35
      acres, with the non-resident owners separated out. Run it for any place and radius.
      (Those two meeting questions are now **SX-9f**.)
- [x] **SX-9a — Teller and Douglas.** ✅ **Done 2026-09-29** via the statewide Colorado parcel
      composite — `build-walklist-co.mjs`. Castle Rock 1 mi → **1,216 doors**; Woodland Park
      0.8 mi → **1,143 doors**, avg 0.52 acres. Faster than El Paso: both addresses are on the
      record, so no geocoding. **⚑ El Paso cannot use that layer** — it contributes geometry
      only, which is why two scripts exist.
- [x] **SX-9c — Door rounds on the website.** ✅ **LIVE 2026-09-29** at
      `sixfoldcolorado.com/summit-de59ae83/`. Crew codes issued. See [DEPLOY-ROUNDS.md](traverse/app/summit-de59ae83/DEPLOY-ROUNDS.md). **Roster corrected 2026-09-30 and reconciled
      here 2026-10-01: six codes, not three** — Matthew admin; Brandon, Brad, Nneka, Cai and
      Will D crew. **✅ Uploaded, and the curl checks were run against the live
      host 2026-09-30 — reconciled 2026-10-01.** Door JSON **404** (it is not under the document
      root at all, which beats a 403), `rounds.php` **401** without a session,
      `submissions.log` **403** — which closes an assumption carried untested since the site
      went live: this host *does* honour a `.htaccess` deny for `.log`.
      **⚑ But two secret `.php` files returned 200** — see SX-9e. Original scope:
      [ROUNDS-WEB-SCOPE.md](traverse/data-pipeline/door-territory/ROUNDS-WEB-SCOPE.md). The Claude
      artifact works but needs a Claude seat per crew member, so it is your view, not theirs.
      The site version needs no accounts. **✅ The one open decision is settled by what was
      issued: a code per person**, not a shared crew link — six of them, with roles separating
      the two views. That is what makes knock-to-quote real.
- [x] **SX-9d — Door data: ✅ LIVE 2026-10-01 — confirmed on the site by Matthew:** Monument
      **7,514 to knock** (7,515 doors, one already marked — a pre-rebuild crew mark still on its
      house, which is live proof the superset held) and Black Forest **9,286**.
      **15,442 → 31,422 doors**, proven a **pure superset** before shipping: every existing
      door kept its id AND its address (0 lost, 0 moved, 0 renamed), so every crew mark lands on
      the house it was made on. **Ticks when it is live**, not before. Upload steps below.
      **⚑ THE BIG FINDING: Monument and Black Forest had been silently TRUNCATED since the day
      they were built.** `build-walklist.mjs` capped every El Paso pull at 4,000 parcels and
      **stopped without a word** when it hit it. Monument’s box holds 14,737 parcels, Black
      Forest’s 20,436. **Monument was showing 2,330 of ~7,500 eligible doors; Black Forest 1,005
      of ~9,300. The home market was running at about a quarter of its real size.**
      It surfaced only because the superset gate failed — the first rebuild lost 101 doors, all
      El Paso, all past the cap. The cap is now 50,000 and **exits with an error when it bites**.
      A cap that drops data silently is worse than none.
      | | before | after |
      |---|---|---|
      | Black Forest | 1,005 | **9,286** |
      | Monument | 2,330 | **7,515** |
      | Castle Rock | 6,564 | 7,189 |
      | Woodland Park | 2,578 | 2,751 |
      | Franktown | 1,030 | 1,656 |
      | the other six | 1,935 | 3,025 |
      **Field impact: none.** The app sends one neighbourhood at a time; the largest any phone
      receives is 44 KB. **⚑ But Wolf Village Dr is now one 404-door “neighbourhood”** — more
      than an afternoon. Worth splitting if the crew finds it unwieldy.
      **Re-run `verify-superset.mjs` before EVERY future upload** of rebuilt door data.
      Original decision record:
      Matthew delegated the
      call — *“whatever is best for the company”* — and said waiting for usage to reset is fine.
      **✅ RAISE THE 2.5-ACRE CEILING — do it.** Black Forest, Larkspur, Divide and Florissant are
      being clipped, and those are exactly the big-lot properties the fire and land work is
      built for. **Widening is safe: marks survive a rebuild**, so nothing already knocked is
      lost. Clear win.
      **❌ COLORADO SPRINGS — NOT NOW.** Three reasons, and the third is the one that decides it:
      121,709 parcels is a lot of regeneration; city lots are small so the per-door case is
      weaker than the big-lot towns; and **Colorado Springs is the one market where trees 15 ft
      and over need a city licence Sixfold cannot get without insurance it does not carry.**
      Knocking doors for tree work in the exact city where the tree work cannot be sold is
      backwards. Revisit when the insurance exists.
      **⚑ Execution deferred to a fresh day** — the regenerate + upload is the expensive half.
      Remember: publish → regenerate → upload → flush.
- [x] **SX-9b — Wildfire hazard per door: ✅ LIVE 2026-10-02 (with the 1 October batch).**
      A badge on every door and a **“Most fire hazard”** sort on the neighbourhood list, which
      ranks by high-hazard doors **still to knock** (Palmer Lake: Forest View Way first, 46 left,
      18 very high). 17/17 tests, light and dark checked, every colour ≥ 4.5:1. Ships in the
      same upload as the phone field and satellite link. **Ticks when live.**
      Pipeline step `sample-wildfire.mjs` (incremental, cached by coordinate). Write-up:
      [WILDFIRE-HAZARD.md](traverse/data-pipeline/door-territory/WILDFIRE-HAZARD.md).
      **The undocumented `TetraTechWUI` layer is replaced by the USDA Forest Service’s Wildfire
      Hazard Potential (2023, 270 m)** — open, documented, authoritative. Class mapping **proven on
      known places**, not assumed: 1 very low · 2 low · 3 moderate · 4 high · 5 very high ·
      6 non-burnable · 7 water (the Divide conifer lot reads 4, Pueblo Reservoir 7).
      **All 31,422 doors sampled, zero missing. It narrows hard: 861 very high, 6,705 high or
      above (21%).** By town: Florissant 68%, Palmer Lake 48%, Woodland Park 46%, **Monument 29%
      — 2,212 high-hazard doors around the base** — down to Castle Rock 6%.
      **This is Sixfold’s version of Via’s hail map**: hazard map → satellite → knock → manual
      lookup for the few worth calling.
      **⚑ Caveats:** 270 m cells rate *neighbourhoods*, not lots (the satellite button is the
      per-house check); class 6 “non-burnable” means town or farmland, **not** “safe” — never
      exclude on it; hazard is not a sales signal; data is 2023.
      **Next: build it** — sample at rebuild, store per door, badge + sort/filter in the app.
      Must pass `verify-superset.mjs`. Lot-size band still to be judged on a real afternoon.
- [x] **SX-9e — Move `rounds-codes.php` and `secrets.php` above the document root. ✅ LIVE 2026-10-03, verified: both old URLs 404, sign-in and the form email work from sixfold-private/.** Found by
      the live check on 2026-09-30, added to the register 2026-10-01. **Both return 200 with a
      zero-byte body** — not a leak, but the `.htaccess` deny is not what is protecting them.
      PHP executing the file is. That holds until the day PHP does not run for that directory —
      a handler misconfiguration, a version change, a directory copied without the handler —
      and then `rounds-codes.php` serves as plain text and **every crew code is public**.
      The fix is the one already applied to the door data and the quote data: move the file
      above `public_html` and include it by absolute path. **Not urgent, and it should be done
      before the code list grows.** Re-check by fetching the *body*, not the status:
      `curl -s .../api/rounds-codes.php | wc -c` must be 0.

- [x] **SX-9f — Two things the door programme still needs from the team meeting. (ticked by Matthew on the Working Register page 28 Oct; synced 16 Nov).** Split out
      of SX-9 2026-10-01 — they were holding a finished build open.
      **(1) Which suburb gets walked first.** The data covers 11 towns and nobody has picked
      the starting one. Worth deciding against where the crew actually is, not where the
      biggest door count is.
      **(2) The solicitation-permit position for Monument, Colorado Springs and unincorporated
      El Paso.** **Matthew 2026-10-01: the doors team researches neighbourhoods before going
      out and marks off the ones posted no-solicitation.** Sound for signs and HOAs — and it
      became SX-13, a flag in the app.
      **⚑ BUT IT DOES NOT CLOSE THIS ITEM, AND THIS IS THE HALF THAT PRODUCES THE FINE.**
      A **municipal canvassing permit** is a jurisdiction-level requirement, not a
      neighbourhood one. If Monument requires a permit per canvasser, the crew needs it on
      **every street in Monument** — no amount of researching neighbourhoods avoids it.
      **Still needs a phone call, per jurisdiction. Pairs with SX-10**, which is already a call
      to a Colorado Springs public body.

- [x] **SX-13 — “No soliciting” flags in the rounds app: ✅ BOTH LEVELS LIVE 2026-10-02**
      (uploaded and checked by Matthew on his phone). **Door:** a fourth outcome, `nosolicit`, under Not now.
      It counts as done and leaves the hazard count, and Undo asks first. **Neighbourhood:** any
      crew member can raise it, only an admin can clear it, and it warns rather than hides. It is
      **stored against the door ids, not the name**, and a simulated rename-and-split rebuild left
      both halves flagged. The orphan risk below is answered: the marks log is never pruned, so the
      door flag is never deleted, and `verify-superset` keeps ids stable.
      Original scope: [NO-SOLICIT-SCOPE.md](traverse/data-pipeline/door-territory/NO-SOLICIT-SCOPE.md).
      **Two levels, and the door-level one matters more than the ask.** A sign is **per house**,
      the crew sees it standing there, and ignoring one is trespass in some places. Door
      outcomes are `booked | later | miss` in an append-only log validated in exactly one
      place, so a fourth outcome is a contained change — **but it must never come back.**
      *Not now* returns next season, *no answer* returns the same afternoon; **no soliciting is
      permanent and should not offer an easy undo.**
      **Neighbourhood level is the ask**: flag it, visible **before** anyone drives out. Two
      calls when building — warn rather than hide (an entrance posting does not always mean
      every door), and **admin-only to clear**, or one wrong flag quietly deletes a
      neighbourhood from the programme.
      **⚑ A rebuild can orphan the flag.** Marks survive rebuilds, but a door that *drops out*
      leaves its mark orphaned and the report already prunes those. Harmless for a *not now*;
      for a no-soliciting flag it is **a protection silently disappearing and the door being
      knocked again.** Store it outside the ordinary marks log, or exempt it from pruning.
      Widening (SX-9d) is safe; narrowing is not.
      **Deferred: the app is live, so this is code + upload + cache flush.**

- [x] **SX-14 — Phone numbers on the door list. ✅ LIVE 2026-10-02 (with the 1 October batch).** Matthew asked 2026-10-01 whether numbers can
      be cross-referenced onto the addresses, and whether an API could be wired in here.
      **Short answer: yes technically, and the far better version is free and already missing.**
      **✅ CORRECTION 2026-10-01: lead NOTIFICATION is not the problem.** Matthew gets
      notifications from **Google Business Profile, Nextdoor, Meta and the website** — all four.
      The “3 of 4 channels notify nobody” note predates the 2026-09-28 site-email fix and is
      **stale; stop repeating it.** His actual constraint is **traffic volume, not capture.**
      **⚑ THE APP STILL CAPTURES NO PHONE NUMBER AT THE DOOR — that part stands.** A door is
      `{address, acres, owner}` and a mark is `{outcome, by, when}` — there is nowhere to put
      one. **So when a crew member books a quote, the number the homeowner just handed them
      goes onto a scrap of paper and into nobody’s system.** That number has **consent given
      in person**, it belongs to someone who already said yes, and it costs nothing to collect.
      It is worth more than 15,442 appended numbers. **Do this first, and it is a small change:
      a field on the “quote booked” outcome.** Same shape as the lead-intake problem.
      **On appending — it is possible, with three real problems.**
      **(1) The name on parcel data is the OWNER, not the resident**, and the walk lists already
      separate non-resident owners out. Appending to those reaches a landlord in another state,
      not the person who answers the door.
      **(2) The legal exposure is the kind that attracts plaintiffs, not regulators.** TCPA
      restricts automated calls and texts to cell phones without prior express consent, **a text
      counts as a call**, and it carries **statutory damages per message with a private right of
      action** — which is why it is an industry for litigators. On top of that: the **national
      Do Not Call registry** (scrub, and keep an internal list) and **Colorado’s own no-call
      list**. *Shapes, not citations — I could not re-verify the current specifics in session,
      and a calling or texting programme needs a real opinion before it starts, not mine.*
      **(3) It reverses a decision already made.** SX-9 was scoped to door-knocking precisely
      because *“parcel records carry addresses and owner names but no phone numbers, and
      appending them pulls you into DNC/TCPA territory. Door-knocking does not.”* Fine to
      revisit — but revisit it knowingly.
      **The API question: yes.** Property-data and skip-trace vendors sell exactly this behind an
      API key, and the site already has the pattern for holding one — `api/secrets.php`, same as
      the Gmail SMTP credentials, kept out of the repo and out of the web root. **Give me an
      account and a key and wiring it in is straightforward.** *Not naming vendors or prices
      here: I could not verify either this session, and stale pricing is worse than none.*
      **⚑ Asked 2026-10-01: is there anywhere free to pull it from? Essentially no, and the
      reason is structural rather than commercial. Cell numbers were never public records.**
      Landline white pages were public because the phone company published a directory; cell
      numbers never had one, and most households are now wireless-only. **So there is no
      authoritative file to look numbers up in.** What vendors sell is *assembled* — stitched
      together from credit headers, marketing lists and purchase histories — which is why it
      costs money, why match rates are imperfect, and why it is regulated.
      **✅ BOTH “free source” IDEAS WERE CHECKED 2026-10-01 AND BOTH ARE DEAD. Do not build
      either.**
      **(1) The Secretary of State lookup — measured against the real data, and it returns
      almost nothing.** Scanned all 11 walk lists: **2,030 of 15,442 owners (13.1%) look like
      entities — and 2,024 of those are TRUSTS.** Trust 1,013 · living trust 657 · revocable
      354. **Zero LLCs. Zero Inc, Corp, Ltd, LLP, LP.** Only ~5 doors in the whole dataset would
      resolve at the SoS.
      **⚑ And the premise was wrong, which matters more than the yield.** I assumed
      entity-owned meant investor or absentee. **A revocable living trust is an estate-planning
      wrapper, is not filed with the state, has no registered agent, and the people in it LIVE
      THERE.** 13% of the walk list being family trusts means **long-tenured owners on big
      lots** — among the best doors to knock, not landlords to route around. Worth saying to
      the crew.
      **(2) The Colorado voter file — the legal risk is lower than I flagged, but the data is
      not there.** Primary source: **C.R.S. 1-2-227** — voter registration records *“are public
      records subject to examination by any person, and such person has the right to make
      copies”*. No commercial-use prohibition in that section. **But Douglas County’s own list
      product lists what it excludes — SSNs, licence numbers, signatures, email addresses, vote
      choices — and phone is not among the fields offered**, and Colorado registration does not
      require one. **So the question is moot: you cannot buy what is not collected.** One call
      to the SoS would settle it definitively; not worth making until something else needs it.
      **The quality argument matters as much as the price.** A bought number that is stale, that
      belongs to a landlord in another state, and that cannot legally be texted is a bad
      purchase at any price.
      **So the order collapses to one item: capture the number at the door.** It is the only
      route that is free, consented, accurate and actually available. Everything else is a
      vendor invoice.
      **▶ 2026-10-01 — Matthew asked whether Via’s method could be built in.** Via (a roofing
      company he helps — separate entity) takes names and addresses from **Prospect Now**, then
      hand-checks each on **Fast People Finder / True People Search**, using their “last seen”
      dates to pick the live number before cold calling.
      **What carries over, and what does not:**
      • **Prospect Now would mostly duplicate what Sixfold already has free.** Its names and
      addresses come largely from county assessor records — the same source the walk lists
      pull from the state and El Paso GIS layers at no cost. **Via pays for Sixfold’s free tier.**
      • **The people-finder lookup can be supported but not automated.** A human looking a
      name up by hand is what Via does and is fine. Scraping 31,422 names breaks those sites’
      terms, gets blocked, and produces exactly the same regulated phone list.
      • **Buildable and small: a phone field on each door** (with a “found on / last-seen”
      note), filled by hand from a lookup *or* at the door. **It is the same field SX-14
      already needs**, so it is not wasted whichever way calling goes.
      **⚑ The bar that applies whatever the source:** telemarketing to consumers means scrubbing
      every number against the **national Do Not Call registry** and **Colorado’s no-call list**
      before it is dialled, keeping an internal do-not-call list, calling only in permitted
      hours, **no autodialers or prerecorded calls to cells, and no texts**, without prior
      consent. *Shapes, not citations — get a real opinion before a calling programme starts.*
      **Worth knowing for Via too: does it scrub?** That is what decides whether its model is
      safe to copy.
      **Recommendation for Sixfold: not yet.** The door list just doubled, door-knocking carries
      none of this exposure, and Sixfold has no general liability cover on file. **Build the
      phone field (useful either way) and revisit calling once the doors are worked.**
      **✅ PHONE FIELD BUILT AND TESTED 2026-10-01 — awaiting upload** (`api/rounds.php` +
      `summit-de59ae83/index.html`; steps in DEPLOY-ROUNDS.md). Every door now takes a number
      with a source statement: *“Given at the door · 1 Oct 2026”* or *“Found on True People
      Search · last seen Aug 2026”*. Booked quotes in Done take one too. Stored in its own
      append-only `phones-<town>.log`, so it **survives door rebuilds** the way marks do.
      **32/32 end-to-end checks passed**, then rendered and looked at on an iPhone-width screen.
      **⚑ The automated pull from True / Fast People Search was NOT built.** Matthew asked for
      it; the permission system blocked it as personal-data harvesting, and it is against those
      sites’ terms besides. **Lookup stays a human step — exactly how Via does it.** Do not
      try to route around this.
      **The source field is the compliance control:** looked-up numbers show an amber
      “check the Do Not Call lists before calling” note; numbers given at the door do not.
      **Ticks when it is live.**

- [x] **SX-15 — ✅ The surviving half is BUILT 2026-10-03: county value on every Douglas and Teller door**
      (13,884 doors, 46% of all; El Paso none). Matthew: "if it gives us more data, add it." `sample-value.mjs`
      → `value-cache.json` → door files → card + export. Re-run it at each quarterly re-pull (SX-33).
      *Original:* **SX-15 — Enrich each door from the parcel source you already query.** Found 2026-10-01
      while answering “can we attach Whitepages data to each door?” — **the answer is yes to
      enrichment, no to Whitepages, and the good fields are already free.**
      **The statewide layer exposes 35 fields. `build-walklist-co.mjs` asks for 12.** Left on
      the table, all free, all authoritative county record:
      • **`saleDate`** — when they bought it. **The single most useful one.**
      • **`salePrice`**, **`apprValTot`**, **`asedValTot`** — value, a rough qualifier for
      whether a $2,000+ mitigation job is plausible at that door.
      • **`zoningCode` / `zoningDesc`**, **`subName`** (subdivision), **`legalDesc`**,
      **`account`**, and **`URL`** — a direct link to the county record for that parcel.
      **⚑ Why `saleDate` beats a phone number for a knocker.** A 15-year owner has mature
      trees, an established lawn and deferred work — that is the fire-mitigation and aeration
      conversation. Someone who bought six months ago is in the fixing-up-the-new-place window
      and is spending. **Both are good doors; the opener is different, and right now the crew
      cannot tell them apart.**
      **This is free, accurate, legal and already in the query** — unlike scraped people-search
      data, which is assembled, wrong often enough to matter, against the site’s terms, and
      still regulated the moment you call it.
      **⚑ DO IT IN THE SAME REGENERATE AS SX-9d.** Both are a rebuild of all 11 walk lists and
      the expensive half is the regenerate + upload, not the edit. Raising the acre ceiling and
      adding fields in one pass costs what one of them costs. **Adding fields drops no doors,
      so marks survive** — same safety as widening.
      **⚑⚑ MOSTLY DEAD — MEASURED 2026-10-01, AFTER I RECOMMENDED IT. The fields exist in the
      schema but are EMPTY.** Across all 165,309 addressed parcels in Douglas and Teller:
      **`saleDate` 0% · `salePrice` 0% · `zoningDesc` 0% · `URL` 0%** · `subName` 0% Douglas /
      100% Teller. **Only `apprValTot` (appraised value) is filled everywhere.** I pitched
      “owned since” off the field list without checking it held data — the exact error the
      repo’s research standard exists to catch. **What survives is value-only, on ~75% of doors
      (none in El Paso). Held for Matthew’s call rather than spending an app change on it.**
      **⚑ EL PASO CANNOT BE ENRICHED FROM ITS CURRENT LAYER — checked 2026-10-01.**
      `build-walklist.mjs` reads El Paso’s `MailingLabelParcels`, and that layer’s 26 fields
      carry **no sale date, price, value or year built** — names and mailing addresses only, as
      the name says. It does have a per-parcel `hyperlink`, probably to the assessor record.
      **So the split, by door:** statewide composite (Castle Rock, Woodland Park, Franktown,
      Larkspur, Divide, Florissant, Cripple Creek, Sedalia) **~11,600 doors, enrichable free**.
      **El Paso — Monument, Black Forest, Palmer Lake — ~3,800 doors, not**, and those are
      core territory near the base. *(Sedalia is Douglas County; its region field says so,
      which puts it on the statewide side.)*
      **Recommended scope:** enrich the ~75% that is free, raise the acre ceiling everywhere,
      and treat El Paso enrichment as a **separate research question** — find whether El Paso
      publishes an assessor layer with sale data. **The app must show El Paso doors cleanly
      with the fields absent**, not as blanks that look like a bug.

- [x] **SX-16 — Notes, “come back when”, walkable neighbourhoods: ✅ LIVE 2026-10-02.** My top three from the improvements list, shipped together.
      **Notes** on every door (500 chars, who and when, in the export). **“Not now” asks when to
      come back** — a month, three months, spring, fall, a date or none — and the door returns in a
      **“Due to revisit”** section when its date arrives. **The date rides on the mark**, so it is
      offline-safe: tested with the network cut, held on the phone, delivered intact.
      **Neighbourhoods split properly:** biggest 404 → 55, none over 60, median unchanged at 29.
      Two stacked bugs — a one-shot splitter that dumped leftovers into the biggest piece, and
      same-street pieces being glued back together by name. Clashing names now carry a
      house-number range (*“Wolf Village Dr 5738–5842”*). 36/36 tests. **Ticks when live.**
      **The rest of the improvements list is built too: see SX-17.**
- [x] **SX-17 — Slimmer cards, town progress line, nearest-door GPS sort, neighbourhood map,
      admin "Quotes to build": ✅ LIVE 2026-10-02.** Checked: page byte-identical to the tested
      file; denials hold; Matthew confirmed Quotes to build, badges/satellite, house-number names.
      Built in the same pass as SX-13 and SX-16, so **everything from 2026-10-01 goes up as ONE
      upload**: `rounds.php`, `index.html` and the 12 door files. See the top of DEPLOY-ROUNDS.md.
      The map is Leaflet from cdnjs, pinned by checksum, on OpenStreetMap tiles. Quotes-to-build
      lives inside the door app, so SX-2b gets no fourth copy. **180/180 checks** across six suites.
- [x] **SX-18 — The new look for door rounds: ✅ LIVE 2026-10-02.** Checked live: page and all five
      new files byte-identical to the tested build; keypad sign-in renders with no script errors;
      Chrome reports it installable; denials hold.
      **Follow-up fixes built 2026-10-02 after his first live look (awaiting upload, `index.html`
      only):** empty bar on the report page, the dock covering text, Quote booked green → ember,
      and no-answer doors made findable with "Put back on the list". 220/220. **Live and verified
      2026-10-02.** Then **"Doors to come back to"** (every no-answer and due door, across all
      towns, one tap to the right neighbourhood): **live 2026-10-02, confirmed by Matthew.** Then
      **Nearest neighbourhood** on the town screen (sorts by distance, picks the closest town): built
      and tested 2026-10-02, `rounds.php` + `index.html` — live with the later uploads of both files
      (every batch from 2026-10-03 on carried them). Built from the approved preview. **Upload is `index.html` plus five new
      files** (manifest + 4 icons) into `public_html/summit-de59ae83/`. The API and door data are
      unchanged. Includes the home-screen install, the splash, the keypad sign-in, motion with Undo,
      and the map card. **Fixed on the way:** the map's OpenStreetMap credit link could navigate the
      app away mid-round. 211/211 checks.

- [x] **SX-29 — Mailing list of owners who live elsewhere: ✅ BUILT 2026-10-03.** 7,483 letters
      covering 10,207 properties, with fire hazard and trees near the house. El Paso property
      addresses come from state address points (96% right on 311 known doors). Nothing mailed.
      `traverse/data-pipeline/door-territory/mail/MAIL-LIST.md`. Lists stay out of git, as the walk lists do.
- [x] **SX-30 — HOA list: ✅ BUILT 2026-10-03, no records request needed.** The Division of Real
      Estate's free roster, cut to our counties: 97 HOAs matched to our neighbourhoods (32,087
      units); RowCal runs 166 in scope. The roster has no phone or email; a narrowed request for
      those is drafted, NOT sent. `door-territory/hoa-registry/HOA-LIST.md`.
- [x] **SX-31 — Lawn health (NDVI) trial: ✅ FINISHED 2026-10-04 on the 740 Large lawns** (the compact-lawn rule cut Large
      from 2,053). **734 measured.** Every town greened less in summer 2026 than 2025 (median change −0.04 in
      July–August greenness), the same everywhere, which is what a drier year or watering rules look like. Against
      their own neighbours: **95 doors browned noticeably more than the street (≤ −0.05), 80 greened more.** Each
      lawn is only ~5 satellite pixels at 10 m, so this is a trial: good enough to say which large lawns stand out
      from their street, not to diagnose one lawn. Results: `lawn-trial/ndvi-results.csv` (gitignored, has names)
      and `ndvi-summary.json`. Not in the app; Matthew decides whether it goes on the cards.
      *Original:* Sentinel-2,
      summer 2025 vs 2026, weighted by the door app's own lawn outline. Early finding: at 10 m only
      about a third of Palmer Lake's large lawns are compact enough to read. The image metadata's
      offset turned out to be wrong for these files and was dropped (measured on lake water).
- [x] **SX-34 — Door app opens with no signal: ✅ LIVE 2026-10-03, verified signed in (Claude Check code), rides with SX-28/32 (adds `sw.js`).**
      Network-first service worker: with signal nothing changes; with none, the last copy of the page,
      sign-in, towns and recent neighbourhoods open with a strip. Sign-out wipes it. 12 checks with the
      server really off.
- [x] **SX-36 — Extra work spotted at the door: ✅ LIVE 2026-10-03, verified signed in (Claude Check).**
      Matthew's list: one door can lead to several jobs. "+ Extra work" on every card: branches over the
      roof, gutters full of debris, brush or junk against the house, dead or dying trees, irrigation
      problem, bare or patchy lawn, overgrown beds or weeds. Saves with no signal; shows on the card, in
      Quotes to build and the export (`extra_work`). About the property, so a sale does not hide it.
- [x] **SX-37 — Results tracking: ✅ LIVE 2026-10-03, verified signed in (Claude Check).** Booked doors get Won (job
      value) or Lost (reason: price, someone else, maybe later, stopped answering, doing it themselves) in
      Quotes to build; won and lost move to their own section. New admin **Results** screen: knocked →
      booked → won by fire hazard, lawn, trees, county value, town and extra work, with rows under 10 doors
      greyed. Matthew: "over time this proves the app works and makes the scoring smarter." 23 checks.
- [x] **SX-38 lawn on the photo, SX-39 stats tips, SX-40 Communities, SX-41 alerts: ✅ LIVE 2026-10-03, verified
      signed in (outlines live for Monument, Palmer Lake and part of Black Forest; the rest upload when built)** (Matthew: one upload, before Monday's meeting). See DEPLOY-ROUNDS.md.
      SX-38's outline packs are still building in the background (about 0.45 lawns/s on the hotel connection).
      SX-41 has no fire-season countdown on purpose (year-round season; warnings are the trigger) and no email yet (needs a cron).
- [x] **SX-44 route + SX-45 Jobber CSV: ✅ LIVE 2026-10-03, verified.** Route: nearest-next + 2-opt from your position, Google Maps walking link for the next 10 stops. Jobber: booked doors in Jobber's import headings (checked against help.getjobber.com 2026-10-03); no ZIP yet.
- [x] **SX-48 Around our jobs (after GlassHouse): ✅ LIVE 2026-10-03 — went up in the competitor-audit batch (commit `d917514`), verified 19/19 per DEPLOY-ROUNDS.md; ticked in the 2026-10-06 tidy-up.** *Was:* BUILT AND TESTED 2026-10-03, next upload (index.html + rounds.php).
      Every job won in the last 60 days lists the 40 nearest doors still to knock within half a mile, a route
      from the job (Google Maps; driving when the loop is over 2 mi) and an opener naming the street, never the
      house or customer. Strip on the town list; "Knock around this job" on won quotes. From the competitor audit.
- [x] **SX-49 Fire-weather call list (after HailTrace): ✅ LIVE 2026-10-03 (verified).** When a weather alert
      covers a town or a wildfire is within 30 mi, admins get a call list from the alert details: customers won,
      quotes sent, booked doors there, with numbers given at the door and a check-in script (not a pitch).
- [x] **SX-50 Homeowner fire check + report (after Firemaps / Fire Aside): ✅ LIVE 2026-10-03 (verified).**
      17-item visual check per door from the CSFS Home Ignition Zone guide (2021): Done / Needs work / Couldn't
      check + note; every check kept, so after-the-job sits beside before. Printable homeowner report: what to do
      first (Zone 0 first), full check with Before/Now, photos, HB25-1182 insurance + DR 0104CR credit, "not an
      inspection" disclaimer. Export column `fire_check`. Not a certification, and must never be sold as one.
- [x] **SX-51 Book the walk at the door: ✅ LIVE 2026-10-03 (verified).** Quote booked opens "Book the walk"
      at the top of the list: day (Tomorrow + 2 more, or a date), time or "time to agree", and the walks already
      booked that day. Calendar file (reminders a day and an hour before) and a confirmation text the crew send
      from their own phone, only to a number given at the door. Quotes to build lists the walks coming up.
- [x] **SX-52 Measure from the lawn outline: ✅ LIVE 2026-10-03 (verified).** Build quote
      on a booked door opens Quote build with the door: the outline measured (counted near the house, and all
      the grass) in sq ft and acres, Use fills aeration or the lawn lines already counted. Offered, never filled
      in on its own; the scope draft says where the area came from. Redrawing the outline by hand: not built.
- [x] **SX-53 Leaderboard, daily goals, territories: ✅ LIVE 2026-10-03 (verified), admins only.** *(Territories opened to the crew 2026-10-04, `TERRITORIES_OPEN = true`, Matthew's call — DEPLOY-ROUNDS.md.)* Matthew 2026-10-03:
      permission to run it, admins only while tested. `BOARD_OPEN` in rounds.php opens it to the crew. Ranked by
      quotes booked, then talked to; won is credited to whoever booked the door; one daily goal per person; a
      neighbourhood assigned to a person shows on the list. No location tracking. Test sign-ins left out.
- [x] **SX-54 Odds sort: ✅ LIVE 2026-10-03 (verified), switches on at 150 conversations.** Neighbourhoods by quotes expected
      from the doors still to knock, at the rate doors like them (fire hazard x lawn size) have booked, across
      every town (k = 10 toward the overall rate). Admins see it now with the count so far; crew once ready.
- [x] **SX-55 — Upload Training (31 Sixfold lessons, seven headings) + the month-grid calendar.** Added in the
      **DONE 2026-10-05 (late): Matthew uploaded it before bed; verified read-only 2026-10-06 (page = 7675ff2, 31 lessons live). The overnight fixes are a new small batch at the top of DEPLOY-ROUNDS.**
      2026-10-06 tidy-up: committed `a3d2c7f` (Training) and `7675ff2` (calendar) on 2026-10-05, **NOT uploaded**
      — the only ⏳ batch left at the top of DEPLOY-ROUNDS.md. Four steps: `rounds.php`, `index.html`, then
      `training.json` (new; the live list was empty on 2026-10-05, and **this upload replaces every live
      lesson**), then flush. **Order matters: rounds.php and index.html BEFORE training.json.** Lessons live in
      `sixfold/training/`; see `sixfold/training/README.md` for the changes from Surge's method that must not
      be reverted. **Not on this list, all LIVE per DEPLOY-ROUNDS.md and never registered here:** the
      2026-10-04/05 door-app batches — hail, roofs + year built, company.json settings, Roofing preview, maps +
      radar + roof photos, sample door + hail strip, the big build (teams, calendars, lead owners, goals, storm
      list, wind, phone alerts), Profile + roof materials, the commercial test towns + showcase.
- [ ] [Claude] **SX-42 scheduled lawn health: ✅ BUILT 2026-10-03, first run May 2027.** `node ndvi-trial.mjs --month=2027-06`
      compares a month with the same month a year earlier (May-Sept only; winter refused; clouds, shadow
      and snow masked per pixel), writes ndvi-results-YYYY-MM.csv; `node build-lawn-outlines.mjs --green-only`
      then refreshes the app's lawn photos. Nothing to run until the growing season.
- [x] **SX-46 Do Not Call — CLOSED 6 Nov (Matthew): revisit only if we decide to pull phone data into the app.** Facts checked 2026-10-03, still Sixfold's to register. Federal registry: first five area
      codes free for every telemarketer (FTC, FY2027 fees from 1 Oct 2026: $85 per extra area code); Sixfold's
      towns are 719 and 303/720 (983 overlay), so free. Colorado no-call list: sliding-scale fee, **no fee under
      five employees** (C.R.S. 6-1-905(3)(b)(II)). **Matthew 2026-10-03: Sixfold has fewer than five employees (most crew are
      contractors or gig hires), so the state list should cost nothing** — registration is still needed to download it. Separate: the Colorado AG's telemarketer registration ($200,
      coag.gov) — **whether Sixfold's calls need it is a legal question for Brandon's attorney**. Only looked-up
      numbers matter; numbers given at the door are consent. Once the lists are downloaded, the app can check
      looked-up numbers against them.
- [x] **SX-47 county wildfire plans: ✅ Teller LIVE 2026-10-03 (62 neighbourhoods verified).** `cwpp/build-cwpp.mjs` reads the
      Teller County CWPP 2025 tables (162 rated communities) and matches 28 to our neighbourhood names (62
      neighbourhoods). **Still open: El Paso (current plan not found) and Douglas (county plan is from 2011;
      Perry Park MD has a 2023 local plan).**
- [ ] **SX-38..47 — the rest of Matthew's 2026-10-03 upgrade list, in his agreed order after SX-36/37:**
      **SX-38** lawn photo in the lawn chip (2023 aerial with the counted lawn shaded; greenness + image
      dates for Large) · **SX-39** tips on the stats page from each person's numbers · **SX-40** HOA /
      Firewise view to pitch a whole community · **SX-41** alerts: NWS red flag / fire weather / heat / air
      quality, nearby fires (national incident feed), fire-season countdown; banner + email to Contact@ via
      a SiteGround cron; never knock inside an active fire or evacuation · **SX-42** scheduled lawn health:
      every 1-2 months May-Sept, same month last year, skip winter/snow/cloud, show image dates ·
      **SX-43 (6 Nov: no 2025 Colorado aerial reachable yet: Planetary Computer has nothing over Englewood after 2023, the
      USGS index stops at 2019, USDA's APFO image server didn't answer from the hotel Wi-Fi. So it can't run on the cloud
      machine before its trial ends ~22 Nov; waits for the 2025 photos or spring)** fuel overgrowth yearly in late spring; the 2-yearly USDA aerial (0.6 m) is the real signal,
      10 m mostly noise; crew Before/After photo tags for homeowners · **SX-44** route planning (walking
      order + open in Maps) · **SX-45** Jobber-format CSV (only if Jobber is adopted; the CRM decision was
      no purchase) · **SX-46** Do Not Call scrubbing, gated on Sixfold registering (federal list free for
      5 area codes; Colorado's list believed paid, unconfirmed); door-given numbers are consent ·
      **SX-47** county wildfire protection plans (El Paso, Douglas, Teller): tag the neighbourhoods they name.
- [x] **SX-35 — When a house sells: ✅ LIVE 2026-10-03, verified signed in (Claude Check code), rides with the upload.** **29 Oct: false "new owner" flags fixed (e83d33c):** owner history is keyed by town and door, not street address, so the same address in two towns no longer flags both; live Sixfold 1,278 → 4 flags, each edition 1,314 → 4. Owner history
      across rebuilds; a real change (no shared name) sets "new owner since". Records surely from before
      the sale are set aside and labelled; ones from the window around the sale stay live with "check
      it's the new owner's" (no sale dates in county data). Fable review fixes in (name-check bug,
      sale window, offline sign-out, stale saved copies). Detection starts from the re-pull after
      the first build. Needed before the January re-pull (SX-33).
      **29 Oct: false "new owner" flags fixed (Matthew's go, 28 Oct).** owner-history.json was keyed by street address alone, so the
      same address in two towns (Plano and Longmont, etc.) shared one entry and every rebuild flagged both: 1,549 doors flagged
      locally, 1,545 of them false. Now keyed town + door id (owner-names.mjs recordOwner, owner-history-test.mjs); the old file
      was re-keyed by migrate-owner-history-2026-10-29.mjs (single-town entries kept, the 1,036 addresses on two or more towns'
      lists dropped, so those doors start fresh). 4 flags remain, all real single-town changes seen 17 Oct. Live: Sixfold 1,278 →
      4, editions 1,314 → 4 each; door counts unchanged. Nothing had been hidden: no marks, notes, phones, emails, leads or
      customers on any falsely flagged door, on Sixfold or the editions. Backup: owner-history.json.before-ownerfix-20261029.
- [x] **SX-32 — One town per door: ✅ LIVE 2026-10-03, verified signed in (Claude Check code), rides with SX-28.** 958 doors were in two
      town lists (all of Palmer Lake inside Monument; Castle Rock overlapping Franktown and Sedalia),
      each copy with its own marks. Each door now belongs to the nearest town; everything recorded under
      the other town follows it (the server reads partner towns' logs). No id or address changed; gate
      passed. Also from Fable's review: the gate now fails when it compared nothing or a town vanished
      from index.json; the refresh steps include the gate; saves for doors on no list are refused (409).
      **Still open: the house-sale question** (old owner's phone and notes stay with the address).
- [x] **SX-28 — Security fixes from the Fable review: ✅ LIVE 2026-10-03, verified signed in (Claude Check code), awaiting upload (`rounds.php` + `quote.php` + `api/submit.php` + `index.html`).**
      Removed codes now sign out at once; sessions are tied to the code (not the name) and the role
      comes from the list; a right code no longer clears wrong ones; locked sign-in counting; site-wide pause after 60 wrong codes an hour;
      plus smaller fixes. Nothing critical was found. Fable re-checked the fixes and found three
      more (same-name merge, IPv4-in-IPv6 shared counter, silent pause); fixed and re-tested.
      Plus the save-queue fixes from Fable's review (newer saves win, signed-out saves kept, the
      queue belongs to a person, a Wi-Fi login page can't empty it) and quote.php's session check.
      **Everyone signs in once after the upload.** Notes: DEPLOY-ROUNDS.md, SX-28.
- [x] **SX-27 — Leads screen: ✅ LIVE 2026-10-03, verified (page matches build, test enquiry emailed and appeared in Leads).**
      One admin list for every enquiry, with status and notes. Website form leads file themselves;
      Meta/Nextdoor/phone/referral are added by hand. This tracks what happened to a lead. It is
      not a notification fix (notifications already work, see SX-14). **Also fixed:** the
      website form's default "lawn" choice had no label, so most site enquiries arrived as
      "Enquiry". Upload notes: DEPLOY-ROUNDS.md, SX-27.
- [x] **SX-26 — Everything saves with no signal: ✅ LIVE 2026-10-03, verified.**
      Notes, phones, emails, lawn answers and photos join marks in the offline queue (photos in
      IndexedDB). The queue now keeps on 5xx and moves past refused items; it used to do the
      opposite. index.html only.
- [x] **SX-24 — Trees near the house: ✅ LIVE 2026-10-03, verified.** 26,430 of 31,422 doors have a reading. Most of the rest are houses built after the survey (whole new subdivisions in Black Forest: 1,882 doors). Superset gate passed, all 20 suites pass.
      LiDAR (USGS 3DEP) for El Paso 2018 and Douglas 2020, the canopy map for Teller (no 3DEP
      there). Zones 0–5 / 5–30 / 30–100 ft from the house. The canopy map was tried first and
      missed whole evergreen clumps, so LiDAR replaced it where it exists. Upload: rounds.php +
      index.html + 12 door files. Method: tree-zones/TREES.md. Plus a **Trees** neighbourhood sort (Matthew: "add the tree sort
      before the upload"). Two spot-checks reshaped the rules: roof-aware alignment, despeckling, the roof-edge band, and
      "against" needing zone 1 and zone 2.
- [x] **SX-25 — Neighbourhood subdivision + Firewise tags: ✅ LIVE 2026-10-03, verified.**
      Subdivision names: Teller from the statewide record, Douglas from the county table; El Paso
      uses metro districts (~30%, no public subdivision names). NFPA Firewise sites within 600 m,
      labelled "nearby, confirm". **Draft CORA request for the HOA registry, NOT SENT**
      (HOA-RECORDS-REQUEST.md). Declined: the senior/veteran homestead flag (not in the data, and
      it would be a list of seniors). Already done before this request: the owner-address match.
- [x] **SX-23 — Money sheets on door cards: ✅ LIVE 2026-10-02, checked on Matthew's phone.** Tax credit ·
      Insurance · Grants, each an internal sheet with say / don't-say lines. Grants is county-aware. Per-door
      flags were rejected after counting: tax applies to every door; insurance has no per-door signal beyond
      the fire badge; no door is 40+ acres. Research refreshed the same day. **Douglas County's contractor
      list is PREFERRED, not required, so the old "never mention it" rule is gone.** The 2026 round is closed.
      Upload: rounds.php + index.html + docs/money.json. **✅ Documents rebuilt 2026-10-02:** the funding directory
      (HTML, PDF 16 pp, artifact v2), the tax notebook (v1.1, PDF 7 pp, artifact v2, which also replaced a stale
      Englewood build) and the marketing plan (HTML, PDF 16 pp, artifact v2) all carry the corrected Douglas rule
      and thinning line.
- [x] **SX-22 — Doors come back on their own: ✅ LIVE 2026-10-02, checked on Matthew's phone.**
      Put back = mistake (off My doors and the stats). Not now rejoins the to-knock list on its date.
      No answer rejoins it after `MISS_REST_DAYS` = 2 — **confirmed by Matthew 2026-10-02**.
      Same two files as SX-21. 364/364 checks.
- [x] **SX-21 — My doors on My stats: ✅ LIVE 2026-10-02, checked on Matthew's phone.** Every door
      the person acted on, filtered by day or week, with Change / Put back / Open door on each one.
      Matthew's request. Also: neighbourhoods now open on Street order, not the last-used map.
      Upload is `rounds.php` + `index.html`. 359/359 checks.
- [x] **SX-20 — Doors-team requests: ✅ LIVE 2026-10-02, checked on Matthew's phone.** My stats
      (everyone) and Team stats (admin), the full door card on the map (minimise, next dot), email
      per door, walk-through photos (shrunk and GPS-stripped on the phone, stored outside
      public_html). Upload is `rounds.php` + `index.html`. It can ride with the lawn door files.
      Researched whatgrassisthis.com: a free AI grass identifier with no API and no named operator.
      Fine on a crew phone, nothing to build on. Offered a grass-type quick-pick for overseeding
      quotes (not built). 326/326 checks.
- [x] **SX-19 — ✅ LIVE 2026-10-02 (all 12 door files uploaded, checked on Matthew's phone). LAWN RUN FINISHED 2026-10-02: 31,060 of 31,422 doors have a lawn level (6 Black Forest lots from the 2021 photo — the 2023 tile is unreadable there; 362 with none: 240 no parcel at the point, 102 lot too big, 4 off the photo). Door files rebuilt, PURE SUPERSET, committed. AWAITING UPLOAD of the 12 door files.** Lawn size per door, the aeration counterpart to the fire map. BUILT 2026-10-02 as a
      LAWN LEVEL (Matthew: "build it out now, calibrate over time with input from the doors"). Crew
      correct it in the app, and their answers are exported as calibration data. Awaiting the full
      measuring run, then upload.**
      **To finish: say "finish the lawn run".** Steps are in memory (sixfold-lawn-size-trial): resume
      `lawn-trial/sample-lawn.mjs`, rebuild, verify superset against the committed door files, commit,
      then upload rounds.php + index.html + 12 door files. 2023 USDA aerial photos (30 cm, near-infrared, public domain) plus a tree-
      height map: green and under 1 m counts as lawn. **Suburban lots photographed in September come
      out right**, e.g. Russet Sky's outline matches the photo. **Four failure modes:** mid-October
      photos undercount (13 of 39 lots); brown dormant lawns are missed; scrub oak on wooded acreage
      reads as lawn; anything after 2023 isn't in the photo. **Next if he wants it:** add the 2021
      photo as a second look, show "mostly trees" on wooded lots, then a "Most lawn" sort and a
      per-door figure. **First true check: one lot Sixfold has measured on the ground.** Write-up:
      [LAWN-SIZE.md](traverse/data-pipeline/door-territory/LAWN-SIZE.md).
- [x] **SX-62 — Facebook (Meta) lead import — DONE 19 Oct, 6:45 pm:** the hourly retry connected the 365 page once Meta lifted the app restriction; the setup pulled 30 days and added 1 new lead (Dave, new intake form), the rest were already in the Pipeline via ClickUp; the 5-minute poll runs clean. **Was: blocked (15 Oct).** "API access blocked": Meta developer account on hold for unusual activity; confirm it, then resume the import and pull the backlog. See the dated reminders.
      **19 Oct:** Matthew confirmed his developer account (both Meta passwords changed, 2FA on, a Boardman OR data-centre login logged out). The app still shows "API access restricted: ensure all admins have confirmed" (the other admin is the system user Pipeline). A new system token is saved on the server (sixfold-private/meta-setup.json) and **the cron retries the setup every hour by itself** (d6c6ded); the half-hourly overnight check reports "Facebook leads: CONNECTED" once it works. Until then: Leads Center CSV → Pipeline → Import leads from Meta.
- [x] **SX-63 — Contact@SixfoldColorado.com app password dead (15 Oct). FIXED 23 Oct:** Matthew made a new app password; put in both secrets.php files without printing (backups *.pre-newpass-20261023); morning email, the Sixfold site form path and the website-lead email queue all sent a test the same day. Old note: Morning email (hourly cron, to Contact@) and the Sixfold site form's email copies fail at sign-in. New app password from Matthew. See the dated reminders. **23 Oct: Matthew is doing it now** ("i will do the password in a moment"). Steps: sign in as Contact@ → Google Account → Security → App passwords → create. Then I put it in BOTH secrets.php files (Traverse `sixfold-private/secrets.php` for the morning email, Sixfold site `sixfold-private/secrets.php` for the form), never printed, and send a test (`morning-email.php --now`). Checked 22 Oct night: every morning email since 14 Oct failed at `auth`; the site form failed once (16 Oct, Lauren A., who still reached the app). The morning email now leaves 365-website leads out (live 22 Oct).
- [x] **SX-64 — 365 QR link pages: build BEFORE the print is handed out (16 Oct).** **DONE (ticked 6 Nov): live since 19 Oct; checked 6 Nov, /card/ /truck/ /car/ /yard/ /concert/ each carry the Google review button.** Matthew: "before i give any of it out we can build out each form". The printed codes go to 365aeration.com/card, /yard, /truck, /car (live since 16 Oct: `api/go.php` forwards to the homepage `?from=<piece>` and counts each scan, time + piece only, in `~/www/aeration365.com/scan-log/scans.csv`, outside public_html). To do: a Linktree-style page per address (quote button on top and biggest, then call, text, Facebook; reviews only once a review profile exists), the piece carried into the lead so Jen's Pipeline shows "from: truck" etc. /sign is the agreement page, never reuse it. Print files: sixfold/brand/combined-365-2026-10/build-print.mjs. **2026-10-19: the four link pages are LIVE** (sixfold/aeration365-site/api/go.php): quote, call, text, website; scans counted; web leads keep qr: card|yard|truck|car. **Still to do:** the Facebook page link and, once it exists, a Google review link (both go in  at the top of go.php; their buttons appear by themselves), and whether Jen's Pipeline should show "from: business card" on a lead (her view, so Matthew's call).
- [x] **SX-65 — Crew quick quote + Send to office — DONE 21 Oct (live).** Christian and Bria have "Quick quote" (Accounts button on crew accounts): price a lawn on the spot, a yes goes to the office as quoted + said yes in person. Aerate, seed & feed only (aerate-only has no price rule).
- [x] **SX-66 — Recall, the 3rd-call notice, Couldn't reach — DONE 21 Oct (live).** Leads that come back (form, Facebook, Messenger, crew yes, added again, ClickUp change) return by themselves. Quoted, ready to book shows five at a time.
- [x] **SX-71 — Merge everything to Sixfold 365 (Matthew 23 Oct: "get rid of the sixfold stuff, get rid of the aeration 365 stuff and just transition entirely to the new branding").** Decided 23 Oct: **one phone, (720) 830-4553 (Jen's: she handles intake)** everywhere online; **contact@365aeration.com is the public email**; **website form leads go to Matthew only: in the app (hidden from Jen) and by email to Contact@SixfoldColorado.com, his private inbox** (live 23 Oct, queued and sent by the 5-minute job; needs the SX-63 app password to actually send); Sixfold's extra pages (services, funding, guides) **held** for later, the homepage stays one simple page aimed at the form; social links go in the footer once the accounts are merged. Legal / trade-name items are not part of this list (Matthew). **Phase 1 (site) — LIVE 23 Oct** on 365aeration.com + aeration365.com (www too), both copies byte-identical to sixfold/aeration365-site/index.html + img/; backups ~/upload-backups/before-sixfold365-launch-*-20261023.tgz on the 365 account; form relay checked; Facebook re-scraped both addresses (new title + share picture). Was: the one-page merged design (`sixfold/site-merged-example/`) has the working form (same relay as the 365 site; service groups lawnall / land / multiple / question; way to reach them; how they heard; address optional; QR source) and is on a private preview at https://365aeration.com/s365-new-7571c6/ (noindex). The app accepts the new service groups (live). The agreement, quote and QR pages were already Sixfold 365 since 21 Oct; the QR page's wording updated (live, both copies). **Open before launch:** a Sixfold 365 share image; the SX-63 app password so the lead emails send. (Website leads stay Matthew-only: decided 23 Oct.) Then launch on both copies (365aeration.com + aeration365.com) on his go. **Phase 2 — DONE 23 Oct except Search Console:** aeration365.com already forwarded everything to 365aeration.com (since 14 Oct). sixfoldcolorado.com now forwards every page (301) to the matching section (aeration #lawn, landscaping/clearing #land, fire/who-pays/wildfire-guide #fire, contact #quote, rest to the homepage); the old field-app addresses go to traverseplatforms.com; api/ and .well-known left alone (sixfold/site/.htaccess, server backup .htaccess.pre-365-20261023). **Search Console DONE 23 Oct** (Contact@SixfoldColorado.com account): both properties verified (365aeration.com by HTML file google68855123f21a06fc.html, keep it; sixfoldcolorado.com auto-verified via Workspace) and the change of address sixfoldcolorado.com → 365aeration.com validated by Matthew. **Phase 2 complete.** **Phase 3 — DONE 23 Oct:** app already all Sixfold 365 (company + a365 name); agreement/quote pages carry the badge; Square location renamed + new logos (statement name: check on the next card payment, expect SQ *SIXFOLD 365). **The app's customer emails (signed copy, aftercare) stay MANUAL** — Matthew: an app password needs 2-step on the account behind contact@365aeration.com, which would disrupt Jen's access; don't push it. Still-used templates rebranded (65589be); outdated ones archived to sixfold/_archive-2026-10-23-rebrand/ with a README; signed documents untouched. Team share rebuilt: Matthew drags sixfold/team-share/files/* into the Drive folder. **Phase 4:** Google Business Profile (rename the kept one, close the other), Facebook rename then merge (between ad runs), Instagram, Nextdoor, Yelp, Linktree, footer socials, signs/magnets/cards. **28 Oct (Matthew):** Google profile converted to Sixfold 365 (he believes; he wants me connected to monitor it, see below); Facebook merge did NOT happen (errored 23 Oct, old Sixfold Colorado page deleted; the Sixfold 365 page, id 1418675127985724, has no username yet); Nextdoor merged ✅; yard signs printed and in use in the field ✅; business cards ✅; **magnets stay open**; **footer socials LIVE 28 Oct** (Facebook, Instagram @365aeration, Google reviews; 44 px taps; both copies, md5 ca79b0ab…, cache flushed, plain + busted checked); Nextdoor footer link LIVE 28 Oct (the business-card page address). **6 Nov (Matthew):** magnets are Nevaeh's (Surge, makes the merch); Linktree TABLED (not used: the QR codes' own redirect addresses send people to every platform); Facebook username, he re-checks (it was refused as too new an account); Yelp, he's asking how (no listing found by search; Yelp blocks automated checks); team share is current (rebuilt and uploaded 31 Oct, all 25 files match their sources on 6 Nov; Bryce's Houston scheduling sheet moved into the share's archive). Was: Still open: magnets, Yelp, Linktree, a Facebook username, Google profile monitoring (option 1 Places key / option 2 GBP API application, links sent 28 Oct; option 1 waits: Google wants a temporary $50 card hold for billing and Matthew can't do it yet; option 2 needs no billing, can be applied for now).
- [x] **SX-72 — Matthew: check who has ever signed in to Contact@SixfoldColorado.com (23 Oct). ANSWERED same day: only Matthew has access. It stays, as HIS private inbox for website leads (the form emails it; Jen never sees it). Not scrapped.** He thinks Brad and Brandon never have; if so they come off the plan and the address can go. Before scrapping it: it is the Sixfold Google Workspace **super admin** account and the sender of the morning email and the Sixfold site form's copies (SX-63), so those move to the 365 mailbox first.
- [x] **SX-73 — DONE (28 Oct, ticked 16 Nov). Matthew: update your email signature to Sixfold 365 (23 Oct).** In Gmail for M.Sharpe@SixfoldColorado.com (the address on your 365 card): gear → See all settings → General → Signature → name Sixfold 365 (not Sixfold Colorado), website 365aeration.com, phone (303) 596-9515 → Save Changes. Claude can make a matching signature with the badge to paste in if wanted.
- [ ] **SX-74 — Lawn figure (yard v2) accuracy follow-ups (29 Oct).** Re-score (4091e20): typical miss 24% vs 65% for the old photo figure on 19 hand lots; open lots now read low (~-24%). Shared-lot fix live (a1227c2): 84,834 cards in 165 towns now show the v2 figure. **Matthew:** hand-measure the 10 lots on his list (5 open tract, 3 El Paso, 2 medium-tree), then `node yard-v2-rescore.mjs`. **His go:** re-measure Centennial's 8,881 doors that have no lot (VM). No correction factor until the extra measures are in. **11 Nov (Matthew "go ahead and run ... 3"): retuned on 26 hand lots** (traverse/data-pipeline/door-territory/CLOUD-JOBS-2026-11-11.md): green line 0.33, despeckle 4, roof buffer 1 m; on the 7 lots measured since 30 Oct (not used to pick) median miss 51% -> 31%, within 25% 1/7 -> 3/7; a flat factor still does not hold up. Every door re-measured on the VM (stage yardv3, ~1.76M doors); goes live by itself through finish-yardv3-2026-11-11.sh (run-cloud-finishers) when the VM finishes. Open: acreage lots read high (651 Potomac +279%); a lawn wholly under one crown still reads ~0 (449 S Stuart). **12 Nov (Matthew "repair and re-run those one at a time"; review finding 1):** empty gis.colorado.gov answers had been saved as "no lots" (1,799 readings lost in 10 towns by 21:00 UTC: Thornton 571, Highlands Ranch 379, Westminster 314, Cherry Creek 278 ...). Fixed in yard-v2-town.mjs (924ab8b1; retry, never cache an empty/error answer, one gis request at a time across workers), live on the VM 20:47 UTC; the 3-worker stage kept running. New VM stage **yardv3fix** after yardv3 re-runs the damaged towns one at a time and tars again; the laptop finisher waits for yardv3fix.vmdone. ETA: yardv3 ~13 Nov 14-16 UTC (7-9 am MT), repair ~1 h, then the finisher (hours). Pest files rebuilt and pushed the same day (416605fa).
- [x] **SX-75 — 2-day follow-up email + newsletter sender (29 Oct). **DONE (ticked 6 Nov): hello@365aeration.com is the sender in the server mail settings, and the follow-up email has been going out since 2 Nov (22 sent, no failures).** Was: ON MATTHEW'S LIST: add hello@365aeration.com (he said "put adding hello@ to my to do list"), then the app password and a test.** Sender decided: hello@365aeration.com (Jen's contact@ untouched). Draft: sixfold/marketing/follow-up-email-2026-10-29.md (A 2-day, B existing customers). Next: Matthew settles wording with Jen; adds hello@ with an app password (to sixfold-private/a365-mail.json); footer needs the street address + opt-out (CAN-SPAM); the email stays OFF until he reviews it. 10% for every customer (never review-conditional).
- [x] **SX-76 — ✅ 29 Oct: Matthew confirmed J.McPherson@365aeration.com works. Brandon + Jenn business card: check J.McPherson@365Aeration.com exists before the cards go out (29 Oct).** The card (brand/combined-365-2026-10/build-card-team.mjs) prints that address; it has not been confirmed as a mailbox or alias.
- [x] **SX-67 — Square: three items for Matthew (found 21 Oct night check).** **✅ CLOSED 28 Oct: Kyle Allen's first, unpaid $217 deposit link deleted on Matthew's go ("you are allowed to delete the kyle allens unpaid draft"): checked first that its order was an unpaid DRAFT and the second link's order holds his $217 payment; after the delete the link is gone (404) and the draft order is CANCELED; the paid one untouched.** **23 Oct: Brian paid in full (00, both halves by Square; Matthew confirmed), flag set to Leave it. The Six Fold Colorado Square location is no longer used (Matthew: "we arent using it anymore now that brian is done"), so no confirm screen for it.** **22 Oct, Matthew:** Kara is paid in full; Brian still owes $200 (the app agrees); the $0 was a deposit hold. All three set to "Leave it" in the night check (square-check-ok.json, backup in ~/upload-backups). **Open:** Kyle's first deposit link (Tue 27, $217, order still an unpaid draft in Square) should be deleted because the second link is paid. My delete was stopped by the permission check, so Matthew deletes it in Square or allows it. **22 Oct: Matthew is asking Jen about it first; wait for his word, don't remind.** Kara Rosenstauch: Square kept $1,100, no job in the app (the two $550 invoices); Brian Skelton: his $200 deposit is recorded as "other", not Square, and $200 still shows owed on a done job; a $0.00 charge on 19 Oct (likely a card saved). Nothing changed without his go. Kyle Allen has two Square deposit links (day changed); one paid, the older one may still be open.
- [x] **SX-68 — Sixfold app → Sixfold 365 + the face lift (DONE 22 Oct) (Matthew 21 Oct: "do them all now, u have my permission for the complete overhaul").** Mock-ups: claude.ai/artifact/Ak9Yhajc2ZKzUmyTtakU1D. Sixfold first (name, Ridge mark, icon, forest/cream/ember, Outfit, bottom menu, customer quote page + signing form), then screen-by-screen layouts, then the five editions (TR-29). **21 Oct ~11:35 PM: the first stage is LIVE** on Sixfold: the new name, mark, icons, colours, headings, chip stages, the phone menu bar, and the 365 quote and signing pages on both 365 copies (commit 589fdab; live company.json backup company-before-s365-20261022-053244.json). **22 Oct: stage 2 LIVE:** the lead card as in the mock-up (big name, Call / Text / Email buttons, details as tiles, Reached out? as a grid), the Jobs table in the new colours (its layout is Jen's and stays), a side menu on computers 1280px and wider (top bar from 1100 to 1279). The quote builder keeps its layout (Jen's Quick quote). TR-29 done the same day.
- [x] **SX-70 — Matthew's 22 Oct list — DONE 22 Oct (live).** Turned-off duplicates removed (Brad McPherson, Cai Silva, Christian Jensen, Nneka Smith: their old codes are free again; Will D kept, no active twin). Jobs and My schedule: This week + Pick a day. Remove from leads (Couldn't reach / Not interested / Spam or a duplicate; kept, never deleted). Customers: a job marked Done counts as logged and as the last visit (Randy now $468, 20 Oct). Results: leads from ads, Messenger, the websites and calls tied to their house and counted with the doors, plus a Where they came from table; 26 of 60 have no house on file yet (17 Facebook), shown on the page. Alerts already worked on computers; the wording now says device, not phone. Gas: EIA weekly Denver regular, checked at most once a day when a quote is priced.
- [x] **SX-69 — Fable's clean-up of 21 Oct's code — DONE 21 Oct (night).** rounds.php tidy, Peak desk and .gitignore taken in, tested and live (319f7e0, cd039d5, 453ad57). Fable found the desktop tools row bug; it went back to 20 Oct (office lost Pipeline and quick quote, managers lost Leads) and is fixed in 589fdab. Report-only items left: houseFacts range has no v2 check (rounds.php lookup-house branch), ensureBookedCustomers replays everything on each poll, a setMe() helper for the four places S.me is set.
- [x] **SX-60 — Jobber export: CLOSED 6 Nov (Matthew: Sixfold doesn't use Jobber).** The new sync and export options (30-31 Oct) are Traverse editions only, never Sixfold 365; the Jobber connector there is TR-46. Was: TABLED, look into later. Matthew 2026-10-15: "Table the export to Jobber for now, but keep it in the list as an option we wanna look into." The "Door bookings for Jobber (CSV)" link is hidden on the Pipeline (the `jobber` action still works). Revisit: whether Sixfold moves jobs into Jobber, or the app's own Jobs board is enough.
- [x] **SX-61 — CLOSED 16 Nov (Sixfold handover): Jen runs every lead, so it is not needed.** **Lead owner dropdown: TABLED.** Matthew 2026-10-15: "Remove the owner drop downs ... its not needed at the moment, can table it for now." Hidden on lead cards (`leadOwnerRows` kept in the code; server actions unchanged). Revisit when more than one person works the leads.
- [x] **SX-58 — Connect Square to the app (365).** Asked 2026-10-15 (Matthew: "Add connect square to the app to do list").
      **2026-10-15 SANDBOX LIVE (4d172d5, square-test 29/29):** deposit pay link on the one-page form (pay, then sign), Check the payment on the lead, balance pay link on the job card, webhook endpoint `https://traverseplatforms.com/api/rounds.php?action=squarehook` (waits for the signature key). Sandbox keys = admins only. **Next:** Matthew adds the sandbox webhook + signature key; tests one form himself; then production token + the 365 location.
      Matthew's part: a developer app at developer.squareup.com, Sandbox token + location ID first, saved to `~/.ssh/square.json` (never in chat); a `payment.updated` webhook + signature key. Build: a pay link for the deposit (the amount Jen sets, half by default) sent with the one-page form; the deposit marks itself paid when the webhook arrives; a pay link for the balance on Brad's job card. Production with payments/orders permissions only; the code reads the 365 location only (Square permissions are account-wide).
- [x] **SX-57 — Facebook Messenger enquiries into the app (365 page).** **CLOSED 6 Nov (Matthew): when Jen wants it, she'll tell him.** Asked 2026-10-14, **not now** (Matthew: "add that to the list of stuff to do we dont need to do it right now").
      Lead-form leads already arrive by themselves (every 5 min). Messages need `pages_messaging`, which Meta only offers after **App Review** on the "365 Aeration and Seeding leads" app (Business Verification likely too). Plan when it's time: add the messaging use case, record the screencast Meta asks for, submit; then a webhook or poll turns a new conversation into a lead (source Facebook Messenger). Until then Jen adds message enquiries with + Add a lead. Pairs with the Messages ad on Matthew's list.
- [x] **SX-56 — Walk desk: book walks with Brandon or Brad from the leads (Sixfold only).** **DONE (ticked 6 Nov): live since 14-15 Oct. Small leftover: Kelly Goodridge to be entered when her number/email is known.** Asked 2026-10-14.
      **2026-10-15 LIVE (cb2bdff, 84f4905):** Who goes is a dropdown on every booked walk (Nobody yet / Brandon / Brad), walks can be "Any time that day"; Brandon + Brad ticked Does walks. 365 jobs: crew picked from a list of everyone (not the office), no tick needed. Kelly Goodridge still to be entered (need her number/email).
      **LIVE 2026-10-14 (commit 796ed96, live check 13/13).** Built and tested the same day (74 checks). It has four parts:
      - **Office role:** for Jen (Pipeline, leads, calls and emails, booking walks, everyone's calendar; no accounts, downloads or settings).
      - **"Does walks" switch** in Accounts.
      - **"Book the walk with someone"** on every lead and door booking in the Pipeline. Both walkers' days show side by side with their free times, and a double booking is warned about.
      - **For the walker:** the walk goes on their calendar (and calendar feed) with everything for it, and their phone gets an alert when it is booked, moved, handed over or cancelled. Their home screen lists their walks, and they record Quote sent / Done / Nobody there.
      Switched on by `features.walkdesk` in Sixfold's company.json only. The editions carry the code switched off.
      **Call tries LIVE 2026-10-14 (d68cfa8):** No answer / Left voicemail / Talked to them on each lead, try again next day, 4 misses then a last text or email (opened on the caller's own phone, filled in), To call in groups.
      **House lookup LIVE 2026-10-14 (4de73b1)** for 365 Aeration: address to lawn range plus confidence, lot, year built, water, miles; tied to leads with the customer's answers; Brad's lawn check. **Next:** quote generator (needs prices from Bryce's memo or Matthew), the customer quote page as 365 Aeration (needs the domain), and job scheduling to Brad. **Data:** 45 miles around 333 W Hampden Ave; phase 0 (Denver, Arvada, Boulder) running, phase 1 still to plan.
      **Jobs board LIVE 2026-10-14 (525792d, jobs-test 38/38, live check from the server):** four arrival times per crew per day (9:30-10:00, 12:00, 12-2, 3:00, from Randy’s sheet), Sunday closed, each crew’s town of the day; book from the quote, the ready-to-book list or an open slot; price, package, whole/front/back, seed and fertilizer, payment (unpaid / deposit + how / paid / service plan), card on file, notes; booking marks the lead Won; on the crew’s calendar and feed with an alert; Brad’s job card says what to collect and takes Done + amount collected; month total. **Live crew list is EMPTY until Brad is ticked "Does walks".** Next: the customer quote page in 365 branding.
      **2026-10-14 evening (eb8733a, LIVE):** customer quote page at 365aeration.com/q/ with Jen’s offered day and one "Book it" button (books the job, lead Won); rented homes (116,552) in Jen’s House lookup only; search ignores town/CO/ZIP; Customers for the office. **Next:** small lots (under the door-list minimum, e.g. 7115 Newhall Dr at 0.119 ac) need a parcel re-pull per town; lawn sizes for the lookup homes; the missing 45-mile towns (phase 1). Loveland (6267 Blackhills Ct) is ~51 mi out: Matthew’s call.
      **2026-10-14 night (419dc10, LIVE):** Sixfold website form posts leads to the app (shared key); Facebook lead fetch built, waiting on Matthew’s Meta app + token; search takes pasted lead lines; Kara’s $1,100 visit marked done. Crons fixed by Matthew and verified 2026-10-14; Facebook feed connected (365 page) and running every 5 min.
      **2026-10-14 late (c0f2f80, f232035, d084676, LIVE):** Jen’s phone-quote flow (calls, voicemail note, Yes/Call back/No, half deposit, one-page form signed on 365aeration.com books the job); lead card shows the property photo and stats. **Brandon: review the agreement wording.** Overnight: Centennial top-up + 10 new towns + rented-home lawns + Denver/Arvada/Boulder trees (run-overnight-2026-10-14.sh); new towns need wiring + upload after. Fable reviewing today’s code.
      **Matthew to do after upload:** make Jen's sign-in (role Office); tick Brandon and Brad "Does walks"; Brandon and Brad each turn on alerts on their phone.

- [x] **SX-77 — Leann G. got no aftercare or follow-up email (8 Nov check).** Her lead was added by hand as "other" with no quote or form, so the app does not count her as a 365 customer. **Matthew is asking Jen;** then: send both by hand and/or change the rule. **Closed 29 Nov (Matthew): no need came up.**

- [ ] **SX-80 — Matthew: move the Sixfold 365 Google Business Profile off his Surge email onto his Sixfold email (16 Nov).** It is owned by m.sharpe@surgeftw.com today; review alerts land in the Surge inbox (Mike Crook's 5-star review, 16 Nov). **14 Dec (Matthew):** he can get into the 365 Google profile from his Traverse email; ownership not transferred yet.
- [x] **SX-81 — Sixfold 365 Google profile into the weekly numbers (Matthew 29 Nov), AFTER SX-80.** Once the ownership move is done, the new owner adds **m.sharpe@traverseplatforms.com as a Manager** on the 365 profile (Business Profile > People and access). No new Google approval is needed: the API approval is for the project, not the business. Then Claude adds a row like Traverse's (shared/tools/eod/server/gbp-week.php finds the profile by its title) to the Sixfold section of the weekly report. Jen runs Sixfold: tell her.
  1. Signed in as the Surge email: Business Profile → ⋮ → Business Profile settings → People and access → Add → the Sixfold email → role **Owner**.
  2. Accept the invite from the Sixfold inbox.
  3. Google only lets someone become **primary owner** after they have been an owner for 7 days. After that week: People and access → Transfer ownership to the Sixfold email.
  4. Then remove the Surge email, or drop it to Manager.

  With Jen running Sixfold, consider adding contact@365aeration.com (or Jen) as a Manager at the same time.

- [x] **SX-79 — DONE 16 Nov (Matthew shared it with Jen). Matthew: share the **Sixfold** shared drive with Jen (handover, 16 Nov; the Photo content dump drive was merged into it as 08 Photos and content the same day, so delete that empty drive).** The job photos are copied there every night (YYYY-MM / "date Street, Town", no customer names or house numbers). Drive → Shared drives → Photo content dump → Manage members → add J.McPherson@365aeration.com.

- [x] **SX-78 — DONE 16 Nov (Matthew): no pay beyond the 20% crew share; ClickUp was a free trial, gone; gas is built into each job's price; nothing paid outside Square that isn't marked in the app; phone and insurance unknown and left off for now. unknownMonthly set to 0, so the profitable alert is on (October already netted +$542 on these costs). Matthew: ask Brandon for Sixfold's other monthly costs (added 15 Nov).** Insurance, gas, phone, and anything else paid every month that isn't the truck ($1,000), aerator ($325), storage ($414) or trailer card ($500). Once he has the number, I put it in `sixfold-private/profit-costs.json` as `unknownMonthly`. The profit check (Matthew's 5% share) then counts it, and the "you're profitable" email switches on. Until then the alert stays off, so it can't fire on half the costs.

- [x] **SX-82 — QR code quote requests still come only to you (set 28 Oct).** Since 15 Nov Jen runs Sixfold: decide whether QR leads (365aeration.com/card, /yard, /truck, /car) go to Jen; Claude changes it on your word. **21 Dec (Matthew): "QR requests can go to jen".** DONE: the QR landing (/card, /yard, /truck, /car) and its Save-contact card now show J.McPherson@365aeration.com; calls and texts already went to her. Live (md5 matched; backup ~/upload-backups/go.php.before-jen-email-1221 on the 365 server).

## Surge

- [x] **SG-12 — Fri 4 Dec: once you link Surge's Instagram, confirm the Surge posts (Matthew, 3 Dec).** Surge fb,ig HOLD LIFTED 3 Dec on his word (24 drafts, 0 approved; nothing posts without his approve). After linking Instagram to The Surge Team Page, run `bash ~/main/traverse/ops/surge-page-token-save.sh`, schedule = Mon, Wed, Fri at 9:00 am MT (Matthew 3 Dec, "like before"), then review the drafts (stale Nov toy-drive ones to clear, fresh ones drafted) and approve each one for next week. → merged into SG-2 13 Dec.
- [x] **SG-11 — Surge posting from next week (Matthew, 3 Dec: "I want to start posting next week on our normal schedule").** State checked 3 Dec: LinkedIn CONNECTED (Surge Inc, since 21 Nov; token renews itself to Nov 2027). Facebook CONNECTED to The Surge Team Page (3 Dec); hold LIFTED 3 Dec on Matthew's word. Instagram NOT connected: no Instagram account is linked to The Surge Team Facebook Page. To do: (1) Matthew (or whoever is admin on both) links Surge's Instagram to The Surge Team Page in Meta (Page settings > Linked accounts > Instagram, or Meta Business Suite), then reruns `bash ~/main/traverse/ops/surge-page-token-save.sh` and Instagram is added; (2) Matthew's word to lift the hold (`runner.php unhold surge fb,ig`); (3) confirm the "normal schedule" days/times and which of the 24 held Surge drafts still fit (toy-drive ones from Nov are stale); Claude drafts the rest from the voice specs + RESTRICTED.md; (4) Matthew approves each post (scheduling = publishing). → merged into SG-2 13 Dec.

- [x] **SG-1 — Site edits from Brandon's and Lance's evaluations.** **DONE (ticked 6 Nov): the office review (29 Sep) went in 5 Oct; Lance's round 2 (3 Nov) and the full audit against it went in 4 Nov (39067f08, 110aabd4), including "Out the mud" becoming "Promoted from within." All on staging; launch still needs Matthew's go.** **Blocked on you sending me
      their notes** — I don't have them. Also note staging is two commits behind local, so
      re-bundle before anyone reviews anything.
      **Update 2026-10-06 (tidy-up):** the "two commits behind" line is stale — staging carries the
      candidate-first rewrite (commit `550a0b2`, bundle `surge-site-2026-10-05.zip`, verified 60/60
      on 2026-10-05), which applied the office's staging review document dated 2026-09-29. **Whether
      that document IS "Brandon's and Lance's evaluations" is not on record** — if it is, this item is
      done apart from Brandon's check of the out-the-mud wording and Matthew's own walkthrough; if
      their notes are something else, it is still blocked on them. Live surgeftw.com is still the
      WordPress placeholder.
- [ ] **SG-2 — Finish the remaining social accounts** and level the branding across all of them. **13 Dec (SG-11 and SG-12 merged here): Surge's accounts and posting are one job.** LinkedIn connected (since 21 Nov); Facebook connected to The Surge Team Page (3 Dec), hold lifted 3 Dec. Left: link Surge's Instagram to The Surge Team Page, run `bash ~/main/traverse/ops/surge-page-token-save.sh`, then review the held drafts (clear the stale toy-drive ones) and approve each post; schedule Mon, Wed, Fri 9:00 am MT. Level the branding across the accounts. **14 Dec (Matthew):** ON HOLD. Instagram waits on whether Surge replaces ADA, who hold the Facebook ownership.
      The cross-platform kit already exists for seven platforms, draft-only.
- [x] **SG-3 — Surge Linktree** — accuracy pass. Pairs with X-2.
- [x] **SG-4 — Google Drive for Surge content.** **DONE 31 Oct (ticked 6 Nov):** Surge's Drive (H:, m.sharpe@surgeftw.com) organised into 01 Brand ... 08 Office and work, Desktop files moved in, restricted folders untouched; record surge/DRIVE-AUDIT-2026-10-31.md. Sixfold's team share is a working model to copy.
- [x] **SG-5 — Pull down the WhatsApp content** from the Surge chats while it's still there.
      **✅ PHOTOS PULLED 2026-10-01.** The urgent half is done — the thing that disappears on
      someone else's schedule is off the clock.
      **✅ Pulled again 2026-10-08 (Matthew).** The next sweep has no date yet.
      **⏰ (was) REMIND HIM 2026-10-08: pull again. Content comes in regularly**, so this is a
      recurring sweep, not a one-off — his words. Pairs with SX-11, which is the same day.
      **✅ The TEXT is pulled too — confirmed 2026-10-01, “all the content”.** So the quotes,
      agreements and promises that lived only in those messages are now off someone else's
      phone. **Nothing on this list is time-expiring any more.**
      **⚑ Next question for it is where it landed and whether it is backed up** — content
      rescued onto one machine is one machine away from being lost again. If it is not in the
      OneDrive mirror it is not safe. Pairs with P-3, the same problem with phone photos.
      **Time-sensitive in a way the rest of this list isn't** — chat history is the one thing
      that disappears on someone else's schedule.
- [ ] **SG-6 — Get team leaders into reviews and content.** The one-page field guide for
      capturing raw material already exists and has never been handed out.
- [x] **SG-7 — Update the website blog every 2 weeks (recurring, Matthew 2026-10-21).** **4 Nov cycle DONE:** Lance's round-2 notes (commit 39067f08, on staging): the three research posts retired to surge/website/retired/blog-2026-11-04/, the blog index and the two remaining posts (leadership-skills, scale-your-team) updated, sitemap trimmed. **Next due 18 Nov.** **Lance's direction (round-2 email, 3 Nov, re-read 8 Nov): keep the three old WordPress posts; new posts should feel like "a morning meeting on the website": leadership, growth, team building and lessons from the work, NOT industry research.** A new or
      refreshed post on surgeftw.com /blog/ every two weeks, starting from 21 Oct 2026; first due
      **4 Nov 2026**, then 18 Nov, 2 Dec, and on. Surge rules apply in full: read
      `surge/brand-voice-company.md` and `surge/brand/notes/RESTRICTED.md` first, research standard
      and fact-check log, draft only — **publishing the post to the live site still needs his go**
      (and the site itself is not launched yet; until then a post goes to staging).
- [x] **SG-8 — Move Surge's Facebook page (and Instagram) out of the 365 business portfolio
- [x] **SG-10 — Surge Google profile into the weekly numbers (Matthew 29 Nov), after its ownership is sorted.** Whoever owns Surge's Business Profile adds **m.sharpe@traverseplatforms.com as a Manager**; no new Google approval needed. Then Claude adds Surge's views, calls, website clicks and new reviews to the weekly report (gbp-week.php, by title). Read only.
      into Surge's own (Matthew 2026-10-27).** He added Surge to Sixfold's 365 portfolio so Surge
      can post through the same Meta connection (Pipeline system user) for now, because he has
      hit Meta's limit on new business portfolios. Workspace rule: Surge and Sixfold stay
      separate. Today anyone with 365 admin can manage Surge's page, and a restriction on the
      365 portfolio would take Surge down too. **When he has time:** free up or get a Surge
      portfolio, move the page and Instagram there, then give Surge its own app, system user
      and token (`~/.ssh/surge-meta.json`) and take Surge off Pipeline. No date.
- [x] **SG-9 — Holiday toy drive posts, 9 Nov to 28 Dec (Matthew 6 Nov).** Brief: 1,500 toys by 23 Dec, with the
      Veterans Association of America. 14 Facebook drafts on Mon/Wed, images built: surge/drafts/toy-drive-2026/
      (posts.md, fact-check-log.md, data.json, `node build-toy-drive.mjs`). His calls: VAA named, **held for VAA's OK in
      writing** (RESTRICTED.md revision 2026-11-06); charities named only once each confirms; new, unwrapped only; extra
      days, November Tue/Thu set untouched. **Waiting on:** VAA's email, the event list (dates and places), which charities
      have agreed, weekly counts from a dated tally. Nothing posted or in the calendar yet. **8 Nov, Matthew: "The VAA gave us confirmation already"** (VAA OK to be named is in hand).
      **6 Nov later: MATTHEW TO REVIEW the posts (his ask).** Posts 1-4 now use his 4 WhatsApp photos (moved to
      surge/brand/photos/Toy drive 2026/; his rule: use these first, more may come), cropped to drop VAA's tablecloth logo,
      the Stop Veteran Suicide signs and the donor tally clipboard. Open: his call on the box poster in every photo (VAA and
      charity logos, "new or slightly used"), and where photo d (General Store 45 street) was taken.
      **6 Nov, poster:** Matthew: permission to use VAA, Surge and the beneficiary list, so VAA and all four are named. Post 1
      is now his photo of the poster; the poster's QR opens the team's "Toy Drive!" Google Doc: Chuck and Don's Castle Rock +
      Greenwood Village, no days. Open: which days; hours (poster 12-6 vs doc 11:30-6); doc must be view-only before its link
      goes public; poster says "slightly used", doc says new only.
      **10 Nov, Matthew's decisions applied and ALL 14 IN THE POST CALENDAR AS UNAPPROVED DRAFTS** (Surge Inc Facebook, editor
      account, keys surge-toy-drive-2026-01..14; `make-manifest.mjs` → manifest.json, loaded from the server because the laptop IP
      hit sgcaptcha). Mon/Wed from Wed 11 Nov, 3 pm MT, last day Wed 23 Dec 9 am, thank-you Mon 28 Dec. Box days never given
      (unknown); 12-6 pm; "new or slightly used"; no doc link anywhere; no counts (goal only; he'll send numbers later, data.json
      holds them); post 4 rewritten with no place/date/anecdote. **Waiting on Matthew:** his Approve on each post. Still open:
      poster photo (post 1) shows the editable doc's QR; where photo d was taken; post 13 says the boxes are out on 23 Dec.

## Cross-cutting

- [ ] **X-15 — J.A.R.V.I.S. always on (plan, then move)** **MOVE DONE (tidied 27 Nov):** cloud live 20 Nov, VM = main workspace 23 Nov, private files moved (RESTRICTED.md and personal/pay present on the VM, checked 27 Nov). **Only two leftovers open:** the 14 GB classifier vs the 8 GB VM before 15 Feb; the overnight check and Drive backup are still laptop jobs. (Matthew, 11 Nov 2026: "we build in the free fix for now and then we plan for a move ... I want it to respond fast ... store data, answer questions based on data ... i also need a way for jarvis to be a live the whole time")
      Now (laptop): open-connection check (persistent SSH, 5 s polls instead of 30 s when SiteGround captchas the laptop) + the quick first pass
      (fast model, read-only notes/TASKS/app data, answers in ~10-20 s; real work goes to the full session). After the voice-notes build.
      The move (to plan): small Azure VM (B2s, ~$30-35/mo + disk) running the watcher on his Claude plan; repo cloned from GitHub
      (github-sync.sh), gitignored data synced only where needed; Google Drive read through rclone; Tailscale so the cloud can reach the laptop
      when it is on (Desktop files, Notepad, Windows jobs) and queue those jobs when it is off; server keys copied to the VM, locked down;
      laptop watcher stays as a fallback, one runs at a time.
      **12 Nov: TRIAL RUN 1 on the Azure VM (practice copy only)** — traverse/ops/JARVIS-CLOUD.md. Service jarvis-cloud running, guard in
      code (practice commands only), whisper.cpp small.en (7-8 s). Waiting on Matthew: (1) SiteGround SSH key `jarvis-cloud` (Import the
      .pub), (2) `bash traverse/ops/jarvis-cloud.sh signin`. B2s after the trial ≈ $40/mo all in. Switch-over (live tickets) needs his go.
      **19 Nov night: SHADOW MODE on yardtest** (Matthew 19 Nov: go; "keep it in the big one while we got it? then switch"; ~10 pm: the
      cloud must do Jen's app changes end to end while the laptop is closed). Both his steps done (SiteGround key, Claude signed in, Max).
      Built: full cloud watcher (shadow/live/practice/off; staff, his desk, Houston restricted, practice), laptop-to-VM repo + memory
      sync (filtered like GitHub, no deploy key needed), the write turn (cloud edits/builds/deploys/commits only while the laptop is away
      and its copy is current; else queues for the laptop), cloud commits back to the laptop by Cloud-Id (git am -3), notes/memory merged
      line by line, two-place deploy guard (cloud-guard.sh in all three deploy scripts), laptop stands back only while the cloud is live
      (help-pending.php ?b=1, deployed), Linux code-only build (bsdtar, php-cli, npm ci). JARVIS-CLOUD.md has the design, what can't run on
      the VM, the B2s clicks and the ~/run data plan; target design (VM as main home, bot registry, per-bot credentials) written, not built.
      **Next:** shadow report after ~24 h (`jarvis-cloud.sh shadow-report`) → Matthew's go → `jarvis-cloud.sh mode live --matthew-said-go`.
      Before the cloud can deploy: commit the laptop's dirty data files. **Matthew by ~22 Nov:** upgrade to pay-as-you-go + create the
      B2s (numbered clicks in JARVIS-CLOUD.md), then jarvis-cloud-move.sh. Decide: copy hailfill/out (~0.85 GB) + prospects/places.db.
      **22 Nov night: the VM as the main workspace, PREPPED, NOT FLIPPED** (Matthew ~6:15 pm: go; door data + customer files OK on the
      VM, Tier 1 laptop-only, data overnight). traverse/ops/VM-MAIN-WORKSPACE.md. ~/main on Jarvis = standby copy (memory, settings,
      hooks, sync timer, VM CLAUDE.md); new watcher live (WRITE=laptop as before; cloud tests 60/60); data upload = Wi-Fi queue job
      vmdata (10 GB, 71 checked chunks). **Next, Matthew:** `bash traverse/ops/vm-main.sh flip --matthew-said-go` (rollback: same with
      rollback), then VS Code Remote-SSH → jarvis-cloud → /home/yard/main. Gaps listed in the doc (door-data pushes + data jobs stay laptop).
      **FLIPPED 23 Nov 7:23 am. 23 Nov: everything moves to the VM** (Matthew: codes/keys, Tier 1, pay + finance too; Azure backup).
      Done on the VM: first full data build (4 min, 0 of 74 differ from live), 36 scripts made portable, refresh jobs on VM timers
      (runs-on-vm.txt), workspace backup to Azure, EOD copy to the Desktop via the laptop sync, weekly crime bug fixed (failing since
      16 Nov). **Next, Matthew, on the laptop:** `bash traverse/ops/vm-move-private.sh --dry`, then without --dry; then
      `VMDATA_AGAIN=1 bash traverse/ops/wifi-queue/jobs/vmdata.sh`. Open: 14 GB classifier vs 8 GB VM before 15 Feb; the overnight check
      and Drive backup still laptop jobs.

- [ ] **X-14 — One big nightly overview of everything Matthew works on** (Matthew, 11 Nov 2026: "we need to have a big daily summary thing that has sixfold, jarvis, surge, peak, donny etc all the stuf i work on in so for a big overview of tonight but thats something we can discuss what needs to go in. So add that to my to-do list.")
      To DISCUSS with him first: what goes in per company (Sixfold leads/jobs/money, J.A.R.V.I.S. tickets and what it changed, Surge site/ADA/posts,
      Peak, Donny, Traverse Prospect Desk/sites/editions, laptop and server health, reminders due tomorrow), when it arrives, and where
      (email, PDF on the Desktop, the hub). Likely replaces or absorbs the end-of-day report and the overnight check summary.

- [ ] **X-1 — Account inventory** (read the section above — inventory, not passwords).
      Underpins X-4 and X-5.
      **2026-10-25: mostly in place.** The inventory is Home Base (every account, owning login, sub, domain, per company).
      Bitwarden (free) set up: Chrome passwords from every profile imported into a folder per company, export files
      deleted, extension in each profile, Chrome saving off. Still open: four plain-text login files on the Desktop go into
      Bitwarden (then deleted); optional free Bitwarden organization to share the 365 logins with Jen. Same night: project on
      GitHub (github-sync.sh, Surge notes stripped, daily in the 6 PM backup), one Windows desktop per company, Desktop sorted.
      **⚑ Aliases belong in it, not just mailboxes.** 2026-10-01: `M.Sharpe@SixfoldColorado.com`
      turned out to be an alias on `Contact@`, which is invisible from outside and changes who
      can read mail sent to it. An inventory that lists mailboxes but not their aliases misses
      exactly the thing that decides access.
- [x] **X-2 — QR audit across everything.** ✅ **Done 2026-09-29** — all 13 assets decoded, 2
      destinations, **no defects found**. Register: [shared/qr-register.md](shared/qr-register.md).
      It turned up three *gaps* rather than errors, now split out below.
- [x] **X-2a — Sixfold has no review QR.** **CLOSED 6 Nov (Matthew): not needed.** The 365 QR pages already carry a Google review button to the write-a-review form: /card/, /truck/, /car/, /yard/, /concert/ (checked live). /sign/ and /q/ don't, by design (prospects, not customers). Blocks X-3 at parity with Surge. **Needs Sixfold's
      Place ID or `g.page` review link from its Google Business Profile** — then the generator
      makes the family and Surge's review collateral can be reskinned.
      **Unblocked 2026-10-04:** Matthew supplied the link, `https://g.page/r/CdxyzSzq9tvEEBM/review`,
      and it is live in `traverse/app/data/rounds/docs/money.json` (`links.googleReview`) behind the
      app's "Ask for a review" text. **The QR family itself is still to generate** — noted in the
      2026-10-06 tidy-up. **6 Nov (Matthew): Sixfold branding is dropped since the merge.** The 365 QR codes
      (cards, print, concert ad) all go to the website, none to the review form. If made, it is ONE
      Sixfold 365 review code from the 365 print builder (combined-365-2026-10), never the old
      sixfold/brand/qr Linktree builder. His call: make it or close it.
- [ ] **X-2b — Surge has no general/social QR**, only a review one. **⚑ Gated on SG-2 — the
      moment the Surge socials are all built, they need one scannable front door.** Linktree is
      the obvious route but not the only one: a page on the Surge site is the version Surge owns
      outright, and does not depend on a free tier staying free. Decide the destination first,
      generate the code second — see the Linktree lesson in
      [shared/qr-register.md](shared/qr-register.md).
- [x] **X-2c — Future Sixfold collateral should point at the website, not Linktree.** **DONE with the 365 merge (ticked 6 Nov):** the 365 business cards point at 365aeration.com/card/, the 29 Oct print pieces and the concert ad at 365aeration.com. Not a
      reprint — the cards are done. See the register for why this matters more than it looks.
- [ ] **X-3 — Reviews push**, both entities. The real Google review link, Place ID and QR
      collateral already exist for Sixfold. Overlaps SG-6.
- [ ] **X-4 — Move everything you manage onto the right email accounts.** Needs X-1 first or
      you'll miss things.
- [ ] **X-5 — Inbox sweep** — Surge, Sixfold, personal.
- [ ] **X-6 — Content plan, schedule, and start posting.** Both entities, separate voices,
      never blended. ⚑ **Standing rule: I draft and stage, nothing gets posted or scheduled
      without your explicit go each time.**
      **2026-10-27: posting works; first two posts are live.**
      - Sixfold 365 job-photo post 1 went to Facebook and Instagram @365aeration.
      - Surge post 6 went to the Surge Inc Facebook page.
      - Both went out via the Meta Pipeline connection.
      **Next (Matthew): schedule out about a month of posts for those socials.**
      - Slots: Tuesday and Thursday at 3 pm Mountain, for Sixfold 365 and for Surge. That's about 8–9 slots each over a month.
      - Sixfold source: job-photo posts 2–9 and the calendar in `sixfold/content/365-social-2026-10/job-photo-posts/`. More can come from the nightly job photos.
      - Surge source: posts 1–5 in layout B, from `surge/drafts/fb-ig-set-2026-10/`. More need writing, under the voice spec and RESTRICTED.md.
      - Build an approval calendar plus a server runner. Each post goes out only after his go, though he can approve a whole week or month at once.
      - Surge's Instagram waits on @surge.ftw being connected (2FA). The portfolio split is SG-8.
- [x] **X-7 — Ad budget and cost-per-lead discipline.** Currently $50/day on one Meta ad with no ✅ CLOSED 13 Dec: not needed now. Sixfold's ad spend stopped about 27 Nov (you, 13 Dec: "we stopped ad spend awhile ago"). Reopen when ads restart.
      review date set. Do this *with* the first week's numbers rather than before them.
- [x] **X-8 — Weekly analytics pull** across everything running. **Do this last** — it's a
      wrapper around things that are still moving, and building it now means rebuilding it.
- [x] **X-10 — Access that saves you clicks, when each comes up** **DONE (ticked 6 Nov): (a) and (b) 10 Oct; (c) 46 standing allow rules in .claude/settings.local.json.** (Matthew 2026-10-09: "add them to the list"):
      **(a) ✅ DONE 2026-10-10** (Sixfold + Surge keys working; the Surge key covers staging and live) — SSH keys for the Surge and Sixfold SiteGround accounts (Site Tools → Devs → SSH Keys
      Manager; save in `C:\Users\Surge Inc\.ssh\`; send the password + Hostname/Username/Port). **(b) ✅ DONE 2026-10-10** (key "claude", stored privately) — a Porkbun API key when
      the .app domains or DNS changes come up (Porkbun → Account → API Access, switched on per domain). **(c)** Fewer
      permission prompts: allow the routine read-only commands that keep asking. Guardrails stay: buying, publishing,
      sending and public changes going live still need your go.
- [x] **X-9 — A new off-computer backup.** **DONE (ticked 6 Nov):** the nightly 6 PM backup lands in the Traverse Google Drive (G:\My Drive\Backups), and GitHub (private repo `workspace`, via github-sync.sh) holds a second copy of the text. OneDrive went with Microsoft 365 (2026-10-09), so the laptop is now the
      only copy of everything (repo, video, photos, personal). Pick a personal Google Drive (15 GB free; not Sixfold's
      Workspace) and/or an external drive, and the nightly 6 PM mirror gets pointed at it.
- [x] **X-11 — Horizon Outreach Partners and Events (Donny): audit done, Zoom call next (Matthew 28 Oct).** 4-page audit PDF built and reviewed in chat, NOT sent: matthew/clients/donny/horizon-outreach-partners/audit-2026-10-28/ (speed corrected after the retest). Their ask is a second "HOPE" site so they can open a second Indeed account; Indeed flags "identical or very similar roles from multiple employer accounts", so the call settles whether HOPE hires for different roles. Questions list given in chat 28 Oct. Next: Matthew sends the PDF and books the Zoom; nothing goes to Donny without his go. **14 Dec (Matthew):** SCRAPPED. Donny ghosted; no work with Horizon / Donny.
- [x] **X-12 — Apollo.io: change the API key (29 Oct).** Free account made 29 Oct for Peak sponsor prospecting; the key was pasted in chat, so make a new one in Apollo and save it to ~/.ssh/apollo.json (never chat). Free plan = company lookups only; people lookups in the Apollo web app or a paid plan (his go). Peak sponsor leads PDF (Lost Island, Hanson Hot Spring Spas) is on his Desktop for Brandon. **14 Dec (Matthew):** not changed. Apollo free key still on file (~/.ssh/apollo.json); company look-ups only. Change it or close the account: his call. **14 Dec (Matthew):** closed, keep the key as it is ("idc that it was posted here").
- [x] **X-16 — Peak's own link domain for every Peak email (Matthew 20 Nov: "we want to try and seperate the two in terms of the wordage").** Run every link in Peak's emails through links.peakpickleball.us (or similar) instead of traverseplatforms.com: tracked clicks (r.php), the open image (o.php), the logo, the booking page (b.php / peak-book), u.php if a link comes back, and desk emails and tour confirmations too. Steps: (1) check whether SiteGround can serve a subdomain of an outside domain with SSL (Site Tools parked domain / alias); if not, pick another way, e.g. a small proxy or a different host. (2) One DNS record at GoDaddy (Matthew has the login since 20 Nov). (3) pmBase/BK_BASE read the Peak link domain; old links keep working. (4) Tests, deploy, a test email to Matthew. Option 1 done 20 Nov (0fb97188): the opt-out is "just reply STOP", with no link.
      **20 Nov: BUILT + DEPLOYED, switch still OFF (zero visible change).** One setting for the sender and the desk: peak-desk-data/peak-links.json (absent = traverseplatforms.com as before). When on, every Peak email link is https://links.peakpickleball.us/... (r.php, o.php, u.php, peak-logo.png, and /book.php for b.php: SiteGround's front server 403s /b.php at a site's top) and every desk booking link and open image is https://links.peakpickleball.us/book/. The root .htaccess (traverse/marketing-site/site-src/htaccess.txt) answers only those on the Peak name; `/` goes to peakpickleball.us, everything else 404 (tested live with a header-gated copy, then the final copy uploaded; site checked). Tour invites made from 21 Nov carry UID @peakpickleball.us (older tours keep theirs so moves/cancels still match). Tests: sender 184/184, desk 492/492, Outbox 110/110. Backups ~/upload-backups/*before-x16-20261120 (lib, cron, b.php, book-lib, tour-mail, .htaccess). Microsoft's redirect and the admin pages don't move.
      **Matthew's part:** (a) GoDaddy, peakpickleball.us, DNS, Add record: **Type A, Name `links`, Value `35.208.70.82`, TTL 1 hour**; change nothing else. (b) Once it resolves: SiteGround, traverseplatforms.com, Site Tools, Domain, **Parked Domains**: add `links.peakpickleball.us`. If Site Tools refuses a subdomain there, ask SiteGround chat to park it on traverseplatforms.com with Let's Encrypt (DNS stays at GoDaddy, A record to 35.208.70.82). (c) Site Tools, Security, **SSL Manager**: Let's Encrypt for links.peakpickleball.us (Get), then Security, **HTTPS Enforce** on for it. Then tell Claude.
      **Then Claude:** `site-tools-client domain-alias list -f id,name`, then `site-tools-client domain-alias update id=<id> settings.static_direct=0` (else SiteGround's nginx serves the Traverse homepage at links.../index.html before .htaccess), then `bash ~/.ssh/sg.sh trav 'cd ~/www/traverseplatforms.com/public_html/outbox-092b0f/peak && php cron.php links'` (DNS, certificate, every handler, no traverseplatforms.com in any answer; changes nothing). **The flip:** same with `php cron.php links-on` (refuses unless every check passes; `links-off` reverts). Then a test email to Matthew. If SiteGround will not park it: a Caddy reverse proxy on the Azure B2s after its move (auto Let's Encrypt; proxy the six paths to traverseplatforms.com), A record to that VM instead; nothing bought.
      **20 Nov ~4 pm MT: SWITCHED ON (Matthew chose option 1).** Matthew did (a)-(c). Alias id=2; static_direct=0 set on it, but SiteGround's nginx follows the MAIN domain's static_direct=1, so plain files still serve on the Peak name: `/index.html` = Traverse homepage, `/peak-desk-28d38d/index.html` = desk sign-in page (only if someone types the path; no email links there). Every other check passed. links-on refuses on those two, so a one-off script re-ran pmLinksCheck, confirmed those two were the ONLY fails, and wrote peak-links.json the same way (logged in peak-links.log). Sender pmLinkBase and desk bkBase both = links.peakpickleball.us; test sponsor + expo emails sent to Matthew: 10 Peak links each, no traverseplatforms. **Still open:** Matthew asks SiteGround chat to turn off static_direct for links.peakpickleball.us only (NOT the main domain: that changes how the live Traverse site serves every file). Then re-run `php cron.php links`: all pass = close X-16.
      **21 Nov: SiteGround cannot do it per alias.** Their AI Assistant (Matthew asked) says static_direct is the site-wide NGINX Direct Delivery setting (Site Tools > Speed > Caching), so turning it off would change traverseplatforms.com too. That matches the alias id=2 setting having no effect. Recommended to Matthew: leave it on and accept the gap (only files already public on traverseplatforms.com show, and only if someone types the path). Close X-16 on his OK. **CLOSED 21 Nov** (Matthew: "for the siteground thing, i agree to leave it if you think its the best option"): NGINX Direct Delivery stays on site-wide; the plain-file gap is accepted.
- [x] **X-17 — Peak desk: Inbox tab + reply alerts. ✅ LIVE 2026-11-20** (Matthew 20 Nov: "I think the inbox tab is better but i dont think we currently have any notification that an email reply has happened other then just looking right"). Cai has no Peak Microsoft account, so she couldn't see partnerships@.
      **Inbox tab** (sellers and admins; Claude Check looks only; not the Expo-only account): every email in Peak Partnerships' Inbox, newest first, as text (never HTML); To answer / Done / Other (Microsoft and system notices, bounces, auto-replies, calendar answers, CourtReserve, STOP). Reply (from partnerships@, the seller's signature, same thread via pmReplySend; logged on the card when it's on one), Attach to a company (a touch like a matched reply, follow-up today), Claim ("Cai is answering this"; others need to confirm to answer), Done. Plain files up to 15 MB download through the desk; others "open in Outlook (Matthew)". Opening one marks it read in Outlook; nothing is moved or deleted. Code: app/api/desk-inbox.php (records in inbox.log, table inbox in desk.sqlite).
      **Pickup every 5 minutes:** `cron.php inbox`, started by the 5-minute cron (sixfold-tools/meta-leads.php, one line added): Peak Partnerships' Inbox only, last 15 min + unseen, one lock (scan.lock) shared with the hourly read, 429 = 10-minute pause. Go-live fill: `cron.php inbox-backfill 14` put 3 existing emails on (2 to answer, 1 read in Outlook so Done).
      **Alerts:** Web Push to the desk app per device (More › My email & booking link › Alerts; iPhone only from the Home Screen app, iOS 16.4+), the desk's own key peak-desk-data/push-vapid.json (made on first Turn on). Owner gets replies on their cards; blast replies and new Inbox mail go to everyone with New Inbox mail on (default on); STOP/bounce/auto: none. Optional email heads-up to the seller's reply address (off by default; never the email's words or sender; max one per 10 min). Quiet hours 9 pm–7 am MT, default on. Pushes and emails go from the 5-minute run.
      Tests: desk 559/559, sender 196/196. Backups ~/upload-backups/*.before-inbox-20261120. **Unverified:** a push to a real iPhone/computer (needs someone to turn it on); the server's encryption and VAPID signing checked, and Google's push service reached.
      **To turn alerts on (each seller, each device):** phone: open the desk in Safari, Share, Add to Home Screen, open it from the Home Screen icon; computer: Chrome or Edge. Then More › My email & booking link › Alerts › Turn on alerts on this device › Allow › Send me a test alert. Optional: set "Replies to my emails go to" and tick the email heads-up.
- [x] **JV-APPS — J.A.R.V.I.S. in the Peak desk, the post calendar, and a working one in Houston. ✅ LIVE 2026-11-21** (Matthew 21 Nov: "I need Jarvis built into the post application, I need it built into the peak application. That way everyone has access to a version of Jarvis they can use to make changes that they need. Also go ahead and build Jarvis into the Houston version"; for Peak: "I need cai brandon and nneka to be able to make changes to the peak application ... not spend time fixing working as the middleman between everyone"). How it works: shared/jv-chat/README.md.
      **Peak desk:** blue chat button on every screen for every sign-in; own chats, admin sees all; alerts through the desk's own push/email. J.A.R.V.I.S. does the desk work as that person (`php desk.php as`, rows marked via J.A.R.V.I.S.), fixes and normal changes (tests, `tools/deploy-desk.sh`, commit). To Matthew: sending email/texts, blasts/Outbox, booking rules, deleting, prices/packages, accounts, drastic changes, other companies (`as` refuses the sending, settings and money actions itself).
      **Post calendar:** same button; restricted session whose only tool is `jv.php posts act` as the writer: a draft's words, date, photo. Never approves (an edit to an approved post goes back to draft for their tap), publishes, removes, or touches holds, roll forward, pins, connections; Surge held. No alerts in that app (it has none): the button's dot.
      **Houston (c-houston-lawn-test):** read-only → working session in that install's data (backup before each write, no code changes); money, prices, accounts, payments connections, sending, deleting → Matthew. Matthew only; nothing to Bryce.
      Matthew's own chats get his treatment everywhere (Opus, his prompt). Others: Sonnet, 40 sessions/day per app. Watchers: laptop help-watch.sh one_app + cloud help-watch-cloud.sh one_app (guard extended), counts via help-pending.php?a=peak|posts. STATUS: matthew → his J.A.R.V.I.S. desk alert (jv-reply.sh).
      Tests: Peak desk 611/611 (52 new, minified page), post calendar 387/387 (40 new) + UI 93/93 (6 new), cloud guard + stand-ins (section 11b). Backups ~/upload-backups/*.before-jv-apps-20261121.
      **Matthew to do:** tell Cai, Brandon, Nneka and Lance the blue button is there and that it can make changes for them; tell Jen it's in the post calendar. **Unverified:** a real phone (voice note, photo, push for a Peak reply); a real signed-in live chat in each app (tested on local copies and the live endpoints signed out).
- [x] **CLAIRE — DONE 29 Nov (Matthew). Claire set up for lawn measuring, Peak look-ups and Traverse outreach (Matthew 21 Nov: "start her on lawn measuring and the peak lead research"; then "she could also message people on my traverse prospect list too").** Folder `Desktop\For Claire\` (no codes); sources `matthew/claire/`. Her two codes ONLY in `~/.ssh/claire-codes.txt` (app | URL | role | code), never printed.
      **Peak desk: role `research`, account "Claire", ✅ LIVE 2026-11-21** (desk BUILD 2026-11-21.2, deploy-desk.sh label claire-20261121). Sees both lists; may add/correct website, phone, general email, notes ("Mark looked up"), free site look-up. Everything else 403, page and `desk.php as` alike (RESEARCH_OK); no chat, Inbox, tours, prices, Hunter. Tests 636 (23 new; run 2: 635/636, the one miss a pre-existing J.A.R.V.I.S. timing flake, "jv.php next" passed in run 1). Live check as Claire 9/9 refused. First 20 look-ups picked (12 sponsors, 8 expo).
      **Prospect desk: role `outreach`, account "Claire", ✅ LIVE 2026-11-21.** New `touch` (call / Nextdoor / Facebook / email sent by hand, with outcome; Matthew's card shows them too) and `warm` (note + J.A.R.V.I.S. alert to his main thread via assistant-private/jvdesk.php, run with /usr/local/bin/php: the web PHP has no PHP_BINARY). May also note, Not interested, no more emails; everything else 403. Tests 164/164 + queue 49/49. Live check 11/11 refused. First lists: Nextdoor 20, Facebook 20, calls 20, email 16 (desk has no Facebook field: 1,126 companies link one). Scripts DRAFT in `matthew/claire/traverse/scripts/`.
      **Lawn measuring: role `measure` on Traverse Yards, account "Claire", ✅ LIVE 2026-11-21** (Matthew picked option 1; commit bac8004a, deploy claire-measure + Houston test + practice, all checks passed). Sign in at https://traverseplatforms.com/ty-25604fff/ : one screen, find the house, Save my measure. Server allow-list MEASURE_OK (me, signout, termsaccept, search, a365house, parcelat, lawnhand), all else 403; the house and search answers carry no owner, value or lawn figure; her own measures only. Offered in Accounts only where features.measure is on (Yards; set in the live company.json, backup ~/upload-backups/company.json.traverse-yards.before-measure-*). Tests review-measure-1121 58/58; live check as Claire 12/12 (nothing saved, terms not agreed for her). Her measures land in traverse-yards-data/rounds/lawnhand-<town>.log; `lawn-trial/hand-logs.mjs` reads Sixfold's and Yards' logs together and flags what yard-v2-retune KEY lacks (21 Nov: 12 of Jen's 13-20 Nov measures are not in KEY yet). How-to rewritten (sign in, find the house, save; enter the ones already on her list).
      **Matthew to do:** hand Claire her codes from `~/.ssh/claire-codes.txt`; set her up a Windows sign-in on the PC; approve or change the 4 scripts; make claire@traverseplatforms.com (steps in the folder; paid seat); give her a callback number and the postal address line if wanted; hand her the Traverse Yards code too (third line of the codes file).
      **Peak booking heads-ups: FIXED and LIVE 2026-11-21** (commit a7abde0a): confirmed live that the web PHP has an empty PHP_BINARY, so every booking-page heads-up was lost; deskPhp() now uses /usr/local/bin/php from the web (booking heads-ups, email alerts, end of day). Desk tests 636/636; one real test heads-up sent to Matthew only.
- [ ] **X-13 — Peak Pickleball: internal systems + website redesign (Matthew's call with Peak, 2 Nov). UNDERWAY (tidied 27 Nov; was "dont start it now"): the systems work is PK-1 to PK-15 below; the website mock is matthew/clients/peak-pickleball/website-mock/ (platform decision Mon 30 Nov).** Peak pays ~$500/mo for CourtReserve plus a retention/email service he thinks is "Hatch retention" (confirm the real name from their invoice). Build them their own systems to replace those, and redesign peakpickleball.us. Matthew's own work, not Surge's. Approach, open questions and order: memory peak-internal-systems-and-site.md. Audit to start from: matthew/clients/peak-pickleball/audit-2026-10-22/ (the one-pager has 4 lines to fix, found 2 Nov).

- [ ] **X-18 — Outbox automations: Matthew's own retention product. ✅ BUILT AND LIVE (shadow only, nothing sends) 2026-11-29** (Matthew 29 Nov: "we arent replacing peaks patch retention yet but i wanna build it out for us, and then have it available when they want to or if we decide to sell it to someone else"; then: he plans to send through it soon for his own businesses). https://traverseplatforms.com/outbox-092b0f/auto/ (Automations button in Outbox). Client workspaces with their own brand kit, rules, suppression list, users and roles; pluggable connectors (demo, CSV, CourtReserve read-only); rules engine + shadow readout; light email template with one-click unsubscribe headers; Change the words with versions; approvals (Live unreachable); sender layer (SES v2, Microsoft 365, Google) built and DISABLED; cold outreach can never use SES. Demo club ON (made-up people); Peak OFF (brand kit + Patch's words as DRAFT placeholders, no member data). **29 Nov, added:** Traverse Platforms and Sixfold 365 (customers see 365 Aeration & Seeding) workspaces, both OFF, Draft automations with DRAFT PLACEHOLDER words, no connector yet, no postal address on file (approval blocked); Sixfold's copies are for comparison only and do not touch the app's own emails. No Surge workspace. Tests 218/218 (commit 9f4f55ec). **29 Nov, app connections LIVE (shadow only):** Sixfold 365 <- the field app's files, Traverse <- sign-ups/billing, Peak <- CourtReserve (read only, Matthew's go); all three ON for the shadow, sending OFF, Live unreachable; VM timer outbox-auto-poll every 10 min; tests 246/246. **Matthew:** tell Jen before Sixfold's first real switch (its emails still come from the app). Commits 92ea2f26, 6fb2ed39; tests 199/199; README section in assistant/outbox/README.md.
      **Open, Matthew decides:** (1) add outbox-auto-data (workspace, automations, suppression; people.json once real) to the nightly off-site backup; (2) Amazon SES: his own AWS account, key to ~/.ssh/aws-ses.json on the server, a sending domain per business (DNS), then flip OA_SENDING_IN_BUILD in a reviewed build; (3) which of his own businesses first (Traverse? Sixfold customer email is Jen's business: the Sixfold app's own sender stays as it is unless he says), and their connector (the Traverse/Sixfold apps are not connectors yet); (4) a mailbox connection for cold outreach (the Peak sender's Microsoft connection is not shared). Peak stays off until he says.

## Peak Pickleball

Matthew's own work for Peak (matthew/clients/peak-pickleball/, matthew/peak-pickleball-sponsorship/). Not Surge. Section added 23 Nov 2026.

- [ ] **PK-11 — MATTHEW'S TO-DO (23 Nov), in order:** (1) ✅ SENT 23 Nov: Tyler's one-list email, Nathan's reply (reply all, with the pay line) and Cammie's reply (all on the "Emails to send" page, claude.ai/artifact/9YFvSFyJ1FomVoRgzAmBc5); the Wes email waits for Tyler's intro. (2) Cammie's Facebook Group: the invite link was invalid; he'll join at Peak tomorrow (24 Nov) and tell her. (3) ✅ DONE 23 Nov: Traverse Page claimed by Traverse Platforms, Traverse Claude full control (API-checked). (4) ✅ DONE 23 Nov: Google Engagement breakdown recorded in the scorecard. (5) ✅ 23 Nov: Chime's balance updated in SimpleFIN (slow, but it moves). (6) Surge: when ADA confirms Content + Insights, do the one-time sign-in so the post calendar can post. (7) Ask Tyler/Wes before adding an Application Password under peakadmin. (9) PAST: Tue 24 Nov: Cammie leaves for the holiday; sit down with her if she has time (automations first, then the website); one-page agenda drafted. (10) ✅ SETTLED: Peak pays $300/wk, $600 every two weeks by QuickBooks bill pay, first due 1 Dec. Was: PAY REOPENED 23 Nov: Scott proposed $150/wk until Feb then $300; Matthew sent it to Brandon/Tyler/Scott. **Tidied 27 Nov: (8), (9) and (10) are closed; still open: (2), (6), (7).** (8) ✅ **Replied 26 Nov** (reply all, Traci cc'd; sent on Matthew's go). Was: **Tue 24 Nov, PROMISED:** Dana Cain (danacainevents.com, expo card) was told floor plan + pricing "by tomorrow" for Sat 27 Mar and Sat 24 Jul 2027 (Sun 25 Jul OK). Get a floor plan, rental pricing and the dates confirmed from Tyler, then reply in her desk thread. **13 Dec:** (7) closed: you have your own WordPress admin login since 9 Dec, so no app password under peakadmin is needed. Still open: (2) Cammie's Facebook Group and (6) the Surge one-time sign-in once ADA gives Content + Insights. **21 Dec (Matthew):** (2) Cammie's Facebook Group DONE. Only (6) is left: the Surge one-time sign-in once ADA gives Content + Insights.
- [x] **PK-1 — Nightly data pull (Patch Retention + CourtReserve), read-only.** **LIVE (closed 27 Nov):** VM timer peak-nightly-pull, every night ~2:30 am MT (CourtReserve, Patch, Facebook, Instagram, Google listing, Golden Ring ad); weekly report timer Sundays. Matthew 23 Nov: "Lets do a full pull as we need. Maybe a daily,
      nightly pull to keep numbers accurate." Building 23 Nov (tools/nightly-pull.sh); then a VM timer.
- [ ] [Claude] **PK-24 — Patch Retention CANCEL + rebuild in Outbox Automations (Tyler via Matthew, 1 Dec 2026: "They want us to recreate it").** Export (tools/patch-export.mjs, private data/patch-export-2026-12-01/: do-not-email + do-not-text lists, every stream, senders) running 1 Dec. Rebuild = full Patch replica LIVE 2 Dec (d77238a5; 35 automations: Patch 16 + ours, 20 shadow / 15 off; status file patch-rebuild-status-2026-12-01.md; NOTHING sends): suppression import, automations by impact (birthday, review ask, plan welcomes, new account, free class, win-back), newsletter composer, shadow status. Before cancelling: Cammie's designs + automation settings + billing/notice from Patch's screens. Before sending: SES on AWS (X-19), peakpickleball.us sending DNS (Tyler/Wes OK), Cammie login + approvals.
- [x] **PK-2 — Patch automations: what's automated, what's missing, the missing ones written out.** DRAFT only: nothing created in Patch ✅ DONE 13 Dec: the audit and the missing ones are written out and built: the Patch replica (35 automations, shadow, d77238a5, 2 Dec) and new versions of all 59 email templates (fa090425, 10 Dec). Cammie's approvals carry on under PK-44.
      and nothing sent until Matthew/Tyler OK (Tyler's 4 Nov consent is view-only). patch-automations-2026-11-23.md.
      **29 Nov: Peak is NOT switching from Patch yet** (Matthew). The replacement is built as his own product (X-18); Peak is one workspace there, switched off, with Patch's words as DRAFT placeholders. CourtReserve connector checked once read-only (counts only): 224 members changed since yesterday, 14 check-ins today (same-day check-ins do show), 56 transactions, 325 event sign-ups in 3 days (2 Learn to Play).
- [ ] [Claude] **PK-3 — Impact measurement (proof of concept).** Baseline = 4 Nov baseline + the 12 months before Tyler's GO (11 Nov). impact-measurement-2026-11-23.md, tools/impact.mjs.
- [ ] **PK-4 — Meta ad plan for new members.** No budget yet (Peak decides); three budget scenarios; check the free-class conversion claim in the data. meta-ad-plan-2026-11-23.md. Must-fix first: privacy policy (GA4 + Pixel on the site). **13 Dec:** budget settled: Tyler OK'd $500 a week (your 9 Dec word), weekly ads for the free classes, built with Cammie. Left: the privacy policy live first (PK-32), real photos with consent, and who checks the weekly spend-vs-sign-ups report.
- [ ] **PK-5 — In-club tenants (rent a built-out space, perks for members), like Brandon's sauna.** Prospect list + approach + DRAFT first email. tenants-and-coffee-2026-11-23.md.
- [ ] **PK-6 — Coffee partner** (free coffee for members, beans/grounds to Peak, in exchange for exposure). List + approach + DRAFT email. Same file. **14 Dec (Matthew):** ON HOLD. Traveling Toms is up in the air, no contract signed.
- [x] **PK-9 — ✅ APPROVED AND CONNECTED 25 Nov; Peak's listing pulled nightly (closed 27 Nov).** Google Business Profile API: first request (case 9-3376000041660) REFUSED 24 Nov (website not an exact match); RE-APPLIED 24 Nov, case 0-9004000042336, website https://www.peakpickleball.us/** (7-10 business days, about 4-8 Dec; submit only one). Then nightly GBP numbers + reviews.
- [x] **PK-10 — Sponsor payments: first payment easy (QuickBooks invoice + pay link), then ACH autopay in month one** (Tyler + Nathan, 23 Nov). Brandon has Sales Manager in Peak's QuickBooks since 26 Nov (Nathan); Matthew keeps his login only for the API connection (PK-15). **Nathan answered 23 Nov:** monthly invoices auto-sent on the 1st, ACH only (card allowed as a backup on small invoices); QB Payments has ACH and card on, autopay can be switched on (nobody has used it); fees ACH 1%, card 2.99%, Peak absorbs them; products already set up: Monthly Court Sponsorship, Corporate Sponsorship, Title Sponsor, Sponsorship Signage, Tournament Sponsorship (amount typed per invoice; no Logo product); PREPAY does NOT go through QuickBooks (fees on large amounts): check or ACH transfer, terms from Tyler/Scott. Next: write the flow and wire it to the desk's Signed step. He also asked whether Matthew's pay is in addition to what Surge receives: Matthew answers (open). ✅ DONE 13 Dec: automatic ACH pulls LIVE since 7 Dec (Nathan approved the Payments connect, your switch on); autopay links out to all three signed sponsors (Lux & Lav, Active Nutrition, Zenith), checked 13 Dec for amounts and terms, now on links.peakpickleball.us. Nathan's pay question: settled (9 Dec). Zenith's link stays open by your call; its $1,000 series starts at the Operational Start Date you report.
- [x] **PK-12 — Website forms keep no record:** 5 Avada forms (Contact, Sign Up, newsletters, shop) store no entries in WordPress, and the Ninja "Volunteer Form" has 8 submissions ever. Website leads aren't countable until Avada "save entries" is on or the Contact Form feeds the desk (Tyler/Wes OK first). → merged into PK-17 13 Dec (the new site replaces the Avada forms; Wes 9 Dec: the new site needs its own Volunteer Form).
- [ ] **PK-13 — Peak phone system dialed in (Tyler via Matthew, 25 Nov):** clear caller options, unanswered front-desk calls roll to the back office, voicemail set up properly, switch provider if needed. Plan: matthew/clients/peak-pickleball/phone-system-plan-2026-11-25.md (find out what they have, call flow on paper for Tyler, fix in place or switch, test + one-page desk sheet). Nothing changed on Peak's phones without Tyler's OK. Needs: a recent phone bill + 30 min with Tyler. **25 Nov: the 10 phone questions EMAILED to Tyler (one email with the PK-14 check-in questions); waiting on his answers.** **13 Dec update (PK-14 merged here: the front-desk scanner fix).** Tyler answered 9 Dec; the night steps are ready: phone-and-scanner-night-steps-2026-12-09.pdf, plus phone-greeting-DRAFT-2026-12-09.md for his OK. Left: pick the 9 pm evening with Tyler, the Nextiva invite, the three kiosk checks (Self Check-In Kiosk in Peak's CourtReserve plan, Windows version on the mini PC, spare scanner), then do it and test 5 scans. **21 Dec (Matthew):** the phone and scanner night has not happened yet (he has been sick).
- [x] **PK-14 — Front-desk QR check-in fix (Matthew, 25 Nov):** USB HID scanners type into whatever window is in front, so scans land in chat or other tabs when CourtReserve isn't focused. Plan: CourtReserve Self Check-In Kiosk (Organization Settings, Kiosks) on a dedicated device with the scanners; fallback AutoHotkey + scanner prefix on the mini PC (Mini S12 Pro). **Questions EMAILED to Tyler 25 Nov (with the phone questions, from Matthew's Peak mailbox, J.A.R.V.I.S. note).** **Waiting on Tyler** (needs-from-tyler.md item 36: other desk computer, staff vs self check-in, Windows, the "bline", a quiet time). **Do it after close or before open** (check-in may be down about an hour). Then: write the kiosk setup steps, set it up, test 5 scans incl. one with another window open, one-page desk sheet. → merged into PK-13 13 Dec (phones and scanners are one night's job now).
- [x] **PK-15 — Intuit developer account + app (Matthew, 27 Nov), so the Peak desk can make QuickBooks invoices with a pay link on the tablet:** (1) developer.intuit.com, sign up with m.sharpe@traverseplatforms.com; (2) Create an app: QuickBooks Online, name "Traverse Sponsor Desk", Accounting scope only; (3) Development > Redirect URIs: add `https://traverseplatforms.com/peak-desk-28d38d/api/qbo-callback.php` exactly; (4) check a US sandbox company exists (else Add sandbox, QBO Plus US); (5) put the Client ID + Secret in `/home/yard/.ssh/intuit-qbo.json` (never in chat) and tell Claude. Then Claude builds against the sandbox. Later: production keys (Intuit questionnaire + public Traverse privacy policy and terms links), then Nathan approves the connection after the 3 Dec Primary Admin handover.
- [x] **PK-16 — Approve the sponsor follow-up emails by Tue 1 Dec (Matthew).** mail/drafts-2026-11-26-sponsor-followup.md. Nothing sent until his go.
- [ ] **PK-17 — Peak website: DECIDED 6 Dec, rebuild Peak's site entirely with the improvements we need (Matthew: "We are going to rebuild peaks site entirely").** Next: Matthew reviews the mock (traverseplatforms.com/peak-site-mock-3384b5/) and the current-vs-new comparison (website-compare-2026-11-26/), then it goes to Tyler and Cammie. RYVL meeting DONE (Nneka met them 30 Nov; Matthew sent notes to Nneka and Cammie, in their hands now, 6 Dec). Briefing: matthew/clients/peak-pickleball/reports/RYVL-Pickleball-briefing-for-Nneka.pdf. **13 Dec update (PK-12 merged here: the new site's forms must save entries or feed the desk, Volunteer Form included).** Mock updated 11 Dec with ideas from springspickleball.com (competitor-springs-pickleball-review-2026-12-11.md); a deep dive of every Colorado pickleball site started 13 Dec (colorado-sites-deep-dive-2026-12-13/). Cammie wants the new site by 1 Jan. Still yours: review the mock, then show Tyler and Cammie.
- [x] **PK-18 — Brandon's tour recording (J.A.R.V.I.S. recorder, consent tap) + pass Brandon Anne's feedback (nonprofit; old price above the Antlers) and the old prices (Matthew).** **14 Dec (Matthew):** not recorded; closed: the desk now carries the tour system and sponsor agreements.
- [x] **PK-19 — Expo follow-ups (28 Nov check: everyone who asked got a reply).** Dana Cain back in touch next week (Traci cc'd); Stephanie (Front Range Makers Market) nudge Tue 1 Dec; Anne closed (No). **2 Dec: Stephanie (Front Range Makers Market) tour BOOKED Fri 8 Jan 2027 11:30 am (reply + calendar invite sent on Matthew's go). Dana Cain: staying with Norris Penrose (space too small); Nneka following up.** **DONE 21 Dec:** the expo follow-up round finished (followup list 56 sent, 9 opened, 4 clicked, 1 bounced, 0 replies so far).
- [x] **PK-22 — Privacy policy + terms for Intuit production: DONE (6 Dec).** Live at traverseplatforms.com/privacy/ (Connecting QuickBooks section since 30 Nov) and /terms/; Intuit granted production keys.
- [x] **PK-20 — Connect the desk to Peak's live QuickBooks.** 6 Dec: PRODUCTION keys from Intuit checked (Intuit accepted the pair) and on the server (qbo-keys.sh, env production); the desk is not connected to any company yet. The Primary Admin handover (Nathan + Tyler, planned 3 Dec) does NOT block this: Nathan gave himself Admin on 26 Nov, enough to approve. Production redirect URI added (Matthew). Matthew's Peak QuickBooks login is NOT admin (Intuit: "You need admin permissions"), so the connect link went to Nathan (Admin) by email 6 Dec, cc Tyler + Brandon (Matthew's go). Link expires ~13 Dec. Next: Nathan connects; then Claude checks the QuickBooks card reads Connected (no TEST) and a test customer/invoice path works. ✅ DONE 7 Dec: Nathan connected the desk to Peak's live QuickBooks (production, Peak Pickleball, payments scope; your 7 Dec "Nathan said the connection was complete"). Invoices 10584 and 10594 went out from it.
- [x] **PK-21 — Golden Ring ad: Monday read, Mon 30 Nov (Claude).** No updates to Tyler until Matthew says.
- [x] **X-19 — ✅ 14 Dec: Amazon GRANTED production access (SES us-east-2, 50,000 a day, 14 a second; read from the account). AWS setup for email sending, Mon 30 Nov 6 pm (Matthew + Claude):** upgrade to Paid, root MFA first, rename "Hello World" to Traverse Platforms, SES domain on traverseplatforms.com, production-access request, SES-send-only key to ~/.ssh/aws-ses.json. **13 Dec update: only Amazon's answer is left.** Done: Paid plan (4 Dec), send-only key in ~/.ssh/aws-ses.json, email.peakpickleball.us verified (DKIM + MAIL FROM, 3 Dec). Amazon denied production access 8 Dec; you sent the reopen on case 179632676000463 on 9 Dec. Waiting on their reply; until then SES stays in the sandbox (200 a day).
- [x] **X-20 — Unfreeze the card for Azure by Wed 9 Dec** (~$66 first PAYG invoice; reminder 7 Dec; support asked 29 Nov about the $91). **13 Dec: still open.** The 9 Dec charge was declined: Azure says $23.30 (invoice G204680606) is past due (12 Dec email) and the subscription can be switched off. Unfreeze a card or add one in the Azure portal (Cost Management, Invoices). Next bill about $75-80 around 9 Jan. Google Workspace was fixed 11 Dec (you). **DONE 17 Dec:** Matthew paid; the subscription is active again (the VM was off 16 Dec 17:39 to 17 Dec 13:22). Next bill ~9 Jan 2027: reminder ~7 Jan.
- [ ] [Claude] **X-21 — Fable code review of everything (29 Nov):** field app + editions, Peak desk + Outbox + Prospect Desk, then J.A.R.V.I.S., websites, ops scripts. Reports in reviews/2026-11-29-fable/.
- [x] **X-22 — Fable code review #2 (Matthew, 3 Dec: "have fable run through all the new code weve built when the stuff thats being built now is finished").** Claude's. Starts when the finders build and the Surge-week drafts are done, before the radio pilot. Covers everything changed since 29 Nov: bugs, speed, bogged-down areas, clutter; fixes tested and deployed with backups, risky ones listed for Matthew. Reports in reviews/<date>-fable-2/.
- [x] **X-23 — Meeting with James (solar lead gen, cold calling; Brandon connected them).** Matthew 10 Dec: "I have a meeting with this solar guy james but add that to my to-do list." Intro text drafted 10 Dec. **Same James as Revlution (revlution.io) co-founder James Nolle (Matthew 10 Dec).** Meeting brief: traverse/business/revlution-audit-2026-12-10.pdf. Pitch is Traverse. ✅ DONE: met James ~10 Dec (11 Dec you: "i didnt really promise him anything"); the PDFs went to james@revlution.io 11 Dec 4:52 pm. Next steps → TR-67 (13 Dec).
      **DONE Fri 4 Dec 2026, 10:40 am:** six areas reviewed, fixes tested and live; commits 4300fa4f..da3f6e9a (not pushed). Summary and what needs Matthew: reviews/2026-12-04-fable-2/SUMMARY.md.
- [x] **LA-5 / sales tax: GROUPED into register LA-1 (29 Nov), first step after the LLC.** Colorado HB 26-1223: software incl. SaaS taxable from 1 Jan 2027 (custom software and negotiated license agreements exempt); Denver and some home-rule cities already tax SaaS. Steps: state license (MyBizColorado), home-rule city licenses, collect at checkout (Stripe Tax or manual), file returns; one accountant consult. Deadline: before the first paid invoice, by 1 Jan 2027 at the latest. Reminder 15 Dec.
- [x] **PK-7 — Peak site metrics.** Needs GA4 (or Search Console) read access from Peak: ask Tyler. → merged into PK-32 13 Dec.
- [x] **PK-8 — Peak desk Inbox: links in emails clickable** (the Snooze email). Deployed 23 Nov (inbox-links-1123).

- [x] **PK-25 — Traveling Toms (Tom's coffee): finish onboarding (Matthew, 1-2 Dec).** PAID invoice 1231 ($1,250) by QuickBooks pay link. Yours: (1) confirm with Brandon the 2 intro months (Dec + Jan?) (Tom's email: received 2 Dec, in the desk notes); (2) send the welcome email (drafted 1 Dec: terms, licenses, food approval, insurance, business details, setup, menu/hours, logo + socials); (3) desk: remove the saved $1,500 x 12 proposal, make $1,250 x 2 months, add his email, Record the payment ($1,250, QuickBooks invoice), send the receipt; (4) QuickBooks: add his email to the customer; (5) BEFORE 1 JAN: recurring invoice ($1,250 on 1 Jan, then $1,500/mo from 1 Feb) with ACH autopay. **5 Dec: agreement sent from the desk 4 Dec (intro price + special terms), not signed yet (PK-39). Check whether invoice 1231 ($1,250) has now cleared in QuickBooks.** → merged into PK-31 13 Dec. (Toms' terms are now 3 months at $1,000: $1,250 paid 1 Dec, $750 on 29 Dec, $1,000 on 26 Jan; the desk's autopay sets this up when he signs, no hand-made QuickBooks recurring invoice.)
- [x] **PK-26 — (3 Dec: handed to Tyler + Brandon; drafts emailed 2 Dec) Tom's Coffee concession agreement.** Draft ready (contracts/toms-coffee-concessionaire-agreement-DRAFT-2026-12-01.docx). Yours: say go and Claude replies to Tyler's 1 Dec email with the update + draft (Brandon cc); Brandon fills in legal name, term, space, cart spot, hours, exclusivity; Tyler reviews and clears the WhistlePig right of first refusal before anyone signs. TABLED for the Tyler talk on contracts + sponsor deals (2 Dec): Brandon wants a coffee right of first refusal added to Casey's contract.
- [x] **PK-27 — Patch cancel: your part (Tyler, 1 Dec).** Rebuild phase 1 is live in shadow (PK-24). 2 Dec: Matthew started the cancellation (by text, slow). Cammie has all her designs saved, so those are covered. Yours, from Patch's own screens BEFORE cancelling: the words of the Unlimited, Senior Play, Senior Unlimited and Platinum welcomes and "You're in!"; Cammie's designs and images (tell Cammie first); the real links; each automation's settings; the billing/contract notice period. Then cancel, and do one last opt-out export that day. Also: was the 1 Dec 2:11 pm Patch sign-in code yours? Decide (or with Tyler/Cammie): birthday spread vs actual day; welcome plan upgrades or new members only; Flex/Student welcomes; a failed-payment email instead of the win-back; service emails need marketing consent (yes for now). Before anything sends: X-19 (AWS), peakpickleball.us sending DNS (Tyler/Wes OK), Cammie's login. **13 Dec update (PK-35 merged here).** Sent: your written cancellation to contracts@patchretention.com (6 Dec). Patch's answer (8 Dec): the 2 Sep 2025 annual agreement governs, 60 days' notice, $410/month, $4,100 left; a cancellation request went to their billing; no end date or buyout answer in writing. Patch's email words and designs are now pulled through the Patch connector (59 templates, 10 Dec), so the screen-copying part is covered. Still open: Tyler and Scott decide buyout vs running out the term; get the end date and final charge in writing; one last opt-out export on the last day; then take include:patchsend.com out of Peak's SPF. **21 Dec (Matthew): handed to Scott.** Matthew forwarded the Patch information to Scott, so the buyout/end date is in Scott's hands. Still ours when it ends: the last opt-out export on the final day, then take include:patchsend.com out of Peak's SPF.
- [x] **PK-28 — Peak pay day (2 Dec: $300 a week on Fridays; after the $600 back pay the next may be Fri 11 Dec)** ($300/wk; J.A.R.V.I.S. guesses Mondays from the one $600 back pay).
- [x] **PK-29 — CourtReserve cancellation reasons report** (why members cancel): you or Tyler run it in CourtReserve's admin site, export to Excel, drop it in data/. Claude breaks it down. (Was needs-from-tyler item 14.) **5 Dec: the 4 Dec export (data/CancellationsReport_2026-12-04_11-02-PM.xlsx) is the BOOKINGS cancellation report, not memberships; broken down in reports/cancellations-breakdown-2026-12-05.md. Still needed from Matthew/Tyler: the MEMBERSHIP cancellation report with reasons.** ✅ DONE 9 Dec: Tyler sent CourtReserve's MEMBERSHIP report with reasons (MembersReport_2026-12-09); breakdown cancellation-reasons-2026-12-09.md/.pdf (b9f9ef4e) and a Cancellations section on the Peak numbers page (f0bff535).
- [x] **PK-38 — CLOSED 4 Dec: Matthew runs all four stations on verbal OKs from station management, nothing in writing ("I spoke with higher ups directly and explained what i was doing and they said they would allow it"). Was: Forward the radio stations' OKs in writing (Matthew, 4 Dec: "The radio stations all gave me the okay").** Each OK as an email (or a screenshot of a text) with who said it; a phone-only OK needs a one-line email. Recording on a station starts only once its written OK is saved in tools/finders/radio-permissions.json (permitted + proof). Pilot being built 4 Dec.
- [x] **PK-39 — Mon 7 Dec, 9 am: the three unsigned sponsor contracts (Matthew 5 Dec: "we will give them til monday then we can send it out to them").** Castle Rock Hormone Health, Natalie Ball and Traveling Toms; none signed by 5 Dec. Claude checks Monday and drafts the follow-ups; they go out only on your OK. → merged into PK-31 13 Dec. (Done part: nudges went to everyone unsigned on your 11 Dec word; Natalie signed 9 Dec.)
- [x] **PK-40 — Give 'Em Heaven website updates with Tyler (Brandon via Matthew, 5 Dec).** Email sent to Tyler 5 Dec from Matthew's Peak mailbox offering Tue 8 Dec 11 am, Thu 10 Dec 10 am or Fri 11 Dec 9:30 am (30 min), and asking him to bring what changed in the program (story, how scholarships work now, where requests go). Next: book the time he picks; the page is in website-plan-2026-11-23.md (Give 'Em Heaven row). **13 Dec:** Tyler sent the Give 'Em Heaven website link 10 Dec (emdash-giveemheaven on quickstartsites, still in progress); the pros-and-cons audit was done 10 Dec. Left: reply to Tyler with it (no reply seen as of 10 Dec). **14 Dec (Matthew):** met Tyler about Give ’Em Heaven; Matthew has notes to add to the site (send them over). **14 Dec, Scott (by email):** the $100,000 Club = 100 people or businesses giving $1,000 once a year to Give 'Em Heaven ("join the $100,000 Club"); going on the website mock. How to join / pay still to confirm. **21 Dec (Matthew): done** (his Give 'Em Heaven notes handled).
- [x] **PK-41 — Ask Tyler for a weekly CourtReserve Cancellations Report (Matthew 5 Dec: "add it to tylers list").** needs-from-tyler.md item 38. Export it Monday morning, covering the last 30+ days, to the shared folder or by email to Matthew; Claude drops it in data/ and the nightly pull updates the home card's "sessions cancelled on players" and the numbers page. Not sent to Tyler yet: it goes with your next batch of asks. → merged into PK-32 13 Dec.
- [x] **PK-42 — Email Claire's Hot leads next (Matthew 7 Dec: "after we are done with emailing who we are automating to. We should definitely email these hot leads over everyone else").** After the sponsor + expo follow-ups finish: a new list in the Peak email sender for the Hot Local advertisers (stage new), in the order of matthew/peak-pickleball-sponsorship/hot-leads-ranked-2026-12-07.json; wording for his OK; his Start. 163 researched 7 Dec (notes + contacts); 4 far-away moved to Not now. ✅ DONE: the Hot leads list had emailed everyone on it by Tue 8 Dec; then on your Start (12 Dec, 1:07 am) the "Hot leads by rank" list, #1 first, from your own mailbox, sending from 12 Dec 9 am.
- [x] **PK-43 — When Nathan (Coach2Consulting) replies, our answer includes the Travelin Toms bounce fix (Matthew 7 Dec: "when nathan response we will include that in our response").** QuickBooks invoice 10461 shows paid 1 Dec but that ACH payment bounced; sales receipt 1000000007 ($1,250) came in 7 Dec. QuickBooks now shows $2,500 received for $1,250 actually received. Ask Nathan to reverse the bounced payment on 10461 and apply the 7 Dec money to it (or void the receipt and re-take it on the invoice). Casey's 28 days still count from 1 Dec. **7 Dec: in the draft reply to Nathan (Matthew's Peak Outlook) with the new Payments connect link; Matthew sends.** ✅ DONE: the reply to Nathan went with the Toms fix (drafted 7 Dec; your 10 Dec inbox check shows Nathan answered). Toms' money: $1,250 paid, next $750 on 29 Dec.
- [x] **PK-44 — Sit down with Cammie on the automation emails (Matthew 7 Dec).** Agenda: matthew/clients/peak-pickleball/cammie-email-review-2026-12-07.pdf (win-back timing, Starter email consent, win-back offer, her wording wins, photos, [FILL] facts). Drafts + review PDF in automation-emails-2026-12-07/. From/reply-to set up at launch, not before. **13 Dec:** Approvals opened to Cammie in the app 11 Dec (old and new side by side, approve/decline/notes). Her brand-guide interview was switched on 11 Dec and is at question 3 of 21 (you're texting her). The sit-down itself: no record it has happened. **14 Dec (Matthew):** the sit-down happened; it is why the brand guide interview was built.
- [x] **PK-45 — DONE 7 Dec (f72205f4, live): opens + clicks tracking for Outbox Automations (track-every-email rule).** tracking.php + o.php + r.php in outbox-092b0f/auto/: per-send random id, links signed with the workspace secret, address only from the send's own row, bad link = plain 404 (no redirect); never sign-in/pay/unsubscribe/mailto/tel; Results has Opens and clicks (by automation, email+version, link). Shadow and previews record nothing; counts start when sending exists. README, Automations, "Opens and clicks".
- [x] **PK-46 — QRCG: save the 17 contact cards before cancelling the plan (Matthew 11 Dec: "Add the QRCG to the to-do list").** All 198 codes are qrco.de dynamic links; 16 vCards + 1 business page have no URL, so their contents live only in QR Code Generator. Steps: sign in › Codes › filter type vCard › open each › Edit › copy every field (name, title, phone, email, website, address, photo) into a sheet; same for the business page (text + images). Faster for vCards: scan each code with the phone › Add to contacts › send the .vcf to Claude. Then Claude rebuilds them as hosted cards and points our own codes at them. QRCG's help says codes keep redirecting 30 days after the paid period (an older article says 3 years; conflicting), so do this BEFORE cancelling. Data: peak-qr-data/qr.sqlite (25 scanned in the last 30 days, 47 in 90). → merged into PK-33 13 Dec.
- [ ] **PK-47 — Assign an owner to each sponsor perk (Matthew 11 Dec: "just give me a list of the perks in a pdf and ill assign roles"; "add the assigning to my to do list").** Fill in the Owner column in matthew/peak-pickleball-sponsorship/contracts/sponsor-perks-owners-2026-12-11.pdf (11 perks: court logo sign, signage cost, memberships, employee memberships, digital signage, newsletter logo, lobby tabling, tournament access = free entry, category exclusivity, expo pass/entry, welcome and listing) and send it to Claude. Claude then builds the desk's perks checklist: made per sponsor when Peak countersigns, owners, due dates, Done with proof. Desk-signed sponsors only; older sponsors are not included (Matthew: "we are not in charge of managing those sponsors").
- [x] **PK-37 — DONE 4 Dec (all three said OK): ask the radio stations for written OK to record their stream for the ad pilot (Matthew, 4 Dec: "I will contact all of them and get back to you on their responses").** No station's terms allow business recording (tools/finders/radio-stations.md, d1d06d9d). Ask in order: KDZA/KQSC (Mountain Radio Group, (719) 359-9336, kdzaradio.com/contact-us), KRDO NewsRadio (krdo.com Contact / Advertise), KILO/KRXP (Bahakel, (719) 633-5456). When a yes comes in writing, Claude runs the drive-time pilot on that station (record, transcribe, delete audio, finds to Claire's Suggested). **4 Dec afternoon: PILOT BUILT AND ON** (Matthew: "go ahead and run all four on the phone oks alone"; verbal OKs, nothing in writing): tools/finders/radio.cjs, peak-radio.timer weekdays 6-10 am + 3-7 pm, gate radio-permissions.json (all four permitted, proof = the phone OKs), base.en on the VM, audio deleted per chunk, transcripts 14 days in ~/peak-radio, finds to Suggested as type radio. File any written OK in proof when it arrives. How to switch off: radio-stations.md, Pilot.
- [x] **PK-36 — Fri 4 Dec at Peak: bring the open-questions PDF for Tyler (Matthew, 3 Dec: "hes taking forever").** matthew/clients/peak-pickleball/tyler-open-questions-2026-12-04.pdf (2 pages, most urgent first): Patch, texting, privacy/terms, Golden Ring, the three agreements, holiday hours; exclusivity, price/rule conflicts, missed dues, ads, Ziggi's line; access (Wes/WordPress, CourtReserve report + old API key, socials, phones, check-in kiosk, sponsor files, GA later); Cammie: QR codes. Send Claude his answers and the list gets updated. ✅ DONE 9 Dec: the open questions went to Tyler as one email (9 Dec 10:20 am, 20 questions) and he answered that day (follow-ups in b9f9ef4e). What is still unanswered sits in PK-32.
- [x] **PK-35 — Patch Retention cancellation: DRAFT in Matthew's Peak Outlook (6 Dec) to contracts@patchretention.com, cc Tyler; MATTHEW SENDS.** Patch's senior contact gave that address; Patch now says annual contract signed in September, $410/month, $4,100 remaining (conflicts with the earlier 2 Jan 2027 renewal). The draft asks for the signed agreement + early-exit options, admits no balance, and stands as written notice. Tyler talked to, unsure. Next: Patch's reply; any settlement is Peak's call. Earlier: — Fri 4 Dec at Peak: talk to Tyler about the Patch Retention cancellation (Matthew, 3 Dec).** Matthew has gone back and forth with Patch for days with nothing done. On the phone Ben (Patch) said Matthew has done all the right steps, but Patch is dragging its feet. Patch says Peak is on an annual contract renewing 2 Jan 2027; Peak gave notice within the 30-day cancellation window (texts from 2 Dec, phone call 3 Dec). Decide with Tyler: (1) send the dated written cancellation, DRAFT READY: matthew/clients/peak-pickleball/patch-cancellation-email-DRAFT-2026-12-03.md (fill Patch's support/billing email, account ID, Tyler's phone; check the contract's notice clause if Peak has a copy); ideally Tyler sends from his Peak email with Matthew cc'd, or Claude sends from Matthew's on his go; (2) who watches Peak's card for a 2 Jan renewal charge and disputes it if it appears; (3) after it ends, take include:patchsend.com out of Peak's SPF (PK-27). Peak's contacts and opt-outs are already exported (3 Dec, final). → merged into PK-27 13 Dec. (Done part: you sent the email 6 Dec; Patch answered 8 Dec.)
- [ ] **PK-34 — Golden Ring ad: LOWERED to $5/day on 6 Dec (Matthew; was $25/day; ad set 120252464355850751, still running, ends 12 Jan 2027).** Read 6 Dec: $275.06 spent since 25 Nov, 993 link clicks (~$0.28), 930 page views, players 4 -> 7, none since 29 Nov; entry fee $55 -> $70 on 30 Nov. The how-did-you-hear question went on the form 1 Dec (YC). Next: watch the form answers (Nneka, tournament admin) and why page views don't register. Old note: — Fri 4 Dec at Peak: ask Tyler about the Golden Ring ad (Matthew, in person).** (1) Did the required "How did you hear about the Golden Ring Championships?" question go on the pickleballtournaments.com registration form (asked by email 25 Nov)? Without it we can't tell what the ad brings in. (2) Share the read: 25 Nov-2 Dec, $196 spent, 6,200 people reached (all Colorado), 640 link clicks (~$0.31), 595 registration-page views, but players only went 4 -> 7. (3) Decide with him: keep as is, test sending people to Peak's own Golden Ring page first, or pause/lower the budget until we know why clicks don't become sign-ups. Matthew said 25 Nov no ad updates to Tyler unless he says: this in-person talk is his call.
- [ ] **PK-33 — Fri 4 Dec at Peak: QR code inventory (Matthew; ask Cammie first).** Peak has 20-30 QR codes going to different places. Get a photo of every code + where it is posted (front desk, courts, pro shop, flyers, table tents, banners, cards) and, from Cammie, any original files and which QR service made them. Then Claude scans each, lists where it goes and flags broken/outdated, QR-service codes (can die if a subscription lapses) and duplicates. Plan after: cut to ~5-8 codes, rebuild as Peak-owned codes on links.peakpickleball.us/q/... (change destination without reprinting, scan counts, editable on the desk), reprint in Peak's look with a label under each. **5 Dec: inventory done from QRCG's API (198 codes, scans back to Feb 2025, in the QR codes app); problems listed in memory peak-qrcg-api; photos of where codes hang now optional. QRCG paid through 12 Aug 2027.** **13 Dec (PK-46 merged here): what's left is yours.** Before QRCG is cancelled (paid through 12 Aug 2027), save the 17 contact cards (16 vCards + 1 business page) from QR Code Generator: copy each card's fields, or scan each and send Claude the .vcf. Then Claude rebuilds them as hosted cards on Peak's own codes. Optional: Cammie's original files and photos of where codes hang.
- [ ] **PK-32 — Fri 4 Dec at Peak: ask Tyler for what texting needs (Matthew, in person).** (1) ST4C's IRS EIN letter (photo/PDF) + the EIN; (2) who signs off for Peak (Tyler or Scott: title, work email, mobile); (3) Peak's card + who at Peak owns the Twilio login (about $61 setup, ~$12/mo + ~1-1.5 cents a text); (4) OK on the privacy policy + terms drafts, attorney review, then published on peakpickleball.us; (5) screenshots of CourtReserve's text sign-up window + Notifications screen from a staff test account; (6) Peak + attorney yes/no: can the 2,913 CourtReserve text yeses be texted from a new number; (7) who gets members' text replies, and the most texts a member gets a month. Also worth asking: what CourtReserve's own text alerts cost. Full list: matthew/clients/peak-pickleball/texting/needs-from-peak.md. **5 Dec: Twilio account made 4 Dec on Matthew's login (key works). No answers from Tyler recorded yet.** **13 Dec: this is now the one list of what Peak still owes you (PK-41 and PK-7 merged here; PK-36 done).** Texting: the EIN letter came 4 Dec; still open are the signer, the CourtReserve screenshots, the consent question, who gets replies and the monthly cap. Also: the weekly CourtReserve Cancellations Report (was PK-41, needs-from-tyler item 38); Google Analytics / Search Console read access (was PK-7; asked of Cammie by email 9 Dec); privacy policy blanks and whether Peak's attorney reads it; OKs on the payment reminders, phone greeting and cancel-log drafts; music (Spotify plan, SESAC invoice); senior age, front-desk number, court rates (thursday-at-peak-2026-12-10.md).
- [ ] **PK-31 — Add the three paying sponsors to the desk as Signed, once the close-a-sponsor flow is settled (Matthew, 3 Dec).** Travelin Toms (Casey McDade), Natalie Ball, Castle Rock Hormone Health: their agreements went to Tyler 3 Dec, outside the app. Wait for Matthew's word that the flow is down, then Claude adds each as a Signed deal (agreement, payments so far). The old Toms proposal ($18,000) and the Toms card were removed 3 Dec so the report doesn't count work done outside the app. **4 Dec 2:45 pm: Castle Rock went through the desk instead** (deal d760467075f on Bria's card, $3,000/mo x 24, $1,500 deposit recorded; Matthew sent it to sign online to Blake from Peak Partnerships, link on links.peakpickleball.us; Tyler countersigns). Toms and Natalie still outside the app. **5 Dec: all three agreements out from the desk (Toms and Natalie 4 Dec too); payments on the desk: Castle Rock $1,500, Natalie $1,000. None signed; Monday check = PK-39.** **13 Dec update (PK-39 and PK-25 merged here): where the sponsors stand.** Signed: Lux & Lav (Natalie, 9 Dec; autopay not set up yet, next $1,000 on 30 Dec), Active Nutrition (11 Dec; $750 of the first payment still open on invoice 10584, autopay not set up), Zenith & Sky Vending (12 Dec, Tyler countersigned 13 Dec; $2,400 invoice 10594 out). Not signed: Traveling Toms (sent 8 Dec, never opened; $1,250 paid) and Castle Rock Hormone Health (sent 8 Dec, opened once; check with Brandon whether its deposit was really paid). Brandon is nudging both. Yours: chase the two signatures through Brandon; report Zenith's Operational Start Date when the machines run.
      **4 Dec night:** all three agreements went from the desk to sign online: Castle Rock (Blake, 2:45 pm), Natalie Ball (5:12 pm), Travelin Toms (Casey, 5:41 pm; intro $1,250 x2 then $1,500, special terms, documents list in the email). Payments every 28 days after the deposit; ACH authorization in. Next: Tyler countersigns each; record Toms' $1,250 when the 4 Dec link is paid; invoice Castle Rock's other $1,500 once Blake signs.
- [x] **PK-30 — DONE 3 Dec (follow-up + booking link sent): follow up with Karen (Mind Quest Puzzles & Games).** Reminder set 9 am; Claude drafts, you OK.

## Traverse

Matthew's own field-sales app ([traverse/](traverse/)), its five editions and the data behind them. Added 2026-10-07.

- [ ] **TR-1 — Send the building permit records requests.** Six towns publish no permit list:
      Castle Rock, Parker, Castle Pines (Roofing and Solar), Arvada, Centennial, Thornton (Solar).
      One letter, filled in per town, asking for re-roof and solar permits since 2016 (addresses,
      dates, types; no names) —
      [permit-records-requests-2026-10.md](traverse/research/permit-records-requests-2026-10.md).
      **Castle Rock takes requests only through its online Open Records Center, not email.** Castle
      Pines' and Centennial's routes weren't confirmed: find them on each town's site. Towns may
      charge after the first hour; the letter asks for a quote first. When a file comes back, drop it
      in `traverse/data-pipeline/door-territory/permits/raw/` and tell Claude the town.
      **Request numbers (keep):** Arvada **2026-580**, security key **8A7D2581** — "All other records" (the
      permit list). Arvada **2026-579**, security key **B9809CE7** — filed under the other request type (Matthew
      thinks plans/blueprints), sent in case it helps. Both 2026-10-08.
      **Where it stands (2026-10-08):** **Parker — sent. Centennial — sent. Castle Pines — emailed. Arvada — sent.
      Thornton — sent.** Only **Castle Rock** is left.
      **2026-10-10:** **Thornton — DONE**, report received and in the app data (2,889 doors; re-roofs labelled only
      from 2025, solar from 2023). **Centennial** — replied with portal instructions: its self-service portal
      (Search Public Records → Permit → Advanced → Permit Type + Issued Date → **Export**) exports a date range,
      so Matthew can pull it himself, in yearly chunks. **Castle Pines** — one record at a time only; dropped for now.
      **Parker** — sent a 2023–2026 zip; it's still in his email, to save it to the computer.
      **Later 2026-10-10: Parker DONE** (monthly reports, matched on parcel: 3,211 of 24,715 doors) and **Centennial DONE**
      (I read its public permit search myself, a year at a time: 8,899 of 17,632 doors, 2018 on). All three LIVE on Roofing
      and Solar the same day. Left: **Castle Rock** (call), **Castle Pines** (one at a time; dropped), **Arvada** (request
      2026-580 pending). **Castle Rock** — its portal
      only takes one address per property-records request; next step is calling the Building Division
      (720-733-3527) to ask for a town-wide re-roof/solar report or the right request type. **Castle Pines** —
      no form found; email the letter to its Building Department (buildingdept@castlepinesco.gov, 303-705-0227),
      asking them to pass it to the City Clerk if needed. **Arvada** — use "All other records" (its online permit
      search is one address at a time). **Thornton** — forms.thorntonco.gov/CityClerk/RequestForPublicRecords or
      clerk@ThorntonCO.gov. **Parker police:** optional, the crime-list letter in
      [crime-records-requests-2026-10.md](traverse/research/crime-records-requests-2026-10.md) would put Parker on
      TraverseSecurity's crime map.
- [x] **TR-2 — Apply to AccuLynx for integration access.** **✅ Matthew emailed api@acculynx.com 2026-10-08;
      waiting on their answer.** AccuLynx's developer docs say businesses
      integrating for their customers must request access first, or the roofer's account can be suspended;
      so TraverseRoofing doesn't connect to AccuLynx until they say yes. Their request form is gone, so it's
      an email to api@acculynx.com — drafted in
      [acculynx-access-request-2026-10.md](traverse/research/acculynx-access-request-2026-10.md).
      **Decide the company line first** (Traverse Platforms LLC isn't filed and the site isn't live; your own
      name works). Roofers also need AccuLynx's paid AppConnections add-on to make a key.
- [x] **TR-3 — Domain + hosting.** ✅ **traverseplatforms.com bought 2026-10-09** (Porkbun, renews $11.08/yr, privacy
      free, auto-renew on) and a **SiteGround GrowBig** account ($4.99/mo first year, then $29.99/mo — look at it before
      the year ends). Nameservers on SiteGround, Let's Encrypt + HTTPS Enforce on, homepage and editions page live (still
      noindex: sample pricing, placeholder contact email). The .app edition domains are not bought.
- [ ] **TR-5 — More export options (someday, not now).** Matthew 2026-10-09: SalesRabbit exports into more platforms than
      Traverse does. Today Traverse has JobNimbus (live send + CSV) and a Jobber CSV; AccuLynx waits on their reply (TR-2).
      Look at which CRMs roofers, solar and pest companies actually use before adding any.
- [~] **TR-6 — Roof material for Roofing's new Front Range towns.** ✅ **2026-10-10: the 2020 state photo, 2023 close-up and outline are LIVE for all five** (every door has both photos; outlines on 106,226 of 113,281). ~~Left: roof material only.~~ ✅ **2026-10-11 ~1:15 AM: roof material + year built LIVE** (Roofing, and Solar for Thornton; 12 files, md5-checked, live-checked as Claude Check). Material per town: Thornton 100% (28,712 county record), Commerce City 100% (13,875 county), Erie 95% (5,259 county, rest from the photo), Denver 90% (15,474 photo, 20,806 photo’s guess shown as "probably"; Denver records no roof cover). **Centennial: none** — Arapahoe publishes no year built or roof data, and the photo-only model reached no confidence threshold, so it calls nothing (a records request would fix it).
      **Year built — what each county publishes (checked 2026-10-10, county pages):**
      | Town | County file | Year built | Roof cover recorded |
      |---|---|---|---|
      | Thornton, Commerce City | Adams assessor "Detailed Data Dump – Appraisal" (zip, twice a year) | YEARBLT | **yes** (ROOFTYPE, ROOFCOVER) |
      | Erie (Boulder side) | Boulder assessor Buildings.csv (daily) | builtYear, EffectiveYear | **yes** (Roof_Cover) |
      | Erie (Weld side) | Weld assessor "All Data (CSV)" (weekly) | not yet checked | not yet checked |
      | Denver | Denver open data "Real Property Residential Characteristics" (212,852 homes, updated 2026-10-08) | CCYRBLT + CCAGE_RM (remodel) | no |
      | Centennial | Arapahoe: no public bulk download found | — | — |
      So Adams and Boulder give RECORDED roof material (like Douglas, no model needed); Denver gives year built and
      remodel year for the model; Centennial needs a records request (or the model without year, weaker). Terms on all
      four: as-is disclaimers, no stated ban on reuse. Original note: Thornton, Centennial,
      Erie, Commerce City and Denver went live on Roofing 2026-10-10 with hail, wind, roof size/pitch and permits (Thornton,
      Centennial), but none of the three extras the older towns carry. The close-up and outline need only the photo window
      index and outline-photos.mjs (add the towns to roofs/material TOWNS lists). **Material needs year built**, which comes
      from each county's assessor (Adams, Arapahoe, Boulder, Weld, Denver: none pulled yet); without it the model is weaker.
      Matthew's call on material; crop downloads ~3.5 min per 1,000 doors (~7 h for all five).
- [~] **TR-12 — In-app texting (Twilio).** ✅ **Built 2026-10-10, commit 9657ec6, NOT uploaded, off everywhere.** Text a
      homeowner from the door (only a number saved as "given at the door"), a lead card or a customer card; the thread stays
      with them. Server rules: never a looked-up number, quiet hours 8 am–9 pm Colorado time, STOP/START replies, the first
      text adds "<name>, <company>. Reply STOP to opt out." Replies come in on `?action=smsin` (Twilio signature checked).
      Mock test 21/21 (18/18 after 9 pm, when the quiet-hours refusal is what's tested). **Matthew's part:** a Twilio
      account, a number, and the **A2P 10DLC brand + campaign registration** (US carriers block unregistered business texts;
      takes days to weeks); then keys in `<install>-private/sms-config.php` (shape: api/sms-config.example.php), the number's
      webhook set to the install's `?action=smsin`, and `features.sms: true` in that install's company.json. Cost per text and
      the 10DLC fees: not checked yet (Twilio's pricing page). TCPA/state rules stay each company's responsibility.
- [~] **TR-15 — Sell outside Colorado: the metro builder.** ✅ Built 2026-10-11 (commit ac88760): `node build-metro.mjs <metro>` from
      `traverse/data-pipeline/door-territory/metros/<metro>.json` (towns + where each county publishes parcels). First market **Dallas–Fort Worth**
      (Collin CAD, homestead = owner-occupied): McKinney 49,874 · Plano 54,120 · Frisco Collin side 26,090 homes, with value, year built,
      house size, wildfire, hail, wind, FEMA risk, census. **Not yet for metros:** laser-scan roof size/pitch and solar (no public USGS
      survey reaches Collin County yet), aerial photo / outline / roof material, lawn and trees, permits, crime. **Not in any edition yet:**
      a DFW install needs "dfw" in its company.json townGroups, a Collin County name in the app, and a hosting decision (Matthew).
      Denton County (rest of Frisco) is one more source in the config. Storm and census steps finished 2026-10-11 (commit 662d274): 24 hail days, 20 wind days since 2020.
      **Market installs built 2026-10-11 (commit 86a72ea, Matthew chose one install per market):** a client file with
      "market": "dfw" makes a Texas install (own towns, Central time, Texas storms, Texas 2022 photos, Collin lot lines, nothing
      Colorado). Shared code LIVE on all six installs 2026-10-11 (23 files, md5-checked; no install has a market, so all stay
      Colorado). **TABLED by Matthew 2026-10-11** ("lets table texas"). When it returns: Texas roofing law (federal rule only now),
      the first Texas client, Denton County for the rest of Frisco.
- [x] **TR-16 — Monthly permit refresh.** ✅ 2026-10-11: `traverse/ops/refresh-permits.sh`, Windows task "Traverse permit refresh"
      (1st of the month, 4:10 am, runs when the laptop next wakes). PPRBD, Douglas County and Centennial re-fetched; stops and uploads nothing if
      a source or town shrinks; uploads only changed permit files to Roofing and Solar with backup + md5. Parker/Thornton stay manual (records
      requests). Log: traverse/ops/logs/permit-refresh.log. First run 2026-10-11: PPRBD +152, Douglas +45, Centennial −370 (−1.7%),
      every town within a few doors; 16 files each to Roofing and Solar, md5-checked.
- [ ] **TR-14 — Walkthrough video: ON HOLD (Matthew 2026-10-13: remake it once the features are final; cut 1 is out of date).** Made 2026-10-11, all in
      traverse/videos/roofing-crew-phone/: `roofing-crew-phone.mp4` (TraverseRoofing, a crew member's day, phone, 2:42,
      captions only), `-voice-joe.mp4` (free male voice) and `-voice-kristin.mp4` (free female voice), plus the
      voice-over script `roofing-crew-phone-voiceover.md` if you'd rather record your own. **Decide:** keep the story as
      it is or change scenes/lines; your own voice, joe, kristin, or a paid voice (ElevenLabs etc., prices not checked);
      speed. **Then** Claude makes the rest — every edition × crew / manager / admin × phone and desktop — each with its
      own storyline and a dry run first. Known nits: "Good morning" shows at the 4:45 PM scene and the storm report says
      8:30 AM (the app reads the real clock); the time picker can't be drawn, so 5:30 PM just appears.
- [x] **TR-17 — Try Desktop layout on a tablet (Matthew). (ticked by Matthew on the Working Register page 30 Oct; synced 22 Nov).** Added 2026-10-11. Once the change list is live: Profile → Layout →
      Desktop on an iPad or other tablet; it should show the computer layout shrunk to fit the screen (the test browser could not
      shrink it the way a real tablet does). Say if it is too small to use or anything is cut off. Tablet puts it back.
- [x] **TR-19 — Overnight 2026-10-11/12 work: ✅ LIVE (checked 2026-10-13: live rounds.php is byte-identical to the current source, which contains 19b0c70).** Built and tested, NOT live: security fixes (19b0c70),
      speed (7cbbaf7), Spanish sweep (6552394), Yards +Thornton/Erie/Commerce City/Centennial (0cad359). Regression 85/85,
      editions 20/20, change tests all pass. Contract outline for the attorney: traverse/business/client-contract-outline-DRAFT.md.
- [x] **TR-20 — More Yards towns, then new towns.** Next nights (lawn + trees, one parcel-heavy job at a time): Colorado Springs x4
      (Sixfold's home market: Matthew's call), Denver, Arvada/Boulder/Windsor, Security-Widefield/Fountain. Then build Aurora
      (Arapahoe + Adams), Littleton, Lakewood, Longmont; Larimer (Fort Collins, Loveland) needs its county data found first.
      Plan and figures: traverse/research/markets/yards-markets-2026-10.md.
- [x] **TR-21 — The prospect list.** 9,102 active Colorado companies by trade (state register, matched by name):
      traverse/research/prospects/prospects.csv (off git). Needs phone/website lookup before any outreach; nothing sent.
      **26 Oct: 8,867 companies, 985 with a phone or email (prospects-contacts-2026-10-26.csv); the Prospect Desk is LIVE at
      /prospects-47bfe6/ (hub tab 4; traverse/prospect-desk/README.md).** Email to many is built but OFF until Matthew adds a postal
      address in the desk's Settings (CAN-SPAM); he presses Queue himself. Re-seed with the cloud step3 CSV when it finishes
      (`tools/push-seed.sh`).
      **29 Oct: launch pushed back, no set time** (Matthew: "no designated time until we finish everything"): the desk's send hold
      is set far in the future and the queue is empty. Lift it only on his go. The roofing template still says "864,000 Colorado
      homes" (now over a million). Opening the site (and dropping noindex, Search Console) also waits on his "open it".
- [ ] [Claude] **TR-22 — Lawn colour (greenness), next growing season.** Tabled by Matthew 2026-10-12 "for the upcoming season". It is
      live only for the 734 large lawns of the SX-31 trial (lawn photo: this summer vs last, browned/greener than neighbours).
      **May 2027:** run `node ndvi-trial.mjs --month=2027-06` (SX-42; May–Sept only, winter refused), widen to every medium and
      large lawn, then `node build-lawn-outlines.mjs --green-only` and upload; consider "browned this summer" as a reason to knock.
      Satellite pixels are ~30 ft (10 m), so small lawns stay unreadable.
- [ ] **TR-23 — Paid hail feeds, when there is income.** Noted 2026-10-12 (Matthew: "add the paid feeds to the notes for a later
      upgrade as we get income in"). Today: NOAA radar MESH daily + hourly, NOAA Storm Events ground reports, NWS same-day spotter
      reports (all free). Later, priced per seat/month by quote: HailTrace, Interactive Hail Maps (HailStrike/ CoreLogic Weather
      Verification are the insurer-grade tier). They sharpen swaths and size near the house; compare one storm against ours first.
- [x] **TR-24 — Review the homepage FAQ (Matthew).** Added 2026-10-13. Eight questions live on traverseplatforms.com (#faq); add or
      remove what he likes. Source: traverse/marketing-site/project/Main.dc.html (the faq list in the 2026-10-13 pass), then rebuild + upload.
- [x] **TR-25 — Review the homepage screenshots (Matthew).** Added 2026-10-13. "The real app" section: Roofing on a computer and a
      phone, names and addresses masked (traverse/videos/tools/shots.mjs, local test copy only). The map still shows that
      neighbourhood's real street names.
- [ ] **TR-31 — Set the founding end date when the first customer signs.** Founding offer (whole-dollar prices about 25% off for 12 months, price locked in for life while they stay; the 7-day pilot was replaced 27 Oct by setup within 2 business days + a 7-day money-back guarantee from go-live, for every plan) runs for companies that sign up within a year of the first paying customer (Matthew 2026-10-26). When the first customer pays: set 'founding_until' => '<that date + 1 year>' in billing.php defaults (or each install's private billing-config.php), rebuild editions, upload; the website note can then name the date. After it passes the offer stops by itself.
- [x] **TR-26 — Founder offer — DECIDED 26 Oct:** 25% off for the first 12 months on any plan, list price locked while they stay, 14-day pilot (new pricing, commit c1df8da). **27 Oct (Matthew): no free pilot; card charged at checkout, setup within 2 business days, 7-day money-back guarantee from the day the app is live (Traverse presses Mark live; Refund and cancel is Traverse-only); copy says "your price is locked in for life as long as you’re with us". Agreement v2 + REDLINE-2026-10-27-money-back.md: **attorney OK'd version 2 (Matthew, 28 Oct).** Commits fa1e3a1, b0ad456.** Was: Added 2026-10-13. Today: a 14-day free pilot + 30% off Pro for 12 months.
      Options raised: shorter trial, deeper discount, or a founder price locked for as long as they stay subscribed.
- [x] **TR-27 — Booking emails need a Gmail app password + privacy@ alias (Matthew).** ✅ App password in place 2026-10-13, test email sent (Google accepted it); ✅ privacy@traverseplatforms.com added as an alias the same day (beside hello@, support@, billing@). Added 2026-10-13. Until the app password is in
      traverse-site-private/site-config.php, demo bookings are saved and shown on the manage page but nobody is emailed.
- [x] **TR-18 — The client contract (Matthew + an attorney).** Added 2026-10-11. What a company signs before it gets an install:
      a licence to use the door data inside the app only; no bulk copying, export or resale; what happens to their data and access
      when they cancel; who owns what (their customers and notes are theirs; the door data is Traverse's); payment and seats; and the
      data-protection side (the Colorado Privacy Act question flagged earlier). The app now backs it up: only Traverse's super admin
      downloads the door list, 500 at a time, and every download is logged. An attorney should draft or review it.
      **29 Oct: Terms of Use v2 and Subscription Agreement v3 published on the (still private) site** (8d44537; one plan per
      company, plan/seat abuse = suspension or ban without refund, refunds by Traverse, three devices, signer IP/device in privacy).
      Version 2 was attorney-approved 28 Oct; **the v3 / Terms v2 clauses are not attorney-reviewed yet.**
- [x] **TR-13 — Billing (Stripe).** **26 Oct: reworked for the new plans (Solo/Crew/Team per company, people included, Roofing/Solar uplift); Stripe TEST prices traverse_v2_*; live mode still waits on live keys (from a file, never chat).** ✅ **Built 2026-10-10, commit afd2580, NOT uploaded, off everywhere.** Admin-only
      Billing tile: Duo / Crew / Pro, monthly or yearly, seats, second edition on Pro ($20), founding companies get a 14-day
      pilot once + the 30%-off coupon on Pro. Pays on Stripe Checkout; Manage billing = Stripe's portal. Webhook
      `?action=billinghook` (signature checked, this install's events only, repeats ignored) keeps plan/seats/status in
      billing.json. Seats used vs paid warns on Billing and Accounts; **nothing ever locks anyone out** (enforcement is
      Matthew's call, later). Mock test 47/47. **Matthew's part:** a Stripe account (Traverse Platforms LLC, its bank
      account), products + monthly/yearly prices for Duo, Crew, Pro, Second edition, the founding coupon (30%, 12 months),
      the customer portal settings; then per install a webhook endpoint + `<install>-private/billing-config.php` (shape:
      api/billing-config.example.php, every step listed in it) and `features.billing: true`. Start in Stripe test mode.
      Not built: a public sign-up page that makes a new install (installs are still built by hand).
      ✅ **Code uploaded OFF to all six installs 2026-10-11** (Sixfold 85/85 suites, editions 20/20; billing and texting answer "not on"
      live). Turning either on = keys in the private folder + the feature in company.json, nothing else to upload.
- [x] **TR-8 — Company email for Traverse.** ✅ **2026-10-11: done.** Workspace mailbox M.Sharpe@TraversePlatforms.com; MX = smtp.google.com
      (priority 1); SPF passes (Google is inside SiteGround's managed include); DKIM 2048-bit key published and Google shows
      "Authenticating email with DKIM"; DMARC p=none. Left for later: the homepage contact. Original note: Recommended: Google Workspace Business Starter (~$7/user/mo yearly,
      $8.40 monthly — check Google's page), its own Workspace account, not Sixfold's. One mailbox (e.g.
      matthew@traverseplatforms.com) + free aliases (hello@, sales@). **DNS is on SiteGround, not Porkbun**: Google's MX,
      SPF, DKIM and DMARC records go in Site Tools → Domain → DNS Zone Editor (Matthew enters them; Claude walks it).
      Free fallback: SiteGround mail (10 GB shared, weaker delivery). Then swap the homepage's placeholder contact.
- [~] **TR-10 — Backups.** ✅ **2026-10-10: nightly copy of everything that exists only on traverseplatforms.com** (all
      private folders, every log, leads, customers, digests, Sixfold's server backups, app-written settings; ~7 MB) to
      `C:\Users\Surge Inc\TraverseBackups\` (outside the repo — sign-in data; never commit or open), Windows task "Traverse
      server backup", 2:45 AM, newest 30 kept, result in backup.log. Script: traverse/ops/pull-server-backup.sh.
      ✅ **Off-machine copy DONE 2026-10-13:** Google Drive (m.sharpe@traverseplatforms.com), task "Backup claude test 2 to Google Drive"
      6 PM daily: locked archive (git bundle, memory, TraverseBackups, door-territory working data, surge/clients), newest 7, plus a weekly
      photo/video mirror. Old OneDrive task disabled; its 130 GB local copy awaits Matthew's OK to delete.
- [x] **TR-9 — Map tiles: not needed (checked 2026-10-10).** The street map is ALREADY self-hosted: the app draws
      /maps/colorado.pmtiles (146 MB, Protomaps, on traverseplatforms.com since 2026-10-09) on the phone. OpenStreetMap's
      tile server is only the fallback if that file fails to load. Colorado only: a new state needs a bigger file (free
      to build). If a paid fallback is ever wanted: Stadia Maps Starter $20/mo (1M tiles, commercial OK), MapTiler Flex
      $30/mo, Mapbox Static Tiles 200k free then $0.50/1,000 (their pricing pages, 2026-10-10). Free outside services
      still in use, no guarantee: Microsoft Planetary Computer (2023 aerials, close-ups), Iowa State (radar). The hail
      map costs nothing to run and stays included in Roofing.
- [~] **TR-11 — Same address in two towns (bug found 2026-10-10).** Door ids come from the street address alone, so "100
      Main St" in Denver and in Fountain were treated as one door: 56 houses had been dropped from one town, and 20 town pairs
      that share no house were linked, so their logs could read into each other. ✅ Fixed in build-rounds-data.mjs (same house
      only within 150 m), houses restored with their side data, false pairs removed (7 real overlaps kept). **Goes live with the
      next upload** ✅ LIVE 2026-10-10 evening (all six copies now carry the 7 real pairs). Their 2023 close-ups still need a forced houses.mjs run.
- [~] **TR-7 — Split big towns' door files per neighbourhood (server memory).** ✅ **Built and tested 2026-10-10**
      (commit 4d5e077): server-side town cache, no whole-town decode on taps; identical answers on 635 neighbourhoods; a
      Denver tap 190 → 112 MB. **✅ LIVE 2026-10-10 evening** (server town-cache built on first tap per town). Remaining big item per tap: the hail file (unpacked
      for the storm job). Original note: Opening one neighbourhood decodes the whole
      town: Denver's door file alone is ~80 MB of server memory per tap (peak 190 MB with hail and wind), Thornton/Parker
      ~150. Fine under the host's 768 MB, but several crews tapping at once add up. 2026-10-10 already done: side files packed
      in the editions, the best-doors scorer keeps plain numbers (Roofing+Denver towns build ~300 → 234 MB, scores identical).
      Next step if it matters: one file per neighbourhood (or a slim per-town index), and pack hail (the storm job must learn it).
- [x] **TR-4 — Move all six apps to the Traverse hosting** ✅ **Done 2026-10-09:** all six live on traverseplatforms.com, crons moved, everything app-related deleted from Sixfold (its website + secrets.php remain), Sixfold SSH key deleted; the app is the only lead intake for now (the website form just emails). Original note: (Sixfold + the five editions, same folder names on
      traverseplatforms.com). **In progress 2026-10-09:** data and apps copying over SSH. Left: check, set each install's
      address, test, then the switch-over with you — final top-up copy, redirects from the old addresses, the five
      scheduled jobs re-created on Traverse and deleted on Sixfold, crew reinstall. **After: delete both SSH keys** in
      SSH Keys Manager. Sixfold's own website stays on Sixfold's account.

- [ ] [Claude] **TR-28 — Roofs: finish the laser-scan fix after the property refine.** 2026-10-19: Microsoft's building outlines miss some
      houses, so their roof was read off a shed (3246 Lakefront Dr, Monument: 1.6 squares; really 26.6). The 295 shed-sized roofs
      are fixed and live in Roofing and Solar (121 re-measured from the scan). **Still to run, after the refine pass finishes**
      (it is parcel-heavy on the same state service): `node sample-roofs.mjs --fix=all` in
      `traverse/data-pipeline/door-territory/roofs/` for the ~20,800 doors with no outline and ~9,300 whose outline the scan said
      was off, then build and patch the live roof files the same way (only changed doors). Also re-run Columbine's lawn shapes
      (1,580 failed in the 2026-10-18 internet drop).
- [x] **TR-29 — The face lift for the five editions — DONE 22 Oct (live).** Navy bar and page for all five, each edition's colour on the header strip and icon tiles, flag-orange actions; the old 365 office palette removed (it painted an edition's office account green); office header uses the install's own name; builder now refuses a page with "365 Aeration" in it. Original spec: Same design as Sixfold's on the Traverse system: navy header for all five, each edition's colour on its icon tile and the header strip, flag-orange action buttons, Familjen Grotesk headings. build-editions.cjs needs its anchors updated with the new base colours. Matthew 21 Oct: "Prioritize sixfold app over the other editions since thats the one currently in use."
- [ ] **TR-32 — Free landing page for yearly customers (Matthew 26 Oct: "put the free site on the list and we can make a landing page template we can market it as assisting with additional leads via website").** One page per company from a template per trade (logo, services, service area, reviews link) with a "Get a quote" form that drops leads straight into their Traverse Pipeline. Hosted on our SiteGround plan; their own domain or a free address under ours. Limits to write into the offer/agreement: one page, a set number of edits a year, what happens to the site on cancel. Build the template after launch; offer once a couple of yearly customers sign. Not in Thursday's emails.
- [x] **TR-33 — Ready for other companies: what we wired by hand for Sixfold, made self-serve (Matthew 26 Oct: "Everything we built in terms of the quote generator, the agreements, square apps we mostly manually integrated. So how do we prepare that for other companies?").** Today Sixfold-only: (1) the quote builder (aeration pricing engine), (2) deposit + signing forms (sign page on 365aeration.com, aeration wording), (3) Square (keys pasted by hand). Plan: (a) a generic quote builder per edition: price rules set in Company settings (per sq ft / per roofing square / per visit / flat items), from the house card's measurements; (b) a generic agreement + deposit form: the company's name, logo, terms and price in, a sign page under the company's own install address, deposit by their Stripe or Square; (c) Square "Connect" (Square OAuth app registered by Traverse, Matthew's Square developer account) instead of pasted keys; (d) a setup checklist screen in each new install (logo, colours, towns, crew, prices, payment connect, agreement terms). Order to decide with Matthew; first paying customers can be set up by hand meanwhile.
  - **27 Oct (overnight, before launch day): (a), (b), (d) LIVE on all five editions; (c) built, waiting on Matthew.** Every install with the jobs board except Sixfold gets: Setup › **Prices and terms** (price lines per lawn 1,000 sq ft / roofing square / roof sq ft / visit / item / flat, add-ons, a minimum, the usual deposit %, agreement terms; plain starter prices and terms per trade until the admin saves their own); a lead's **Build a quote** (fills in from the house card's lawn and laser roof measurements, live total, optional agreed price, note; send by text / email / link; quote page at `<install>/q.html`); **They said yes** opens the same deposit + form flow as Sixfold (no deposit, cash, or a card link; signature or not; signing or paying books the Jobs board; form at `<install>/sign.html`); **Payments** (paste own Square token or Stripe secret key, checked before saving, never shown back; Square wins if both); **Setup checklist** (company, colour, towns, people, prices, terms, payments, phone alerts, plan). Sixfold unchanged (its 365 flow and pages). House cards on the editions now also carry roof size and year built (packed side files were read as empty).
  - **Waiting on Matthew:** **Connect Square** says "not available yet" until Traverse has a Square account + developer app (OAuth redirect `https://traverseplatforms.com/api/square-oauth.php`; app id + secret go in `traverse-shared/square-app.json` on the server). Starter terms are plain wording, not legal text: worth his (or a lawyer's) read before a client relies on them.
  - Tests: kit API 34/34, kit screens 31/31 (headless, phone width, customer pages, dark), edparity 47/47, readonly 15/15; Sixfold nosign / nodep / phoneflow / a365quote / a365 each alone from a clean state, identical on yesterday's code and today's (the same 5 old failures on both). Live: 29 files + 6 APIs re-sent (Claude Check may read `kit`), md5 58/58, stamps match, APIs 401 signed out; live check 36/36 read-only. Backups `~/upload-backups/before-tr33-20261027.tgz`, `before-tr33b-20261027.tgz`.
  - Left: logo upload is not in the checklist (Company has colour, no logo field yet); Stripe deposits are confirmed when the customer's page reloads (no webhook).
  - **29 Oct: LIVE on the five editions (deploy roles-email-import-1029, MD5 59; Sixfold unchanged):** roles (Setter, Technician; per-trade names; server-enforced), seats (one admin free, over-seat email, super never counts, fixed 00ac10d), one phone + tablet + computer per code, terms acceptance at sign-in (versions 2026-10-29), Setup › Email (client SMTP app password, signed copy + receipt templates), pay ways (Venmo, Cash App, PayPal, Zelle, own link), Import (customers + plans, leads, past work; undo), one subscription per company. **Your costs** built, behind features.costs (off) and visible to super. **Open:** Spanish strings for the new screens; a real Gmail and Outlook test; Stripe customer portal "switch subscriptions" off; edition job cards still carry Sixfold wording (Aerate, seed & feed, Aftercare box); costs.json / kit.json not in the backups; whether sales reps may send agreements (Matthew's call); Connect Square still waits on his Square developer app.
- [x] **TR-34 — Colorado coverage, Groups 2 and 3 (sized 26 Oct).** **DONE (ticked 6 Nov):** Groups 2 and 3 are live in the editions. The 31 Oct coverage audit counts 407 towns and 1,237,418 homes, Larimer, Mesa, Pueblo and the Group 3b towns included. What's left is tracked in TR-36 (13 counties with no usable source) and TR-54 (gap fills). Census B25024 (ACS 2024): 1,835,228 single-family + townhome homes in Colorado; we cover ~864,000. Group 1 (gaps in our 8 counties, ~377,000) is queued on the VM after the trade layers. Group 2: Larimer 119k, Pueblo 59k, Mesa 53k (~231,000; new county sources). Group 3: the other 50+ counties (~317,000), county by county as far as each county's public data allows. Keep the Azure VM while machine work remains (trial ends ~23 Nov). **28 Oct: Group 1 finished and live overnight (Sixfold 102 → 143 towns; roof material on 651,780 houses). Group 2 started on Matthew's go (28 Oct): building the Larimer, Pueblo and Mesa county sources first, then the VM run; nothing goes live until he sees the counts.** **28 Oct 18:03Z: Group 2 stage A RUNNING on the VM** (traverse/data-pipeline/door-territory/GROUP2-PLAN-2026-10-28.md): 44 targets, 228,000 Census houses, about 126,000-171,000 owner-lives-here doors expected (Larimer 64-87k, Mesa 29-40k, Pueblo 33-44k). Order: Larimer, Mesa, Pueblo. Pueblo's property address comes from the state's public address points joined by parcel number (group2/build-walklist-pueblo.mjs; tested on Blende: 347 rows against 300 Census houses). Check: `cat ~/run-status.txt` on the VM, ends "door lists ready"; counts in ~/run/group2/out/summary.tsv. Stage B (register, layers, upload) waits for his look. Two Group 1 findings: (1) g1-berthoud was pulled from Weld rows only, so Berthoud's Larimer side (about 4,400 doors) comes in as g2-berthoud, to be merged into g1-berthoud; (2) clip-group1's 20 m duplicate test dropped real neighbours on small lots, so Group 1 towns are probably under-counted. Group 2 dedupes by parcel number. A Group 1 re-clip needs his go. **28 Oct evening: Group 2 stage B QUEUED on the VM (Matthew's go after the counts: "we are almost at a million properties so i wanna hit it").** 43 towns (g2-berthoud left out: its doors are live in g1-berthoud), 160,029 owner-lives-here doors in the stage A lists (Larimer 79,677, Mesa 39,071, Pueblo 41,281). ~/run/group2/stageb.sh (log ~/run-g2b.log) waits for the Group 1 fix measuring (~/run/group1/g1fix.vmdone), then areas, building tiles, yard v2, trees, roof + solar (Larimer, Pueblo), values (Mesa, Pueblo), roof material + close-up photos; ends "group2 B: measuring done" + ~/run/group2/g2b.vmdone. The overnight check then runs finish-g2b-2026-10-28.sh (stage g2b in run-cloud-finishers.sh): register, build, Sixfold in batches of 8, editions with push-edition.sh <d> 'g2-', live index check (group2/verify-live-g2.sh), door-card checks. **Gaps by county:** laser (trees by laser, roof size/pitch, sun) only where a 3DEP survey is in the cloud copy: Larimer in patches (Loveland west, Estes Park, Berthoud and Timnath edges, Red Feather, Livermore; NOT Fort Collins, Wellington, Laporte), Pueblo only around Colorado City, Beulah and Rye; Mesa none. Elsewhere trees come from the canopy map and roof/sun are blank; yard v2 there runs without laser, as Greeley and Windsor did. Year built: none (no county files for the three). Values: Mesa and Pueblo only (Larimer's state rows carry none). Town list labels: the app's COUNTY_NAME has no larimer/mesa/pueblo, so those towns fold under "Other towns" until the app adds them (not done: app source has another session's uncommitted changes).
  - **28 Oct: Group 1 re-clip DONE and LIVE (Matthew: "Go ahead and re-run the group 1 de-dup with the correct method").** group1/reclip-group1.mjs re-clipped all 41 pulled targets from the VM's raw files: same house = same parcel number (address + city when none); against our older doors 5 m, plus the same address within 150 m or the same parcel number as one of our doors (Evergreen's and Golden's older points sit up to ~20 m off, so 5 m alone let 52 of their live doors back in). Berthoud's Larimer side (g2-berthoud, 6,197 rows) merged into g1-berthoud: **do not register g2-berthoud in Group 2 stage B.** Doors: **52,484 → 70,488** (+18,004) in 41 towns; Greeley 14,463 → 20,060, Berthoud 53 → 4,431, Johnstown 3,093 → 4,624, Evans 2,921 → 4,465, Milliken +856, Severance +829, South Jefferson rural +661. Spot checks: added doors are next-door houses on 0.15-acre lots (median 18 m from the nearest old door, own parcel number and address; no parcel number repeats). Live on Sixfold (38 town files, md5 38/38, index 41 Group 1 towns = 70,488 doors) and all five editions (Group 1 files only, md5 match each; index entries replaced in place, 52,484 → 70,488). Read-only live check on all six installs: Greeley 452 areas, Berthoud 115, cards load. Backups: `~/upload-backups/before-g1fix-*-20261028.tgz` (Sixfold), `before-push-<edition>-20261028-*.tgz`, `index-<edition>-before-g1fix-20261028.json`; laptop copy `%LOCALAPPDATA%/ProjectBackup/g1fix/before-reclip-local-20261028.tgz`.
  - **Still missing on the 18,004 added doors:** lawn (yard v2), trees, roof size, close-up photo and most photo outlines (they have census, FEMA, pest, solar utility, year built where the county file exists: no Arapahoe, Jefferson or Larimer). Queued on the VM: `~/run/group1/fix-measure.sh` (log ~/run-g1fix.log) waits for Group 2 stage A to end (one parcel-heavy job at a time), measures the 38 towns, then the overnight check runs finish-g1fix-2026-10-28.sh (copy back, build, upload Group 1 files). **Group 2 stage B should wait for "group1 fix: measuring done".** Also found: the roof material model wrote no calls for any Group 1 town (coverage.json: usable_crops 0, same for Aurora), and owner-history.json is keyed by address id across towns, so every rebuild flags hundreds of false "new owner" doors (518 today, Plano to Longmont); only Group 1 files were uploaded, so the other towns' false flags did not go live today (46 Group 1 doors carry one; none has marks).
  - **29 Oct: Group 3 (Matthew's decisions).** Stage A running on the VM (GROUP3-PLAN-2026-10-29.md). Queued after it (`~/run/group3/queue-after-g3a.sh`): the **Teller sweep** (g3-divide-rural, target 173), then **Group 3b**: 11 skipped counties from the state's address points, 61 targets, 51,256 Census houses; homes told from businesses by Census-block housing units, building outlines, unit numbers and Delta/Montrose's address type. Ends "group3b A: door lists ready", counts in out/summary-3b.tsv. **Stage B rules are written into group3/prep-stageb.mjs:** local PO box = lives here; Eagle/Summit kept with no owner name; 3b doors kept as "Limited data"; same address within 150 m of ours dropped; Cripple Creek, Idaho Springs and Teller's Woodland Park/Florissant/Divide rows merged into those towns. **Stage A + Teller + 3b all finished 18:55Z, nothing missing; full stage B dry run: 223 new towns, 143,368 doors + 777 merged into our towns (21,516 from local PO boxes, 52,727 address-point doors with no owner).** Stage B (`group3/stageb-vm.sh` → `finish-g3b-2026-10-29.sh`) is ready, **not started, not in run-cloud-finishers.sh: Matthew sees the counts first.** The other 13 counties are TR-36. **Hail/wind backfill done and live the same day** (BACKFILL-HAIL-2026-10-29.md): every Roofing town now has storm history; see TR-37 before spring.
  - **29 Oct, later: Group 2 measured layers LIVE** (finisher g2b 04:42, 43 of 43 towns, 159,290 doors on all six; close-up roof photos stage done 06:27). Its closing step (commit group2/registered.json, town-county.json, town-surveys-extra.json) was not committed: town-county.json and town-surveys-extra.json still show as modified. **Group 3 stage B STARTED 13:06 on Matthew's go ("add the group 3")**; finisher stage g3b runs finish-g3b-2026-10-29.sh when the VM says "group3 B: measuring done" (waits while the laptop is on the iPhone hotspot). After it lands: storm history for the g3 towns, the "Limited data: no owner on record" label, COUNTY_NAME for the new counties.
- [ ] **TR-36 — ON MATTHEW'S LIST (re-added 16 Nov, Matthew: "put those six colorado counties on the to-do list"). The six left: Cheyenne, Phillips, Moffat, Chaffee, Fremont, Otero.**
  - **Cheyenne, Phillips, Moffat:** public data exists; they only need the county's permission on record.
  - **Chaffee, Fremont:** their terms forbid this use without purchase or written consent.
  - **Otero:** only La Junta's parcels are public; the rest of the county needs a request.

  On 15 Nov the pull was blocked because the permission had only reached the builder second-hand. To run it: Matthew saves or forwards each county's written OK, then gives a direct go. The script is ready (every1115/tr36-pull-vm.mjs).

  Earlier notes, 29 Oct: Chaffee and Otero parcel data — ask each county (Chaffee's service terms want the county's consent first; Otero forbids redistribution without an agreement), so they cannot simply be pulled. County sources for the 13 Colorado counties no statewide layer can serve (Matthew 29 Oct: "anything that needs additional stuff like Pueblo add to the to do list and we will tackle it later").** About 51,500 Census one-unit houses (36,300 owner-occupied). These counties are not on the state's parcel layer, nor on its address points, except Moffat (parcels with owners but no property address and no address points). Each needs its own public source with property address (and ideally owner + mailing) as Pueblo got an adapter in Group 2. Findings so far, 29 Oct (a first look only; nothing pulled):
  - **Fremont** (15,459 houses): county GIS viewer fremontgis.com/fremontjs (owner name per parcel) + EagleWeb assessor search; no public REST service found yet.
  - **Chaffee** (9,817): a county-published ArcGIS FeatureServer, CHAFFEE_PARCELS_20250603 (services8.arcgis.com). Its description says use outside a county data request is without consent, so **ask the county for the official copy / permission first**.
  - **Otero** (6,790): ArcGIS Experience viewer from the county GIS office (La Junta). The county says no redistribution without an agreement, so ask.
  - **Prowers** (3,896), **Kit Carson** (2,807), **Lincoln** (1,935), **Phillips** (1,854), **Baca** (1,504), **Crowley** (1,209), **Jackson** (923), **Cheyenne** (843), **Kiowa** (608): not looked at yet.
  - **Moffat** (3,857): owners and mailing on the state layer; the property address is in the county's Schneider Beacon site only (no bulk). Options: a records request for a situs list, or join Beacon-free sources (none found).
  - For each: find a public parcel service or bulk assessor file (or make a records request), write an adapter like group2/build-walklist-pueblo.mjs, add to Group 3 targets (the targets and shapes already exist in group3/candidates.json). Until then, the counties could take address-free doors only by parcel centre, which the app cannot walk; not proposed.
  - **31 Oct overnight: all 13 looked at, NOTHING BUILT: no county has a public source with clear terms for reuse** (rule: unclear or forbidding terms = skip). Details and quotes in traverse/data-pipeline/door-territory/OVERNIGHT-2026-10-31.md.
    - **Blocked by written terms:** Fremont (county GIS Authority layer AUT_LAND_RECORDS, 28,810 parcels: "NOT licensed for public or third-party use ... This data may be purchased according to the Authority's Fee Schedule"), Chaffee ("Chaffee County is the only entity where this data can be purchased", item 6d0c4585e9934b3eaa25e85dd2bdfb3e), Otero (county GIS page: no sales or redistribution without an agreement; La Junta's copy says "provided by Otero County Assessor").
    - **Public layer, no licence text (unclear: ask the county before use):** Cheyenne (CheyenneCO_Parcels, 4,649 parcels, property + mailing address; a Cheyenne_Improvements layer has year built and roof cover; Sidwell-synced; also carries phone/email columns), Phillips (PhillipsCountyParcels, 5,503, property + mailing address, land use; account behind the county's Eagle Web viewer), Moffat (MC_Parcels, 10,590, property address on ~6,470 + mailing; published by the county GIS contact's account).
    - **Nothing public in bulk (per-parcel search sites only; a records request would be the route):** Prowers, Kit Carson, Lincoln, Baca (sells spreadsheets), Crowley, Jackson, Kiowa.
    - Next step is Matthew's: email Cheyenne, Phillips and Moffat for permission (cheapest wins, ~20,700 parcels together), and decide on paying Fremont/Chaffee.
- [ ] [Claude] **TR-37 — DEFERRED by Matthew 29 Oct: do it closer to April unless it becomes urgent. Make the server's storm job (rounds.php stormRefresh) hold one town at a time, BEFORE APRIL 2027 (found 29 Oct with the hail backfill).** It holds every door in the index (308 MB measured for 1.1 million doors) plus every touched town's hail file at once, and on a day that passes the keep rule, every town's. With every town now carrying history, all hail files take 978 MB against PHP's 768 MB limit (299 MB before the backfill). Nothing breaks this winter: the next keep-rule drop is 2027-04-22, and kept storm days fall April to September only. But the first big storm day (2023-06-21 would add ~585 MB) or the first drop would fail partway, and every Hail / Storm days request would retry and fail. Fix (app code): collect each day's hits as small per-town lists; then for each town load, merge, keep-filter, write, free; the same in the drop loop; build the door list per town too, not one array of all doors. Test with the live file sizes (BACKFILL-HAIL-2026-10-29.md has the measures). **31 Oct (Matthew approved the overnight build): built, NOT deployed.** One town at a time as above; on Roofing's current data (407 towns since Group 3, 1.24 million doors) the old job already runs out of memory at 768 MB on a big storm day (needs 1,352 MB; 1,820 MB with a drop), the new one peaks at 312 MB (470 MB with 3.5x today's history), same files byte for byte. traverse/app/review-satcache-1030/.
- [ ] **TR-35 — Get county roof-material records from Jefferson and Arapahoe for Roofing (Matthew 29 Oct: "i need to get county records from jesserfson and arapahoe for the roofing").** 39 towns (262,527 doors) have no county roof record, so their roof material stays mostly blank: the photo model alone is only reliable for asphalt, and asphalt is already 86-97% of roofs. Jefferson (Lakewood, Golden, Wheat Ridge, Ken-Caryl, Evergreen, the Group 1 Jefferson towns) and Arapahoe (Aurora, Centennial, Englewood, Littleton, Greenwood Village) cover most of them; Broomfield is the same gap, smaller. Ask each assessor for the bulk residential improvements file with roof material / roof cover and year built per parcel (the same kind Adams, Weld and Boulder publish). Arapahoe publishes nothing in bulk (noted 10 Oct), so expect a records request. When a file arrives: add the county to assessor/build-year.mjs, build the year files, copy them to the VM, `features.py --struct` + `predict.py`, push material files. Background: traverse/data-pipeline/door-territory/roofs/material/ROOF-MATERIAL-DIAGNOSIS-2026-10-29.md.
- [ ] **TR-30 — Sharper, newer photos for lawn quotes: reach out and price them (Matthew 22 Oct: "add reaching out to those companies checking prices etc to the to do list").** Focus: Englewood and about 40 miles out. Nothing is bought, signed or sent without his go; I can draft each note. Who and what to ask:
  - **DRCOG** (Josh Pendleton, jpendleton@drcog.org, 303-480-6784; or the thread Matthew already has open about the 2020 land map): DRAPP 2024 (flown spring 2024) resolution and bands, price through Sanborn, whether a business may use it in its own app, and when it turns free (past years are free once the next flight is out: is there a 2026 flight?).
  - **Sanborn Geospatial** (sells current DRAPP): a quote for DRAPP 2024 over the 40-mile area at 3 inch and 6 inch, licence terms (Sanborn says no recurring fees), delivery format.
  - **Nearmap**: a quote for Denver metro imagery (they fly big metros up to 3x a year, under 3 inch) WITH the AI Lawn Grass layer (square feet of lawn per property) and the API, and written permission to use it inside our app. Their support warns the licence can bar building derived data, so this is the question that decides it. A third-party site says ,000+/yr (not confirmed).
  - **EagleView** and **Vexcel** (commercial side): price per property or per area for current Denver imagery; can it be used in our app. The state’s Vexcel imagery is for governments and their consultants only.
  - **Go iLawn**: price for staff hand-measuring (a third-party site says about $50/month, not confirmed), how old its Denver photos are.
  - **USDA NAIP**: whether Colorado 2025 was flown and when it is published (Planetary Computer has 2023 as the newest over Englewood).
  - First, the free one: the 3-inch DRAPP 2022 trial from Douglas County is in the Wi-Fi queue (job drapp3, 22 Oct); its results say how much better a sharper photo is before anything is bought.

- [x] **Legal (29 Oct): attorney approved all reviews** — Terms of Use v2, Subscription Agreement v3, cancellation and privacy pages (Matthew 29 Oct). No change needed on the site.

- [ ] [Claude] **TR-38 — Same-day hail (queued by Matthew 29 Oct: "We also need same-day hail qued up somewhere").** Today the storm job only sees a storm after the next 12Z MRMS MESH file (about 6 am the next day) and only when an admin opens Hail. Build: run the storm job on a timer and, while warnings are active, add MRMS MESH from NOAA on AWS (registry.opendata.aws/noaa-mrms-pds, free, attribution) as a "hail in the last 24 h" layer by evening. 1-2 days. **Do it together with TR-37** (the storm job memory fix), before the April hail season.
- [x] **TR-39 — Xweather: looked into 30 Oct (ticked by Matthew in the register), hold for now.** Every map tile is one access, so the 15,000 free a month is roughly 50 animated radar views across all clients (then $0.0006 a tile): not for radar. The hail-threat feed (12 accesses a call) would fit if OUR server polled it every 15 min only during Colorado severe warnings and shared the answer (about 7,700 a month in a 20-storm-day month; estimate). Open: whether the free tier may be used in a paid product (old trial page said "not for commercial use"; the pricing page is silent). Recommendation: hold; see first whether a sharper free NOAA radar source (audit-1030) fixes the pixelation. https://www.xweather.com/pricing/weather-api-pay-as-you-go
- [x] **TR-40 — HailTrace: looked into 30 Oct (ticked by Matthew in the register), not worth attaching.** The free plan (Matthew's screenshot) is a contractor account on their site: 1-star maps, knowledge base, "integrations" = their leads into a contractor's CRM. No data feed, one company per account, so showing their maps to all clients' crews would break their terms; real maps start at the paid Maps Only plan (sales call). Later idea: "connect your own HailTrace" per client (like JobNimbus), needs partner access via Contact us. Verisk: sales call only. https://hailtrace.com/plans

- [ ] **TR-41 — More ways for companies to take payment (Matthew 30 Oct: "Add attaching those other payment systems to the todo list").** Today: Square (Connect Square), Stripe (own key), and Venmo / Cash App / PayPal / Zelle / own link as "other ways to pay" (Zelle QR upload being added 30 Oct). To attach: QuickBooks Payments (most likely next: many trades keep books in QuickBooks), PayPal/Venmo Business (real checkout, not just a handle), Clover, Helcim, Authorize.net; and customer financing (Wisetack, Hearth, GreenSky: big for roofing and solar jobs). Check each provider's API terms and partner requirements first.

- [x] **TR-42 — Microsoft publisher verification. GROUPED with TR-43 into register LA-1 (29 Nov): WAITS FOR THE LLC (not filed; $50 when funds allow), then EIN, partner program, badge.** Without it, people on Microsoft 365 work accounts (common: GoDaddy bundles it) can't one-click "Sign in with Microsoft" in Setup > Email. Domain step done 30 Oct (TXT MS=ms36414987 in SiteGround DNS; set Branding > Publisher domain = traverseplatforms.com once Verify passes). Left: join the free Microsoft AI Cloud Partner Program (partner.microsoft.com, m.sharpe@traverseplatforms.com, Traverse Platforms LLC; business check takes days), then enter the Partner ID under the app's Publisher verification.

- [x] **TR-43 — Join the Microsoft AI Cloud Partner Program. GROUPED into register LA-1 (29 Nov): waits for the LLC.** Free. Sign up at partner.microsoft.com with m.sharpe@traverseplatforms.com as Traverse Platforms LLC (have the EIN and formation details ready; Microsoft checks the business, can take a few days). It gives the Partner ID (MPN ID) that TR-42 needs for the verified-publisher badge.

- [ ] [Claude] **TR-44 — Watch the Claude cost of clients' price-list imports (Matthew 30 Oct: "its pennys now but it builds up with the more users ... We may need to look into a cheaper option overtime").** Imports run on Matthew's Anthropic key (traverse-shared/claude.json, claude-sonnet-5-5), about 3-8 cents each, capped $5/month and 10/day per client; counted in traverse/business/launch-budget.html (Monthly overhead, ~30 cents per client). Revisit at ~50 clients: a cheaper model (Haiku 5.5) for simple spreadsheets, caching, or a client-paid add-on. Usage log: each install's import log.

- [ ] ** GROUPED into register LA-1, waits for the LLC (29 Nov). **TR-45 — A Traverse Meta app + App Review, so clients can connect their own Facebook Page for lead ads (built 30 Oct, polling every 5 min).** Until then only Traverse can connect a client's Page (super admin pastes a system-user or Page token). Steps, permissions, screencast script and privacy items: traverse/ops/meta-app-review-facebook-leads.md. Needs: a Business-type app under a Traverse Platforms LLC portfolio (the 365 app stays Sixfold's), Facebook Login for Business with a configuration, redirect https://traverseplatforms.com/api/fb-oauth.php, app id/secret/config id in traverse-shared/meta-app.json (0600), and the privacy policy + data-deletion page PUBLIC (site must be open first). First real check: Matthew connects a Page as app admin, then a test lead from Meta's Lead Ads Testing Tool.
- [ ] **TR-46 — Jobber connector: CODE LIVE 31 Oct (commit 516cdf92); waiting on Matthew to register the Jobber Developer Center app (steps: traverse/ops/jobber-app-setup.md) and send the Client ID/secret for traverse-shared/jobber-app.json.** Until then the screen is unchanged. CRM sync (built 30 Oct) covers Google Sheets, HubSpot, Pipedrive, JobNimbus, ClickUp, Housecall Pro, HighLevel and a universal Zapier/Make link; Jobber needs an app registered by us (a draft app covers 5 companies with no review; more needs Jobber's approval). ServiceTitan, AccuLynx, Salesforce and Zoho need partner/enterprise access and point to Zapier/Make on the screen. https://developer.getjobber.com/docs/custom_integrations
- [x] **TR-47 — Counties list too long (Matthew's tablet test, 30 Oct; 31 Oct: "Fix tr-47").** **DONE (ticked 6 Nov): merged to main and LIVE in the editions (traverse-rounds.php and traverse-pest-rounds.php on the server carry myplaces and county-hide, dated 3 Nov).** 31 Oct: all four parts built. (1) Yours at the top of the town list: neighbourhoods given to the rep, then where they knocked in the last 45 days (new rounds.php myplaces) and the one this device opened last; (2) a search box for a town, neighbourhood, county or 5-digit ZIP (Census 2026 ZIP areas in the page, traverse/data-pipeline/door-territory/zcta/), results after a short pause; (3) counties in six regions, each closed until opened and remembered per device and person, with property counts (a second state would sit above its regions); (4) Setup > Counties in the town list: the admin, a role given set.counties, or super hides counties (county-hide.json). The team's lists drop them; super still sees them, marked. Editions and client installs only; Sixfold unchanged. Phone, tablet, computer. Review: traverse/app/review-tr47-1031/.
- [x] **TR-52 — Satellite picture cache (Matthew 30 Oct: "build it tomorrow", i.e. 31 Oct).** **DONE (ticked 6 Nov): api/satcache.php live on the server since 3 Nov; the cache holds 194 MB of tiles.** The Photo/Hybrid view and the card's lot photo load from Microsoft Planetary Computer's NAIP tiler, which renders every tile on request (~0.5-2 s each, 12-20 per screen). Build a caching tile proxy on our server: first view of an area as slow as now, later views near-instant for everyone (long cache headers; disk cap with oldest-first cleanup; keep the existing mosaic-id handling and fallback). Measure before/after on phone and desktop. One builder, cheap model where possible. **31 Oct: built, NOT deployed.** api/satcache.php (Colorado NAIP only, traverse-shared/satcache, 2.5 GB cap, year-long cache header; the server registers the mosaic itself because Planetary Computer's ids now expire in a day). Harness: a screen 2.5-6 s before, the same on the first view through the cache, 10-30 ms from the second phone on (plus the phone's own download on live). traverse/app/review-satcache-1030/.
- [x] **TR-53 — Overnight cloud queue, 30-31 Oct (set while Matthew slept). Report: traverse/data-pipeline/door-territory/OVERNIGHT-2026-10-31.md.**
  - **0 hailhours: DONE, LIVE on Roofing.** 275 days (238 with hours), 1,934 town-days. The finisher's third try stopped on a date-only plan difference; fixed in finish-hailhours-2026-10-29.sh and run by hand. MD5 MATCH.
  - **1 Larimer roof material: DONE, LIVE on Roofing + Solar.** Larimer assessor improvement table (larimer.gov/assessor/publicdata; disclaimer only, no owner fields) read by assessor/build-year.mjs. 83,244 doors in 13 Larimer towns + Berthoud have a material, 81,672 of them county records. Mesa: year built only (38,423 doors, 15 towns; no roof cover published, no laser roof file). **Pueblo: BLOCKED** (no bulk file or open service with building fields; per-parcel vendor site only).
  - **2 Centennial lawns (yard v2): DONE, LIVE on Sixfold + all five editions.** 8,881 no-lot doors measured again (old grid-origin cells); 8,811 found their lot, 70 still have none; 7,985 cards changed; new median 3,337 sq ft, in line with Littleton and Columbine.
  - **3 TR-36: BLOCKED.** No county has clear reuse terms; see TR-36.
  - **4 Commercial building list: DONE, internal only.** 73,803 parcels in 22 counties (no owner fields) in commercial/out/statewide-2026-10-31/ (gitignored, never uploaded). 22 counties came back empty: their state rows carry no land-use text (Boulder, Logan, Morgan) or only codes (Pueblo, Garfield, Summit, ...).
  - **Cloud machine idle since 07:44 UTC.** Nothing queued that the rules allow. It costs roughly $4-5/day running (estimate); stopping it until the next job is Matthew's call. About $170 of credit is left, and the trial ends around 23 Nov.
- [x] **TR-55 — Overnight check 6-7 Nov (Matthew going to bed: "have fable run through all the new code ... check the app on mobile tablet etc ... make sure the cloud computer is doing its job").** DONE, live:
  - **Code review (Fable):** Prospect Desk sender no longer drops queued emails when Gmail hiccups (kept and retried next hour); LIVE desk.php 995e4da1, test 45/45. Trial/billing, sweep, Reel upload, error logs: all fine, nothing to change.
  - **Phones/tablets/speed (Fable):** "Around our jobs" was failing (500 after ~4 s) on all six installs; now 0.15-0.35 s live. Home asks for stats once and loads the towns list after the home draws; Pipeline no longer loads its lists twice; bigger tap areas on touch screens; homepage pictures 1.6 MB -> 0.44 MB (WebP); favicon 404s and a console error gone. deploy-app.sh speed-1107: all checks passed (backup before-speed-1107-20261106-224251.tgz); practice copy deployed; 5 site pages + 4 pictures MD5 match (backup site-before-speed-1107-*.tgz).
  - [x] **Quick quote "Start a new search" no longer covers "Who it's for"** (Matthew 7 Nov: "ship it how you feel its best"): both screens, Jen's Quick quote and the office Quote builder. LIVE 7 Nov (deploy qqnew-1107).
  - [x] **Free map held once a company books** (Matthew 7 Nov: "if someone books hold the map"): Demo booked or Pilot skips it; Talking still gets it. LIVE 7 Nov (f90e9bed).
  - [x] **4 dead addresses dropped, companies kept** (Matthew 7 Nov): off the queue (1,117 -> 1,113), each marked "Not emailed" with a note on the desk. LIVE 7 Nov.
  - Not fixed (bigger jobs, for later): Office dashboard's towns + territories downloads (~3-5 s), aerial tile wait on door cards, small links on the website nav and /demo/ on tablets.
  - **Cloud computer:** was idle since 5 Nov; address check done; hail hours for 10 am and 11 pm running (stage hail1023, finishes itself onto Roofing). End-of-day reports 2-6 Nov caught up.
- [x] **TR-54 — Cloud machine coverage fill, 31 Oct (Matthew: "Find more work for the cloud machine, we still have a lot of credit"; run it 24/7).** **DONE (ticked 6 Nov): all seven stages (lawnfix to values) finished and were pulled back on 1 Nov (the QUEUED labels below are stale). The jobs added after it (hail hours every 2 min, email and website finders) are in CLOUD-PLAN-2026-11.md; the VM stops ~22 Nov.** Audit: traverse/data-pipeline/door-territory/coverage-audit-2026-10-31.md (+ .json; `coverage-audit.mjs` rebuilds it). Queue on the VM: ~/run/fill1031/ (repo copy overnight/fill1031/; `queue.sh` reads stages.txt after each stage and idles instead of exiting, so stages can be appended). Laptop finishers: run-cloud-finishers.sh stages lawnfix..values -> finish-<stage>-2026-10-31.sh -> fill1031-finish.sh. One parcel job at a time (all stages run one after another on the VM). Started 14:04 UTC.
  - **1 lawnfix: DONE, LIVE on Sixfold + all five editions (31 Oct, finished by hand with overnight/fill1031/finish-by-hand.sh; MD5 MATCH, live read-back).** 8,602 doors measured on the VM in 52 min: lots 894,236 -> 898,753 (+4,517), door cards with a lawn size +1,799. Rifle 1,472 -> 2,068 lots (all), Silverthorne 780 -> 984, Castle Pines 6,815 -> 7,080 (all; old-grid cells), South Denver +1,939, Idaho Springs 84 -> 486, Woodland Park +208, Denver +444. 4,085 doors still have no lot (El Paso and mountain points outside any parcel: real). Rollback: scratchpad fill1031/finish-lawnfix/before/ + the server's before-push / before-lawnfix-20261031(b) backups. Found on the way: a build-editions run whose zip step failed left Roofing's build folder 359 door files short (push-edition then sent nothing for them); the finisher now checks every edition's folder and rebuilds once.
  - **2 roofsolar: QUEUED.** Roof size/pitch + sun for never-measured doors in laser towns: Denver 71,705 roofs, Centennial 12,657, Castle Rock 12,413, Arvada 6,886, Highlands Ranch 6,854, Parker 4,829, Thornton 4,552 (~126k roofs, ~52k sun); Springs NE's 8,467 "no parcel" roof errors from a broken lot download measured again. Roofing + Solar.
  - **3 dougmat: QUEUED.** Douglas assessor roof material for Highlands Ranch (25,135 records), Parker (23,513), Castle Pines (6,689) and the rest of Castle Rock (file covers 7,076 of 19,531). Roofing + Solar.
  - **4 newlidar: QUEUED.** Roofs, sun and laser trees for 113 towns (~133k homes) on 3DEP surveys found by the probe (lidar-surveys-extra.json): Longmont, Lafayette, Louisville, Superior, Mead, Niwot (DRCOG 2020), Greeley, Windsor + Weld Group 1 (Eastern 2018), Durango, Cortez, Pagosa (SW NRCS 2018), Sterling, Fort Morgan, Brush, Elizabeth, Leadville, Telluride, Meeker... Needs the fill1031 commit merged into main before its finisher runs.
  - **5 trees2: QUEUED.** Trees for 14,861 never-measured doors in 46 towns (Longmont 3,882, Boulder 2,265, Erie 1,891, Brighton 1,239...).
  - **6 outlinefix: QUEUED.** 43,025 doors in 41 towns read "no house outline" (Pueblo 10,986, Pueblo West 10,321, Wellington 3,221, Sterling Ranch 2,049, Johnstown, Breckenridge, Berthoud, Silverthorne, Timnath, ...): the VM's Overture tiles were cut on 26 Oct to that day's towns and later groups found them "on disk". Whole Microsoft tiles (ODbL) into tree-zones/buildings-ms; roofs/sun/trees again for those doors.
  - **7 values: QUEUED.** County appraised value (state layer apprValTot) for Group 1 (70,488 homes, never asked) and Group 3 (its stage B value step asked nothing); counties with no value on the state layer are skipped.
  - **BLOCKED / not queued:** lot lines + lawns for the 46 Group 3b towns (52,279 homes in Montrose, Delta, Las Animas, Alamosa, Conejos, Costilla, Mineral, Bent: no parcels on the state layer; a county source with clear terms is needed). Roof material for Arapahoe/Jefferson/Denver-area towns without county roof records (photo model alone reaches 90% in no class; TR-35 records requests). No laser survey found for Fort Collins, Pueblo, Pueblo West, Grand Junction/Mesa, Steamboat, Montrose, Delta. Year built, new movers and permits for Group 3: no bulk source wired.
- [ ] **TR-51 — Hand-measuring tool on the satellite view (Matthew 30 Oct: "we dont have to do it now").** On a property's satellite/photo view: tap points to measure a distance (ft) or draw an area (sq ft), e.g. a lawn the laser scan missed, a driveway, a roof face; clear and redo; optionally save the figure to the property card as "measured by hand". Works on phone (tap) and computer (click). Every edition and Sixfold.
- [x] **TR-50 — $0 launch checkout test (Matthew 30 Oct, can't spend money).** DONE 30 Oct: code used once, $0 charged, a live Team yearly subscription made his test install; its schedule now ends after the first year (no second phase), so it can never bill. After the site opens: /start/ › pick a trade › at Stripe "Add promotion code" › LAUNCHTESTKWU4 (single use, 100% off the FIRST bill only, expires 7 Nov) › $0 › welcome page › the app is made › welcome email. Then IMMEDIATELY cancel the subscription (Billing › Refund and cancel, or Stripe dashboard) so the second bill never comes, and remove the test install. Record: traverse/ops/stripe-launch-test-code-2026-10-30.json. Checkout now shows the promotion-code box on founding-price checkouts too (c6a14531).
- [x] **TR-49 — The push (Matthew 30 Oct): lawn AND roofing, prospect emails half and half, small companies and start-ups first.** **DONE (ticked 6 Nov): built and run; the Prospect Desk queue finished 5 Nov 10:18 pm, 1,823 sent, 4.1% bounce.** "Companies that need a product like this to grow but can't afford something like SalesRabbit"; roofers for the money, lawn for the comfort of the flow already run; small audience first so problems stay small. Build: lawn & landscape prospects from the TR-21 register (young companies, no franchises), a lawn version of the "with map" email, both held in the Prospect Desk until his go; he sees one lawn and one roofing test first. Pitch: crew of one to ten, Solo $59 founding 25% off, deal with Matthew, founding price for feedback, 7-day money back.
- [x] **TR-48 — DONE 31 Oct, live (516cdf92): Sample property is an optional Setup-checklist step for client admins (super keeps the tile); Payments received is its own Office › Sales screen with Still owed; Paid / Part paid / Unpaid badge on jobs. Was:** move the Sample property off the home screen into an optional Setup-checklist step (every client admin sees it today; Sixfold doesn't); and move Payments received to its own Office screen with a "paid" badge on each job.

- [ ] **TR-56 — Review the v2 demo video, then it goes on the site (Matthew, 8 Nov).** Website cut 1:38 and YouTube cut 2:32 in DesktopTraverse ("Traverse demo video - website v2 / YouTube v2"); the opening re-recorded 8 Nov so the map is loaded on camera. After his OK: homepage under the hero + /demo/ + /start/, and a 15-30 s ad cut. He posts YouTube himself. **21 Dec:** not reviewed yet.
- [ ] **TR-57 — Nextdoor outreach: about 220 roofing + lawn pages not yet messaged (Matthew 8 Nov: digital first, email + Nextdoor, then Facebook).** Desk: 382 Nextdoor pages, 109 ticked messaged. He messages by hand. Next channel: Facebook (380 roofing + 592 lawn pages already on file from their websites; add a "Messaged on Facebook" tick when he is ready).
- [ ] [Claude] **TR-58 — Every Colorado house on the list (Matthew 8 Nov).** Census ACS 2020-24: 1,788,606 houses + townhomes; we have 1,237,418 (69%), gap ~563,000 (El Paso 96k, Jefferson 46k, Denver 45k, Larimer 39k, Arapahoe 35k, Boulder 33k ... and 14 counties with none). Gap plan + builds on the cloud computer before its credit ends ~23 Nov: door-territory/GAP-PLAN-2026-11-08.md. Nothing goes live before his OK on the first numbers.

- [ ] **TR-60 — Montgomery County, Texas: ask MCAD for written OK to use its parcel data (Matthew 16 Nov: "Put montgomery county on the to-do list").** It covers The Woodlands, Conroe and north Spring, a big part of north Houston. MCAD's terms: "Redistribution or commercial use of this data is prohibited without prior authorization" (https://www.arcgis.com/home/item.html?id=1d4dfd0e7d9646269a4e9054dc426742). It was skipped in the Houston build (metros/hou.json). Once the written OK is on file, add it as a source and rerun build-metro.mjs hou. I can draft the request when he wants it; nothing is sent without his go.

- [x] **TR-59 — Check Google Search Console, Sun 15 Nov (set up 8 Nov). DONE 29 Nov: every indexing email checked; Traverse icon files + robots Disallow /api/, Surge 301s + icon files live; Matthew ran Validate fix on both.** search.google.com/search-console, signed in as m.sharpe@traverseplatforms.com, property traverseplatforms.com. Look at **Indexing > Pages** (are /, /demo/, /editions/ and the legal pages indexed? any "not indexed" reasons: screenshot to Claude) and **Performance** (searches and clicks). Sitemap https://traverseplatforms.com/sitemap.xml submitted; indexing requested for /, /demo/, /editions/ on 8 Nov. Pages hidden by a stray noindex tag ~1-8 Nov (fixed 8 Nov) may show "Excluded by noindex" for a few days.

- [ ] **TR-61 — Houston test install, ready for Bryce (Matthew 18 Nov: "Lets add jarvis, priority contacts, square or stripe deposits, stats page with ad spend, facebook ads leads flowing straight in the pipeline. Monthly newsletter we can wait on but leave the option there").** BUILT 18 Nov (commits 3f235617, 523c9663), on hl-f98938 only, behind its client file's switches (jarvis, priority, ladder, acoff, nloff) and starting price list (prcStart: Bryce's ladder $299 min / $399 at 2,500 sq ft / power 0.5 / ...99; Overseeding and Fertilizer add-ons "set your own"; crew pay $40 / $65 at $399 / $100 at $499). Aftercare and newsletter shown as "Available, not turned on". Open: (1) Bryce's current prices into Setup › Prices; (2) Bryce connects Square (paste token) or Stripe (restricted key) in Setup › Payments; (3) his Facebook Page: Traverse pastes a token until TR-45 (Meta App Review); (4) end-of-day email recipients when Matthew says; (5) no account for Bryce yet. **13 Dec (TR-65 and TR-62 merged here): one line for Bryce.** To send it: your OK to make Bryce's account (name, email, role); his prices or the starter ladder; he connects Square/Stripe himself; whether the 2022 aerial photos are fine or to price sharper H-GAC tiles (about $500 a tile, was TR-62); Claude drafts the welcome, it goes only on your go. No record it was sent on 7 Dec. **14 Dec (Matthew):** not sent yet; going to Bryce Tue 15 Dec. **21 Dec (Matthew):** not sent to Bryce yet.
- [x] **TR-65 — Mon 7 Dec: send the Houston version to Bryce (Matthew, 3 Dec: "send the houston version to bryce on monday").** Uses the test install hl-f98938 (TR-61). Before it goes: (1) Bryce's account made on Matthew's go (his name, email, role); (2) check TR-61's open items: Bryce's prices in Setup › Prices (or leave the starter ladder and tell him), payments (Square/Stripe) he connects himself, Facebook Page later; (3) Matthew decides whether the 2022 aerial photos are fine as they are (TR-62); (4) a short welcome message/how-to for Bryce, drafted by Claude, sent only on Matthew's go; billing stays off unless Matthew says. → merged into TR-61 13 Dec. Nothing shows it went to Bryce on 7 Dec.
- [x] **TR-62 — Consider later: sharper Houston aerial photos from H-GAC (Matthew 19 Nov: "add that price for that to my to-do list so that I can consider it another time").** Today Houston uses USDA NAIP 2022, about 2 ft per pixel (blocky up close; side-by-side on the Desktop, "Houston aerial - before vs now.png"). H-GAC 2024 imagery is 6 in per pixel (about 4x sharper), PAID: about $500 per tile (MrSID format, credit line required; their site blocks automated reads), and the Houston towns would need many tiles. No free sharper source qualifies (checked 18 Nov: Texas 6-in imagery is for public bodies only, StratMap 2013 now needs a token, NAIP 2024 is also 0.6 m). Next step when he wants it: count the tiles our Houston towns need and price the total before any purchase. Ties to Bryce: no account until Matthew decides (TR-61). → merged into TR-61 13 Dec.
- [ ] [Claude] **TR-66 — Revlution phone lookup, now 5,000 homes for Monday 14 Dec (Matthew 11 Dec: "get something to him on monday that has people with solar panels on homes and then i want to try and pull around 5k phone number for his team"; nothing promised to James). File to upload: traverse/business/solarexit-poc/out/tracerfy-scored-5000.csv (gitignored; scored by "likely wants out", see the README; replaces tracerfy-top-5000.csv; ~$100 at $0.02 a match, misses free). Once the results file is in, Claude builds the delivery sheet for James's call center.** Earlier plan, kept for reference: 500 solar homes on Tracerfy (Matthew 11 Dec: "start with the 500 ... whatever the cheapest is. We really just wanna test proof of concept").** Yours: sign up at tracerfy.com, add a card (not a frozen one), upload traverse/business/solarexit-poc/out/tracerfy-trial-500.csv (download it from VS Code), confirm the columns; about $10 ($0.02 a match, misses free). If it insists on 1,000, upload the first 1,000 rows of solar-homes-top-10000.csv (~$20). Send Claude the results file: Claude counts the phones found and, on your go, runs the 10,000 (~$200). Calling and Do Not Call rules are Revlution's. Ranking and counts: traverse/business/solarexit-poc/README-tracerfy-list.md.
- [x] **TR-68 — Tracerfy phone lookup, by Sun 13 Dec (Matthew 11 Dec: "Add tracerfy to my to do list").** Sign up at tracerfy.com, add a card that isn't frozen, upload traverse/business/solarexit-poc/out/tracerfy-scored-5000.csv (about $100 at most), send Claude the results file. Claude loads the numbers into the Solar Exit call list. → merged into TR-67 13 Dec (it is step 1 there). No results file yet.
- [ ] **TR-67 — James / Revlution: your steps for Monday 14 Dec (Matthew 11 Dec: "Add what i need to do for james to my to do list").** **13 Dec update (TR-68 and X-23 merged here).** Done: steps 3 and 4 (you emailed James 11 Dec with the PDFs). Still yours: (1) Tracerfy: sign up, upload tracerfy-scored-5000.csv, send Claude the results (no file yet, so James's Monday list has no phone numbers); (2) how many logins James needs, names and emails; (5) later, how Revlution uses the app. Any new invite must go to james@revlution.io (the 10 Dec invite bounced: misspelt). **14 Dec (Matthew):** Tracerfy not done yet; Matthew doing it today (14 Dec). **21 Dec (Matthew):** not done yet (no Tracerfy results; logins not given).
  1. Sign up at tracerfy.com, add a card that isn't frozen, upload traverse/business/solarexit-poc/out/tracerfy-scored-5000.csv (about $100 at most), and send Claude the results file. By Sunday night.
  2. Ask James how many people need a login, with each one's name and email. Claude makes the logins in the Solar Exit app.
  3. Text James the update (draft in the 11 Dec chat; from your phone).
  4. Give James the National Solar Resolutions key points: traverse/business/nsr-key-points-2026-12-11.pdf (one page, public facts only). The full deep dive (nsr-deep-dive-2026-12-11.pdf) has a "for Matthew only" box from the rep manual.
  5. Later: decide how Revlution uses the app and their branding (property side only for now; payments and the rest left alone).
  Claude's side: call list in the Solar Exit edition (builder running 11 Dec), phone import once the Tracerfy file is in, logins once you have the names.
  - **18 Nov evening: property lines LIVE** on every Houston house card and aerial view (all 1,566,100 doors, from the county files we hold; 43 MB on the server). The door dots were moved onto their own lots too (a quarter sat a few metres off, on the neighbour's side). **Sharper photos: not possible for free.** Texas's 6-inch service is for government bodies only, H-GAC's 2024 photos are sold per tile, and nothing else public is newer or sharper than the 2022 USDA photo. Buying H-GAC tiles or a paid imagery account is his call.

- [ ] **LA-1 — Traverse: everything that waits for the LLC (grouped 29 Nov).** File Traverse Platforms LLC ($50), then the EIN; then sales tax (Colorado taxes SaaS from 1 Jan 2027), Microsoft verified publisher, Meta App Review, texting registration, business insurance. Full detail in the Working Register.
- [ ] **LB-5 — Google verification (gmail.send).** Record 1-3 minutes connecting Gmail in TraverseRoofing (Setup > Email), upload it Unlisted to YouTube, submit the verification. Say "LB-5" and Claude walks you through it. **21 Dec:** not done yet.
- [x] **TR-63 — Open the Traverse services page when ready.** Private at /services-8ff344/. Read it over, then say "open it" (waits for the January relaunch). ✅ DONE 6 Dec: public at /services/ on your "make it public" (0a845eec; the old address redirects). Since 10 Dec the public site is paused until the January relaunch (traverse/marketing-site/RELAUNCH-2027-01.md).
- [ ] **TR-64 — Website pitch email for the Prospect Desk (after TR-63).** Pushed 30 Nov: Claude drafts it once the services page is open; nothing queued without your go. **13 Dec:** the services page went public 6 Dec, but the site is paused until the January relaunch, so the pitch waits for that (RELAUNCH-2027-01.md).

## Personal

- [x] **P-1 — Tacoma contract.** **✅ The six terms from the 2026-09-29 conversation are now **14 Dec (Matthew):** contract finished. New: Brandon asks if Matthew wants to buy the truck back (Sixfold not going the way he wanted). See P-23.
      in the document** — see [redline-2026-10-01.md](personal/redline-2026-10-01.md).
      Term 12 months, deposit $7,000, §12 split into Holder default and **Owner default**, a new
      **§6.6 ninety-day mechanical** clause with an as-is carve-out, and escrow and registration
      drafted as **tick-boxes rather than decisions made for you**. The insurance half of term 6
      turned out to **already exist** — additional insured, loss payee, certificate and
      cancellation notice are all in the Insurance Agreement already.
      **⚑ Nothing sent, nothing signed. You're the seller and the buyer is your boss.**
      **⚑ THE MONEY GOT WORSE, NOT BETTER.** The term doubled to 12 months, the deposit fell
      $1,000 and is **still refundable in full**, and you picked up a repair obligation. With the
      12-month ROFR after it that is **24 months you cannot sell**, and if he walks you keep
      **$0** against a $24,000 cash offer that was real on 24 Sep. The 80/20 read means this is
      about what the 20% costs — and right now it costs you everything and him nothing.
      **✅ 2026-10-01, three of his calls are in. (1) The non-refundable deposit is DROPPED** —
      his call, his reasoning: the read is that they buy it out, so a clause that only bites in
      the walk-away case is not worth asking for. Removed everywhere. **Do not re-propose it.**
      **(2) Escrow is settled** — §3 now states outright that Owner remains the owner and the
      named owner on the title for the whole Term, and that **any arrangement requiring him to
      endorse the title before completion is outside the Agreement.** The only remaining choice
      is who physically holds the unsigned certificate. **(3) He is filling in the price
      himself.**
      **⚑ “DUAL REGISTRATION” CANNOT BE DONE — AND DOES NOT NEED TO BE.** Checked against the
      statute. **C.R.S. 42-3-113(2):** registration cards are issued **to the owner**, so adding
      Brandon to the registration means adding him to the **title**, making him a co-owner — the
      lienholder exposure already rejected, by another door. **C.R.S. 42-3-113(6):** the card
      must be *“in the possession of the driver or carried in the vehicle”* — **the statute asks
      where the card is, not whose name is on it.** So §5.1 keeps the truck in Matthew’s name and
      a new **§5.6 + Exhibit E** do the job the proposal was reaching for: registration card,
      proof of insurance, and a signed one-page **Authority to Operate** in the glovebox, with a
      notary line. It answers the roadside worry better than a second name would.
      **✅ AUDITED 2026-10-01 — six defects found and fixed**, four of them introduced by the
      redraft and **two that pre-dated it**. The two that mattered most:
      **⚑ §13 did not survive outcome (b)** — the clause keeping this deal out of the employment
      relationship died exactly when the deal failed and they still worked together. It now
      survives however the Agreement ends, and says so itself.
      **⚑ A note claiming §12(a) and §12(b) mirror each other would have handed Brandon a 10-day
      cure right on concealing the truck, not returning it, and using it in a crime** — the
      three things you need to act on at once. Replaced with the real asymmetry and why.
      Also: an ambiguous §12(b)(3), Exhibit A having no mechanical section to baseline §6.6
      against, an ambiguous 90-day window, and §5.6 not covering every way the Term can end.
      Re-runnable: `node personal/audit-agreement.mjs` — all checks pass.
      **⚑ NOT READY TO SIGN. Of 113 blanks, ~14 are decisions; the rest are identity, dates
      and exhibit line-items filled at handover.** The decisions: the price, the §6.6 repair cap
      (uncapped, one transmission costs more than the deposit), **the §6.4 mileage cap**, the two
      refund day-counts (§8(b) and §11), the ROFR deposit, venue county, the escrow tick-box, and
      **four coverage limits in the Insurance Agreement** — those limits are the pot your assets
      sit behind.
      **⚑ THE MILEAGE CAP IS THE ONE TO NOTICE.** §6.4 is unticked and both figures are blank,
      and §8(b)(3) can only deduct “mileage overage under Section 6.4” — **no cap set means no
      overage to deduct.** That mattered less at six months. At twelve it is the biggest
      uncompensated transfer left: a year of miles, truck handed back, $7,000 refunded in full.
      It is **not** the non-refundable deposit by another name — it is payment for value actually
      consumed, standard in every lease, and it costs Brandon nothing if he buys.
      **⚑ Still unresolved since 2026-09-23 and it now has teeth: whose names are on the physical
      title.** §1 carries a clear-title representation and the new §12(b)(4) makes an untrue §1
      representation an **Owner default**. Check the paper title before signing anything.
      **This is the highest-consequence item on the whole list** and the only one with a
      counterparty waiting on you.
- [x] **P-2 — Stringline plan** (ticked by Matthew on the Working Register page 6 Nov; synced 22 Nov), finalise and start pushing. Still ahead: the full USPTO search
      and the LLC-vs-trade-name question. Nothing registered yet.
- [x] **P-3 — Clear the phone photos.** ⚑ **Confirm they're in the OneDrive mirror before **14 Dec (Matthew):** phone photos cleared.
      deleting anything** — and Sixfold has a standing photo gap, so check whether any job
      photos on there are the only copies before they go.
- [ ] **P-5 — Fiverr side gigs: finish publishing once the W-9 clears.** (1 Nov 2026) Seven gigs are saved as drafts on Fiverr; **14 Dec (Matthew):** ON HOLD until January, with the Traverse website and outreach.
      publishing is blocked until Fiverr verifies Matthew's W-9. Everything to paste is ready and kept as is in
      [matthew/fiverr/](matthew/fiverr/): [listing-sheet.md](matthew/fiverr/listing-sheet.md) (every field per gig, in form order),
      [portfolio-entries.md](matthew/fiverr/portfolio-entries.md), covers/, gallery/, pdf/ (one PDF per sample), profile-photo.png.
      When he says it lets him publish: walk each draft to the Publish step; he publishes, never us.
- [x] **P-4 — Matthew's assistant (personal + business clerical), email first: LIVE 22 Oct: keys in, 4 inboxes connected (personal Gmail, Traverse, contact@sixfoldcolorado.com, Surge) and sorting; drafts only.** Page traverseplatforms.com/a-e018bb82/ (setup code given once in chat). He: set his password, paste an Anthropic API key, make the Google OAuth client (steps in assistant/README.md, publish "In production"), connect personal Gmail, Traverse, Sixfold/365. Then I check the first real run. **Anthropic key "Assistant (Traverse Server)", Default workspace, expires 22 Oct 2027 1:00 PM MDT: make a new one and paste it into Setup before then (remind him early October 2027).** Next parts: socials by each platform's own API (drop Blotato), eBay Sell API, links to this workspace and Claude Desktop; everything posts only on his approval.
- [x] **P-6 — The merged J.A.R.V.I.S. (Assistant + J.A.R.V.I.S. desk), Halo design.** LIVE 18 Nov at traverseplatforms.com/a-e018bb82/jarvis/, the hub's J.A.R.V.I.S. tab (Alt+2); behind the Assistant's sign-in. Source assistant/jarvis/ (README section in assistant/README.md); tests assistant/jarvis/tests/jarvis-test.mjs (105). Open: (1) Matthew looks it over; (2) Calendar needs the read-only Calendar scope added to the Assistant's Google sign-in (steps in assistant/README.md) before the panel shows meetings; (3) server change for later in traverse/app (rounds.php helpAll + the staff chat): show Matthew's own messages in a staff thread as his, not as the staff member's (until then the page marks them "Matthew:"). **18 Nov update:** (2) done: Calendar shows the Traverse calendar only, and Matthew connected it read-only, so he reconnects once (Connect again) before J.A.R.V.I.S. can add events for him. Also live: Check off on Builds and Team requests, read-aloud replies (Voice on/off), tests 116.
- [x] **P-7 — A paid, more natural voice for J.A.R.V.I.S.** Matthew 18 Nov: "add the paid voice service to a to-do list. ill add it eventually but as of right now this is fine". Today J.A.R.V.I.S. reads replies with the device's free built-in voice (British male where the device has one). Later: a text-to-speech service for a voice closer to the films' JARVIS, at a few dollars a month. **Needs his go before any cost:** pick a service, sign up and hold its key in ~/.ssh, then the page plays the service's audio in place of the device voice, keeping Voice on/off and the free voice as the fallback.
- [x] **P-15 — J.A.R.V.I.S. money: banks, bills and pay stubs. ✅ LIVE 2026-11-21** (Matthew: "can i attach my bank stuff to jarvis", "the money view, bill warnings, alerts", "can we add these to some sort of structure", "do stub reading ... id rather drop in a folder"). SimpleFIN Bridge read-only (Chime, BofA, Cash App cash + Bitcoin); access URL AES-GCM on the server only, never in backups (pull-server-backup.sh excludes data/finance). lib/money.php (sync every 6 h, rules-then-Haiku categories, recurring + price rises, bill warning, alerts with quiet hours, tags, Bills & debts register, income profile, PayActiv advances, goals: stop advances + prepay hotel $391.51/wk), lib/paystub.php + jvstub.php + jarvis/tools/paystub-watch.sh (Desktoppaystubs -> Done; read by Haiku as a PDF document). First live run: 5 accounts, 799 transactions, 10 recurring, 14 register entries, 6 stubs read + matched (16 Oct-20 Nov). Tests 581/581. Tax reminder 8 Jan 2027 for the 15 Jan Q4 estimate (IRS 2026 1040-ES). Never moves money.
- [x] **JV-TOPBAR — J.A.R.V.I.S. top bar glance items (Matthew 21 Nov, after the inbox count and API cost came off: picked all four). ✅ LIVE 2026-11-21 ~8 pm.** How it works: assistant/README.md, "The top bar's glance items". Weather now for Englewood (NWS hourly forecast, `action=jvweather`, kept 25 min; amber on an alert; tap = high, low, alerts); next calendar event ("Peak call 2:30 · in 40 min", amber in the last 15 min, "Nothing else today · tomorrow …"; tap = Calendar); next money date (payday or the next bill from the register + recurring charges, `mnNextDate` in the jvstatus money light view; red while the bill warning is up; tap = Money); cash on hand (blurred stand-in until tapped, 15 s, never stored). Laptop: between the laptop status and the icons; narrower windows drop cash, then the money date. Phone: second header line, weather + next event only. Tests: jarvis-test run 1 638/638, run 2 638/639 (one test-side race in the cash check, fixed in the test after; the final spacing tweak and that fix were checked with a standalone layout page, not a third full run). Live check: signed-out jvweather 401, page 200, real NWS read (36° Clear), next money date = a bill today, red. Server backups ~/upload-backups/*.before-topbar-20261121b. **Matthew to check on the iPhone:** the second header line (weather + next event) reads well under the wordmark and both taps work; on the laptop, whether the window is wide enough to show all four (narrower windows drop cash first).
- [x] **P-13 — J.A.R.V.I.S.: a full Morning brief, and no more Assistant/desk switch (Matthew 21 Nov: "I was wondering if we can also make the morning brief read me some news for the day. Weather, things happening, things that need to be done, world news, tech news etc. I want it to be like a full morning brief so that it can help me prepare for the day"; and "Yeah go ahead and do the assistant vs desk build"). LIVE 21 Nov 2026 ~8:06 am.** How it works: assistant/README.md, "Full morning brief and automatic routing". **Brief:** weather from the National Weather Service for Englewood (forecast, high and low, active alerts); things to do from the screen as before (calendar, reminders, decisions, team requests, builds, Outbox); things happening from Colorado Public Radio, Denverite and The Colorado Sun; world news from BBC News and NPR; tech news from Ars Technica, The Verge and the Hacker News front page (said as "people are discussing", not as news). Each outlet's own feed, checked from the server 21 Nov; The Denver Post's feed answers 403 and AP has no public feed of its own, so neither is used. Opinion, essay and review items are dropped, and so is anything over 36 hours old. Fetched by the 10-minute check once a morning from 5:25 am Denver (the host has no crontab, so it rides cron.php; no new cron line), and on demand when the copy is over 2 hours old; kept in assistant-private/data/jarvis/brief.json. Spoken words by Claude Haiku 5.5 (the cheap model, through claude()/trackUsage, kind "brief") from ONLY the fetched items, naming the outlet, no opinions, about 2 minutes; if Claude fails, a plain version from the headlines. A source that fails is skipped and named in one line. The panel shows every section with linked headlines, plus Refresh; Brief me (chip, typed, Drive mode) shows the same with "Headlines and links" and reads it in pieces. **Voice cost:** the natural voice reads the brief only while the month's ElevenLabs characters left are more than the brief plus 2,000 (checked on the page and again by the server per piece); otherwise the device voice, with a one-line note. Cap unchanged (9,000). **Routing:** the "Send to the desk / Use the Assistant" switch and its stored choice are gone. Every request goes to the Assistant first; a rule list in its prompt and a new `send_to_desk` tool hand real work (building or fixing apps, changing files, drafts in the repo, research, meeting notes, memory) to the desk with his exact words (the same store deskSend uses); quick things stay instant (inbox, reply drafts, reminders, calendar, groceries, the brief, lookups; new tools: calendar, add_groceries, news_brief). Each answer is labelled "Assistant · instant" or "Assistant · sent it to the desk" (with why); every Assistant answer has "Send this to the desk instead"; typing "desk: …" sends it straight there; the laptop awake/asleep line now always shows under the bar. The voice door uses the same routing for questions. Meeting notes and recordings unchanged. Tests: jarvis-test 483/483 (was 450; new section 18 with a news/weather mock and a Claude mock). Live check 21 Nov: all 8 outlets and the NWS reached from the server; a real brief written by Haiku ($0.0014, 1,354 characters); real-SDK routing check: "fix the login screen…" and "look into why the Peak emails bounced" → send_to_desk, "what's on my calendar tomorrow" → calendar (tool calls not run, so no desk thread). Server backups ~/upload-backups/*.before-p13-20261121. **Matthew to check:** tap Brief me on the iPhone home-screen app and say whether the whole brief plays (not yet tried on a real phone; with 9,000 characters a month the natural voice can read about one or two full briefs, then the device voice reads it); try a "fix …" request and a quick question, and tell me if any request lands in the wrong place. Related: P-8 (brief, desk), P-9, P-10 (voice door), P-11 (natural voice).
- [x] **P-14 — J.A.R.V.I.S.: the new globe (Matthew 21 Nov, all 8: reacts to sound, a speaking state, a holographic globe, mood colours, orbiting counts, build progress, tap to talk / hold to record, a start-up; then on the preview's questions: keep Reply/Decide words on the phone, answering "should look more different", alerts "a more distinguished color or red", and "Go ahead with the rest of the changes"). LIVE 21 Nov 2026.** How it works: assistant/README.md, "The globe". Canvas globe on the laptop and phone layouts (driving mode keeps the simple one). Speaking while either voice talks; Answer ready in its own violet accent with a steady outward pulse; red alert on a failed build or an overnight-check problem, with the Build satellite red as "Failed N"; amber when the laptop is asleep or decisions or reminders wait; a green flash when a build finishes or the desk answers. Satellite taps open their panel or tab; tap = talk; hold = the Record screen, consent tap first. The voice is never routed through the globe (iPhone: a speech-like waveform). Preview with every state on buttons: assistant/jarvis/globe-preview.html (Desktop copy "J.A.R.V.I.S. globe preview.html"). Tests: jarvis-test 519/519 (was 489; new section 10b plus phone and natural-voice checks). Server backup ~/upload-backups/jarvis-index.html.before-globe-20261121. **Matthew to check on the iPhone:** both voices still play; the waveform moves while Daniel speaks; the gentle pulse while listening; the satellite taps; press and hold reaches the consent tap.
- [x] **P-12 — J.A.R.V.I.S. records a meeting (Matthew 20 Nov: "can i get jarvis to record audio from meetings like i said hey jarvis record this meeting" → "yeah go ahead and build it. Its only going to be used in colorado with brandon nneka and everyone i work with ... i will let everyone know before i start it that I am going to be recording. It will never be used without everyones acknowledgment ... make it so that when jarvis is recording an audio from a meeting that it automatically stays on and doesnt sleep or no other apps switch it or interrupt it"). LIVE 20 Nov 2026.** How it works: assistant/README.md, "Recording a meeting". Start: Meeting notes › the company › Record the meeting, or on the laptop "Hey Jarvis, record this meeting [for Sixfold]"; then ONE tap "Everyone here knows this is being recorded" (required by the server; logged with the meeting: time, Matthew, company, device; no attendee names); only then the mic opens. Up to 3 h; a piece every 30 s straight to assistant-private/data/jarvis/meetings/<id>/ (kept in the browser until the server has it); timer, level meter, Pause/Resume, Stop ("Hey Jarvis, stop recording" on the laptop), Keep audio, Discard; Screen Wake Lock (asked again when the page is back); interruptions resume into a new segment with the gap marked ("[recording paused 2 min: the phone interrupted it]"); no piece for 2 min → push "Recording paused … open J.A.R.V.I.S. to resume"; left open 30 min (or paused 2 h) it stops itself. Upload a recording (Voice Memos via Files, 400 MB) through the same path with its own consent tap. Transcribed by assistant/jarvis/tools/meeting-worker.sh: the laptop first (whisper.cpp large-v3-turbo + Silero VAD, ~3.3x real time: a 3-hour meeting ≈ 1 h; started every minute from help-watch.sh's heartbeat loop), the cloud VM when the laptop is away 3 min (small.en, ~2.5x; only while its mode is live; `jarvis-cloud.sh meetings`); neither for 10 min → "meeting queued" push. Then [MEETING NOTES] to the desk (company, date, length, gaps, consent line; transcript in ~25k-character parts) → notes filed, to-dos, draft follow-ups (never sent), short summary pushed. Audio deleted once the transcript is saved and read back (Keep audio: 30 days). Raw transcript: private data (Meeting notes › Recordings › Transcript) + the laptop's copy in <folder>/meetings/transcripts/ (gitignored). Tests: jarvis-test 443/443 (73 new, section 17: consent before recording, pieces and resume after a gap, signed-out and wrong-key refusals, the stalled-recording alert, audio deleted after the transcript, Keep audio and its 30 days, the upload path, mock whisper), watch-test 15/15. Live check 20 Nov ~6:12 pm: signed-out jvmeetlist/jvmeettext/jvmeetstart/jvmeetchunk 401, transcriber door without key 403, page 200; a 100-second synthetic speech clip (Windows voice, not a conversation) in 3 pieces through the live store, transcribed on the laptop in 33 s (large-v3-turbo), read back, audio deleted, kept off the desk (test flag), then the meeting removed. Cloud: jarvis-meetings.timer installed (mode left live, watcher untouched). Server backups ~/upload-backups/*.before-meetrec-20261120. **Matthew to do (iPhone, once):** Settings › Focus › Do Not Disturb › People › Allow calls from No One (Allow Repeated Calls off); Settings › Accessibility › Guided Access on + passcode + Display Auto-Lock Never; before a long meeting: plug in, Low Power Mode off, Do Not Disturb on, open J.A.R.V.I.S. from the Home Screen, triple-click the side button › Start; then Meeting notes › company › Record › the consent tap. Try a 2-minute test meeting first and tell me what you see (not yet run on a real iPhone or a real meeting). Related: P-8 (Meeting notes), P-10 (wake word), X-15 (cloud).
- [x] **P-11 — J.A.R.V.I.S. speaks with an ElevenLabs voice (Matthew 20 Nov: "connect jarvis to eleven labs voice ai so that I can get a more natural feeling AI", then "go with daniel for now"). LIVE 20 Nov 2026.** Voice "Daniel" (onwK4e9ZLuTAKqWW03F9), model eleven_flash_v2_5, mp3 64 kbps, free plan. Server: lib/tts.php (ttsprep + ttsplay streamed, tts with sign-in or a voice key; cache by hash of voice|model|text, 60 MB). Key: restricted (Text to Speech only), his copy ~/.ssh/elevenlabs-key.txt, server assistant-private/data/elevenlabs.json (0600); not on the cloud VM. Cap: our own count, 9,000 characters per ElevenLabs month from the 20th (90% of the free 10,000 credits at 1 credit a character; elevenlabs.io/pricing says Flash is 0.5 to 1 credit a character for API use, read 20 Nov). 401/402/quota 429 stop it for the month; timeouts, 5xx and busy 429s fall back for that answer. The device voice speaks whenever it is off, capped or failing. App: every say() (read-aloud, Hands-free, Driving, Brief me, voice-conversation cards, Try it); the laptop's Hey Jarvis uses the same page. "Natural voice (ElevenLabs)" switch (on by default, per device) + Hear it + the month's characters on the Talk without Siri page. Voice door: &format=json&audio=1 adds a 15-minute audio link; the old Shortcut is unchanged. Change voice, model or cap, or turn it off: one field in data/elevenlabs.json (README, "The natural voice"). Tests jarvis-test 370/370. Live check 20 Nov: signed-out tts/ttsprep/ttsplay 401, page 200, a real phrase 200 audio/mpeg (first byte 0.32 s), the repeat from the cache, voice-door audio link plays. **Matthew to do:** (1) open J.A.R.V.I.S. on the iPhone home-screen app, tap once, then Talk without Siri › Hear it, and say whether you hear Daniel (not yet tested on a real phone); (2) optional: add the audio steps to the Jarvis Shortcut (on the same page); (3) after any plan upgrade, raise cap in elevenlabs.json (or ask). Optional later: ElevenLabs speech-to-text, or their Conversational AI agent. Related: P-8, P-10, X-15 (cloud).
- [ ] **P-10 — Talk to J.A.R.V.I.S. without Siri (Matthew 19 Nov: "build out all the voice actions we can use to allow me to talk to jarvis easily. id rather not use siri to contact jarvis").** **LIVE 19 Nov ~9:50 pm** (how it works: assistant/README.md, "Talk without Siri"; tests: jarvis-test 321/321, wake word 38/38). (1) **Voice door** `api.php?action=voice`: a phone's Shortcut POSTs what he said with its own voice key and hears a short answer. Reminders, calendar adds (a reminder instead until the calendar is reconnected with write access, and it says so), groceries, brief me, what's on today, what's new, what's building answer at once; remember/note goes to the desk; questions go to the instant Assistant (under 60 words); laptop work goes to the desk ("Sent to the desk; I'll alert you when it's done."); anything that would email, text or post someone is only ever a draft. Keys: one per device, shown once, only the hash kept, revoke on the page; 30 requests per 10 minutes per key. Live check through the host done with a temporary key, then revoked (0 keys left). (2) **Setup page "Talk without Siri"** in J.A.R.V.I.S. (wave icon top bar; phone: More). (3) **Hands-free in the page:** `?listen=1`, F13, a Hands-free switch (follow-ups until 8 s of quiet or "that's all"). (4) **Laptop wake word "Hey Jarvis"** (openWakeWord, local, free): installed and running as the task "Hey Jarvis"; Desktop shortcut "Hey Jarvis on-off"; rests on battery under 20%. **Matthew to do (iPhone, ~5 min):** open J.A.R.V.I.S. on the iPhone, More › Talk without Siri › Make a voice key (name it iPhone 12) and copy it; build the Shortcut "Jarvis" from the steps on that page; Settings › Accessibility › Vocal Shortcuts › add "Hey Jarvis" → Jarvis (say it 3 times); Settings › Accessibility › Touch › Back Tap › Double Tap → Jarvis. **Laptop:** nothing to set up; say "Hey Jarvis" once near it to try (first time: allow the mic in the J.A.R.V.I.S. window if Chrome asks). Not verified: the speaker-to-mic loop (speakers were quiet during the test) and the real iPhone flow (needs his phone).
- [x] **P-9 — J.A.R.V.I.S. as a standalone app, and off the Sixfold app (Matthew 19 Nov: "make jarvis a stand alone off the hub ... go ahead and que it"; then "go ahead with moving the desk chats off sixfold app completely. Jarvis for me needs to be in stand alone thing entirely. So we need to make sure that it doesnt have any connect with sixfold. Jens still can obviously").** **LIVE 19 Nov ~4 pm** (commits 72a9db15 and the one after; tests 258/258 + watcher 15/15; how it works: assistant/README.md, "Standalone, off the Sixfold app"). (1) **His desk chats live in J.A.R.V.I.S.** (the Assistant's own store, data/jarvis/desk/), shown in full inside it (photos, voice notes with their words, PDFs) with inline replies, photo and voice note; no "Open in the Sixfold app" on his chats (staff threads keep theirs). (2) **The laptop answers from there:** help-watch.sh looks every 5 s with its own key (~/.ssh/jarvis-desk-key.txt; the server keeps only its hash), same prompts, Opus and quick pass; sessions answer with `assistant/jarvis/tools/jarvis-reply.sh <id|main> answered|working|matthew`; builders and checks tell him things with `jarvis-status.sh alert "<text>"` (his main thread h202611181123486ccb). help-reply.sh hands any reply to a moved thread on to J.A.R.V.I.S. Live round-trip checked (a throwaway thread, answered in 10 s). (3) **Phone alerts from J.A.R.V.I.S. itself** (Web Push, its own key): desk answers, reminders, builder alerts. The old route through the Field app runs only until a phone has turned alerts on. (4) **History moved:** his 14 own chats (88 rows, 1 photo) copied in; Sixfold's help.log not rewritten, each moved chat got one "closed: moved to J.A.R.V.I.S." row (6 were open; 8 were already closed); staff chats untouched. (5) **Its own app:** manifest and service worker scoped to /a-e018bb82/jarvis/, halo icon, Posts and the Sixfold app in the top bar; the hub tab still works. Still touching Sixfold, by his choice: Team requests, the Sixfold inbox, Sixfold in Brief me and Outbox. **Matthew to do:** iPhone: open traverseplatforms.com/a-e018bb82/jarvis/ in Safari, Share, Add to Home Screen, open it from the icon, sign in, tap the bell, Turn on alerts, Allow. Laptop: Chrome, Install J.A.R.V.I.S. (address bar icon). **Later (me):** once his phone shows under "Alerts on" and an alert has landed, remove the old route (jvPushOld + assistant-private/jvpush.php).
- [x] **P-8 — J.A.R.V.I.S.: eight more features (Matthew 19 Nov: "go ahead and add the 8 steps and keep the bigger moves on my list still").** **LIVE 19 Nov ~10:45 am** (commit d81f4a9c; tests 178/178; how each works: assistant/README.md, "The eight"). New panels 02 Waiting on you, 04 Morning brief, 06 Reminders, 09 Money; chips Brief me, Meeting notes, Remind me…, Remember this…; car button = Driving mode. Heartbeat from help-watch.sh every 5 min (laptop restarted the watcher 10:43). Reminders seeded (24 Nov ×2, 8 Dec, 10 Dec, 15 Dec, 4 Jan, 1 Oct 2027) and pushed to his phone by the 10-minute check. Waiting on you seeded with 4 (Sixfold follow-up email off?, aftercare footer fix?, Houston H-GAC price?, Surge LinkedIn mock?). **Matthew to do once:** press "Connect the calendar again" (Reminders or Calendar panel) so reminders also go on the Traverse calendar. Was: BUILDING 19 Nov (builder, J.A.R.V.I.S. Builds id jarvis-8). (1) Laptop asleep warning; (2) Meeting mode: notes filed under the right company, to-dos, follow-up drafted, never sent; (3) Reminders that push to his phone on the day (plus the Traverse calendar once he reconnects); (4) Morning brief panel, read aloud; (5) Waiting on you: one list of his decisions, Approve/Decline per item, each only for that item; (6) Money panel: spend ledger, renewals, money coming in; (7) Remember this: saved into the same memory as VS Code; (8) Driving mode: big buttons, hands-free, read aloud. Free features only. The bigger moves stay as their own items: X-15 (always-on J.A.R.V.I.S., about $40/mo) and P-7 (paid voice), both need his go.

---

- [x] **P-16 — Hidden Meadow Lending (2 Dec: covered by his pay auto-deposits into Chime; nothing to do): the 27 Nov $53.07 payment bounced (NSF); next automatic withdrawal Fri 4 Dec.** Make sure the money is there or call them.
- [x] **P-20 — Call Yendo Fri 4 Dec, (866) 961-9330, and make a plan** (Matthew 3 Dec). Without Payactiv the $303.14 half on Thu 10 Dec takes Chime about $519 negative that day; moved to January, the lowest Thursday is about -$359 (17 Dec). Tell Claude what they agree; then update the Yendo bills and reminders. J.A.R.V.I.S. reminder set 4 Dec 9:00 am. **14 Dec (Matthew):** calling Yendo today (14 Dec). **Closed 21 Dec (Matthew): Yendo repossessed the car.** No plan to make; Yendo bills and reminders come off.
- [x] **P-21 — Write-offs: do the Best Buy laptop and the Anthropic/Claude subscription count as deductions? (Claude asked 5 Dec.)** Both are recorded in J.A.R.V.I.S. › Write-offs; your answer decides whether they count. **14 Dec (Matthew):** yes: the laptop and the Claude subscription count as write-offs.
- [ ] **P-23 — Tacoma: buy the truck back from Brandon? (14 Dec, Brandon asked, since Sixfold isn’t turning out the way he wanted.)** Matthew to decide; the finished contract is P-1. **21 Dec (Matthew): decided.** Brandon wants Matthew to buy the truck back, so the sale contract is being voided. Left: work out how Matthew gets Brandon the money (a lump sum or a payment plan).
- [ ] **P-24 — Renew SimpleFIN (bridge.simplefin.org) so J.A.R.V.I.S. can read Chime again** (Matthew 28 Dec: "Add simplefin to my to do list"). Since 21 Dec every sync fails with "Payment required" (about $15 a year), so cash on hand, the next bill and the bill warning are stuck at 21 Dec, and last week's Peak and Surge deposits can't be checked. If the card it charges is frozen, that's probably why. Once it's paid, J.A.R.V.I.S. catches up on its next sync (every 6 h) or on Refresh in Money.
- [ ] **P-25 — U-Haul: pay Fri 1 Jan (called 28 Dec).** Called Mon 28 Dec; U-Haul said paying on Friday is fine and they will remove the late fees when he calls in Friday (ask before paying). Storage room 1229 balance (the 30 Nov pre-lien notice said $245.89 then; ask the current amount). Today's call nags closed; J.A.R.V.I.S. reminds Fri 1 Jan 9 am.
- [ ] **P-26 — Yendo: the car is repossessed again; SALE ON HOLD since Wed 30 Dec 12:15 pm (Yendo Support: "a hold will be placed on the sale of the vehicle while we complete our review"). Was: auction about Tue 5 Jan 2027.** Because it's the second repo, Yendo wants the full balance (over $9,000) to give it back; last time, paying the past-due amount plus repo fees was enough. Timeline: Yendo emailed before the repo asking "what could we do to help"; Matthew replied the same day; Yendo answered 4 days later (Fri 18 Dec) asking him to call; he didn't see it, and the car was taken 2 days later. Claude brainstormed options on 28 Dec (see the chat): ask in writing for a one-time reinstatement and a pause on the sale, a CFPB complaint (Cross River Bank issues the card), the Colorado AG, Colorado Legal Services, and getting belongings back. **28 Dec: Claude EMAILED Yendo** (Matthew: "Go ahead and send that email out to yendo"), from matthew.c.sharpe@gmail.com to support@yendo.com, ref yfp2669024: the 14/18/20 Dec timeline, the $9,796.06 full-balance demand, a middle ground (past-due + repo and storage fees as last time, autopay on Friday paydays), a hold on the sale, payoff/fees/location in writing, pickup of the yoke steering wheel and metal foot pedals (everything else is out of the car), a reply asked by Wed 30 Dec, CFPB + Colorado AG + Colorado Legal Services if no resolution. **Matthew's steps (J.A.R.V.I.S. reminders set):**
  - [ ] Mon 28 Dec 1:15 pm: call Yendo 888-918-5778, say you emailed, ask them to hold the sale; note who you spoke to.
  - [ ] Tue 29 Dec 9:30 am: call (616) 288-3500 for the yoke steering wheel and pedals (reminder reopened 28 Dec: everything else is out of the car, these two are still in it). Likely means putting the factory wheel and pedals back in.
  - **28 Dec: letter to Yendo DRAFTED in his Gmail (reply on their thread, not sent):** his account of the 15 Dec call; asks for the itemized payoff through 5 Jan, whether a third party can pay it, the sale notice, the after-sale accounting and any surplus; asks to swap the factory wheel and pedals back in. Reply asked by Wed 30 Dec. Matthew sends it.
  - **Matthew's account of the 15 Dec call (28 Dec):** he called to set up a payment plan; they said he was in repo, only an immediate $300 (back to 30 days past due) would stop it, and they don't offer payment plans. He never agreed to pay on 17/18 Dec; he could have done e.g. $150 Friday + $150 the next Friday. Use this version, not Yendo's, in any complaint.
  - **Equity in the car (28 Dec):** 2021 Model 3, ~50k miles; dealer listings ~$23-26k, KBB trade-in ~$16-19k (dated), vs the $9,796.06 payoff. If it sells at auction for more than payoff + costs, the surplus is his: ask Yendo in writing for the sale notice and, after the sale, the accounting of surplus or deficiency. Or redeem it (payoff by 5 Jan) through a buyer/lender and sell it himself.
  - [ ] Tue 29 Dec 10 am: call Colorado Legal Services.
  - **28 Dec 10:15 am, Yendo's written answer:** no. Second repo, so payoff in full only ($9,796.06, which closes the account); fees to date $610 ($460 repo + $150 reinstatement); legal sale date 5 Jan 2027; no hold on the sale, and a partial payment won't stop it; belongings through the vendor (616) 288-3500 per the 21 Dec notice. They say he spoke to a rep on 15 Dec (63 days past due, $920.06 due, he said $300 on 17/18 Dec, told only a payment stops repo); that cuts against the email's "didn't hear back until 18 Dec". Next: get the car back only by full payoff or (ask Thursday's attorney) Chapter 13 before 5 Jan; otherwise get belongings, and expect a deficiency bill after the sale.
  - [ ] Wed 30 Dec 9 am: no deal in writing? File CFPB + Colorado AG complaints (Claude drafts them on request).
  - [ ] Thu 31 Dec 10 am: still no deal? Free bankruptcy-attorney consult before 5 Jan, just to know the Chapter 13 option.
- [ ] **P-22 — Monthly: message Lance to add your 2% of Peak sponsor payments to the last paycheck of the month (Matthew 5 Dec).** J.A.R.V.I.S. reminds you on the Monday of each last-payday week through Jun 2027. Your 2% covers every payment through the app. Running record: personal/pay/peak-sponsor-2pct.md (Dec so far: $2,500, so $50). **21 Dec (Matthew), how it works:** the 2% is of the current sponsor contracts and their monthly amounts. The 10% applies only to leads he lands from tours he sets, which are 0 at the moment. **28 Dec (Matthew):** skipped on the 25 Dec check on purpose. This week is mostly December, and Fri 1 Jan is a payday, so it goes on that one.
- [x] **P-17 — Payactiv let you take nothing out on 1 Dec.** Check the app's available amount / ask Payactiv support (or Surge payroll if it's the 1099 switch). **3 Dec (Matthew):** Payactiv says he hit his limit; he has taken nothing since Mon 30 Nov ($72, the only advance this week; bank feed agrees). The 28 Nov cash plan counted ~$65 a weekday from Payactiv, so this week is short by about four of those, and next Friday's pull-back is only the $72 + fee. **Done 3 Dec (Matthew): $223 loaded from Payactiv to his account.**
- [ ] **P-18 — Mortgage (Meta4, Michael Walter): upload the 1040 tax returns.** ON HOLD (Matthew 1 Dec).
- [x] **P-19 — Anthropic: the $207.60 charge failed again (surgeftw.com account).** Update the card, or tell Brandon if Surge pays it. **14 Dec (Matthew):** Anthropic paid.

## ⭐ MUST DO TODAY: Mon 28 Dec 2026 (Matthew)
Goal (Matthew): finish everything by the end of the year so Peak runs on its own ("so that I dont need to worry about this company anymore and that everything is automated").
- [ ] **U-Haul: pay Friday 1 Jan (P-25).** Called 28 Dec; reminder Fri 9 am.
- [ ] **Twilio: finish setting up Peak's account** (J.A.R.V.I.S. reminds you at 11:30, 12:30, 1:30, 2:30, 3:30 and 4:30) (put off while the email automations waited). The free trial ends about Sun 3 Jan (Twilio's email of 27 Dec), so it has to be upgraded before then. The key is in ~/.ssh/twilio-peak.txt.
- [ ] **Build the sponsorship fulfillment app.** **28 Dec:** plan doc https://claude.ai/artifact/VmR8gxT7mBLeEKk6Zo5Zfg; first version being built (Traverse tile, Peak bubble). Yours after: who handles each Peak task, which tiers get the extras, who runs the lobby TV.
- [ ] **MON 4 JAN (pushed 31 Dec): Send the sales app to Bryce** (Houston install hl-f98938). **28 Dec:** his admin sign-in "Bryce" is made, with no invite sent; the code is in ~/.ssh/houston-test-codes.txt. Sending it to him waits for Matthew's go.
- [ ] **MON 4 JAN (pushed 31 Dec): In the office: find Bryce's branding (logo, colors, his company's social accounts)** so we can build his app out for him and take some of the guesswork off him (Matthew 28 Dec).
- [x] **Tracerfy: Solar Exit top 1,000 traced 28 Dec** (job 312812, normal trace, 802 credits = $16.04; 198 left). 782 of the top 1,000 by score have a phone (759 a mobile). File: traverse/business/solarexit-poc/out/solar-exit-top1000-with-phones.csv (gitignored). No DNC check (Matthew 28 Dec: James handles DNC). Restaurant test 28 Dec: top 30 Hot, advanced trace, 25 matched, all absentee building owners (likely landlords), 50 credits; 148 left. **Email to James SENT by Matthew 28 Dec 11:53 am** (11 attachments, Excel + PDF); he messaged James and James got it.
- [x] **DONE (Matthew 31 Dec): Tracerfy set up; Solar Exit leads with phone numbers sent to James.** Was: Send James 500–1,000 Solar Exit leads WITH phone numbers. You sign up at tracerfy.com, add $20 and upload tracerfy-top-1000-for-james.csv; Claude loads the phones and sends the list.
- [x] **DONE (Matthew 31 Dec): grease trap list emailed to James; Matthew texted him 31 Dec morning for an update.** Was: James / Grease Trap: restaurants in his 203 Bay Area zip codes, plus county health inspection violations as a sign they need grease-trap work** (his email of 22 Dec, Traverse inbox). Claude researches what each county publishes, then builds the list. **28 Dec: research and build STARTED** (traverse/business/greasetrap-revlution/).

- [ ] **Nathan (Peak pay):** he confirmed next-day contractor pay is set (28 Dec 1:02 pm). Reply DRAFTED in the Peak Outlook 28 Dec: weekly stays; asks whether this week's pay comes Thursday since Friday is New Year's Day. Matthew sends it.
- [x] **Valeria Mena (Peak appointment setter):** Matthew gave her the login and code; she's been on and active (28 Dec).
- [x] **Traveling Tom's:** not continuing with Peak and not refunded (Brandon, via Matthew 28 Dec). The December $1,250 counts at 2%; nothing after December (personal/pay/peak-sponsor-2pct.md).
- [x] **Peak desk Hiring, two interview addresses (Cai via Matthew 28 Dec; it is the PEAK DESK, not the ADA replacement):** Where has a new place "At Front Range Coworking" (First Floor, 7222 Commerce Center Dr, Colorado Springs 80919; the email and invite say check in at the front desk, sit in the common area, the interviewer greets them). Tyler Somogye can be picked as interviewer (no Hiring access). Book interview defaults: a Front desk role -> Tyler, At Peak; anyone else -> Front Range Coworking (Brandon). Deployed md5 match; backups ~/upload-backups/*.before-frc-1228. The same change made on the ADA replacement first by mistake was undone (back to its backup values).
- [ ] **PK-48 — Make careers@peakpickleball.us (Matthew 29 Dec: "add making the careers email to my todo list").** So hiring emails stop landing in the sponsor inbox. In admin.microsoft.com > Teams & groups > Shared mailboxes: first check whether careers@ (or jobs@ / hiring@) already exists; if not, Add a shared mailbox "Peak Careers", careers@peakpickleball.us (free, no licence). Members: Cai, Tyler, Brandon, Matthew, and partnerships@peakpickleball.us with Send as. Then tell Claude: the Hiring emails switch to send from it and candidate replies are read from it (its own build, told before it goes live). Claude can't do it through the Peak mail connection (no directory/admin access, 403 on 29 Dec); option: Claude runs Microsoft's admin tools with Matthew's one-time admin sign-in, only with his OK.
- [x] **Peak desk Hiring: Click here to confirm + Add to calendar in interview emails (Cai via Matthew 29 Dec), LIVE 29 Dec** (commit 4ac4b781).
- [x] **Active Nutrition's 11 Dec $750 recorded on the desk; Traveling Tom's deal closed (29 Dec, Matthew: "yes do both").** Commissions page still counts Tom's December $1,250 at 2% (77f6e4cb).
- [x] **Lance: December commission sent (Matthew 29 Dec):** 2% $153.00 + Wildcraft 10% $187.50 = $340.50; Cornerstone left out ("cornerstone isnt something we landed").
- [ ] **Cammie's Wed 30 Dec 11:30 am-7 pm block ("No availability, working on emails", Teams): Matthew taps Accept in Peak Outlook** (Claude's Peak connection can read the calendar but not answer invites: 403). Tyler is already on the invite.
- [x] **Yendo letter SENT 29 Dec (personal Gmail, Matthew: "send the yendo letter")** with two changes he asked for: it says he is contacting the appropriate legal, government and consumer complaint agencies; it no longer says he has the factory wheel and pedals (asks only to take his yoke and pedals back). He keeps both sets if he can; he decides on the pickup call once it is clear whether the factory parts must go back in.
- [x] **Nathan answered (29 Dec 10:38 am):** this week's Peak pay was processed 28 Dec with a pay date of Thu 31 Dec ("at the mercy of QuickBooks"). Weekly stays.
- [x] **PayActiv stopped completely (Matthew 29 Dec);** their system can't give funds right now anyway.
- [ ] **Blake: Brandon meets him Mon 4 Jan, 2:00 pm (Brandon told Matthew 31 Dec).** Was: Blake, 4 pm meeting: Matthew reached out, no answer yet. He emails again if Brandon doesn't reach out with a resolution on his own.
- [x] **31 Dec: Bria confirmed with them; they'll be there at 3 for the tour.** The Way Landscaping (Valeria's lead): tour Thu 31 Dec 3:00 pm with Justin Sheffield; the confirmation bounced** (thewaylandscaping@gmail.com does not take mail). Valeria booked it herself on the desk 28 Dec 2:47 pm with no call note; she should confirm the time by phone and get a working email. **29 Dec: Matthew messaged Valeria about the email.**
- [ ] **Cammie working session: Wed 30 Dec, 12 to 7 pm** (on your calendar; she offered Tue 12-7, Matthew set Wed). Her email goes after you review it.
- [ ] **MON 4 JAN (Nneka back; pushed 31 Dec): Nneka's deals: Wildcraft Farmers Market** (Sari Kimbell + Muthu) signed and paid a deposit through Nneka without telling Matthew; it was his lead (his venue email, 8 Dec reply, 12 Dec tour). On My commissions at 10% under "Landed outside the desk" (28 Dec). Yours: find out the price and dates. **29 Dec: Tyler didn't know; Matthew messaged Nneka (out of town, may answer later).** Ask Tyler for more reliable communication on venue leads.

## Thu 31 Dec 2026 additions
- [ ] **Oak & Loom: waiting on Scott.** The custom agreement draft and 13 questions went to Scott on 31 Dec at 8:23 am (Word + PDF, in the "Oak loom Deal" thread). He wants to talk it through and shave it down first. Matthew is waiting for him. Held until then: the welcome email, recording the deposit ($1,000 or $2,500?), loading it into the desk (needs a Sponsor kind and two-series autopay built). Draft: matthew/clients/peak-pickleball/oak-loom/ (gitignored).
  - **31 Dec (after Matthew's call with Scott): short version 2 SENT to Scott 10:39 am (his go; reply in "Oak loom Deal", Word + PDF). Waiting on Scott: Platinum/employees, lawyer on A7, Jennifer's legal details.** **11:07 am: FINAL print version SENT to Scott (10 pages: agreement + Schedule A + Sponsorship Terms as Schedule B; 4 Platinum = 2 owners + 2 management; A7 cut to 3 sentences, no bill of sale; Scott signs for Peak; one read-and-agree signature, no initials). He has Jennifer sign in person at noon. Next, on Matthew's go after the signed scan: load on desk d148b0cffe1, record $2,500 deposit, welcome email (non-refundable deposit line).** matthew/clients/peak-pickleball/oak-loom/oak-loom-agreement-v2-SHORT-2026-12-31.md + PREVIEW PDF (3 pages). Decided: one short custom agreement that links Peak's 15 Dec Sponsorship Terms and drops what they already cover; Oak & Loom-only terms in Schedule A at the back; deposit $2,500, non-refundable; full refurnish + office within 6 months of signing; refresh every 90 days; Peak keeps the furniture on ANY end; Peak builds the QR codes and sends her a monthly scan summary; her call on discount exclusions; Tyler Somogye (GM) signs; Scott's perk list, no tier. Open: Platinum vs Unlimited + employee count; her legal name/address; lawyer review of A7.
  - **Zenith and Sky Vending:** signed v8 placement agreement has NO insurance, additional insured, indemnity or staff-injury clause. Email to Tyler SENT 31 Dec 10:42 am (Scott's request; Tyler asks Akash for the certificate, copy back to Matthew); optional one-page amendment if he wants it binding.
- [ ] **Tyler's reply draft (one left; Wildcraft and WordPress cut 31 Dec):** Matthew is reviewing it. Nothing is sent yet (matthew/clients/peak-pickleball/tyler-replies-2026-12-30-draft.md).
- [ ] **ON HOLD (Matthew 31 Dec): ALL expo work waits until Brandon confirms expo commission with Scott** (Brandon said he gets none on expos; Matthew won't do expo work for free). Then: **El Paso County Veterans Expo (Charles Graves) goes to Nneka** (Tyler, via Matthew 31 Dec: expo work goes to Nneka, not Tyler; she's out of town until Monday). The desk card stays Matthew's.
- [x] **Active Nutrition (Angelica) runs under TRAVERSE (Matthew 31 Dec).** Files moved to traverse/clients/active-nutrition/ (client card, audit, game plan); Consulting > Active Nutrition bubble on the Traverse home opens its Documents section. **Price: first round was free (Matthew 1 Jan); he decides on charging for more.**
- [x] **Active Nutrition online numbers (Matthew 31 Dec: "a section for the analytics and metrics of their online presence similar to what we have for peak").** Consulting > Active Nutrition numbers tile -> /home-bb5624/consulting/?c=activenutrition (his sign-in only). Public pages only: website checks, Lighthouse mobile test (run on Jarvis), Facebook followers; weekly Mondays 6:20 am (presence-snapshot.timer), first run 31 Dec. Google, Instagram, Yelp refuse automated reads: he types those in on the page. traverse/consulting/presence/.
- [ ] **TODAY 31 Dec: Twilio, finish Peak's account (steps given 31 Dec).** State checked 31 Dec: business profile "Peak Pickleball" still a draft; no brand, no number, no messaging service. The campaign step waits for a live privacy policy on peakpickleball.us (all 404 on 31 Dec).
- [ ] **TODAY 31 Dec: PK-48, make careers@peakpickleball.us** (see PK-48 above).
- [ ] **TODAY 31 Dec: P-24, renew SimpleFIN** (see P-24).
- [ ] **TODAY 31 Dec, NOON: meeting with Angelica (Active Nutrition) about her social media.** Bring the game plan's "first meeting" list (access as manager, her name choice, hours, Herbalife rules, photos, one goal). traverse/clients/active-nutrition/.
- [x] **31 Dec: the 20 sponsors Tyler listed are off peakpickleball.us/peak-sponsors/** (WordPress page 2782, 9:04 am; 8 remain; backup ~/upload-backups/peak-wp-page-2782-before-sponsor-removal-20261231.json).
- [ ] **Peak Google reviews: one 1-star waiting** (DL, June 2026, staff exchange; drafted). Every other review is replied to (589 posted). Matthew approves it on the Peak app's Reviews page.
- [ ] **Lance: add to the hiring desk (ADA replacement) and Surge's post calendar, HIDDEN until Matthew says (31 Dec).** Waiting on: which roles.
- [ ] **Peak: FRI 8 JAN visit (Matthew 1 Jan: "next friday is going to be the best day") for the gift cards, phones and QR scanners in one trip.** Tyler's reply draft updated to name Friday.
- [x] **Commission change (Matthew 31 Dec): 5% month to month on all sponsors obtained since he started at Peak, going forward.** **Starts January 2027 (Matthew 31 Dec).** Wildcraft stays 10% but is on hold until Scott and Brandon settle the expo question. **LIVE 31 Dec (commit 29bedf24, md5 match):** commissions page counts 5% on sponsor payments from January 2027; Lux & Lav's moved $1,000 = $50 (Matthew: 5%). December stays 2%.
- [x] **Active Nutrition (Peak sponsor): Angelica asks to move her 6 Jan payment to 16 Jan (Matthew 31 Dec, after the meeting). Matthew talks to Brandon, then gets back to her. Nothing changed.** **Update: she wants the 16th of EVERY month (Matthew 31 Dec); Brandon decides whether to move it at all (Matthew leans yes: she hasn't received anything yet).** Monthly on the 16th is not the agreement's 28-day rhythm: the dates and the end of the schedule change, so it needs an agreement change in writing and a rebuilt QuickBooks repeating invoice. Today: $1,500 due Wed 6 Jan 2027 by the repeating QuickBooks invoice (10603; 17 payments every 28 days, last 29 Mar 2028); first $1,500 paid 9 + 11 Dec. If yes: the QuickBooks repeating invoice's start date moves, and her signed agreement says "every 28 days ... starting January 6, 2027", so the change should be confirmed to her in writing (decide whether later dates shift 10 days too). **31 Dec: Brandon said yes. Emailed her (with the fix plan PDF) from Matthew's Peak mailbox: $1,500 due on the 16th of each month from 16 Jan. **1 Jan 2027 DONE (Matthew: "Go ahead and change the date for the 16th"): QuickBooks repeating invoice 10603 is now monthly on the 16th from 16 Jan 2027, 17 payments (last 16 May 2028), $1,500, bank only; desk deal record updated (backup deals.json.before-an-16th-20270101). No new email: her autopay is ticked on the 16 Jan invoice QuickBooks sends, as the 31 Dec email says.**
- [x] **Active Nutrition: her Online Presence Fix Plan PDF, 31 Dec** (traverse/clients/active-nutrition/guide/Active-Nutrition-Online-Presence-Fixes.pdf, 11 pages, Traverse-branded; renamed from the checklist and rebuilt with everything discussed: 13 sections). On the consulting page's Documents. **Sent to Angelica 31 Dec (Matthew's go), with the payment-date email.**
- [ ] **Sponsor fulfillment (Matthew 31 Dec).** Oak & Loom in the Sponsor Fulfillment app (custom package from its agreement, 21 items; listed early via FX_PENDING until the desk has its signature; Tyler named on the two signs and the insurance certificate, no email, nothing sent). Open: expo free tickets (Matthew asks Scott), "standard tournament benefits" and lobby-TV detail, SKUs/links for the piece QR codes (Matthew with Jennifer). Post calendar: sponsor posts live in Peak's calendar with a Sponsor label and filter, only Matthew approves them, 2 a month each; January's 10 placeholders loaded as drafts (manifest matthew/clients/peak-pickleball/sponsor-posts/). Peak's FB/IG holds are OFF now, so an approved post publishes. The other sponsors' checklists are still tier guesses: rebuild from their own agreements on Matthew's word.
- [x] **Tyler has Cammie's access (30 Dec):** Emails and Posts approvals, newsletters, J.A.R.V.I.S. Automation sending stays OFF (Matthew only).

## Fri 1 Jan 2027
- [ ] **Oak & Loom SIGNED (Jennifer 30 Dec, Scott Wilson 31 Dec, on paper; Scott's photo of the signed page, email 31 Dec 3:01 pm).** Deposit $2,500 paid to Scott: **Nathan records it in QuickBooks** (Matthew 1 Jan). Done 1 Jan: signed PDF (agreement + schedules + signed page, GPS stripped) at matthew/clients/peak-pickleball/oak-loom/signed/; QuickBooks customer 479 "Oak & Loom Interiors" + repeating invoices 10910 ($2,500 x3 from 1 Mar 2027) and 10911 ($5,000 x24 from 1 Jun 2027), bank only (Matthew: "Yes set it up now"); desk, Contracts, commissions and fulfillment loading by a builder. **Welcome email: DRAFT in Matthew's Peak Outlook Drafts** (signed PDF attached; payment schedule + autopay line; a yellow [QR CODE NOTE] spot for Matthew's words). Sends only after his review. Open: her legal business name and address, her surname (reads "Cohn"), the 4 Platinum names.
- [ ] **Sponsor fulfillment: the other 4 rebuilt from their own agreements (1 Jan, commit 67a210b3).** Open brackets: Lux & Lav has no benefits written anywhere (ask Scott/Tyler); Castle Rock not signed (Brandon meets Blake 4 Jan); Zenith start date; Active Nutrition's category, court, employee-membership rate; keep or drop sponsor posts + monthly report where no agreement promises them.
- [ ] **U-Haul: Matthew calls today if open. Twilio: Matthew sets it up (trial ends ~3 Jan).**
- [ ] **Cammie's Honcho email answer: wait for her reply** (Matthew told her he emailed).
- [x] **1 Jan, sent on Matthew's go:** Nathan (cc Scott): Oak & Loom deposit check is with Scott, Nathan records it; the two repeating invoices; Active Nutrition moved to the 16th. Scott: what "participation in Peak-hosted expos" includes for Oak & Loom.
- [ ] **Sponsor fulfillment questions SENT to Scott 1 Jan (Matthew's go; no cc).** 15 questions across the five sponsors (matthew/clients/peak-pickleball/sponsor-fulfillment-questions-DRAFT-2027-01-01.md). Waiting on Scott; answers go into the Sponsor Fulfillment app brackets.
- [x] **Oak & Loom card: Bria's lead (Matthew 1 Jan); her 4 Jan follow-up cleared; commission stays 5% ("It is not our lead").**
- [ ] **Peak title "Director of Technology" (Matthew 1 Jan):** added to the server signature (emails sent as him), the welcome template and his Outlook signature file. **Matthew: add it to his Outlook signature himself (computer + phone).**
- [x] **Oak & Loom welcome SENT 1 Jan 12:27 pm** (his words, his go; signed PDF attached; signature with the new title); desk welcome marked sent outside.
- [ ] **$300 from ST4C (Peak):** QuickBooks notice 31 Dec 8:20 pm says paid 4 Jan; Matthew got $300 in his bank 31 Dec 10 pm. Same payment or a second one? Bank feed is down (P-24), so check the bank entry's description.
- [x] **Sixfold: ALL on hold (Matthew 1 Jan) until he reopens it.** The January newsletter, monthly post drafting and the SX-33 parcel re-pull wait.

## ⏰ Dated reminders — check these at the top of a session

| When | What |
|---|---|
| **Tue 15 Dec** | **The cloud computer's Claude sign-in ends 17-20 Dec.** Matthew runs `claude auth login` on it before then, or J.A.R.V.I.S. stops answering chats. Remind him on the 15th. |
| **Sun 22 Nov** | **Azure free credit ends ~23 Nov (X-15).** Matthew, 20 Nov: "we can run it with the credit and shadow log for now". Before it ends, show him the shadow report and ask: upgrade to pay-as-you-go and move to a smaller VM (about $90/mo for D2as_v5 + 256 GB, or B2s), or let it stop. Without the upgrade the VM stops, and the 42 GB in ~/run needs saving first. |
| ~~17–18 Nov~~ DONE 17 Nov | **Houston lawns: DONE 17 Nov (1,507,366 of 1,566,100 doors measured, live on the test install). Was: run the finisher by hand.** When the VM shows `~/run/fill1031/houyard.vmdone`, run `bash traverse/data-pipeline/door-territory/metros/finish-houyard.sh`. It is not in run-cloud-finishers.sh, so nothing runs it automatically, and it must run before the 22 Nov VM stop. Since 16 Nov its step 5 rebuilds Matthew's private Houston test install (traverseplatforms.com/hl-f98938/, editions/clients/houston-lawn-test.json) and sends it the new Houston door files (`deploy-client.sh c-houston-lawn-test --data '^hou-'`); nothing else gets Houston. `SKIP_UPLOAD=1` stops before that. |
| **15th of every month (first: 15 Dec, for January)** | **Sixfold posts for Jen: the next month, produced mid-month (Matthew 16 Nov: "the middle of each month produce the next months content"; "keep it with option C and just keep building it out from her").** December 15–31 was filled on 16 Nov, so each month now starts fresh on the 1st. Each month: `node traverse/post-calendar/tools/jen-learn.mjs report`, update `sixfold/content/jen-style.md` from what she changed, then draft the next month in her style and load it as drafts (`pc.mjs import`). She approves; nothing goes to Matthew. |
| **Thu 19 Nov, 2:30 pm** | **Peak meeting (Matthew).** Settle a paid agreement before more Peak work. DKIM is on hold until then (Matthew 17 Nov). Also: Tyler's OK to email in Peak's name and the Microsoft admin consent for the "Matthew outreach" app; the two email drafts (mail/drafts-2026-11-17.md: confirm "first group of sponsors", the sponsor offer shapes, whole-building expo rental); the Peak desk rebuild (LIVE 17 Nov evening, 7a4fbb7e: Today, Pipeline, every call/email/text logged, owners, sponsors and expo alike; tests 180/180, live check 14/14). |
| **24 Nov** | **SX-80: Google profile, make the Sixfold email primary owner.** Matthew invited his Sixfold email as Owner on 17 Nov (accept the invite from that inbox if not yet done). After 7 days: Business Profile settings, People and access, Transfer ownership to the Sixfold email; then drop the Surge email to Manager or remove it. Jen is already a Manager on Google and Yelp. |
| **24 Nov** | **Sixfold 365 December newsletter draft to Matthew** (handover, Matthew 15 Nov: "send it to me a week or so before we do it and ill show it to jen see what changes she wants"). Draft from November's jobs, photos and seasonal tips; he shows Jen and brings back her changes. It sends 1 Dec only with his go for that issue. Same for every month: draft ~a week before the 1st. |
| **27 Oct, first thing** | **Talk with Matthew (he tabled these overnight):** (1) the prospect email: his feedback is in (Colorado-wide numbers, 15-min demo, "field-sales platform: CRM, office and crew tools, phones and door maps", personal price line "25% off your first year, and your price never goes up for as long as you're with us", subject "Colorado hail map for [Company]"); he picks a sign-off, then write all six trades; (2) **Facebook Messenger into Jen's Pipeline: show him the plan and get his review BEFORE building**; (3) **Square for Traverse:** Traverse has no Square account (Square is under Sixfold); he'll open one for symmetry with Stripe, then the Square developer app "Traverse" (OAuth redirect https://traverseplatforms.com/api/square-oauth.php; app id + secret to ~/.ssh/square-app.json, never chat); (4) his morning reviews: FAQ, screenshots, the demo/prospect list, the ranking weights; (5) **Sixfold job-photo posts** (sixfold/content/365-social-2026-10/job-photo-posts: post-01 approved look, post-02..09 + CALENDAR.md drafted overnight): he edits words, then we build scheduled posting — **scheduling counts as publishing: only after his explicit go per batch**; (6) the overnight QA (phone/tablet) report, then apply its fixes; (7) **Fable review follow-ups waiting on Matthew** (traverse/CODE-REVIEW-2026-10-27.md; items 1, 3, 7, 7b, 9, 10 + the Office Square item are LIVE since the night of 26–27 Oct): the 228 GB lidar-cache (delete or external drive), shared town data + town-cache across the six installs (symlinks, ~3.5 GB, ~120k files of GrowBig's 400k), moving the ~500 MB archived backup tarball off the server, item 2 (packed side files per town; plan in §6), the double towns download on first open, optional git history rewrite (filter-repo). Launch Thursday 29 Oct: site opens Wed evening, he queues emails Wed evening. |
| **4 Jan 2027 (charge 7 Jan)** | **reMarkable subscription charges Matthew on 7 Jan 2027** (personal; Matthew 18 Nov: "Make a note that I will be charged for remarkable subscription Janurary 7 2027"). A few days before, remind him so he can keep it or cancel before it bills. Amount not given. |
| **8 Dec** | **Traverse Google Workspace renews ~11 Dec** (M.Sharpe@TraversePlatforms.com). The trial lapsed 10 Nov evening (Google refused sign-ins, Prospect Desk paused at 838/1,211, G: dropped); Matthew paid for the month on 11 Nov. Remind him a few days before so it does not lapse again; ask him to check admin.google.com > Billing for the renewal date and that a card is on file (he is moving bills to credit card). |
| ~~10 Nov~~ | **8 Nov, Matthew checked: the Traverse Workspace trial runs to 10 Nov** and is fine for now. On 10 Nov ask whether it switched to a paid plan as he wanted. |
| ~~5 Nov~~ | **Traverse Google Workspace trial ends 7 Nov** (M.Sharpe@TraversePlatforms.com; Matthew 26 Oct). Remind Matthew to check admin.google.com > Billing: which plan it becomes and the price, before it charges. **Reminded 6 Nov morning; Matthew will check. Pop-up set for 6 Nov 7 pm (task "Reminder - Workspace trial", deletes itself). On 7 Nov ask whether he checked it.** |
| ~~20 Oct, first thing~~ | **DONE 19 Oct (connected 6:45 pm).** ~~SX-62 Facebook leads:~~ read the overnight check's "Facebook leads" line (or `ls sixfold-private/meta-setup.json` on the server: present = still waiting). **If CONNECTED:** tell Matthew how many form leads came in (the setup pulls 30 days, skips duplicates) and that Jen has them. **If still waiting:** ask Matthew whether the red "API access restricted" banner is still on the app dashboard; if so, he reports it to Meta developer support (? icon → Report a bug: account confirmed, the only other admin is the system user Pipeline). Remind him he can import the Leads Center CSV meanwhile. |
| **16 Oct, first thing** | **SX-62 Facebook leads blocked:** Meta put the developer account on hold ("Account confirmation needed: unusual activity"; Confirm Account errored on 15 Oct). Matthew confirms it (clean browser / phone app / retry). Then: turn the 5-min import back on if paused, pull the backlog since **14 Oct ~10 pm**, check Jen has them. Until then: Leads Center CSV → Pipeline, Import leads from Meta. |
| **16 Oct, first thing** | **SX-63 Morning email + Sixfold site form email:** the Contact@SixfoldColorado.com Gmail app password is dead (535, both servers; last morning email 7 Oct). Matthew makes a new app password, saves it in ~/.ssh; Claude puts it in both servers' api/config.php and sends a test. Ask whether the morning email should also go to Matthew. |
| **19 Oct** | ~~**365 app mailbox:**~~ **DROPPED 19 Oct (Matthew):** no forms@ seat. Jen sends aftercare by hand like the quotes and forms (Email it from my email / Text it / Copy); no-signature forms send no email; the app adds a mailbox automatically only if sixfold-private/a365-mail.json ever exists. Old item: add forms@aeration365.com in Squarespace (Google Workspace, Starter, about $7.32 a month; the company card was declined on 18 Oct). Allow 2-Step in admin.google.com, turn on 2-Step for forms@ only, make an app password, and save the address and password in `~/.ssh/a365-mail.txt`. Then Claude connects it (sixfold-private/a365-mail.json plus a reply-to of Jen), tests it, and resends the signed copies that never went out (Russ King and one other). ~~Also, before Brad's and Brandon's cards print: B.Long@ and B.McPherson@365Aeration.com don't exist yet.~~ **Done 19 Oct (Matthew):** both added as alternate emails on the main mailbox (they work at both domains through the alias domain), with Gmail filters labelling them For Brad / For Brandon so Jen answers in the right voice. A test email to each @365aeration.com address confirms it. Log the seat in the Spend Ledger. |
| **16 Oct, 6 pm** | Check the Google Drive backup ran by itself (14 + 15 Oct failed: Drive did not restart after a reboot; script now starts it). |
| **3 Oct** | **SX-1b(2)** — ask Matthew for the PPE counts and sizes back from Brandon and Brad |
| **7 Oct** | **SX-3a** — last safe signing day for Kara to keep the 12 Oct start |
| ~~8 Oct~~ | ~~SX-11 Karen on Nextdoor, SG-5 pull WhatsApp again~~ — both done 2026-10-08 |
| ~~9 Oct~~ | ~~SX-3b Brian Skelton's signing day~~ — signed (confirmed 2026-10-08) |
| **12 Oct** | Kara's aeration job |
| **15 Oct** | Brian Skelton's aeration job (SX-3b) |
| **late Oct** | **SX-1b(3)** — if the snow blower is still unconfirmed, there is time to rent or subcontract; in December there is not |
| ~~1 Nov~~ | ~~Kara's first monthly payment · 19 Nov first monthly visit~~ **REMOVED 8 Nov (Matthew): Kara is no longer doing monthlies with Sixfold.** |
| **18 Nov** | **Surge Search Console check** (site launched 11 Nov; sitemap https://surgeftw.com/sitemap.xml submitted, domain property verified by DNS TXT): ask Matthew for a screenshot of Indexing > Pages. Old WordPress URLs as "Page with redirect" are expected; flag any new page that is 404 or server error. Also the next-day log check (api/submissions.log, no php_errorlog) if not done 12 Nov. |
| **15 Nov** | **TR-59 — Google Search Console check** (set up 8 Nov): remind Matthew to look at Indexing > Pages and Performance, or ask him for screenshots. |
| **4 Nov, then every 2 weeks** (18 Nov, 2 Dec, 16 Dec…) | **SG-7 — Surge blog update due.** Remind Matthew; offer a draft post (Surge voice spec + RESTRICTED.md first; draft only). |
| **early Jan 2027**, then every quarter (Apr, Jul, Oct) | **SX-33 — re-pull the county parcel records** and rebuild the door lists, so a house that sold shows "new owner since" and the old owner's phone, email and notes are set aside (SX-35, built 2026-10-03). Matthew 2026-10-03: quarterly, as a reminder rather than automated. Run the gate (DEPLOY-ROUNDS.md "Refreshing the door lists") |

**⚑ These are written here on purpose.** Session-scheduled reminders do not survive the
session — the register does, and it is read at the start of each one.

## Suggested order — refreshed 2026-10-01

**⚑ Stale in places as of the 2026-10-06 tidy-up — the lines are kept as written.** Since 2026-10-01:
SX-9e, SX-2b and SX-9d are done (see their lines), so "cheap, and they close gaps" and "partly done"
below no longer apply to them; SX-3b (Brian, sign by 9 Oct) and SX-55 (Training + calendar upload) are
new and belong in "this week".

**This week, because they expire or someone is waiting:**

| | Why now |
|---|---|
| **SX-3a** | Correct the DocuSign tags **before Kara signs** — impossible afterwards. Signing by **7 Oct** keeps the 12 Oct job |
| **P-1** | A counterparty is waiting, and it is the highest-consequence item here |
| **SG-5** | Chat history disappears on someone else’s schedule. Nothing else on this list does |
| **SX-10** | One phone call, and the ads and lawn quotes rest on the answer |
| **SX-11** | Dated: **8 October**. A fixed day, not a deadline |

**Next, because everything else sits on them:** SX-1b → SX-2 → SX-3 · X-1 → X-4

**Cheap, and they close gaps the last three days opened:** SX-2b (one source or four steps
every reprice), the chipper-hire guard inside SX-1b(1), SX-9e.

**Share one dependency** — a single-ink mark: SX-5, SX-6, SX-7. Much less work together than apart.

**Last, both need data that does not exist yet:** X-8, SX-8.

**Done 2026-09-29/30:** SX-1, SX-9a, SX-9c, X-2. **Done 2026-09-30/10-01:** SX-2a, SX-4b, SX-9, SG-5, SX-9d.

**Partly done, deliberately not ticked — the list should not flatter:** SX-9d (decided, not
executed) · SX-1b (two of three answered; PPE still open) · SX-3a (envelope fixed and the
spoken notice given; waiting on her signature) · SX-2 (reference set settled, item is wider)
· P-1 (drafted and audited, not signed).

**Reconciled against the commits 2026-10-01.** Eight commits had landed since the register was
last touched and none of them were on it. What changed: SX-2a ticked; SX-2 was three versions
stale; SX-2b and SX-9e are new, both split out of work that shipped with a decision left over;
SX-1b(1) and SX-9c's open flags were answered by checks that had already been run.

- [x] **31 Dec: Active Nutrition consulting page rebuilt (d6c48a19, live):** one Consulting > Active Nutrition tile; score tiles + trends, website health, consulting-only game plan (19 items, states, DFY tags), what she's shared, meeting notes, documents, printable report for Angelica. Matthew only.
- [x] **31 Dec: email preview images fixed** (Outbox oaAbsBase, 2eb49eda): approval previews showed the tagline/logo broken; Peak 59 emails + Traverse 6 checked, 0 broken. Traverse email folder (emails-e0c051) updated to current code; sending stays off.
