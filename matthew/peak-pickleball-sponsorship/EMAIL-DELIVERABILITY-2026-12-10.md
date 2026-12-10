# Email deliverability review, 10 Dec 2026

Matthew, 10 Dec: "the countersign email landed in Tyler's junk so we need to figure that out and we need to make sure any other emails
haven't landed and won't land in junk. This is crucial to our operation."

This review only read things. Nothing live was changed, no email was sent and no DNS was touched. DNS answers are from public resolvers
(8.8.8.8 and 1.1.1.1) on 10 Dec 2026. Server settings were read by name only; no password, key or token was printed.

## 1. The short answer

**The countersign email is the only Peak email that goes out as Traverse, not as Peak.** It is sent by `desk-mail.php`, which calls
`public_html/demo/_lib.php send_mail()`. That logs in to Gmail SMTP as **`"Traverse Platforms" <m.sharpe@traverseplatforms.com>`** and
sends to `tylersomogye@peakpickleball.us`. To Microsoft 365, that is an **outside sender Tyler has never had mail from**. The email
talks about Peak's own business and asks him to **"countersign"** an **agreement** through a **link that carries a token**. That is very
close to the most common e-signature phishing pattern Microsoft filters for.

On top of that, the same mailbox and domain (`m.sharpe@traverseplatforms.com`) sent **about 3,070 cold Prospect Desk emails in Oct-Nov**
(events.log: 140 in Oct and 2,927 in Nov, with 86 bounces, 17 send failures and 4 bad addresses). Microsoft rates a young domain's
reputation partly on its cold volume, so the internal note inherits that history.

Authentication itself is very likely **not** the cause. `traverseplatforms.com` publishes SPF with `include:_spf.google.com`, the Google
DKIM key `google._domainkey`, and a DMARC record, so Gmail-sent mail should pass SPF, DKIM and DMARC. This is inferred from DNS, not seen
in a received header: I could not read Tyler's copy, and I did not try to.

Both countersign emails "sent" without error (`csMail ok`, Gmail accepted them):

- contract c18f4b43e28: 4 Dec, 3:38 pm MT (now void)
- contract ccda0ebc81b: 9 Dec, 4:31 pm MT (now signed)

Junking happens after Gmail accepts the email, so the desk cannot see it.

**Fix in one line:** send every email that goes to Peak staff from **Peak Partnerships through Microsoft Graph** (the path the sponsor
emails already use). Inside Peak's own tenant that mail is internal and skips junk filtering. Until that ships, Tyler marks the email
**Not junk** and adds the sender to Safe senders.

## 2. Every automated email path

Status key: **pass** means DNS is set up so the path should pass. **seen** means it was confirmed in a real received header. **FAIL**
means it fails in real headers.

### Peak (desk and sender)

