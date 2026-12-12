# Zenith and Sky Vending: the desk send (DRAFT, nothing sent)

11 December 2026. Matthew: "send this out in our desk system. So create a company for them add their info and start the process. However how I want this to work is I want to by pass the depost, by pass the welcome email and immediately send them the contract. And then once they sign it will send to tyler and he will counter sign then we will send an ach for the 2400."

**Status: staged on the live Peak desk, NOT sent.** One command sends the contract email (below). Nothing has gone to Zenith, Tyler or anyone else.

- Card: **Zenith and Sky Vending LLC** (kind: Vendor), card id `9b7e349a2f`
- Proposal: `d12b4b55a8e`, one line "Launch Period fee", $2,400 once, pay in full, no deposit
- Agreement: the v8 text word for word (`zenith-and-sky-placement-agreement-v8.html`, converted by `make-zenith-desk-agreement.cjs`, which checks all 2,009 words against the HTML). Only the signature block's blank lines and labels (PRINT NAME, TITLE, SIGNATURE, DATE, and the pre-typed "PRINT NAME: Akash Mainali" / "TITLE: Owner-Operator") are left to the signing page, which takes both parties' names, titles, dates and signatures and prints them on the PDF.
- Countersigner for this deal only: Tyler Somogye, General Manager, tylersomogye@peakpickleball.us

## The send command (run on the server, only on Matthew's go)

```
bash ~/jarvis/bin/sg.sh trav 'cd ~/www/traverseplatforms.com/public_html/peak-desk-28d38d/api && php desk.php as "Matthew Sharpe" ctsend --go "<Matthew'"'"'s words for this send>" < ~/zf/ctsend.json'
```

`~/zf/ctsend.json` on the server holds the proposal id, its version and Zenith's details (legal name, address, Akash Mainali, Owner-Operator, zenithandskyvending@gmail.com, (719) 355-8610, billing email the same Gmail). His words are kept on the contract and in the deals log.

## 1. What Zenith gets when it is sent

From: partnerships@peakpickleball.us (the desk email, as Matthew Sharpe)
To: zenithandskyvending@gmail.com
Subject: **Your Machine Placement Agreement with Peak Pickleball to sign**

```
Hi Akash,

Here is the Machine Placement Agreement between Zenith and Sky Vending LLC and Peak Pickleball to review and sign.

Review and sign it here:
https://links.peakpickleball.us/sign/?c=<contract>&token=<token>

On that page you can fill in or correct your company’s details before you sign. The link works until January 10, 2027.

If anything looks wrong, reply to this email.

Thanks,
Matthew Sharpe
Peak Pickleball Partnerships
(303) 596-9515
partnerships@peakpickleball.us

Peak Pickleball, 1730 Briargate Blvd, Colorado Springs, CO 80920
```

(The expiry date is 30 days from the day it is sent; January 10, 2027 if it goes today.) The link is made at the moment of sending (links.peakpickleball.us/sign/?c=...&token=...), lasts 30 days, and is never an attachment.

**The signing page** (screenshot: `/tmp/claude-1000/s/112285916551/scratchpad/zenith-sign.png`): Peak's logo; "Machine Placement Agreement: Zenith and Sky Vending LLC"; "Sent by Matthew Sharpe at Peak Pickleball on <date>. This link works until <date>."; a box "$2,400 one-time Launch Period fee (Section 5), paid to Peak Pickleball"; the full v8 text with its headings in capitals and every numbered section (incl. 6A and 16A) with its bold lead-in; the "entered into as of the ___ day" blank and the "Operational Start Date ___ / Vendor Initials ___ / Location Initials ___" line left blank as written; then their details (legal name, website (optional), billing address, signer's name and title, billing email, phone), prefilled; type your full name; "Type it for me" or "Draw it"; "I agree to this agreement for Zenith and Sky Vending LLC, and that my typed name and the signature above (drawn or typed) are my signature."; Sign the agreement. No Sponsorship Terms tick, no logo upload, no package or sponsorship wording outside the agreement's own text.

