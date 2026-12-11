# One sign-in for the staff (11 Dec 2026)

Matthew, 11 Dec 2026: "Make sure the one sign in applies across the board for everyone".

If a staff person is signed in to their **home app** in a browser, the other apps they **already** have open for them in that browser at the
level they **already** have, with no second code. Nobody gets an app or a level they did not have before. The check is `ownStaff()` in
[owner.php](owner.php) (server: `owner-signin/owner.php`, beside public_html). It only reads the home's files and never writes them.
Matthew's own path (`ownAnchor`: Peak app or J.A.R.V.I.S.) has not changed.

## Inventory (live accounts on 11 Dec 2026: names and roles only)

| Person | Home app (role) | Other apps they already had | Now signed in from home | At |
|---|---|---|---|---|
| Tyler | Peak app (apps) | Peak Emails view, Peak Posts view (home tiles) | Peak Emails, Peak Posts | viewer, viewer |
| Cammie | Peak app (apps) | Peak Emails full, Peak Posts full | Peak Emails, Peak Posts | editor, Peak approver (client) |
| Scott Wilson | Peak app (seller) | Peak Emails view, Peak Posts view | Peak Emails, Peak Posts | viewer, viewer |
| Brandon Long | Peak app (seller) | Peak Emails view, Peak Posts view | Peak Emails, Peak Posts | viewer, viewer |
| Nneka | Peak app (expo) | Peak Emails full | Peak Emails | editor |
| Bria | Peak app (seller) | Peak Posts draft | Peak Posts | drafter (never approves) |
| Cai Silva | Peak app (seller) | Hiring desk hire-d219d7 (her own account) | Hiring desk | her own account and rights per location |
| Lance | Peak app (seller) | none (QR and Peak numbers are inside the Peak app) | nothing | |
| Claire | Peak app (seller) | Traverse Prospects (outreach, own code) | **nothing: left out** (another company, see below) | |
| Jen McPherson | Sixfold 365 app (admin) | Sixfold Posts (client, scope sixfold, own code) | Sixfold Posts | her own client account |
| Brad McPherson | Sixfold 365 app (crew) | none | nothing | |
| Claude Check | (all) | | never (excluded by name) | |
| Matthew Sharpe | Peak app / J.A.R.V.I.S. | everything | unchanged (`ownAnchor`) | |

Sixfold Emails (emails-946ea2) and the Surge and Traverse Posts and Emails have no staff accounts (only Matthew and Claude Check), so
nobody new reaches them. The Traverse Emails app stays read only, and nothing here sends, approves or posts.

## Where the level comes from

- **Peak Emails** (`/outbox-092b0f/auto/`) and **Peak Posts** (`/posts-9f88b1/`): the same level the Peak home screen's tile gives
  (`desk-qr.php homeLevel`: the person's apps list in `peak-desk-data/accounts.json`, and the app switched on in `home-apps.json`). The app
  makes exactly the session its 60-second tile handoff makes: Peak only, 12 hours, then made again on the next visit while the Peak app
  sign-in lasts (60 days from last use). If an app is switched off on the home screen, nobody gets it this way.
- **Sixfold Posts** (`/posts-ab8c57/`) and the **Hiring desk** (`/hire-d219d7/`): a named link (`OWN_STAFF_APPS` in owner.php: Jen to
  her Sixfold Posts account, Cai to her Hiring account). The app signs in that person's **own** account, as their code would. It refuses
  if two accounts share the name, if the account is an admin (Posts) or an owner (Hiring), or if the account is gone or switched off.
  The role and scope are the account's own.

## The home check

- **Peak app**: cookie `peakdesk`. The session must have been used within 60 days, and an account with that name and the same role must
  still exist (just one). Never Matthew, never Claude Check, never "See through their eyes".
- **Sixfold 365 app**: cookie `sfr`, checked the way `api/rounds.php` checks it: its signature with the app's session key, not run
  out, its sign-in still on the signed-in list (signing out on the phone removes it), and not ended by an admin's Sign out. The name and
  role are the person's **current** line. Never the super line, never Claude Check.

## Rules kept

- Company A never reaches company B. Each app names the one home it takes: Peak people get nothing in Sixfold's or Traverse's apps, and
  Sixfold people get nothing in Peak's. Cai's Hiring link is the one exception that crosses apps. She already had that account, and the
  brief listed it.
- Customer installs (tr-, ty-, tx-, ts-, tg-, tq-, hl-, summit-, practice-) and Claude Check never take this.
- Feature switches are untouched (Cammie's Design studio, Contracts for Tyler, the review-team switch, sending).
- **Signing out** of one of these apps leaves that person's own mark in the browser (cookie `own_out_<app>`, a short hash per person, 12
  hours, cleared by a code sign-in there). Their mark stops them but not a colleague on the same browser. Matthew's sign-out still
  leaves `1`, which stops everyone, and any mark still stops Matthew's own one sign-in, as before.

## Left out, and why

- **Claire to Traverse Prospects**: her Prospects account is Traverse's, and her home is the Peak app. Linking the two would carry a Peak
  sign-in into another company's app, so she keeps typing her Prospects code. Turning it on takes one line in `OWN_STAFF_APPS` once
  Matthew says yes.
- **Cai, Bria and Brandon in the Sixfold 365 app**: these are Sixfold accounts. Nothing from Peak signs anyone into the Sixfold app, and
  the Sixfold app is never a target.
- **Jen's quote login "Jen"**: only her "Jen McPherson" line is linked.

## Tests

- `node shared/owner-signin/tests/staff-test.mjs`: staff get in at their own level, staff without an account are refused, A never
  reaches B, sign-out marks, switches off, forged, expired, kicked and unlisted Sixfold cookies, and Matthew unchanged.
- `node shared/owner-signin/tests/owner-test.mjs`: Matthew's one sign-in, unchanged.