| # | Email | From (envelope) | Transport | Goes to | Tracking | SPF / DKIM / DMARC | Junk risk |
|---|---|---|---|---|---|---|---|
| P1 | **Countersign request** (`ctAskCountersign`) | "Traverse Platforms" `m.sharpe@traverseplatforms.com` (same) | Gmail SMTP via `desk-mail.php` → `demo/_lib.php send_mail` | **Peak staff** (Tyler) | none; plain text with 2 bare links: `links.peakpickleball.us/sign/?cs=…&token=…` and, since 10 Dec .4, `traverseplatforms.com/peak-desk-28d38d/contracts/` | pass / pass (d=traverseplatforms.com) / pass, p=none | **HIGH: landed in Junk** |
| P2 | **"Adopt your signature" request** (`ctAdopt…`, desk-contracts.php:249) | same as P1 | same as P1 | **Peak staff** (the Peak signer) | none; 1 token link | same as P1 | **HIGH**: same shape as P1 |
| P3 | Desk alert email heads-ups (`alMail`, desk-inbox.php) | same as P1 | same as P1 | desk users (may be Peak staff) | none | same as P1 | **MED**: currently 0 emails/day (alerts.log: "email 0"); same problem once someone turns it on |
| P4 | Desk end-of-day report (`eodRun` → `deskMail`) | same as P1 | same as P1 | picked recipients | none | same as P1 | **MED**: OFF (`eod.on=false`, nobody picked); same problem if turned on for Peak staff |
| P5 | Booking heads-up (`bkNotify`, "@notify") | same as P1 | same as P1 | Matthew (`m.sharpe@traverseplatforms.com`, his own Gmail) | none | same as P1 | LOW: same mailbox to itself |
| P6 | Desk emails: "Write an email", Reply, Forward (`dmSend` → `pmDeskSend`) | "Peak Partnerships" `partnerships@peakpickleball.us` (Send As) | Microsoft Graph `/users/partnerships@/sendMail` | sponsors and expo prospects | clicks wrapped through `links.peakpickleball.us` (same domain as the sender); **open pixel ON** | pass (outlook) / **seen pass** (d=peakpickleball.us, selector1, 21 Nov) / **seen pass** | LOW-MED: pixel and first contact |
| P7 | Signed-agreement copy, welcome package, receipt, updated-terms note (`ctPost`, `ctDealPost`, `ctTermsMail` → `dmSend` tx) | same as P6 | same as P6 | sponsors (cc: seller, Matthew) | wrapped links (pay and ACH links never wrapped), pixel ON | same as P6 | LOW-MED: transactional, but the pixel and wrapping still apply |
| P8 | Tour confirmations, updates, cancellations (`pmTourSend`, .ics) | same as P6 | same as P6 | prospects | none in the invite | same as P6 | LOW |
| P9 | Tour host invite, hiring interview emails (`desk-hiring.php` → `pmSendOne`) | same as P6 | same as P6 | Peak staff / candidates | none | same as P6 | LOW for Peak staff (internal to the tenant) |
| P10 | Sponsor and expo **blasts** and follow-ups (`cron.php run`, 6/hour) | same as P6 | same as P6 | cold prospects | `links.peakpickleball.us` r.php wrapping + o.php pixel | same as P6 | **MED**: cold volume on Peak's **root** domain builds up a reputation that all Peak staff mail shares |
| P11 | Inbox replies (desk Inbox → `pmReplySend` / createReply) | same as P6 | same as P6 | whoever wrote in | as P6 | same as P6 | LOW |
| P12 | Outbox automations (SES), Peak workspace | `email.peakpickleball.us` (MAIL FROM `bounce.email.peakpickleball.us`) | Amazon SES | — | — | MAIL FROM MX + SPF present; SES DKIM tokens not checked | n/a: **sending OFF**, SES still in sandbox |

### Traverse

| # | Email | From (envelope) | Transport | Goes to | Tracking | SPF / DKIM / DMARC | Junk risk |
|---|---|---|---|---|---|---|---|
| T1 | **Prospect Desk cold outreach** (`traverse/prospect-desk/app/api/desk.php sendQueue`) | "Matthew Sharpe" `m.sharpe@traverseplatforms.com` | Gmail SMTP | cold roofing/lawn companies | wrapped links on traverseplatforms.com | pass / pass / pass, p=none | **MED-HIGH for the domain**: about 3,070 sent, 86 bounces (2.8%); **shares a mailbox with P1-P5** |
| T2 | Demo booked / cancelled (customer + Matthew) (`demo/_lib.php send_mail_counted`) | "Traverse Platforms" `m.sharpe@traverseplatforms.com` | Gmail SMTP | prospects; Matthew | open pixel on traverseplatforms.com; cancel link not wrapped | same as T1 | LOW-MED |
| T3 | Sign-up / setup emails, notes to Matthew (`traverse-clients-lib.php`) | same as T2 | Gmail SMTP | new trial clients; Matthew | pixel; setup and sign-in links never wrapped | same as T1 | LOW-MED: setup links are important, and they share the cold-outreach reputation |
| T4 | Post calendar alert (`traverse/post-calendar/server/lib.php`) | "Traverse" `m.sharpe@traverseplatforms.com` | Gmail SMTP | Matthew only | none | same as T1 | LOW |
| T5 | Client installs' customer and care emails (`care-lib.php` via connected mailbox: Gmail API / Graph / SMTP) | the client's own mailbox | per install | the client's customers | — | — | n/a: **no install has a mailbox connected** (no `mail.json` on the server) |
| T6 | Outbox automations (SES), Traverse workspace | `mail.traverseplatforms.com` MAIL FROM | Amazon SES | — | — | MAIL FROM MX + SPF present | n/a: **sending OFF**, SES in sandbox |

