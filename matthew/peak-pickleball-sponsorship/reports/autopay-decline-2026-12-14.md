# Autopay decline, 14 Dec 2026: diagnosis and fix plan

Zenith & Sky's first autopay pull ($2,400, invoice 10594) was declined by Intuit on 14 Dec. This note covers what happened, what we can
and can't know, and the options. Nothing about how money moves has changed. Zenith's autopay stays paused (ach.paused, set by hand) and
invoice 10594 went out from QuickBooks for them to pay directly.

## What happened (from the desk's log and Intuit's own records, read 14 Dec)

- 13 Dec, 3:49 pm MT: Zenith set up autopay on Peak's page. The browser sent the bank details to Intuit's token endpoint. The server
  saved them on QuickBooks customer 477 (createFromToken). Intuit's bank account record: BUSINESS_CHECKING, inputType KEYED,
  verificationStatus NOT_VERIFIED.
- 14 Dec, 6:00 am MT: the daily run sent `POST /quickbooks/v4/payments/echecks` with `{amount: "2400.00", bankAccountOnFile, paymentMode:
  "WEB", description}`. Intuit answered with HTTP 201 and status DECLINED in the same second.
- A `GET` on that eCheck (10ap9teudl3e) shows: status DECLINED, paymentMode **CCD** (Intuit changed our WEB itself), bankAccount
  BUSINESS_CHECKING / KEYED, an empty `context.deviceInfo`, `clientMetadata.isPartnerFunded: false`, and no authCode. **There is no
  reason field.** Intuit's eCheck object has none (its SDK lists id, created, authCode, status, amount, bankAccount, token,
  bankAccountOnFile, context, paymentMode, description, checkNumber).
- This was Zenith's first payment of any kind. It had no deposit, so it is not a case of "the same bank worked for the deposit".
- Bank payments through Intuit's hosted invoice page do work for Peak. Since 16 Nov, QuickBooks has recorded six "QuickBooks
  Payments-Bank" payments (TxnSource EInvoice) of $500 to $2,500, including $2,500 on 4 Dec and $2,000 on 1 Dec. So Peak's merchant
  account takes bank payments, and $2,400 is not over a limit on that channel.

## Diagnosis

1. **This is Intuit's own decision, not a bank return.** A return (NSF, closed account and so on) comes back from the ACH network a day
   or more later, and the eCheck would start PENDING. A DECLINED status in the same second means Intuit's own checks refused it
   before anything went to the bank. QuickBooks' customer-facing message for this kind of decline reads "declined because the bank
   account is incorrect, or there is a security concern". Intuit's moderators have never given a reason publicly; they send merchants
   to QuickBooks Payments support.
2. **The WEB/CCD mismatch is real but probably not the cause.** Under NACHA, WEB is for consumer accounts and CCD for business accounts.
   Intuit's Payments SDK allows exactly those two (`PaymentModeType { WEB, CCD }`). Intuit recorded this eCheck as CCD, so it mapped the
   business account itself. Our code should still send CCD for business accounts and stop relying on that.
3. **Most likely cause (a hypothesis Intuit has to confirm): Intuit's risk check refused a first-time, unverified, keyed business account
   on a merchant-started $2,400 debit, with no device information.** Everything Intuit could score was weak: a new account typed by
   hand (NOT_VERIFIED), no payer device or IP on the debit, the first transaction on the account, and a mid-size amount. The hosted
   invoice page is a different flow: the payer starts the payment themselves on Intuit's page, while signed in or with Intuit's own
   device signals. That matches why those payments go through. Intuit's public docs don't explain how this check scores a payment, and
   the Payments API v4 has no endpoint to verify a bank account (for example by micro-deposits).
4. **Other possible causes Intuit has to rule out:** Peak's merchant account not being cleared for API-initiated eChecks (only for
   invoice-page bank transfers), or a per-transaction limit for API eChecks. Unauthorized-merchant errors usually come back as an HTTP
   error (PMT-5001 "merchant doesn't support this payment method", PMT-3000 "merchant account could not be validated") rather than a
   201 DECLINED, which makes these less likely. Only Intuit can confirm either way.

### Request body check (desk-ach.php, achPull)

| Field | We send | Intuit | Note |
|---|---|---|---|
| amount | "2400.00" | required | fine |
| bankAccountOnFile | Intuit's id | one of bankAccount / token / bankAccountOnFile | fine |
| paymentMode | always WEB | WEB or CCD | **wrong for business accounts**: send CCD for BUSINESS_*, WEB for PERSONAL_* |
| description | text | optional | fine |
| checkNumber | absent | optional | not required for WEB/CCD |
| context.deviceInfo | absent | optional (id, type, ipAddress, macAddress, phoneNumber, lat/long, encrypted) | possibly scored by risk; we hold the authorizer's IP from setup |
| Request-Id header | per deal/payment/try | required | fine |

