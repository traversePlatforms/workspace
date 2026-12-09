# PDF rebrand, overnight 8 to 9 Dec 2026

Matthew asked on 8 Dec: go through all the PDFs we have ever made and rebrand them. This is what the overnight run did. Nothing was uploaded, sent or pushed. Old PDFs (and the HTML sources that were edited) are copied to `_archive/pdf-rebrand-2026-12-08/<same path>` (77 files, gitignored). Drive copies are untouched.

## Counts

- **46 PDFs rebranded**: 29 with the full Traverse look, 17 with their own brand kept and a small "Documentation by Traverse" credit.
- **20 already had Traverse** (kit pages or credit): left alone.
- Everything else skipped (reasons below). 566 PDFs in the repo; about 300 are raw permit files from other people.

## Rebranded: full Traverse look (md2pdf.mjs or the kit skeleton on the HTML source, words kept)

Markdown sources (md2pdf.mjs), commit 12c0aed0:
- matthew/clients/peak-pickleball: cammie-automations-agenda-2026-11-24, cammie-email-review-2026-12-07, meta-ad-plan-2026-11-23, patch-automations-2026-11-23, website-plan-2026-11-23, wordpress-review-2026-11-23, connect-accounts-2026-11-23, outbox-patch-replacement-plan-2026-11-23
- matthew/hiring-system: HOW-TO, plan-for-brandon-2026-12-07
- matthew/peak-pickleball-sponsorship: hot-leads-ranked-2026-12-07, sponsor-payment-process-2026-11-23

HTML sources (rebuilt on the kit, same words), commit 4838f13a and 3f782321:
- matthew/claire: lawn-first-25-lots, lawn-second-batch-lots, lawn-measuring-how-to, peak-first-20-lookups, peak-lookups-how-to, traverse/traverse-outreach-how-to, traverse/traverse-first-outreach-lists
- matthew/bria/peak: peak-lookups-how-to
- matthew/peak-pickleball-sponsorship: sponsor-add-ons-for-brandon-2026-11-20, Peak-Sales-Plan, Peak-Sponsor-Prospecting
- matthew/fiverr/Items to make sure Claude puts into the appro/For Claire: files 1 to 6 (same sources as the Claire ones above). This folder is untracked in git, so these six are not in a commit.

## Rebranded: own brand kept + "Documentation by Traverse" credit

Sixfold/365 and Surge pieces (commit 07876b22). The credit is stamped on the last page, bottom margin, over the existing PDF, so the layout is exactly as before. The HTML sources are unchanged, so a re-print from them will lose the credit until it is added there.
- sixfold/operations: work-rates, crew-shirt-spec, gear-checklist, quote-walk-sheet, job-closeout
- sixfold/research: logo-prior-use-screen
- sixfold/tax-credit-notebook: reference-notebook
- sixfold/brand: ridge-mark, ridge-lineage, combined-365-2026-10/sixfold-name-options, aeration-365/kit/BRAND-GUIDE, training-kit/sixfold-logo-and-colours
- sixfold/team-share: index-sheet
- sixfold/marketing: funding-one-pager
- surge/website/rebuild-brief: rebuild-brief, seo-explained
- matthew/peak-pickleball-sponsorship/venue-rental-2026-11/dana-concept/peak-expo-booth-concept (reprinted with the credit; commit 4838f13a)

## Already had Traverse (not touched)

traverse/business client-agreement, client-agreement-DRAFT, client-contract-outline-DRAFT; traverse/ops meta-traverse-hub-setup; assistant/connections; matthew/claire/peak/local-advertisers-how-to; matthew/clients/peak-pickleball asks-tyler-cammie, tyler-open-questions; reports/RYVL-briefing-for-Nneka-Traverse; matthew/hiring-system go-live-needs; matthew/peak-pickleball-sponsorship sponsor-add-ons-list, sponsor-add-ons-time, reviews/automatic-emails, reviews/lead-rating-review; the two Surge x Peak training packets (call center, tour and closing).

## Skipped, with the reason