### Sixfold / 365 Aeration

| # | Email | From | Transport | Goes to | Tracking | SPF / DKIM / DMARC | Junk risk |
|---|---|---|---|---|---|---|---|
| S1 | Sixfold morning email, 8 pm EOD, Saturday week, website-form leads, weblead mail (`sixfold-tools/*.php`, `public_html/api/config.php` + `smtp.php`) | "Sixfold Colorado website" `Contact@SixfoldColorado.com` | Gmail SMTP | Brandon, Jen, Matthew | pixel on internal reports | pass (`_spf.google.com`) / pass (google._domainkey) / pass, p=none | LOW |
| S2 | 365 Aeration customer emails: aftercare, deposit reminder, signed copy, "Change the words" (`rounds.php a365Mail` → `smtpSend`) | `hello@365aeration.com`, logged in as **`m.sharpe@aeration365.com`**, Reply-To `contact@365aeration.com` | Gmail SMTP | Sixfold/365 customers | pixel and clicks | 365aeration.com SPF has Google; google._domainkey present; DMARC p=none. **The envelope is aeration365.com, so SPF does not align with 365aeration.com: DMARC rests on DKIM d=365aeration.com alone.** | **MED: check with a real header** (test plan T-4) |
| S3 | Sixfold website contact form (`sixfold/site/api/smtp.php`) | `Contact@SixfoldColorado.com` | Gmail SMTP | Sixfold | none | pass / pass / pass | LOW (fixed and confirmed 28 Sep) |

### Surge and the people's own mailboxes

| # | Email | From | Transport | Goes to | Status | Junk risk |
|---|---|---|---|---|---|---|
| G1 | Surge website form (`surge/website/build/api/submit.php`) | `website@surgeftw.com` | **PHP `mail()` on SiteGround** | `info@surgeftw.com` (Google) | SPF via SiteGround's `mailspamprotection` include; SiteGround DKIM `default._domainkey` | **MED**: the same shape as Sixfold's Sept failure (Google can score SiteGround relay mail as spam) |
| G2 | People's own Surge Gmail: careers@ (Cai), m.sharpe@surgeftw.com | `@surgeftw.com` | Google Workspace | anyone, including Peak (Cai's follow-up lists to Matthew's Peak mailbox) | **FAIL, seen in 6 real headers, 19-20 Nov**: `spf=softfail` (SPF has no `_spf.google.com`), `dkim=pass header.d=surgeftw-com.20260707.gappssmtp.com` (Google's default key, **not** surgeftw.com), `dmarc=fail`. Microsoft still scored them SCL 1 (compauth pass reason 106) | **MED**: works today only because DMARC is p=none and compauth gave it a pass. Anyone receiving these sees "unverified". |
| G3 | J.A.R.V.I.S. replies (`assistant/server/private/lib/mail.php`, Gmail API `messages/send`) | Matthew's own Gmail inboxes | Gmail API | whoever wrote to him | as each mailbox | LOW (a real person's mailbox, real threads) |
| G4 | J.A.R.V.I.S. "needs you" / status alerts (`jarvis-status.sh`) | — | Web Push + chat, not email | Matthew | — | n/a |
| G5 | Hiring desk (`matthew/hiring-system`) | — | **no email sending** (`emailSend: false`; scheduler is dry run, SMS off) | — | — | n/a |

## 3. DNS, as checked 10 Dec

