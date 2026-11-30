# Welcome package and signed-copy emails: DRAFT for Matthew to approve (30 Nov 2026)

Matthew's ask, 30 Nov: "when brandon selects packages and addons that it will automatically develop a form that can be sent that has all that information but all the company information of the company that is signing. And then automatically send it to them and some sort of welcome package".

**Status: built, OFF. Matthew and Brandon go over this wording Tue 1 Dec.** Nothing has been sent to anyone. The switch is in the Peak desk under More › Proposals › After signing: "Send the welcome package automatically". It is admin only and stays Off until you approve this wording and turn it on. The wording can be changed there (Preview, Save the wording, Back to the first wording).

**While it is Off:** when a sponsor signs online, the signed proposal on the card shows "The signed copy: not sent" and "The welcome package: not sent", each with Preview and send. Brandon taps it, sees the email exactly as it will go, and taps Send. Those go with Brandon's own signature, and replies come to the card.

**When it is On:** the moment a sponsor signs (or Peak countersigns, if that is on), both emails go from Peak Partnerships <partnerships@peakpickleball.us>, signed "Peak Partnerships". Replies to them are yours only (My leads), like replies to your automatic emails.

**Never sent:** to anyone marked Don't contact or on the do-not-email list; and never while the email still has a [bracketed note] in it. Every bracket below is a gap for Brandon or Tyler to fill; the desk refuses to send until each one is filled in or taken out.

**No opt-out line** on these (they answer a signed agreement), the same as the tour confirmations. Peak's address sits under the signature.

---

## 1. The signed copy (goes first)

To the person who signed. Copied: the seller who sent the contract (at the reply address in their More › My email), and you if you type your address in "Copy Matthew on the signed copy".

**Subject:** Your signed Peak Pickleball sponsorship agreement

```
Hi Pat,

Thank you for signing. Here is your signed sponsorship agreement with Peak Pickleball (PDF):
<a link to the signed PDF; it is theirs alone>

<one of these three:>
Your first payment, $1,225, can be paid online by bank transfer (ACH) or card here:
<the QuickBooks pay link>                       (QuickBooks connected and Payments on: the desk makes the invoice as this sends)
We'll send your first invoice for $1,225.       (QuickBooks not connected, or no online pay link)
Your first payment is in. Thank you!            (already paid)

Total: $12,900 over 12 months, from January 1, 2027.
Signed December 2, 2026 by Pat Example.

Thanks,
Peak Partnerships
Peak Pickleball
partnerships@peakpickleball.us
(719) 377-4725

Peak Pickleball, 1730 Briargate Blvd, Colorado Springs, CO 80920
```

The PDF is a link, not an attachment (the Peak email sender sends text and HTML only; attachments would mean changing Outbox, which this build does not touch).

## 2. The welcome package

To the person who signed. The example is made up.

**Subject:** Welcome to Peak Pickleball, Sample Company

```
Hi Pat,

Thank you for sponsoring Peak Pickleball. We're glad to have Sample Company with us.

What you have with us:
- Court sponsorship
- Starter pack
12 months, starting January 1, 2027. Total $12,900.

What happens next:
1. Your signage and artwork. Please reply to this email with your logo (a PNG, SVG or PDF works best). [Who at Peak handles the artwork, and how long signs take to go up: Brandon or Tyler to fill in.]
2. A kickoff call. [When and who sets it up: Brandon to fill in.]
3. Your first payment ($1,225). We'll send your first invoice.
Member deal code: [How the member deal code in your package is set up and shared with Peak members: Brandon or Tyler to fill in.]

Who to contact: reply to this email, or write to partnerships@peakpickleball.us.

How to reach Peak:
Peak Pickleball, 1730 Briargate Blvd, Colorado Springs, CO 80920
(719) 377-4725
The entrance is from the parking lot off Jamboree Drive; there is no way in from inside Chapel Hills Mall.

Thanks again,
Peak Partnerships
Peak Pickleball
partnerships@peakpickleball.us
(719) 377-4725

Peak Pickleball, 1730 Briargate Blvd, Colorado Springs, CO 80920
```

How the lines change per sponsor:
- **What you have with us:** every line of the signed proposal (packages, add-ons, custom lines).
- **Logo:** if they uploaded a logo on the signing page, line 1 says "Thank you for sending your logo with the agreement; we have it." instead of asking for it.
- **Your first payment:** "The link to pay it online is in the email with your signed agreement." when the signed copy carried a pay link; "It is paid. Thank you!" once paid.
- **Member deal code:** only when the package includes one (the Starter pack, or the court/title/banner or local-search tech tiers). Otherwise the line is left out.

Fields you can use when changing the wording: {first} {company} {bought} {term} {start_date} {total} {first_payment} {logo_line} {invoice_line} {perks_line}.

The one-page welcome PDF the brief allowed ("may attach") is not built: an attachment needs the Peak email sender changed (Outbox, not touched). If you want one, it can be a second link like the signed PDF.

---

## Fact-check log

Verified (each from existing approved copy in this repo):
- Address "1730 Briargate Blvd, Colorado Springs, CO 80920": app/api/tour-mail.php TM_ADDRESS and book-lib.php BK_ADDRESS (approved tour confirmation, mail/tour-confirmation-DRAFT.md); Outbox postal address (memory: Peak's site, CourtReserve, BBB).
- Phone "(719) 377-4725": tour-mail.php TM_PHONE, book-lib.php BK_PHONE.
- Entrance "from the parking lot off Jamboree Drive ... no way in from inside Chapel Hills Mall": the approved tour confirmation wording (tour-mail.php tmDefaults) and the booking page.
- "Peak Partnerships <partnerships@peakpickleball.us>" as the sender and contact: desk-email.php, tour-mail.php TM_ORGANIZER (the shared mailbox, 19 Nov).
- Member deal codes come with the Starter pack and the court/title/banner tier: the add-on catalog (app/api/deal-addons.php, generated by tools/build-add-ons.py from the 26 Nov add-on sheet Matthew sent Brandon).
- Payment by bank transfer (ACH) or card through QuickBooks: sponsor-payment-process-2026-11-23.md (Nathan's process) and desk-qbo.php.

Left as [placeholders] (unknown; no approved source):
- Who handles sponsor artwork and signage, and how long signs take to go up.
- When the kickoff call happens and who sets it up.
- How a sponsor's member deal code is set up and shared with members.

Not included on purpose:
- No dates for signage, no promises of what Peak will post or show beyond what the signed proposal lists.
- Nothing about Matthew's commission or the internal floor prices.
- Who signs for Peak: Brandon Long (Matthew, 30 Nov: Brandon is in charge of Peak's signing). His title is not known: the contract shows [title] and nothing is sent until an admin types it (More › Proposals). If "Peak countersigns" is turned on (off; Brandon decides), the countersign link goes to Brandon.
- Peak's legal entity name: not known. The contract template uses {peak.legal_name}, which an admin types in More › Proposals (sending is refused while it is blank and the template uses it).