After they sign, the page says: "Signed. You have signed. Peak countersigns next, and you will get the final copy by email."

**PDF preview** (from the live desk, not signed): `/tmp/claude-1000/s/112285916551/scratchpad/zenith-preview.pdf`, 5 pages: the full v8 text, then the Vendor and Peak details, then Signatures (For the Vendor: Akash Mainali, Owner-Operator; For Peak Pickleball: Tyler Somogye, General Manager).

## 2. What Tyler gets once Zenith signs

From: Peak Partnerships (Peak's own Microsoft mailbox, as for Angelica and Natalie)
To: tylersomogye@peakpickleball.us
Subject: **Countersign: Zenith and Sky Vending LLC Machine Placement Agreement**

```
Hi Tyler,

Akash Mainali signed Zenith and Sky Vending LLC's Machine Placement Agreement with Peak Pickleball. It is final once Peak countersigns:
https://links.peakpickleball.us/sign/?cs=<contract>&token=<token>

The link works until <44 days after sending>.
```

(The "Or sign in the Peak app: Contracts." line is left out while Contracts in the Peak app is switched off, as it is now.) This goes to Tyler for this deal whatever the desk's own Peak's-signature setting says. Matthew also gets the desk alert "Signed by Akash Mainali: Zenith and Sky Vending LLC, $2,400. Waiting on Tyler Somogye to countersign".

Tyler's page has his name and "General Manager" filled in, the agreement as Zenith signed it, a signature box and "I agree to this agreement for Peak Pickleball ...", Countersign.

## 3. What Zenith gets once Tyler countersigns

At that moment the desk makes one QuickBooks invoice for $2,400 (line: "Peak Pickleball Machine Placement Agreement, the Launch Period fee (Section 5)"; not emailed by QuickBooks) and sends the signed copy. No welcome email, no receipt.

From: partnerships@peakpickleball.us (Peak Partnerships)
To: zenithandskyvending@gmail.com
Subject: **Your signed Machine Placement Agreement with Peak Pickleball**

```
Hi Akash,

Thank you for signing. Here is the signed Machine Placement Agreement between Zenith and Sky Vending LLC and Peak Pickleball (PDF):
https://links.peakpickleball.us/sign/?pdf=<contract>&token=<token>

Under the agreement, Zenith and Sky Vending LLC pays Peak Pickleball the one-time Launch Period fee (Section 5) of $2,400. You can pay it by ACH from your bank account. Set it up here (your bank details go straight to Intuit, Peak's payment processor; Peak never asks for them by email):
https://traverseplatforms.com/peak-autopay/?d=d12b4b55a8e&token=<token>

The $2,400 is taken from your bank account once, after you set it up.

Signed <date> by Akash Mainali, and countersigned <date> by Tyler Somogye for Peak Pickleball.

Thanks,
Peak Partnerships
Peak Pickleball
partnerships@peakpickleball.us
(719) 377-4725

Peak Pickleball, 1730 Briargate Blvd, Colorado Springs, CO 80920
```

**The signed PDF:** Peak's logo, "MACHINE PLACEMENT AGREEMENT", Zenith and Sky Vending LLC, the reference; the full v8 text; Signatures: "For the Vendor: Zenith and Sky Vending LLC", Akash's signature, "Akash Mainali, Owner-Operator · zenithandskyvending@gmail.com", signed online <date and time> with IP and device; "For Peak Pickleball", Tyler's signature, "Tyler Somogye, General Manager", countersigned <date and time> with IP and device.

**The ACH page** (traverseplatforms.com/peak-autopay/): "Autopay for Zenith and Sky Vending LLC"; "Pay the Launch Period fee (Section 5) under Zenith and Sky Vending LLC's Machine Placement Agreement with Peak Pickleball by bank payment (ACH). It is taken from your bank account once, and you get no invoice to pay by hand."; one row: "<the day they set it up> (the Launch Period fee (Section 5)) $2,400"; bank details (straight to Intuit); the authorization they tick:

```
I authorize ST4C Holdings LLC dba Peak Pickleball ("Peak") to debit the bank account I entered above by ACH for this payment under Zenith and Sky Vending LLC's Machine Placement Agreement with Peak, signed on <date>:
- <the day they set it up>: $2,400 (the Launch Period fee (Section 5))
The debit is made on or after the date above (a weekend or bank holiday moves it to the next business day). This authorization covers only the payment listed above. I can cancel it by emailing partnerships@peakpickleball.us at least 3 business days before the payment date. Cancelling doesn't cancel what is owed under the agreement. If the debit is returned, Peak may try it once more, 3 days later, and will tell me. I confirm that I may approve debits from this account for Zenith and Sky Vending LLC.
```

The daily ACH run then pulls the $2,400 once by eCheck against that invoice and records the payment in QuickBooks.

## For Matthew to decide

1. **When the $2,400 is pulled.** Section 5 says it is "due within seven (7) business days after the Operational Start Date". The ACH as built is pulled at the next daily run after Akash sets it up, which may be before the machines are in. If you want it to wait for the start date, say so and it can be held until a date you give.
2. **The QuickBooks product.** The desk has no product set for invoices, so it uses the one whose name has "sponsor" in it. The line's description names the Machine Placement Agreement and the fee, but the product name on the invoice may say sponsorship. If you want a "Vending placement" product, add it in QuickBooks and say which.
3. **Billing email.** The agreement gives one email; billing email is set to the same Gmail. Akash can change it on the signing page.
4. **The blanks.** The "entered into as of the ___ day of ___, 20__" line and the Operational Start Date / initials line stay blank, as written; the dated signatures carry when each party signed.
5. **The $1,000 a month from month 4 and the profit share** are not on the desk; only the $2,400 is.

## Fact-check log

- Verified against `zenith-and-sky-placement-agreement-v8.html`: every word of the agreement in order (script check, 2,009 words); party names, addresses, phones and emails as in its signature block; $2,400 Launch Period fee (Section 5).
- Verified on the live server (11 Dec): ACH master switch on (Matthew, 7 Dec), QuickBooks connected in production with the Payments scope, reCAPTCHA keys present, so autopay is open; Peak's signature setting is "a person countersigns" with Tyler; Online signing live is off (only Matthew's own login and the early list may send, so the send goes as Matthew with his words); desk emails on; Matthew's desk signature as quoted.
- Live setup run 11 Dec ~8:46 pm MT: data backed up first (~/upload-backups/peak-desk-data-before-zenith-flow-20261211.tgz); the desk's prep of the send matched the agreement text exactly (sameText true); PDF preview printed (5 pages).
- Not verified: Akash's billing email (assumed the agreement's Gmail).