| Domain | MX | SPF | DKIM | DMARC | Notes |
|---|---|---|---|---|---|
| traverseplatforms.com (Route 53) | smtp.google.com | `+a +mx include:…dnssmarthost.net include:_spf.google.com ~all` (expands to Google + SiteGround) | `google._domainkey` (Google, 2048) and `default._domainkey` (SiteGround) | `p=none; aspf=r; adkim=r` **no rua** (no reports) | sending IP 35.208.70.82 (PTR googleusercontent) only for mail(); the Gmail paths go from Google |
| peakpickleball.us (GoDaddy, Tina's account) | Microsoft 365 | `include:spf.protection.outlook.com include:patchsend.com -all` | `selector1` + `selector2` → Microsoft, **both keys resolve** (signing on since 21 Nov) | `p=none` with rua/ruf to `postmaster@peakpickleball.us` | |
| links.peakpickleball.us | — | — | — | (inherits root) | A 35.208.70.82 (SiteGround, the same server as Traverse); Let's Encrypt cert valid to 18 Feb 2027 |
| email.peakpickleball.us / bounce.email | bounce: SES feedback MX | bounce: `include:amazonses.com ~all` | SES tokens (not re-checked) | inherits root | for SES; sending off |
| mail.traverseplatforms.com | SES feedback MX | `include:amazonses.com ~all` | — | — | SES MAIL FROM; sending off |
| sixfoldcolorado.com | Google | `include:_spf.google.com ip4:35.206.97.198 ~all` | `google._domainkey` | `p=none` | fine |
| 365aeration.com | Google | `include:_spf.google.com ~all` | `google._domainkey` | `p=none` | sending login is aeration365.com (see S2) |
| aeration365.com | Google | `include:_spf.google.com ~all` | `google._domainkey` | `p=none` | |
| **surgeftw.com** | Google | `+a +mx include:surgeftw.com.spf.auto.dnssmarthost.net ~all`: expands to **SiteGround only, no Google** | only SiteGround `default._domainkey`; **no Google key** | `p=none` | **Google Workspace mail fails SPF and DMARC** (seen) |

## 4. Why Tyler's countersign email went to Junk (ranked by likelihood)

1. **The sender doesn't match the business.** "Traverse Platforms" `<m.sharpe@traverseplatforms.com>` writes to a Peak employee about a
   Peak contract. Outlook has never seen this sender in Tyler's mailbox or Peak's tenant, so first-contact and impersonation heuristics
   score it up.
2. **The content looks like a phishing template.** The subject is "Countersign: X sponsorship agreement" and the body says "It is final
   once Peak countersigns:" followed by a bare link with `token=`. It is plain text, with no branding or signature, from an outside
   domain. This is what DocuSign-style phish looks like, and Defender's phish model (CAT:PHSH / HPHISH) is tuned for it.
3. **The sending domain's reputation.** The same Gmail mailbox sent about 3,070 cold prospecting emails in Oct-Nov, from a domain
   registered in Oct 2026, with DMARC `p=none` and no reporting. Many of those went to Microsoft 365 tenants, where some will have been
   junked or reported.
4. **The link domain doesn't match the sender.** The link goes to `peakpickleball.us` (Tyler's own domain) but the sender is someone else.
   On 10 Dec (.4) a second domain (`traverseplatforms.com/peak-desk…`) was added, which makes the mismatch more visible, not less.

To confirm which one it was, **Tyler or a Peak M365 admin** opens the junked message's headers (Outlook: File → Properties, or the
message's "View message source") and reads `X-Forefront-Antispam-Report`: `SFV`, `SCL` and `CAT`. `CAT:PHSH`, `HPHISH` or `SPOOF`
confirms causes 1, 2 and 4; `CAT:SPM` or `BULK` points at cause 3. A Peak admin can also use Defender's Explorer / Message trace. I did not
read his mailbox.

## 5. Fixes, ranked