- **Agreements, contracts, quotes, signed or sent records**: everything in sixfold/quotes and sixfold/agreements; matthew/peak-pickleball-sponsorship/contracts (all, incl. the Castle Rock signed copy, the DRAFT and PREVIEW agreements); traverse/business/solarexit-poc; matthew/clients/peak-pickleball/website-proposal-2026-11-03 (Quote and its versions, Price and Timeline); sixfold/finance and sixfold/operations/invoice-example.
- **Under personal/** (pay stubs) and **surge/brand/notes/**: not looked at.
- **Received from others**: the whole traverse/data-pipeline permit tree, Cammie's blueprint (from-cammie), Tyler's sponsorship list, Travelin' Tom's licences and certificates.
- **Print geometry**: sixfold/brand/vehicle, sixfold/brand/combined-365-2026-10 print-ready, brand-pack badges and brand sheet, 365-badge-options, sixfold concert ads, sixfold Surge Logo Kit, sixfold/operations FILLABLE forms (fillable-pdf fields), Event signup sheet, client-forms (customer fill-in), surge/drafts fillable charity forms, review-qr pick sheet.
- **Dated records**: End of Day Reports, changelog PDFs, Peak weekly reports (made by shared/tools/eod, dated), the ad-comparison PDFs by date, Sixfold Last Week, before/after handover.
- **Social graphics**: surge/drafts/visual-set-2026-09-14 (four infographics), sixfold/brand/social/review.pdf.
- **Fiverr portfolio samples** (matthew/fiverr/pdf, combined, and the Sixfold copies under Items to make sure...): they are showcase samples, left as made.
- **Superseded or duplicate**: RYVL-Pickleball-briefing-for-Nneka (old; the Traverse version exists), RYVL-briefing-for-Nneka-2026-11-25 and one-pager, sponsor-add-ons-tiers-PREVIEW (the list replaced it).
- **Served by the app**: traverse/app/data/rounds/docs/field-guide.pdf.
- **No source file found** (no .md/.html or generator next to it by name): Peak-Pickleball cost breakdown, Online Audit (and 1-page), website-compare, socials, automation-emails-review, Sponsor-setup-agenda, scope-and-value, Coffee-Partner, Sponsor-Brief, Sponsor-Sheet-DRAFT, Meeting-Game-Plan, Batch-2, Venue-Prospects, desk-report and desk-proposal test PDFs, matthew-sharpe-rates, Marketing-Bundle-Cost-and-Schedule, Horizon audit, Peak-desk-look-proposal, the Sixfold research directories, rebrand concepts, tagline decision, Door Territory, Referral packet, Ad Script Kit, Wildfire pamphlet, Sedalia funding guide, Surge site before and after, the Surge call-center reference packets, Seopoint brief, solarexit, competitor audit, eod-report-example. Many of these were probably made by a script not named after the file; they need a hand look if Matthew wants them redone.
- **Edited-source note**: the same-named source of a few Surge/Sixfold md+html pairs was left alone because the credit stamp was used instead.

## Things that looked off

- The first try at the credit (reprinting the Sixfold/Surge HTML) inflated page counts (1 page became 3) because the Linux machine lacks Segoe UI. That is why those PDFs were stamped instead of reprinted. Any future reprint of the old Windows-made HTML on this machine will run longer than the old PDFs.
- Page counts after the rebrand: Peak-Sponsor-Prospecting 1 to 2, Peak-Sales-Plan 2 to 3, Bria how-to 2 to 3 (last page has two lines), lawn second batch 3 to 4, outreach lists 4 to 5. All just the taller band; nothing cut off.
- md2pdf stamps today's date on the page header, so the rebranded md PDFs show 9 Dec 2026 (the original dates are in their file names or text).
- The jarvis-status.sh script needs LOCALAPPDATA set on this machine (`export LOCALAPPDATA=$HOME/jarvis/localappdata`), or it fails on an unbound variable.
- matthew/clients/peak-pickleball/cammie-automations-agenda: one page needed a tighter style to stay on one page; the .md itself was not changed.

## Commits

12c0aed0 (md batch), 4838f13a (Claire/Bria/Brandon add-ons/expo), 07876b22 (credit stamps), 3f782321 (sales plan, prospecting), plus the report commit below.
