# AWS SES production access: reopen request (draft, 9 Dec 2026)

Case 179632676000463 (denied Tue 8 Dec). Matthew pastes this into the case in the AWS Support Center (Reply), or opens a new
SES "Sending limit increase / production access" case with it. Nothing is sent by Claude.

---

Hello,

Thank you for reviewing our request. We'd like to ask you to reconsider it. Our first request didn't give enough detail, so here is
the full picture.

**Who we are.** Traverse Platforms builds software for small businesses. We would use SES for one customer, Peak Pickleball, an indoor
pickleball club in Colorado. They are moving their member email off their current marketing platform (Patch Retention), which they
are cancelling.

**Who receives the email.** Only Peak's own members and account holders who opted in to marketing email when they created their club
account in CourtReserve, Peak's booking system. About 12,600 people have opted in. We never buy, rent or scrape lists, and nothing is
sent to anyone who hasn't opted in.

**What we send.**
1. Automated member emails, about 30 to 70 a day: new-member welcomes, free-class reminders, birthday messages, a review request after
   a visit, and a lapsed-member check-in.
2. A newsletter or announcement about once or twice a month, to the opted-in members. The most recent one reached about 5,000 people.

**How we handle bounces, complaints and unsubscribes.**
- Every SES email goes out with a configuration set that publishes bounces and complaints to SNS. Our server verifies the SNS signature
  and adds the address to a permanent suppression list straight away. Hard bounces and complaints are never mailed again.
- Every email has a one-click unsubscribe: List-Unsubscribe with both https and mailto, plus List-Unsubscribe-Post. It also has an
  unsubscribe link and Peak's postal address in the footer.
- Before the first send we load Peak's existing do-not-contact list from their old platform: 1,947 addresses that unsubscribed,
  bounced or complained. We also load CourtReserve's own unsubscribe flags, about 4,200 accounts suppressed in all.
- We target a complaint rate below 0.1% and stop sending to review if it goes above that.

**How we will ramp up.**
- Our sending domain, email.peakpickleball.us, is verified in SES with Easy DKIM (2048-bit), a custom MAIL FROM domain
  (bounce.email.peakpickleball.us), and DMARC published on the parent domain.
- The small automated emails go first, alone, one at a time about a week apart, so we can watch bounces and complaints.
- Newsletters start only after three to four weeks of that, going first to the most engaged members.
- Our expected peak is about 5,000 emails a day on a newsletter day, and under 100 a day otherwise.

We're happy to answer any other questions or adjust anything you'd need to see.

Thank you,
Matthew Sharpe
Traverse Platforms

---

## Before sending (for Matthew)
- **The sending domain is ready (checked 9 Dec):** email.peakpickleball.us has been verified in SES since 3 Dec (DKIM SUCCESS, MAIL FROM
  bounce.email SUCCESS). The account is still in the sandbox (200 a day, 1 a second). Nothing else to set up before sending this.
- **Facts used:** 12,610 opted in (roster, 2 Dec); 32–70 a day (shadow, 14 days); about 5,000 for the Thanksgiving email (23 Nov);
  1,947 Patch do-not-contact addresses; 4,201 suppressed. Sources: patch-rebuild-status-2026-12-01.md and
  outbox-patch-replacement-plan-2026-11-23.md.
- **If it's denied again:** fall back to another sending service such as Postmark (broadcast stream) or Mailgun. The Outbox sending
  layer already has adapters chosen per workspace, so we would add one adapter.

## Verifying the subdomain (9 Dec)
- Already done on 3 Dec: **email.peakpickleball.us** (not news.): 3 DKIM CNAMEs, MX + SPF on bounce.email, all in GoDaddy and verified in
  SES us-east-2. Confirmed 9 Dec via `aws sesv2 get-email-identity` and public DNS (8.8.8.8). No DNS change needed.