| Rank | Fix | What it changes | Who | Risk |
|---|---|---|---|---|
| **1** | **Send every email that goes to Peak staff through Graph as Peak Partnerships.** Point `ctInternalMail` (P1, P2) and `alMail` / `deskMail` (P3, P4) at `pmSendOne` with `pmFrom()` instead of `desk-mail.php`. Keep the Traverse path only for `@notify` to Matthew's Traverse Gmail (P5). | Mail from partnerships@ to `@peakpickleball.us` stays inside Peak's tenant. It is internal (`AuthAs: Internal`), skips the junk filter, and shows a sender Tyler knows. It also removes the brand mismatch for outside recipients. | **Us, in code** (desk build + tests: `DESK_MAIL_FILE` mocks need a Graph mock) | Low. It depends on the Microsoft connection being live, like every sponsor email already does. Decide with Matthew whether a Graph failure falls back to the Traverse path (fine for internal-only mail) or waits and retries. Sponsor mail must **never** fall back (existing rule). |
| **2** | **Tyler: Not junk + Safe senders, now.** In Outlook, mark the countersign email "Not junk" and tick "Always trust email from m.sharpe@traverseplatforms.com". | Fixes Tyler's own mailbox at once for this sender. | **Tyler** (no admin needed) | None. Only covers Tyler; other Peak staff (the signature-adoption recipient) need the same, or fix 1. |
| 3 | **A Peak tenant rule as a backstop** (optional once fix 1 ships): an Exchange transport rule "if the sender is `m.sharpe@traverseplatforms.com` **and** the `Authentication-Results` header contains `dmarc=pass` → set SCL -1". Microsoft advises against a plain domain allow entry; a sender entry in the Tenant Allow/Block List is the lighter option. | Org-wide inbox placement for the desk's Traverse-sent notes. | **Peak's M365 admin** (Matthew is an Exchange admin since 19 Nov; he can do it if his role covers mail-flow rules, otherwise Tyler / Peak's Global admin) | Medium. An allow rule is a hole if it is not tied to an authentication pass. Not needed if fix 1 is done. |
| 4 | **Move cold prospecting off the transactional identity.** Prospect Desk (T1) should send from its own mailbox on a separate domain or subdomain (or SES `mail.traverseplatforms.com` once approved). Demo, sign-up and desk notes then keep a clean `m.sharpe@traverseplatforms.com`. | Cold-email reputation stops hurting transactional mail (sign-up links, demo confirms) and any Peak note that still goes as Traverse. | **Us** (code + a new mailbox; Route 53 DNS is ours); a new domain or mailbox costs money, so it **needs Matthew's go** | Medium: a new sender needs warming. The queue is idle in Dec (no sends since Nov), so now is a good time. |
| 5 | **Peak blasts to a subdomain.** When SES production is approved, move cold blasts (P10) to `email.peakpickleball.us` (already set up, sending OFF) and keep partnerships@ for one-to-one desk mail. | Cold volume stops building reputation on Peak's root domain, which all of Peak's staff mail shares. | **Us, in code** + Matthew's go to switch | Low-medium: SES is still in sandbox; the reply-reading flow is built around partnerships@ and must be kept. |
| 6 | **Fix surgeftw.com authentication.** Add Google to SPF in SiteGround Site Tools → Email → Authentication (the managed include), and turn on Google DKIM in Google Admin → Apps → Gmail → Authenticate email (then publish `google._domainkey`). | All human Surge Gmail (Cai, careers@, Matthew's Surge address) passes SPF, DKIM and DMARC instead of failing as seen. | **Surge's Google admin + Surge's SiteGround DNS** (Surge entity; Matthew as Surge CTO; Surge live changes need his go) | Low. Raising DMARC beyond p=none waits until reports are clean. |
| 7 | **DMARC reporting on traverseplatforms.com.** Add `rua=mailto:…` to `_dmarc` (Route 53). Later, once reports show only Google and SES, go to `p=quarantine`. Same plan for peakpickleball.us later (it already has rua). | We see who sends as us and what fails, and spoofers lose. Microsoft and Google give some weight to an enforced policy. | **Us in Route 53** (traverseplatforms.com, Matthew gave DNS control); peakpickleball.us `_dmarc` is a Peak M365 record: **GoDaddy, Matthew's go** per the guardrails | rua: none. Enforcement: medium, only after a few weeks of clean reports. |
| 8 | **Check 365 Aeration alignment (S2).** One test email to a Gmail and an Outlook address; read the headers for `dkim=pass header.d=365aeration.com` and `dmarc=pass`. If DKIM signs as aeration365.com, either send logged in as a 365aeration.com mailbox, or turn on DKIM for the 365aeration.com alias domain in Google Admin. | Customer emails (signed copies, deposit reminders) stay out of junk. | **Us** (test) + Google Admin for Sixfold/365 (Matthew) | Low |
| 9 | **No pixel on transactional mail.** Turn the open pixel off for `tx` desk mail (P7: signed copy, welcome, receipt, terms note) and keep it for sales mail only. | One fewer tracking signal on the emails that matter most. Clicks still count through Peak's own link domain. | **Us, in code** (needs Matthew's OK: he wants tracking everywhere, 20 Nov) | Low: loses approximate opens on 4 email types. |
| 10 | **Surge website form: use authenticated Gmail SMTP, not `mail()` (G1).** Same fix as Sixfold, 28 Sep. | The form's leads reach info@ reliably. | **Us, in code** (Surge live change: Matthew's go) | Low. First check whether the form is losing mail: SiteGround's outbound log. |

