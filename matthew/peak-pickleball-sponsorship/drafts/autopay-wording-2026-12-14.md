# Autopay wording and moving sponsors over: APPLIED 15 Dec 2026 (drafted 14 Dec 2026)

**Applied 15 Dec 2026** (Matthew: "Bank only" and "Yes, do all of it"), for NEW agreements only, bank only (ACH after the deposit, no card):
the desk's one-page agreement is a new template version, Scott's full agreement a new "full" version
(contracts/sponsorship-agreement-FULL-TEMPLATE-2026-12-15.txt), and the Sponsorship Terms a new version dated 15 December 2026
(terms-site/2026-12-15.html, contracts/sponsorship-terms-2026-12-15.md; section 2.1 only). Signed agreements and links already sent keep the
version they went with (each contract keeps its template version `tv` and its Terms). The wording as applied is under "As applied" below;
the suggestions further down are the 14 Dec draft, kept as they were (they said "bank account or card"; Matthew chose bank only).

## As applied (15 Dec 2026)

1. One-page agreement, payment section:

> - Autopay: The deposit can be paid any way Peak accepts. Peak invoices every payment after the deposit through QuickBooks, on its due date
>   (every 28 days), payable by bank transfer (ACH) only. Sponsor sets up autopay on the first of those invoices (the "Set up autopay" box on
>   QuickBooks' payment page), so QuickBooks pays each later invoice from Sponsor's bank account on its due date. Peak never asks for bank
>   details by email. Sponsor can turn autopay off in QuickBooks or by emailing partnerships@peakpickleball.us; turning it off doesn't cancel
>   the payments owed under this agreement, and Sponsor then pays each invoice by bank transfer (ACH) by its due date.

2. Sponsorship Terms dated 15 December 2026, 2.1, last sentences:

> Every payment after the first is invoiced through QuickBooks and paid by bank transfer (ACH). Sponsor sets up autopay on the first of those
> invoices, so QuickBooks pays each later one from Sponsor's bank account on its due date. Peak will never ask for bank details by email.

3. Full agreement, 2.1:

> All payments are invoiced through QuickBooks. The deposit can be paid any way Peak accepts; every payment after it is paid by bank transfer
> (ACH) through autopay, which Sponsor sets up on the first of those invoices.

4. Zenith's Machine Placement Agreement: unchanged (as suggested).

On the server (15 Dec): one-page agreement = template version 8, Scott's full agreement = version 9 (the new close), Terms 2026-12-15 published
at the long dated address and set for new contracts. Open links (Castle Rock c25ddb12446, Traveling Toms c07c6ed59cd) stay on version 6 and
the 10 December Terms; signed ones keep theirs.

## Move-overs done (15 Dec 2026)

- **Active Nutrition (dabc14738db): made.** QuickBooks repeating invoice Id 10603, "Active Nutrition Protein Smoothie Bar sponsorship
  dabc14738db", customer 475, $1,500, every 4 weeks on Wednesday from 6 Jan 2027, 17 times, ACH on, card off, QuickBooks emails each one to
  the billing email on the agreement. Read back from QuickBooks the same day.
- **Lux & Lav Aesthetics (d3348bf3da6): NOT made, waiting on Matthew.** The desk links no QuickBooks customer for this deal and none is named
  "Lux & Lav Aesthetics", so the desk would have added a new customer. Their 2 Dec $1,000 card payment is Sales Receipt 1232 on customer
  "Ball, Natalie" (company field "Elke", no email on file). Which customer the invoices go on is Matthew's (or Nathan's) call; then
  `php desk.php dealrecur d3348bf3da6 --preview` and `--go`. Due: 5 × $1,000 every 28 days from 30 Dec 2026.

---

## The 14 Dec draft (as written then)

On 14 Dec nothing here was live. The agreement texts and the Sponsorship Terms are signed legal text, so the desk change left them alone. This file
has the suggested new wording for Matthew (and Tyler, who owns the agreement) to approve, and what each existing deal would need to move
to QuickBooks' own autopay. Matthew decides each one; nothing has been sent, invoiced or charged.