---

## 11 December 2026, late: the $1,000 a month by ACH from month 4 (build 2026-12-11.6)

Matthew: "make sure its an ach payment that will automatically withdrawl starting on the 4th month date at the fixed rate $1000 if thats possible". Asked what month 1 counts from, he chose the Operational Start Date: "if the contract says that then thats what they agreed to".

v8 §6: "Starting in Month 4 following the Launch Period and for the rest of the twelve (12) month Initial Term, Vendor shall pay Location a flat monthly fee of One Thousand Dollars ($1,000.00) ... due on the seventh (7th) day of each calendar month via ACH ... (prorated for any partial month)." Matthew: a fixed $1,000, no proration.

**How the dates are counted:** month 4 begins 3 months after the Operational Start Date; the first payment is the first 7th on or after that day, then the 7th of each calendar month, nine in all (months 4 to 12). Example: start date 15 January 2027 → 7 May 2027, 7 June, 7 July, 7 August, 7 September, 7 October, 7 November, 7 December 2027, 7 January 2028. Start date 1 January 2027 → 7 April to 7 December 2027.

**Who sets the start date:** Matthew, Tyler or Brandon, once every machine is installed, powered, connected, stocked and operational: on Contracts (the Peak app's Contracts tile, the Zenith card: "Set the start date") or on the proposal in the desk (the Monthly Placement Fee box). Changing it later moves every date not yet paid; a paid (or invoiced, sent, returned) one never moves. Each set or change sends Zenith one email (below).

### The authorization words on the ACH page (Zenith signs, then Tyler countersigns, then this)

The signed-copy email's payment paragraph becomes:

```
Under the agreement, Zenith and Sky Vending LLC pays Peak Pickleball the one-time Launch Period fee (Section 5) of $2,400, and then the Monthly Placement Fee (Section 6): $1,000 on the 7th of each month for months 4 to 12 of the Initial Term, counted from the Operational Start Date. You can pay both by ACH from your bank account. Set it up here (your bank details go straight to Intuit, Peak's payment processor; Peak never asks for them by email):
https://traverseplatforms.com/peak-autopay/?d=d12b4b55a8e&token=<token>

The $2,400 is taken from your bank account once, after you set it up. Each $1,000 is taken on its date; Peak emails you the exact dates once the Operational Start Date is set.
```

The ACH page lists "<the day they set it up> (the Launch Period fee (Section 5)) $2,400" and "Then $1,000 on the 7th of each month for months 4 to 12 of the Initial Term, counted from the Operational Start Date (9 payments; Peak emails you the dates once the start date is set) $1,000 each", and the words they tick:

```
I authorize ST4C Holdings LLC dba Peak Pickleball ("Peak") to debit the bank account I entered above by ACH for these payments under Zenith and Sky Vending LLC's Machine Placement Agreement with Peak, signed on <date>:
- <the day they set it up>: $2,400 (the Launch Period fee (Section 5)), once
- $1,000 on the 7th of each month for months 4 to 12 of the Initial Term, counted from the Operational Start Date: 9 payments of the Monthly Placement Fee (Section 6). Peak emails me the exact dates once the start date is set.
Each debit is made on or after its date (a weekend or bank holiday moves it to the next business day). This authorization lasts until these payments are made. If the Operational Start Date is changed, the dates not yet paid move with it, and Peak emails me the new dates. I can cancel it by emailing partnerships@peakpickleball.us at least 3 business days before a payment date. Cancelling doesn't cancel what is owed under the agreement. If a debit is returned, Peak may try it once more, 3 days later, and will tell me. I confirm that I may approve debits from this account for Zenith and Sky Vending LLC.
```

(If the start date is already set when they open the page, the second line instead ends "The Operational Start Date is <date>, so the dates are: <the nine dates>.")

**If Zenith set up ACH for the $2,400 before this build went live** (authorization for the $2,400 only): the same autopay link then shows "Authorize the monthly payments": what is on autopay so far, the nine payments, and these words (no bank details again; the bank on file is used):

```
I authorize ST4C Holdings LLC dba Peak Pickleball ("Peak") to debit the bank account ending <last 4> that Peak already has on file by ACH for the monthly payments under Zenith and Sky Vending LLC's Machine Placement Agreement with Peak, signed on <date>:
- $1,000 on the 7th of each month for months 4 to 12 of the Initial Term, counted from the Operational Start Date: 9 payments of the Monthly Placement Fee (Section 6). <the dates, or: Peak emails me the exact dates once the start date is set.>
Each debit is made on or after its date ... (the same cancel and returned-debit words as above)
```

Nothing is pulled for the monthly payments until they tick that. Both authorizations are kept (name, title, time, IP, device, exact words).

### The start-date email (automatic, when the start date is set)

From: partnerships@peakpickleball.us (Peak Partnerships), Matthew copied when the contract settings copy him
To: zenithandskyvending@gmail.com
Subject: **Your monthly payment dates: Machine Placement Agreement with Peak Pickleball**

```
Hi Akash,

The Operational Start Date under the Machine Placement Agreement between Zenith and Sky Vending LLC and Peak Pickleball is January 15, 2027.

Under Section 6, the Monthly Placement Fee of $1,000 is due on the 7th of each month for months 4 to 12 of the Initial Term. These are the nine dates:
- May 7, 2027
- June 7, 2027
- July 7, 2027
- August 7, 2027
- September 7, 2027
- October 7, 2027
- November 7, 2027
- December 7, 2027
- January 7, 2028

Each $1,000 is taken by ACH from your bank account ending <last 4> on its date (a weekend or bank holiday moves it to the next business day), as you authorized.

If anything looks wrong, reply to this email.

Thanks,
Peak Partnerships
Peak Pickleball
partnerships@peakpickleball.us
(719) 377-4725

Peak Pickleball, 1730 Briargate Blvd, Colorado Springs, CO 80920
```

The paragraph before "If anything looks wrong" depends on where ACH stands:
- authorization covers the $2,400 only: "Your ACH authorization so far covers the Launch Period fee (Section 5) only. To have these taken by ACH from the same bank account, authorize them here:" + the autopay link;
- no ACH set up yet: "You can pay them by ACH from your bank account. Set it up here (your bank details go straight to Intuit, Peak's payment processor; Peak never asks for them by email):" + the autopay link;
- ACH cancelled: "Peak will send an invoice for each one."

If the start date is changed: subject "Your new monthly payment dates: ...", first paragraph "... is now <new date> (it was <old date>), so the dates below replace the ones we sent before.", paid dates marked "(paid)".

### QuickBooks

Each $1,000 gets its own invoice on its due day (made by the daily ACH run, not emailed by QuickBooks), line: "Peak Pickleball Machine Placement Agreement, Monthly Placement Fee (Section 6), May 2027 (autopay by ACH)", then the eCheck against it and the QuickBooks payment, as for every autopay payment.

### Fact-check log (this section)

- Verified against v8 §6 (as quoted in Matthew's brief): $1,000 flat, the 7th of each calendar month, months 4 to 12 of the Initial Term, via ACH; the Initial Term counted from the Operational Start Date. "Prorated for any partial month" is in the agreement; Matthew chose a fixed $1,000 (no proration) and it is built that way. Flag: the agreement's proration wording and the fixed $1,000 differ for a partial month; it is his call.
- Date rule checked in code and tests: 15 Jan 2027 → 7 May 2027 … 7 Jan 2028; 1 Jan 2027 → 7 Apr … 7 Dec 2027; 31 Oct 2026 → 7 Feb … 7 Oct 2027.
- Not changed: the agreement text, the contract already sent (ca22ba0c5ba), the ACH switch, sigMode, online signing.

## 12 December 2026: Akash's revisions (wording FINAL per Matthew 12 Dec; goes onto the SAME open link on his go)

Akash, Sat 12 Dec 8:18 am (desk Inbox): (1) 5% of Net profit, not sales; Net profit = total sales - cost of goods sold - all vending operating costs - monthly placement fee. (2) A discount on the monthly placement fee if Zenith finds Peak a sponsor (no amount). "After these changes are made, we are ready to sign."

Matthew, 12 Dec: profit share = **net profit over $4,000**, Akash's definition; the sponsor discount waits for Brandon's amount; then both go into the SAME contract (same signing link, not a new agreement) and it goes back to Zenith.

**6A as it will read** (only the profit wording changes; the rest of 6A as in v8):
> **6A. Profit Share.** In addition to the fees in Sections 5 and 6, starting in Month 4, Vendor shall pay Location a profit share of five percent (5%) of any Net Profit over Four Thousand Dollars ($4,000.00) per month from the Machines at the Premises (the "Profit Share"). "Net Profit" means total sales from the Machines at the Premises, less cost of goods sold, all vending operating costs, and the monthly placement fee.

**Sponsor discount (Brandon, via Matthew 12 Dec: "It will be 100 per month for every sponsor they refer thats on a 2 year contract"):**

**6B as it would read** (new section after 6A; bracketed parts wait on Matthew's answers, nothing added beyond Brandon's words until he picks):
> **6B. Sponsor Referral Credit.** For each sponsor Vendor refers to Location that signs a two (2) year sponsorship agreement with Location, the Monthly Placement Fee shall be reduced by One Hundred Dollars ($100.00) per month[, starting with the first Monthly Placement Fee due after that sponsor signs] [, for as long as that sponsor's agreement remains in effect] [. The Monthly Placement Fee shall not be reduced below zero ($0.00)]. [A sponsor counts as referred by Vendor only if Vendor introduced it to Location in writing before Location was already in contact with it.]

Open for Matthew (each bracket above):
1. Starts: the first fee after the sponsor signs, or after the sponsor's first payment to Peak?
2. Lasts: while that sponsor's 2-year agreement is in effect, or for the rest of Zenith's agreement?
3. Floor: the fee never goes below $0 (more than 10 referred sponsors), or a cap on the number of credits?
4. What counts as their referral: Zenith introduces them in writing first (so a sponsor Peak already talks to doesn't count)?
Also still open: Section 6 says $1,000 "prorated for any partial month": keep prorating, or flat $1,000 (asked earlier).

Before sending: Matthew's OK on the final wording; the open link (contract ca22ba0c5ba) moves to the new text at the same address with his words; the email back to Akash goes on his go.


### Final (Matthew 12 Dec, after Brandon)

Matthew: "Start it when our contract with zenith starts. Its last the duration of our agreement with zenith. and dont put anyhting about stacking in there ... And leave off what counts as referral that can be decided between tehm." Then: "do not make a new contract to and email it to them we should be able to adjust the current contract in the link theyve been sent". Proration: not answered, so Section 6 stays as sent.

> **6A. Profit Share.** In addition to the fees in Sections 5 and 6, starting in Month 4, Vendor shall pay Location a profit share of five percent (5%) of any Net Profit over Four Thousand Dollars ($4,000.00) per month from the Machines at the Premises (the "Profit Share"). "Net Profit" means total sales from the Machines at the Premises, less cost of goods sold, all vending operating costs, and the Monthly Placement Fee. [the rest of 6A unchanged]

> **6B. Sponsor Referral Credit.** For each sponsor Vendor refers to Location that signs a two (2) year sponsorship agreement with Location, the Monthly Placement Fee shall be reduced by One Hundred Dollars ($100.00) per month, starting on the Operational Start Date and continuing for the Term.

Word check against the live text: only these words change (diff run 12 Dec: 6A gains "Net" and the Net Profit sentence; 6B is new; 2,010 -> 2,082 words).

**How it goes on the same link:** new desk command `php desk.php ctcustomtext c25... ` (desk-contracts.php ctCustomText, 12 Dec): only Matthew, only an open link with an agreement of its own; the link keeps its address, the old words and their views stay in its history, the page shows "Updated <date>: <line>", the proposal's agreement takes the same words, nothing is emailed. Signing now also checks the words on the page are the current words (a page opened before the change must reload).

**Reply to Akash** (in his desk Inbox thread, from partnerships@ as Matthew, only on Matthew's go):

Subject: Re: Your Machine Placement Agreement with Peak Pickleball to sign

Hi Akash,

Both changes are now in the agreement, at the same link we sent you:

- Section 6A: the profit share is 5% of Net Profit over $4,000 a month. Net Profit is total sales less cost of goods sold, all vending operating costs, and the monthly placement fee.
- Section 6B (new): for each sponsor you refer to Peak that signs a two-year sponsorship agreement, the monthly placement fee goes down $100 a month, starting on the Operational Start Date and for the term of the agreement.

The page shows "Updated" at the top. Please read it through again before you sign.

Thanks,