Not recommended: wrapping internal email links, or adding a link to a different domain (the 10 Dec .4 "sign in the Peak app" line on
traverseplatforms.com). Once fix 1 ships, that link can stay, because the sender is Peak's own mailbox.

## 6. Test plan (after the fixes)

**T-1. Countersign path, Peak tenant (after fix 1).**

1. In the desk test copy, or with Matthew as the countersigner, trigger a countersign request to `matthewsharpe@peakpickleball.us`.
2. In Outlook (his own mailbox), check that it landed in the **Inbox** and open the message headers.
3. Expect `X-MS-Exchange-Organization-AuthAs: Internal`, `X-MS-Exchange-Organization-MessageDirectionality: Originating`, and SCL -1,
   or no `X-Forefront-Antispam-Report` SCL above 1.
4. Then ask Tyler to confirm his next real one arrived in his Inbox.

**T-2. Traverse identity at Microsoft (for P5 and T2-T3).**

1. Send one demo-confirm test from the website's mailbox to Matthew's Peak address.
2. Read `Authentication-Results` (`spf=pass`, `dkim=pass header.d=traverseplatforms.com`, `dmarc=pass`) and `X-Forefront-Antispam-Report`
   (`SFV:NSPM`, `SCL:1` or lower, `CAT:NONE`).
3. A `CAT` of `PHSH` or `SPM` means the domain's reputation is the problem (fix 4).

**T-3. Peak Graph sends to the outside world.** Send one desk email (P6) and one contract-copy preview → send to a Gmail and an
Outlook.com test address. Expect Inbox, `dkim=pass header.d=peakpickleball.us`, `dmarc=pass`. Repeat once a month, and after any
change to the pixel or links.

**T-4. 365 Aeration (S2).** Send one aftercare test to Gmail and Outlook.com. Expect `dmarc=pass` with `header.d=365aeration.com`. If
it says aeration365.com, do fix 8.

**T-5. Surge (G2), after fix 6.** Cai sends one email to Matthew's Peak address. Expect `spf=pass smtp.mailfrom=surgeftw.com`,
`dkim=pass header.d=surgeftw.com` and `dmarc=pass`. Today that same header reads softfail / gappssmtp / fail.

**T-6. Ongoing checks.**

- Every morning, check desk `csMail` and `adopt.mail` for `ok:false`.
- Weekly, check the DMARC aggregate reports (fix 7).
- For Gmail recipients, register traverseplatforms.com and peakpickleball.us in **Google Postmaster Tools** (a DNS TXT record) to see
  their spam rate.
- For Microsoft recipients, use **SNDS** (it only covers our own sending IPs, so it does not apply to Gmail- or Graph-sent mail).

## 7. What this review could not check

- **Tyler's actual junked message** (its headers). Only he or a Peak admin can read it; section 4 says what to look for.
- **Partnerships@ mailbox headers.** A read of headers in the shared mailbox (to find received copies of Traverse-sent mail) was refused
  by this session's permission check and was not retried. Only Matthew's own Peak mailbox was read, headers only.
- **The DKIM tokens for the SES identities.** Both SES identities have sending OFF.
- **Whether the Surge website form (G1) is losing mail today.** That needs SiteGround's outbound log on Surge's account.

## 8. Fixes applied 10 Dec (Matthew: "just fix all the problems that need fixing")

Scope of this pass: DNS and sender setup outside the Peak desk code (the desk changes, fix 1, are a separate build). Two test emails
were sent, both to Matthew's own Traverse Gmail only, subjects marked TEST; only those two messages' headers were read.

### 8.1 traverseplatforms.com DMARC reporting (fix 7): DONE

Route 53, zone Z0483120SUA1WCVPTIZV, `_dmarc.traverseplatforms.com` TXT, TTL 300 (UPSERT, 10 Dec ~19:46 UTC):

- Before: `v=DMARC1; p=none; aspf=r; adkim=r;`
- After: `v=DMARC1; p=none; rua=mailto:m.sharpe@traverseplatforms.com; aspf=r; adkim=r; fo=1;`