## What changed on the desk (already built, 14 Dec)

- The desk's own bank pulls (the API eCheck) are off. Nothing can be taken from a sponsor's bank through the desk.
- Sponsors now hear: "You'll get your invoices from QuickBooks. Open the first one and tick Set up autopay, and QuickBooks will pay each one
  for you." That line is in the signed-copy email, the welcome email's payment line, the start-date email (Zenith-type agreements), the
  desk's pay-link email and the old autopay link page.
- QuickBooks' later invoices (the rest of the first payment, the balance, the repeating invoices) now allow card as well as bank, because
  QuickBooks' autopay takes either. This reverses the 7 Dec "ACH only after the deposit" rule. If Matthew wants ACH only again, it is one
  setting in the code (QB_CARD_REST in app/api/desk-qbo.php).

## Agreement wording that still says Peak pulls from the bank (left as it is)

### 1. The desk agreement template now in use (version 6, also contracts/sponsorship-agreement-DESK-TEMPLATE.txt), payment section

Now:

> - ACH autopay: The deposit can be paid any way Peak accepts. Every payment after the deposit is deducted automatically by ACH from
>   Sponsor's bank account every 28 days. Peak sets this up; Sponsor only adds its bank account once through the secure link Peak sends
>   (Peak never asks for bank details by email). By signing, Sponsor authorizes these ACH debits until every payment under this agreement
>   is made. Sponsor can cancel the authorization by emailing partnerships@peakpickleball.us at least 3 business days before a payment
>   date. Cancelling doesn't cancel the payments owed under this agreement.

Suggested:

> - Autopay: The deposit can be paid any way Peak accepts. Peak invoices every payment after the deposit through QuickBooks, on its due
>   date (every 28 days). Sponsor sets up autopay on the first of those invoices (the "Set up autopay" box on QuickBooks' payment page), so
>   QuickBooks pays each later invoice from Sponsor's bank account or card on its due date. Peak never asks for bank or card details by
>   email. Sponsor can turn autopay off in QuickBooks or by emailing partnerships@peakpickleball.us; turning it off doesn't cancel the
>   payments owed under this agreement, and Sponsor then pays each invoice by its due date.

### 2. The Sponsorship Terms (10 Dec 2026 version), section 2.1, last two sentences

Now:

> Every payment after the first is made by ACH autopay from Sponsor's bank account, set up through the secure link Peak sends. Peak will
> never ask for bank details by email.

Suggested:

> Every payment after the first is invoiced through QuickBooks. Sponsor sets up autopay on the first of those invoices, so QuickBooks pays
> each later one on its due date. Peak will never ask for bank or card details by email.

A new Terms version is a setting on the desk (More, Proposals): links already sent keep theirs.

### 3. The full agreement (template version 7, Scott's long form), 2.1

Now: "All payments must be made through ACH autopay."

Suggested: "All payments are invoiced through QuickBooks and paid by autopay, which Sponsor sets up on the first invoice."

### 4. Zenith and Sky Vending's Machine Placement Agreement (signed 12 Dec)

Section 6 says the Monthly Placement Fee is due "via ACH, business check, or mutually agreed electronic payment". QuickBooks' invoice with
autopay fits that wording as it is, so no change is needed. Their signed ACH authorization on the desk's autopay page stays on record; the
desk takes nothing under it now.

## Existing deals: what each would need to move over (Matthew decides)

Read from the live desk and Peak's QuickBooks on 14 Dec (read only).

| Sponsor | Where it stands | To move over |
|---|---|---|
| Zenith and Sky Vending LLC (d12b4b55a8e) | Signed 12 Dec. The $2,400 Launch Period fee is QuickBooks invoice Id 10594, no number yet, emailed, unpaid (they viewed it twice). Their desk autopay is on but paused; nothing more will be taken. The $1,000 monthly fee (9 payments, the 7th of each month from month 4) waits on the Operational Start Date, not set. | 1. Nathan numbers invoice 10594 (see below). 2. Remind Zenith to pay 10594 from QuickBooks' email and tick Set up autopay there. 3. Once the Operational Start Date is set, tap "Make the repeating invoice in QuickBooks" on the proposal (one monthly invoice on the 7th, 9 times; QuickBooks emails each). They tick autopay on its first invoice. 4. Optional: tell them their bank details given on the desk page are no longer used. |
| Active Nutrition Protein Smoothie Bar (dabc14738db) | Signed 11 Dec. Deposit $750 (invoice 10562) and the rest of the first payment $750 (invoice 10584) are both paid in QuickBooks (neither has a number). The 17 later payments of $1,500 every 28 days from 6 Jan 2027 were held back for the desk's autopay, which they never set up. | Tap "Make the repeating invoice in QuickBooks" on the proposal (17 × $1,500 every 4 weeks from 6 Jan). They tick Set up autopay on the first one. If nobody does anything, the desk's 7 Dec fallback makes the same repeating invoice by itself on 4 Jan 2027 (two days before the first payment). Nathan numbers 10562 and 10584. Note: the desk hasn't marked 10584 paid yet; it shows paid in the new QuickBooks invoices box. |
| Lux & Lav Aesthetics (d3348bf3da6) | Signed 9 Dec. First $1,000 paid by card on 2 Dec. Nothing is set up for the other 5 × $1,000 (every 28 days from 30 Dec): no repeating invoice, no autopay. | Tap "Make the repeating invoice in QuickBooks" before 30 Dec (5 × $1,000 every 4 weeks from 30 Dec). They tick Set up autopay on the first one. |
| Traveling Toms (de6b39b6e81) | Not signed. First $1,250 paid on a QuickBooks invoice Nathan made. Plan: $750 then $1,000 (from 29 Dec). | Nothing until they sign. Signing makes the repeating invoices as usual now (QuickBooks route). |
| Castle Rock Hormone Health (d760467075f) | Not signed. $1,500 recorded paid (other). Plan: 24 × $3,000. | Nothing until they sign; then the same as above. |

## Invoices the desk made with no number (Peak's books: Nathan numbers them; the desk didn't change them)

| QuickBooks Id | Customer | Amount | State on 14 Dec |
|---|---|---|---|
| 10562 | Active Nutrition Protein Smoothie Bar | $750.00 | paid |
| 10584 | Active Nutrition Protein Smoothie Bar | $750.00 | paid |
| 10594 | Zenith and Sky Vending LLC | $2,400.00 | unpaid, emailed |

Peak's highest invoice number on 14 Dec was 1234 (invoice Id 10599). Every invoice the desk makes from now on takes the next number.

## Fact-check log

- Verified (read-only queries of Peak's QuickBooks, 14 Dec): custom transaction numbers are on (Preferences, SalesFormsPrefs.CustomTxnNumbers
  true); 192 invoices, the highest number 1234; exactly three without a number (the table above); invoices QuickBooks makes from Peak's
  repeating templates get numbers by themselves (the 1 Dec ones are 1222 to 1230, each with a RecurDataRef); the templates carry none.
- Verified (the live desk's deals, 14 Dec): each deal's plan, payments and autopay state in the table above.
- The agreement texts quoted are the live desk's template versions 6 and 7, the Terms file of 10 Dec, and Zenith's signed custom text.
- Not verifiable from the desk: whether a sponsor has ticked Set up autopay. QuickBooks' Accounting API has no field for it; it shows in
  QuickBooks (the invoice's activity, "Autopay scheduled").
- Unresolved: whether repeating invoices made through the API offer "Set up autopay" in the customer's email the same way ones made in
  QuickBooks do (the 14 Dec report asked Nathan to check one). Nathan says Autopay is enabled for every invoice sent.