## How Peak can get the reason

- The API won't give it: a `GET /quickbooks/v4/payments/echecks/{id}` returns no reason, as above.
- **Nathan (or whoever owns Peak's QuickBooks Payments account) calls QuickBooks Payments merchant support** with: eCheck id
  10ap9teudl3e, created 2026-12-14 13:00:06 UTC, $2,400.00, customer "Zenith and Sky Vending LLC", and the question: "Why was this
  API eCheck declined at creation? Is the account cleared for API-initiated (CCD) eChecks? What's the per-transaction limit? Does a
  keyed, unverified business account need verification first?"
- In QuickBooks, Peak can look at the transaction under Sales / Payments, or the Payments transaction report. A community thread shows
  it as "Status: Declined, Response: Transaction Declined", with no further detail.
- To make this easier next time: the desk now logs Intuit's intuit_tid only on HTTP errors. It should log it on every eCheck create,
  so support can trace the exact call (see plan, step A2).

## Options

### (a) Fix the API eCheck (keeps the current design)
- Send `paymentMode` CCD for BUSINESS_CHECKING and BUSINESS_SAVINGS, and WEB for personal accounts.
- Add `context.deviceInfo.ipAddress` (the authorizer's IP, kept in ach.auth since setup), if Intuit says it helps.
- Log intuit_tid on every eCheck create.
- **Pros:** fully automatic, any schedule or amount, the desk keeps its own records.
- **Cons:** this alone may not fix the decline, because the cause is very likely Intuit's risk decision, which we can't see or
  control. It can't be tested without risking another real decline on a real sponsor (each one is a mark against the merchant
  account). It depends on Intuit support confirming the cause first.

### (b) QuickBooks' own recurring invoices with customer-enrolled Autopay (recommended)
- **What QuickBooks offers** (Intuit help article "Set up autopay for recurring invoices"): on a pay-enabled recurring invoice
  (QuickBooks Payments on), the customer opens the emailed invoice, selects "Set up autopay", signs in to or creates an Intuit
  account, and pays. From then on QuickBooks charges each invoice the template makes, card or bank (ACH), 3 days before the due date
  (or right away if it's due sooner). Limits: each invoice must total **$5,000 or less**, no daily interval, full amount only.
  Changing the template's amount, frequency, terms, payment options, email or customer name **cancels Autopay**. The customer can
  cancel; the merchant can pause or delete the series. On a decline QuickBooks emails the customer, who can update the details.
- **The desk already makes these templates.** "Take payment" (`qbRestRecurring`, desk-qbo.php) creates RecurringTransaction invoices
  with `AllowOnlineACHPayment: true` and `EmailStatus: NeedToSend`, every 4 weeks (or quarterly on the 1st). Every current plan fits:
  Lux & Lav 5 × $1,000, Active Nutrition 17 × $1,500, Zenith's $2,400 one-off. Autopay is the customer's switch on the emailed
  invoice. **The Accounting API has no field to turn Autopay on or read whether it's on.** The help article doesn't mention the API,
  and the RecurringTransaction entity has no autopay field. We can't confirm from outside that templates made through the API offer
  "Set up autopay" the way ones made in the app do. Nathan should look at one live API-made recurring invoice email.
- **Tracking:** the desk reads each invoice's Balance and the Payment records (TxnSource EInvoice, payment method "QuickBooks
  Payments-Bank" or "-Credit Card"), as it already does to detect "paid another way". Paid, unpaid past due, and declined (the
  invoice stays open) can all be shown on the proposal. Whether a customer has enrolled in Autopay can't be read; it shows in
  QuickBooks' Activity Tracker as "Autopay Scheduled".
- **Pros:** uses the same Intuit-hosted payment flow that already works for Peak's bank payments. It's what Nathan asked for
  (QuickBooks invoices, one place to see everything). Intuit handles authorization, bank verification, retries and decline emails.
  Peak keeps no bank tokens, no reCAPTCHA page, no NACHA authorization record of its own, and no Payments scope risk.
- **Cons:** the sponsor has to sign in to or create an Intuit account and opt in from the first invoice; the desk can't force it.
  There's a $5,000-per-invoice cap. An odd amount (intro price, odd last payment) needs its own template, as the desk already does,
  and the sponsor may need to enrol again on each part. Editing the template cancels Autopay silently from the desk's view. Enrolment
  status isn't readable through the API.

### (c) Others
- **Recurring sales receipt with a Bank Transfer Authorization form** (QuickBooks "recurring payments"): the customer authorizes once
  on Intuit's page and QuickBooks charges on schedule. Same hosted-flow benefits, but it makes sales receipts rather than invoices,
  which Nathan doesn't want ("we would like invoices input").
- **Invoice by email each time (today's fallback):** each due day the desk creates the invoice with ACH on and QuickBooks emails it.
  The sponsor clicks and pays. Reliable, but not automatic.
- **Another ACH processor** (Stripe ACH with instant bank verification, for example) would fix the unverified-account weakness, but
  splits Peak's books away from QuickBooks Payments. Not recommended.

## Recommended plan (for Matthew to approve; nothing below is built)

A. Now, before 30 Dec (Lux & Lav's first autopay day; they haven't set up autopay yet):
   1. Nathan calls QuickBooks Payments merchant support with the eCheck details above, and asks whether Peak is cleared for
      API-initiated CCD eChecks, what the per-transaction limit is, and whether keyed accounts need verifying first.
   2. Small, safe code changes, kept behind the master switch: send CCD for business accounts and WEB for personal ones, add the
      authorizer's IP as `context.deviceInfo.ipAddress`, log intuit_tid on every eCheck create, and treat a DECLINED in the same
      second (on create, before any PENDING) as "Intuit refused", not "the bank returned it". That means no automatic retry 3 days
      later (a second refused attempt only hurts the merchant's risk standing): pause straight away and alert Matthew with "call
      Intuit support with eCheck <id>".
   3. Keep the autopay page closed to new sign-ups (the master switch) until Intuit answers.
B. Move to QuickBooks' own recurring invoices with Autopay (option b) as the main path, unless Intuit confirms in A1 that API eChecks
   will clear for keyed business accounts:
   1. Nathan checks that a desk-made recurring invoice email offers "Set up autopay". If it doesn't, ask Intuit whether templates made
      through the API can carry Autopay.
   2. The autopay page becomes "pay your first invoice and tick Set up autopay", linking the QuickBooks invoice (InvoiceLink), with
      the ACH authorization taken by Intuit.
   3. The desk tracks payments from the QuickBooks Payment records and invoice balances, as now, and alerts on an invoice unpaid 3 days
      after its due date ("Autopay may be off or declined: check the Activity Tracker").
C. Zenith: leave paused. Once 10594 is paid directly, mark pull 0 paid. Then either re-enrol them on option (b) or resume (a) only
   after Intuit's answer.

## Sandbox test: not run

The desk on the server is connected to production only (qbo-app.json env production; qbo.json has production tokens). The sandbox app
keys exist (~/.ssh/intuit-qbo-sandbox.json), but there's no sandbox OAuth token. Getting one needs a person to sign in to Intuit's
developer sandbox company and approve the connect link; it can't be done unattended. Also:
- Intuit's sandbox simulates eCheck outcomes from the amount sent. It doesn't run the production risk check that most likely declined
  this payment, so a sandbox success would prove nothing about production.
- Developer-forum reports (unconfirmed) say eChecks are not enabled on some sandbox companies (PMT-3000).

The desk's own tests (tests/desk-test.mjs, "ACH autopay") already exercise the request shape against a stand-in.

## Side fix shipped 14 Dec: QuickBooks' invoice email

`POST /v3/company/<realm>/invoice/<id>/send` returned 500 NullPointerException when sent as Content-Type application/json with no body
(qbApi did that for "Email it from QuickBooks"). qbApi now sends a POST with no body as application/octet-stream with an empty body,
as Intuit's "Send an invoice" reference shows. The test stand-in now refuses the old form the way production did, so the existing
"Email it from QuickBooks" test covers it.

## Sources

- Intuit QuickBooks Payments SDK (Intuit's own GitHub), ECheck fields and `PaymentModeType { WEB, CCD }`, `ECheckStatus`:
  https://github.com/intuit/QuickBooks-V3-Java-SDK/blob/develop/payments-api/src/main/java/com/intuit/payment/data/ECheck.java
- Same SDK, BankAccount (`inputType KEYED`, `verificationStatus VERIFIED | NOT_VERIFIED | VERIFICATION_PENDING`) and the CheckContext /
  DeviceInfo fields:
  https://github.com/intuit/QuickBooks-V3-Java-SDK/tree/develop/payments-api/src/main/java/com/intuit/payment/data
- Intuit eCheck API reference (the page is drawn by script, so its text couldn't be fetched for this report):
  https://developer.intuit.com/app/developer/qbpayments/docs/api/resources/all-entities/echecks
- Intuit Payments error codes (PMT-5000 to 5999 = transaction declined; 5001 payment method not supported; 5002 risk):
  https://developer.intuit.com/app/developer/qbpayments/docs/develop/troubleshooting/error-codes
- Intuit sandbox testing (amount-driven outcomes): https://developer.intuit.com/app/developer/qbpayments/docs/workflows/test-your-app
- QuickBooks help, Set up autopay for recurring invoices ($5,000 cap, customer enrolment, what cancels it):
  https://quickbooks.intuit.com/learn-support/en-us/help-article/invoicing/set-autopay-recurring-invoices-quickbooks-online/L4R4t6gVS_US_en_US
- QuickBooks help, Recurring payments overview:
  https://quickbooks.intuit.com/learn-support/en-us/help-article/process-credit-card-payments/subscription-payments-overview/L4vAvTrpl_US_en_US
- QuickBooks Community, "ACH/eCheck transaction rejected immediately" (the "security concern" wording; moderators send merchants to
  Payments support; no public reason given):
  https://quickbooks.intuit.com/learn-support/en-us/payments/ach-echeck-transaction-rejected-immediately/00/802143
- NACHA SEC codes (CCD = business accounts, WEB = consumer, internet-authorized), as summarised in a processor's guide:
  https://developer.authorize.net/api/reference/features/echeck.html

Fact-check log: the eCheck's fields, the bank account's state, the QuickBooks payment history and the plan amounts were read from
production by read-only GET/query calls on 14 Dec (no bank numbers, tokens, IPs or user agents printed). The cause in "Diagnosis" 3 is
a hypothesis, unconfirmed until Intuit support answers. Intuit's eCheck reference page couldn't be read as text, so its field
requirements come from Intuit's own SDK. The autopay limits come from Intuit's help article as fetched 14 Dec.

## 14 Dec 2026, evening: option (b) built (Matthew: "yes do all three")

New facts from Nathan the same day: QuickBooks Payments support says nothing was declined on their side and they can't help (the API eCheck
never shows in QuickBooks Online). Peak's account takes ACH, limit $400k per rolling 30 days, bank accounts don't need verifying, customers
pay by the emailed invoice link all the time (Active Nutrition paid that way last week), and Autopay is enabled for every invoice sent.
Zenith has viewed its emailed invoice twice, unpaid. Nathan couldn't find "invoice 10594": 10594 is QuickBooks' internal Id, and the desk's
invoices had no number at all (below).

**What changed.**
- The desk's own API eCheck pulls are off behind a new setting, `peak-desk-data/deals/ach-api.json` (`{"on": true}` turns them back on;
  missing, the default, = off; set on the server only). While off: the daily run sends no eCheck for anyone (achLive() is false, and achPull
  refuses on its own too), the autopay link page shows the QuickBooks words with no bank form, the setup and series authorization refuse,
  new signings make QuickBooks' repeating invoice at once, and the daily "autopay can't run" alert is quiet. eChecks already sent are still
  read (GET only). All records stay: Zenith's authorization, its declined pull, and its pause.
- New process: QuickBooks emails the sponsor's invoices (a repeating invoice for a plan, one-off ones otherwise), bank and card on. The
  sponsor opens the first one and ticks Set up autopay; QuickBooks pays each later one. Sponsors read: "You'll get your invoices from
  QuickBooks. Open the first one and tick Set up autopay, and QuickBooks will pay each one for you." (signed copy, welcome payment line,
  start-date email, the desk's pay-link email, the old autopay link page).
- The proposal has a QuickBooks invoices box: every invoice of the sponsor's QuickBooks customer (number, amount, dated, due, paid, part paid,
  unpaid, past due), the payments linked to each (day, amount, online or not), read on a tap through the Accounting API. It says
  "Autopay: ask the sponsor / see QuickBooks", because the API can't read whether autopay is on. An admin can make QuickBooks' repeating
  invoice for a signed sponsor that has none ("Make the repeating invoice in QuickBooks"; Zenith's monthly fee once its start date is set).
- Later invoices allow card as well as bank (QuickBooks' autopay takes either), reversing the 7 Dec ACH-only rule; `QB_CARD_REST` in
  desk-qbo.php puts it back.
- Invoice numbers: Peak's QuickBooks has custom transaction numbers on, and QuickBooks gives an API-made invoice no number. Every invoice the
  desk makes now carries DocNumber = the highest numeric invoice number + 1, read fresh before each one, once more on a duplicate-number
  error (6140). Templates carry none: QuickBooks numbers each invoice it makes from a template itself (checked on Peak's own: 1222 to 1230
  on 1 Dec). The desk shows numbers, or "no number yet", never the Id. The three unnumbered invoices (10562, 10584 Active Nutrition $750
  each, paid; 10594 Zenith $2,400, unpaid) were left for Nathan to number.
- The agreement and Terms still say Peak pulls by ACH (signed legal text, not changed). Suggested wording and what each existing deal needs
  to move over: `drafts/autopay-wording-2026-12-14.md`.