Proof: `dig TXT _dmarc.traverseplatforms.com` at ns-494.awsdns-61.com and at 8.8.8.8 both return the new value. The report address is on
the same domain, so no extra authorisation record is needed. Aggregate reports (zip/gz XML from Google, Microsoft, Yahoo) arrive daily
in m.sharpe@'s inbox. **Next step, not before ~24 Dec:** once two weeks of reports show only Google (and SES) sending as
traverseplatforms.com with dkim/spf pass, change `p=none` to `p=quarantine` (then `p=reject` later). Undo: UPSERT the "before" value.

### 8.2 365 Aeration customer emails (S2, fix 8): FOUND THE FAULT, one DNS delete needed at Squarespace

Test: one message through the live sending path (the deployed `rounds.php` `smtpSend`/`mailMime` with the live `a365-mail.json`:
login m.sharpe@aeration365.com, From `hello@365aeration.com`) to m.sharpe@traverseplatforms.com. Result, Gmail's own header:

```
dkim=pass header.i=@aeration365.com header.s=google
dkim=fail header.i=@365aeration.com header.s=google
spf=pass smtp.mailfrom=m.sharpe@aeration365.com
dmarc=fail (p=NONE sp=NONE dis=NONE) header.from=365aeration.com
```

So **every 365 customer email fails DMARC today** (Gmail still delivered the test to the Inbox because p=none; Outlook/Hotmail
recipients are where this shows up as Junk). Cause: `google._domainkey.365aeration.com` has **two** TXT records:

- `...MIIBCgKCAQEArA+zMbqvlIC+...fLXP205GDwIDAQAB` : **the right one.** Checked offline against the test message's signature:
  "Verified OK".
- `...MIIBCgKCAQEAvoNSsqx2ABjn...7d69+wA/gwIDAQAB` : **wrong.** It is aeration365.com's key copied onto 365aeration.com; the signature
  does not verify with it. A receiver that picks it fails DKIM, and with SPF unaligned (envelope is aeration365.com) DMARC fails.

365aeration.com's DNS is at **Squarespace** (no API access here), so this is Matthew's step (below, 9.2). After it: send one more test
and expect `dkim=pass header.i=@365aeration.com` and `dmarc=pass`.

### 8.3 Surge website form (G1, fix 10): TESTED, working, no change made

Test: one PHP `mail()` from the Surge SiteGround account, `From: Surge website <website@surgeftw.com>` (the form's exact sender), to
m.sharpe@traverseplatforms.com. Gmail:

```
dkim=pass header.i=@surgeftw.com header.s=default   (SiteGround signs as surgeftw.com)
spf=pass smtp.mailfrom=u3357-...@giowm1095.siteground.biz
dmarc=pass (p=NONE sp=NONE dis=NONE) header.from=surgeftw.com
```

Landed in the Inbox (Promotions tab). Unlike Sixfold in September, the Surge path passes DMARC through SiteGround's DKIM, and
submissions.log shows 25 real submissions since launch (11 Nov to today). **No Surge mailbox password exists on this machine**, so the
switch to authenticated Gmail SMTP was not made; it is now optional hardening (steps in 9.4), not a fix for a seen failure. Not checked:
that each lead reached info@ (that needs info@'s inbox, which was not read).

### 8.4 surgeftw.com SPF and DKIM for Google Workspace (G2, fix 6): NOT editable from here, steps written (9.1)

- surgeftw.com nameservers are **SiteGround** (ns1/ns2.siteground.net). The SPF is SiteGround's managed one
  (`include:surgeftw.com.spf.auto.dnssmarthost.net`, which expands to `_spf.mailspamprotection.com` only).
- The Surge SSH key's `site-tools-client` has no DNS or email-authentication API (only domain/cache/logs/apps), the same limit hit in
  November for the Search Console TXT. So the SPF include must be added by hand in Site Tools.
- Google DKIM has no public API at all; it is generated in Surge's Google Admin console.
- SPF lookups after adding Google: 5 of 10 (a, mx, dnssmarthost + its include, _spf.google.com which is now flat IP ranges).

### 8.5 Not done, and why

- Peak's tenant and peakpickleball.us DNS: nothing needed here (Peak DKIM passes; DMARC already reports to postmaster@).
- Prospect Desk on its own identity (fix 4): costs money, options in 9.5; nothing bought.
- Google Postmaster Tools: needs Matthew's Google sign-in to issue the TXT token (9.3).

## 9. Still to do by hand (exact steps)

### 9.1 Surge: SPF + Google DKIM for surgeftw.com (Matthew, as Surge's Google admin and SiteGround login)

1. **SPF first.** SiteGround → Site Tools for **surgeftw.com** → Email → Authentication → SPF. Add an include for `_spf.google.com`
   (in the "Include" / "Add Domain" field) and save. Do **not** add a second SPF TXT in the DNS Zone Editor: two SPF records break
   both. Result, checked with `dig TXT surgeftw.com.spf.auto.dnssmarthost.net` (or tell me and I check): Google listed alongside
   mailspamprotection. The visible root TXT line does not change (same as Traverse on 11 Oct).
2. **DKIM.** admin.google.com (signed in as Surge's super admin) → Apps → Google Workspace → Gmail → **Authenticate email** → domain
   `surgeftw.com` → **Generate new record**: key length **2048**, prefix selector `google` → Generate. Copy the TXT value.
3. SiteGround → Site Tools (surgeftw.com) → Domain → **DNS Zone Editor** → TXT: Name `google._domainkey`, Value = the copied
   `v=DKIM1; k=rsa; p=...` string (SiteGround accepts it in one piece) → Create. Leave `default._domainkey` (SiteGround's own) alone.
4. Wait about an hour, then back in Google Admin → Authenticate email → **Start authentication**. Status should read "Authenticating email
   with DKIM".
5. Test (T-5): any email from Cai or m.sharpe@surgeftw.com to a Peak or Traverse address. Expect `spf=pass smtp.mailfrom=surgeftw.com`,
   `dkim=pass header.d=surgeftw.com`, `dmarc=pass`. I can read the headers of that one message for you.

No MX change, nothing removed.

### 9.2 365 Aeration: delete the wrong DKIM record (Matthew, Squarespace)

1. Squarespace → Domains → **365aeration.com** → DNS → DNS Settings → Custom records.
2. There are two TXT records with host `google._domainkey`. **Delete the one whose value contains `AvoNSsqx2ABjn`** (it ends
   `7d69+wA/gwIDAQAB`). **Keep the one containing `ArA+zMbqvlIC+`** (ends `fLXP205GDwIDAQAB`).
3. Do **not** touch aeration365.com's own `google._domainkey` (its value legitimately contains `AvoNSsqx2ABjn`).
4. Tell me when it is done: I re-send one TEST to your Traverse inbox and check for `dmarc=pass header.from=365aeration.com`.
5. Optional while there: change 365aeration.com's `_dmarc` TXT to
   `v=DMARC1; p=none; rua=mailto:contact@365aeration.com; aspf=r; adkim=r;` so failures like this show up in reports.

### 9.3 Google Postmaster Tools (optional, free)

postmaster.google.com (signed in as m.sharpe@traverseplatforms.com) → add `traverseplatforms.com` → it shows a
`google-site-verification=...` TXT. Send me the token and I add it in Route 53 (no other TXT is touched). Shows Gmail's spam rate for
the domain.

### 9.4 Surge form on authenticated SMTP (optional hardening, not urgent: the test passed DMARC)

Only if you want it off SiteGround's relay: turn on 2-Step Verification for the Surge mailbox that should send (info@surgeftw.com is the
natural one; From must equal it or a registered alias), create an app password "Surge website" at myaccount.google.com/apppasswords, and
send it to me. Then the same build as Sixfold (smtp.php + gitignored secrets.php), keeping `mail()` as the fallback, a TEST to your
inbox, header check. Note: info@ is a shared company login, so 2SV on it affects everyone who uses it.

### 9.5 Prospect Desk on its own identity (fix 4): options and cost, nothing bought

| Option | Cost | Note |
|---|---|---|
| SES from `mail.traverseplatforms.com` (already set up) | ~$0.10 per 1,000 emails | Free of new accounts; waits on AWS production approval (requested 3 Dec). Replies need a Reply-To on m.sharpe@. |
| New Google Workspace user on traverseplatforms.com (e.g. matthew@) | ~$7-8.40 a month (Business Starter) | Same domain, so it splits the mailbox but not the domain reputation. |
| New look-alike domain (e.g. a `.co` or `trytraverse.com`) at Porkbun + one Workspace user | ~$10-15 a year + ~$7-8.40 a month | Fully separates cold mail from the transactional domain; needs 2-4 weeks of warm-up. |
