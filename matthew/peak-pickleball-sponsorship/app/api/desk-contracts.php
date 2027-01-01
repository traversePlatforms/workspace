<?php
/* Contracts: send to sign, sign online, the welcome package (2026-11-30, Matthew: "tyler is suppose to be sending me some contracts for these
   sponsor stuff and what id like to do is have it so when brandon selects packages and addons that it will automatically develop a form that
   can be sent that has all that information but all the company information of the company that is signing. And then automatically send it
   to them and some sort of welcome package").

   1. The template (More, Proposals; admins): Peak's sponsorship agreement as plain text with merge fields ({sponsor.legal_name},
      {lines_table}, {total}, {peak.legal_name} ... CT_FIELDS). Uploaded (.docx, .pdf, .txt: the text is read out for the admin to check) or
      pasted. Every save is a new version; each contract keeps the version it was sent with. Until Tyler's contract is in, the built-in
      version 0 is a marked PLACEHOLDER that merges every field, and sending is refused ("Waiting on Peak's contract from Tyler.").
   2. Send to sign (sellers and admins, on a proposal): the contract filled from the proposal (packages, add-ons, lines, term, schedule, totals)
      and the company's details from the card (name, website, phone, the contact), which the seller can fill in or correct in a preview. ONE
      tap of Send = one desk email from Peak Partnerships with the seller's signature to the signer (desk-email.php dmSend: Don't contact and
      the do-not-email list, the desk's open image when that setting is on), carrying a signed link to the public signing page (sign.php,
      /peak-sign/). Not an attachment. The link expires (30 days, a setting) and can be voided; sending again voids the old link, and so does
      saving a new version of the proposal.
   3. The signing page (sign.php): the full contract; the sponsor confirms or completes the company's details (legal name, billing address,
      signer and title, billing email and phone, optionally a logo for signage: png, svg or pdf up to CT_LOGO_MAX, kept 0600), types their
      name, draws a signature and ticks I agree. Kept: name, title, time, IP address and device (Traverse's privacy policy, "Signing an
      agreement online"). The contract is filled again with what they entered and a signed PDF is made here (ctPdf: plain PHP, no tools on the
      server needed; the signature PNG is decoded and drawn on white). The proposal becomes Signed (deals.json, the same record the tablet
      signing makes, so Take payment and the rest work as before), the card moves to Signed, and the seller and Matthew get an alert.
      Optional: "Peak countersigns" (OFF): the countersigner gets a link (the server's own mailbox) and the deal is final only once they sign.
   4. After signing: the signed copy (a link to the PDF; the QuickBooks pay link when QuickBooks is connected, else "we'll send your first
      invoice"), copying the seller (their reply address) and Matthew (if set), and the welcome package. OFF by default behind "Send the
      welcome package automatically" (admins), wording Matthew approves first (mail/welcome-package-DRAFT.md). Until then the seller sends
      each by hand from the signed proposal, with a preview. Automatic ones go by "Peak email", so their replies are Matthew's (desk-inbox.php
      inViaOf); the seller's own go to the card. A [bracketed placeholder] in an email stops it.
   5. The close order (1 Dec 2026, Brandon: "Take payment right when you get the verbal yes, then send welcome packet and receipt, then send
      contract once it's done. This is how a close needs to happen."): once a proposal's first payment is in (desk-deals.php: no signature
      needed first), the welcome package and a receipt go from the proposal itself (ctDealPost), each by hand with a preview, once, to the
      card's best contact or one picked. The receipt says what was paid, when and how; no legal wording. The welcome package keeps its rule
      (the automatic switch stays Matthew's; a [placeholder] stops it); sent here, a later contract counts it as sent and never sends it
      again. Send to sign comes third on the page, still blocked by the placeholder rule.
   6. Peak's own agreement (3 Dec 2026, Matthew: "rather than sending a document we send a url that they can load it up and sign it"): the
      one-page agreement (contracts/sponsorship-agreement-DESK-TEMPLATE.txt) is the live template. Its fields beyond the first ones:
      {end_date} (the last day of the term's last month), {fee} ($3,000 per month), {first_payment_terms} (what of the first payment is
      already in, from the proposal's recorded payments, and the rest that Peak invoices once it is signed), {next_payments}, and the
      Sponsorship Terms: {terms_date} and {terms_url} (a setting; each contract keeps the Terms version it was sent with, so a new /t/ code
      never changes a link already out). The signing page shows the Terms link and needs a second tick ("I have read and agree to the
      Sponsorship Terms dated ..."); the signed record and the PDF keep the Terms version and link.
      "Online signing live" (an admin setting, OFF to start): while it is off only Matthew's own login and the people on the early list
      (More, Proposals; Brandon Long by default, Matthew 3 Dec evening) can Send to sign; everyone else sees "Online signing isn't switched on yet."
   7. Peak's signature (3 Dec 2026, Matthew: "Dont set a counter signer yet, but lets build it out so we can make it quick if we need it ... we
      can decide if they need to sign it or if i or brandon or if we can use a auto signer."): one admin setting, sigMode, with three choices.
      none (the default, as before): only the sponsor signs; the PDF says who sent it for Peak.
      person: after the sponsor signs, Peak's signer gets a one-time countersign link (ctAskCountersign) and the deal is final once they sign.
      auto: Peak's signer has adopted a signature ONCE through their own one-time emailed link (ctAdoptAsk, sign.php ?adopt=): what it is
         for, name, title, a signature (drawn, or typed for them: 11 Dec) and an authorization tick (CT_ADOPT_WORDS); kept: name, title, time, IP, device, the exact words,
         the PNG (psig-<id>.png, 0600). The moment a sponsor signs, a copy of it goes on that contract (cpsig-<cid>.png) and the deal is final
         at once; the PDF says "signature adopted <date> and applied automatically on <date>" with the adoption record. Automatic can only be
         chosen once the signer it is for has adopted; changing the signer (name or email) or switching automatic off voids the adoption.
      Peak's signer is one person for all three (signerName, signerTitle, signerEmail: stored as peakSigner = csName, peakTitle, csEmail), so
      {peak.signer} always matches who signs; quick picks in CT_PEAK_PEOPLE. With automatic on, {peak.signer} is the name and title adopted.
   8. An agreement of its own for ONE proposal (11 Dec 2026, Matthew: Zenith and Sky Vending's machine placement agreement v8, "by pass the
      depost, by pass the welcome email and immediately send them the contract. And then once they sign it will send to tyler and he will
      counter sign then we will send an ach for the 2400"). D['custom'] on the proposal (set from the server only: php desk.php dealcustom,
      ctCustomSet): its kind (vendor), title, what the other party is called (Vendor), the one payment's name (Launch Period fee, Section 5),
      the full text word for word, and who countersigns for Peak. Send to sign, the signing page, the signed PDF, the countersign and the
      signed copy use that text and those words, never the template, the merge fields, the Sponsorship Terms tick or the logo upload; no
      welcome email or receipt from the desk; Peak's signature is always "a person countersigns" with ITS countersigner, whatever sigMode
      says for everyone else; the signed copy carries the autopay link for its one payment (desk-ach.php: a one-item plan). Every other
      proposal goes exactly as before.
   9. The new close (13 Dec 2026, Matthew: "give tour - make proposal - Brandon goes over the final version of the contract with them in
      person ... 3 bubbles that says, take deposit, go over full contract, sign simplified version. and each button also needs a skip option.
      - Welcome email goes out - Shortly after full agreement to sign goes out - they sign - tyler signs - Then ACH payment goes out ... I
      need to have the old infrasture just stored somewhere and not deleted"; desk-closeflow.php has the code). The full agreement is Scott's
      Standard Sponsorship Agreement word for word (template kind "full", php desk.php cfload full; Section 1 filled from the proposal and the
      card: {monthly_fee}, {exclusivity_yn}, {exclusive_category}, {benefits} = 1.1, {added_terms} = 1.2's Additional Responsibilities or
      Special Terms; anything with no source stays a blank the sponsor completes on the signing page). Its contracts carry kind "full" and
      noTerms: no Sponsorship Terms link or tick; the signing page and the PDF show his sections, numbered clauses, the summary and both
      signature blocks (cfBlocks). On a proposal, after it is made: three bubbles, in any order, each Done or Skipped (who, when; Undo skip
      until the step finishes): Take deposit (the usual payment flow), Go over full contract (Scott's agreement filled in, a tick after Section
      1, 2 and 3 that the sponsor taps: time, who was signed in, device), Sign simplified version (the short form, contracts.json "sf",
      signed on the tablet as dlSign; its PDF kept on the proposal; a [DRAFT ...] first line refuses it; Matthew approved the wording on 13
      Dec: "the short form wording is approved", contracts/sponsorship-short-form-2026-12-13.txt). All three done or skipped = finished: the
      welcome goes at once (by itself, as Peak Partnerships, a [placeholder] stops it), the full agreement to sign 30 minutes after it on the
      automatic run, then as before: they sign, Tyler countersigns, the signed copy with the ACH autopay link. The deposit alone sends nothing.
      Classic (items 5-7 and desk-auto.php, unchanged) stays one switch away: More, Proposals, Close flow (contracts.json set.flow; unset =
      Classic), a proposal's own "Use the classic close", and every proposal with a payment, a contract or a welcome before the build
      (CF_SINCE). Contracts already out keep the version and Terms they went with. The proposal form is simplified in the new close (type of
      sponsor, how much a month, how long, a tier from Peak's flyer (CF_TIERS), additional perks, additional notes, category exclusivity);
      the 16 packages and the add-on catalog stay stored and come back with Classic.
   J.A.R.V.I.S. (desk.php as) is refused every send, the settings and the template. Nothing here touches Matthew's commission.
   Files in DATA_DIR/deals/ (0700): contracts.json (templates, settings, contracts), csig-<cid>.png, clogo-<cid>.<ext>, contract-<cid>.pdf,
   cpsig-<cid>.png (Peak's signature on that contract), psig-<adoption>.png (an adopted signature) (0600). */
declare(strict_types=1);
if (realpath((string) ($_SERVER['SCRIPT_FILENAME'] ?? '')) === realpath(__FILE__)) { http_response_code(404); exit; }
require_once __DIR__ . '/ct-logo.php';
require_once __DIR__ . '/desk-auto.php';   /* 8 Dec 2026: the welcome and agreement by themselves after the deposit; J.A.R.V.I.S. tells Matthew of deposits and signatures */
require_once __DIR__ . '/desk-closeflow.php';   /* 13 Dec 2026: the new close (item 9 above) */

const CT_BASE = 'https://links.peakpickleball.us/sign/';   /* 4 Dec 2026: on Peak's own name (was https://traverseplatforms.com/peak-sign/, which still works) */
const CT_WAIT = 'Waiting on Peak’s contract from Tyler.';
const CT_LOGO_MAX = 5 * 1048576;
/* Brandon is in charge of Peak's signing (Matthew, 30 Nov): the default {peak.signer}, and who gets the countersign link when "Peak countersigns"
   is on (OFF by default; Brandon decides). His title is an admin setting; until it is typed the contract says [title] and nothing is sent. */
const CT_SIGNER = 'Brandon Long';
const CT_SIGNER_EMAIL = 'brandonlong@peakpickleball.us';
/* Peak's signature (3 Dec 2026): who can be picked in one tap (a title left blank is typed by the admin) */
const CT_PEAK_PEOPLE = [['name' => 'Tyler Somogye', 'title' => 'General Manager', 'email' => 'tylersomogye@peakpickleball.us'],
    ['name' => 'Brandon Long', 'title' => '', 'email' => CT_SIGNER_EMAIL], ['name' => 'Matthew Sharpe', 'title' => '', 'email' => 'matthewsharpe@peakpickleball.us']];
const CT_MODES = ['none', 'person', 'auto'];
const CT_ADOPT_DAYS = 14;
const CT_ADOPT_FOR = 'Your signature will be placed on Peak Pickleball sponsorship agreements automatically when a sponsor signs, until an admin turns this off.';
const CT_ADOPT_WORDS = 'I adopt the signature above (drawn or typed) as my signature for Peak Pickleball, and I authorize Peak Pickleball’s sponsor desk to place it, with my name and title, on each Peak Pickleball sponsorship agreement automatically when the sponsor signs, until an admin turns automatic signing off or changes who signs for Peak.';
const CT_SP = ['legal_name' => 'Legal business name', 'address' => 'Billing address', 'signer_name' => 'Signer’s name', 'signer_title' => 'Signer’s title',
    'email' => 'Signer’s email', 'phone' => 'Phone', 'billing_email' => 'Billing email', 'website' => 'Website'];
const CT_MUST = ['legal_name', 'address', 'signer_name', 'signer_title', 'billing_email', 'phone'];   /* the sponsor completes these to sign */
const CT_FIELDS = ['sponsor.legal_name', 'sponsor.address', 'sponsor.signer_name', 'sponsor.signer_title', 'sponsor.email', 'sponsor.phone', 'sponsor.billing_email', 'sponsor.website',
    'packages', 'addons', 'lines_table', 'term', 'start_date', 'total', 'first_payment', 'schedule', 'peak.legal_name', 'peak.signer', 'date',
    'end_date', 'fee', 'first_payment_terms', 'next_payments', 'terms_date', 'terms_url', 'special_terms',
    'monthly_fee', 'exclusivity', 'exclusivity_yn', 'exclusive_category', 'benefits', 'added_terms', 'deposit_today'];   /* 13 Dec 2026: Scott's full agreement and the short form (desk-closeflow.php cfVals) */
/* the Sponsorship Terms a new contract is sent with, until an admin sets a newer version (3 Dec 2026: published, the short link pinned to it) */
const CT_TERMS = ['v' => '2026-12-15', 'date' => '15 December 2026', 'url' => 'links.peakpickleball.us/sponsorship-terms-rj338pkq272urkq8fgpy/2026-12-15/', 'long' => 'https://links.peakpickleball.us/sponsorship-terms-rj338pkq272urkq8fgpy/2026-12-15/'];   /* 15 Dec 2026 (Matthew: "Bank only", "Yes, do all of it"): 2.1, payments after the first are QuickBooks invoices paid by bank transfer (ACH) through the autopay Sponsor sets up on the first one (drafts/autopay-wording-2026-12-14.md); links already sent keep theirs */   /* 10 Dec 2026 (Matthew: "yes draft the new terms version. Add them to the 4 that havent signed yet ... We will have tyler sign natalies as is"): Tyler's revisions, 2.1, 2.4, 2.6, 2.7 (new), 3.1, 3.3, 3.6 (new), 3.7 (new), 4.3 (new), 4.4 (new), 5.1, 11.5, 21.6 (new) */   /* 9 Dec 2026 (Matthew: "yes add both and update all five contracts ... let each contract have these terms going forward"): 11.4, new 11.5 (ending early), 12.2 (attorneys' fees and collection costs) */
const CT_OFF = 'Online signing isn’t switched on yet.';
const CT_REMOVED = 'This proposal was removed from the desk, so there is nothing to countersign.';   /* 4 Dec 2026: the Brandon test, signed then removed */
const CT_EARLY = PEAK_LEADS;   /* 8 Dec: Brandon and Scott */   /* 3 Dec evening (Matthew): who may Send to sign while Online signing live is off, besides Matthew */
const CT_WFIELDS = ['first', 'company', 'bought', 'term', 'start_date', 'total', 'first_payment', 'logo_line', 'invoice_line', 'perks_line', 'pay_line'];
const CT_WELCOME_V = 2;   /* 3 Dec 2026: Blake's welcome is the standard; wording saved before it (version 1, the old draft) no longer applies */
const CT_PEAK_SIG = "Peak Partnerships\nPeak Pickleball\npartnerships@peakpickleball.us\n(719) 377-4725";   /* the automatic emails' signature */
const CT_PLACEHOLDER = "[PLACEHOLDER: Peak Pickleball’s sponsorship agreement goes here. Tyler is sending Peak’s own contracts; an admin puts the wording in More, Proposals, Sponsorship agreement. The desk will not send a contract while this text is here.]\n\n"
    . "SPONSORSHIP AGREEMENT (sample wording to test the fields, not a contract)\n\n"
    . "Date: {date}\n\nThis agreement is between {peak.legal_name} (\"Peak\") and {sponsor.legal_name} (\"Sponsor\"), {sponsor.address}. Website: {sponsor.website}.\n\n"
    . "Sponsor contact: {sponsor.signer_name}, {sponsor.signer_title}, {sponsor.email}, {sponsor.phone}. Invoices go to {sponsor.billing_email}.\n\n"
    . "1. What the Sponsor buys\nPackages: {packages}\nAdd-ons: {addons}\n\n{lines_table}\n\n"
    . "2. Term\n{term}, starting {start_date}.\n\n"
    . "3. Payment\nTotal: {total}. First payment: {first_payment}.\n{schedule}\n\n"
    . "4. Signatures\nFor Peak: {peak.signer}\nFor the Sponsor: {sponsor.signer_name}, {sponsor.signer_title}";

/* ---- an agreement of its own for one proposal (11 Dec 2026, item 8 above) ---- */
const CT_CUSTOM_KINDS = ['vendor' => 'Vendor'];
function ctCustom(?array $D): ?array { return dlCustom($D); }
/** the contract's own agreement (kept on the contract when it was sent), else null */
function ctCu(?array $c): ?array { return is_array($c['custom'] ?? null) ? $c['custom'] : null; }
/** "sponsorship agreement" or the agreement's own title, for the emails and pages */
function ctTitleOf(?array $cu): string { return $cu ? (string) $cu['title'] : 'sponsorship agreement'; }
/** 16 Dec 2026 (a stray line "#peak-desk-data/deals/deals.json" came in with Zenith's text when it was saved): a line that is only a file path
    ("#peak-desk-data/..." or any line starting with # followed by a path with a slash and .json/.php/.md, or a bare path of that kind) is taken
    out of an agreement's words on save. Returns [the clean text, the lines taken out]. Words already signed are never changed by this. */
function ctStripPathLines(string $text): array {
    $keep = []; $gone = [];
    foreach (explode("\n", $text) as $ln) {
        $t = trim($ln);
        if ($t !== '' && (preg_match('~^#[^\n]*/[^\n]*\.(json|php|md)\b~i', $t) || preg_match('~^[\w.\-]+(?:/[\w.\-]+)+\.(json|php|md)$~i', $t))) { $gone[] = mb_substr($t, 0, 120); continue; }
        $keep[] = $ln;
    }
    return [trim(implode("\n", $keep)), $gone];
}
/** php desk.php dealcustom <did> --go "<Matthew's words>" < custom.json: kind, title, party, fee, feeRef, text, src, cs {name, title, email}.
    Only on a proposal that is not signed and has no payment on it; an open link is voided (it showed other words). */
function ctCustomSet(string $did, array $in, string $me, string $go): array {
    $kind = (string) ($in['kind'] ?? ''); if (!isset(CT_CUSTOM_KINDS[$kind])) return ['error' => 'kind must be one of: ' . implode(', ', array_keys(CT_CUSTOM_KINDS))];
    $text = trim(str_replace(["\r\n", "\r"], "\n", (string) ($in['text'] ?? ''))); [$text, $stray] = ctStripPathLines($text); if ($text === '' || mb_strlen($text) > 80000) return ['error' => 'the text is empty or over 80,000 characters'];
    if (preg_match('/\[[^\]\n]{3,}\]/', $text, $m)) return ['error' => 'the text still has ' . $m[0] . ' in it'];
    $title = clean($in['title'] ?? '', 80); $party = clean($in['party'] ?? CT_CUSTOM_KINDS[$kind], 40); $fee = clean($in['fee'] ?? '', 60); $ref = clean($in['feeRef'] ?? '', 40);
    $cs = ['name' => clean($in['cs']['name'] ?? '', 80), 'title' => clean($in['cs']['title'] ?? '', 100), 'email' => strtolower(clean($in['cs']['email'] ?? '', 160))];
    if ($title === '' || $party === '' || $fee === '') return ['error' => 'title, party and fee are needed'];
    if ($cs['name'] === '' || $cs['title'] === '' || !filter_var($cs['email'], FILTER_VALIDATE_EMAIL)) return ['error' => 'cs needs a name, a title and an email (who countersigns for Peak)'];
    if (mb_strlen($go) < 3) return ['error' => 'needs Matthew\'s words: --go "<what he said>"'];
    return dlLock(function () use ($did, $kind, $text, $title, $party, $fee, $ref, $cs, $in, $me, $go, $stray) {
        $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.'];
        if (!empty($D['signed'])) return ['error' => 'That proposal is signed.']; if (dlMoneyIn($D)) return ['error' => 'That proposal has a payment or an invoice on it.'];
        $all['deals'][$did]['custom'] = ['kind' => $kind, 'title' => $title, 'party' => $party, 'fee' => $fee, 'feeRef' => $ref, 'text' => $text, 'th' => substr(hash('sha256', $text), 0, 16),
            'src' => clean($in['src'] ?? '', 160), 'cs' => $cs, 'by' => $me, 'at' => time(), 'go' => mb_substr($go, 0, 300)];
        $A = ctAll(); $n = ctVoidOpen($A, $did, $me, 'the agreement’s words changed'); if ($n) ctSave($A);
        if (!dlW('deals.json', $all)) return ['error' => 'Not saved.'];
        dlLog(['t' => 'ct-custom', 'did' => $did, 'kind' => $kind, 'title' => $title, 'th' => substr(hash('sha256', $text), 0, 16), 'cs' => $cs['name'], 'by' => $me, 'go' => mb_substr($go, 0, 300), 'voided' => $n] + ($stray ? ['stray' => count($stray)] : []));
        return ['ok' => true, 'did' => $did, 'th' => substr(hash('sha256', $text), 0, 16), 'chars' => mb_strlen($text), 'voided' => $n] + ($stray ? ['removed' => $stray, 'note' => 'Took out ' . count($stray) . ' line' . (count($stray) === 1 ? '' : 's') . ' that were only a file path: ' . implode(' | ', $stray)] : []);
    });
}
/** New words on an OPEN link with an agreement of its own, the SAME link (12 Dec 2026, Matthew: "do not make a new contract ... we should be able
    to adjust the current contract in the link theyve been sent"). php desk.php ctcustomtext <cid> --go "<Matthew's words>" < {text, line}.
    Only while the link is sent and not signed. The words it showed before, their views and when they were replaced stay on the contract (vhist),
    the page says "Updated <date>: <line>", the proposal's own agreement takes the same words (a later send or PDF matches). Nothing is emailed. */
function ctCustomText(string $cid, array $in, string $me, string $go): array {
    $text = trim(str_replace(["\r\n", "\r"], "\n", (string) ($in['text'] ?? ''))); [$text, $stray] = ctStripPathLines($text); if ($text === '' || mb_strlen($text) > 80000) return ['error' => 'the text is empty or over 80,000 characters'];
    if (preg_match('/\[[^\]\n]{3,}\]/', $text, $m)) return ['error' => 'the text still has ' . $m[0] . ' in it'];
    $line = clean($in['line'] ?? '', 200); if ($line === '') return ['error' => 'line is needed: what changed, one line, shown on the page'];
    if (mb_strlen($go) < 3) return ['error' => 'needs Matthew\'s words: --go "<what he said>"'];
    return dlLock(function () use ($cid, $text, $line, $me, $go, $stray) {
        $A = ctAll(); $c = $A['c'][$cid] ?? null; if (!$c) return ['error' => 'No such contract.'];
        if (!ctCu($c)) return ['error' => 'This link carries the sponsorship template, not an agreement of its own: use Change terms.'];
        if (ctState($c) !== 'sent') return ['error' => 'Only a link that is still open (sent, not signed, not expired) can take new words.'];
        $th = substr(hash('sha256', $text), 0, 16); if ($th === (string) ($c['custom']['th'] ?? '')) return ['ok' => true, 'same' => true, 'cid' => $cid];
        $now = ctNow(); $g = mb_substr($go, 0, 300);
        $A['c'][$cid]['vhist'][] = ['v' => (int) $c['v'], 'text' => (string) ($c['text'] ?? ''), 'th' => (string) ($c['custom']['th'] ?? ''), 'views' => (array) ($c['views'] ?? []), 'replaced' => $now, 'by' => $me, 'why' => 'new words', 'line' => $line];
        $A['c'][$cid]['text'] = $text; $A['c'][$cid]['custom']['th'] = $th; $A['c'][$cid]['views'] = [];
        $A['c'][$cid]['updated'] = ['at' => $now, 'by' => $me, 'v' => (int) $c['v'], 'line' => $line, 'why' => 'new words', 'go' => $g];
        $all = dlJ('deals.json', ['deals' => []]); $did = (string) $c['did'];
        if (isset($all['deals'][$did]['custom'])) { $all['deals'][$did]['custom']['text'] = $text; $all['deals'][$did]['custom']['th'] = $th; $all['deals'][$did]['custom']['at'] = time(); $all['deals'][$did]['custom']['go'] = $g; }
        if (!ctSave($A)) return ['error' => 'Not saved.'];
        if (isset($all['deals'][$did]['custom']) && !dlW('deals.json', $all)) return ['error' => 'The link has the new words, but the proposal did not save them. Tell Matthew.'];
        dlLog(['t' => 'ct-custom-text', 'cid' => $cid, 'did' => $did, 'th' => $th, 'line' => $line, 'by' => $me, 'go' => $g] + ($stray ? ['stray' => count($stray)] : []));
        return ['ok' => true, 'cid' => $cid, 'th' => $th, 'chars' => mb_strlen($text)] + ($stray ? ['removed' => $stray, 'note' => 'Took out ' . count($stray) . ' line' . (count($stray) === 1 ? '' : 's') . ' that were only a file path: ' . implode(' | ', $stray)] : []);
    });
}
/** the agreement's text as the signing page shows it (11 Dec 2026): a line in capitals is a heading; "1. Machine Placement." (and 6A., 16A.)
    starting a paragraph is bold; every word as written */
function ctDocHtml(callable $h, string $text): string {
    $o = ''; foreach (explode("\n", $text) as $ln) { $t = trim($ln); if ($t === '') continue;
        if (preg_match('/^[^a-z]{4,80}$/', $t) && preg_match('/[A-Z]{3}/', $t)) { $o .= '<h3>' . $h($t) . '</h3>'; continue; }
        if (preg_match('/^(\d{1,2}[A-Z]?\. [^.\n]{1,70}\.)\s+(.*)$/s', $t, $m)) { $o .= '<p><b>' . $h($m[1]) . '</b> ' . $h($m[2]) . '</p>'; continue; }
        $o .= '<p>' . $h($t) . '</p>'; }
    return $o;
}

/* ---- the file ---- */
function ctAll(): array { $j = dlJ('contracts.json', []); return ['tpl' => is_array($j['tpl'] ?? null) ? $j['tpl'] : [], 'set' => is_array($j['set'] ?? null) ? $j['set'] : [], 'c' => is_array($j['c'] ?? null) ? $j['c'] : [], 'sf' => is_array($j['sf'] ?? null) ? $j['sf'] : []]; }   /* 13 Dec: sf, the short form's versions */
function ctSave(array $A): bool { return dlW('contracts.json', $A); }
function ctNow(): int { return bkNow(); }
function ctBase(): string { $e = bkTest() ? (string) getenv('DESK_SIGN_BASE') : ''; return $e !== '' ? $e : CT_BASE; }

/* ---- the template ---- */
/** 13 Dec 2026: two kinds of version: 'classic' (the one-page agreement with the Sponsorship Terms: Classic and every contract sent before)
    and 'full' (Scott's full agreement, kind "full" on the version: the new close). The newest of the kind asked for; a version by number whatever its kind. */
function ctTpl(?array $A = null, ?int $v = null, string $kind = 'classic'): array {
    $A ??= ctAll(); $L = $A['tpl'];
    if ($v !== null) { foreach ($L as $t) if ((int) $t['v'] === $v) return $t + ['placeholder' => ctIsPh((string) $t['text'])]; if ($v !== 0) return ['v' => $v, 'text' => '', 'placeholder' => true]; }
    $L = array_values(array_filter($L, fn($t) => ((string) ($t['kind'] ?? '') === 'full') === ($kind === 'full')));
    if ($v === null && $L) { $t = $L[count($L) - 1]; return $t + ['placeholder' => ctIsPh((string) $t['text'])]; }
    if ($kind === 'full') return ['v' => 0, 'text' => '', 'kind' => 'full', 'by' => '', 'at' => 0, 'src' => '', 'placeholder' => true];
    return ['v' => 0, 'text' => CT_PLACEHOLDER, 'by' => 'built in', 'at' => 0, 'src' => 'seed', 'placeholder' => true];
}
function ctIsPh(string $t): bool { return trim($t) === '' || stripos($t, '[PLACEHOLDER') !== false; }
/** '' when the template's fields are all known, else what is wrong */
function ctTplCheck(string $t): string {
    if (trim($t) === '') return 'The agreement is empty.';
    if (mb_strlen($t) > 80000) return 'Keep the agreement under 80,000 characters.';
    if (preg_match_all('/\{([^{}\n]{1,60})\}/', $t, $m)) foreach ($m[1] as $f) if (!in_array($f, CT_FIELDS, true)) return '{' . $f . '} is not one of the fields. The fields are {' . implode('}, {', CT_FIELDS) . '}.';
    return '';
}
function ctTplSave(array $b, string $me): array {
    $t = trim(str_replace(["\r\n", "\r"], "\n", (string) ($b['text'] ?? ''))); $why = ctTplCheck($t); if ($why !== '') return ['error' => $why];
    $src = in_array($b['src'] ?? '', ['docx', 'pdf', 'txt', 'paste'], true) ? (string) $b['src'] : 'paste'; $name = clean($b['name'] ?? '', 120);
    $kind = ($b['kind'] ?? '') === 'full' && PHP_SAPI === 'cli' && !defined('DESK_VIA') ? 'full' : 'classic';   /* 13 Dec: Scott's full agreement only from the server (php desk.php cfload full); the page's editor is the Classic one-page agreement */
    $go = PHP_SAPI === 'cli' ? clean($b['go'] ?? '', 300) : '';
    return dlLock(function () use ($t, $src, $name, $me, $kind, $go) {
        $A = ctAll(); $cur = ctTpl($A, null, $kind); if ($cur['v'] && (string) $cur['text'] === $t) return ['ok' => true, 'v' => (int) $cur['v'], 'same' => true];
        $v = max(array_merge([0], array_map(fn($x) => (int) $x['v'], $A['tpl']))) + 1;   /* one number line for both kinds; older versions never change */
        $A['tpl'][] = ['v' => $v, 'text' => $t, 'by' => $me, 'at' => ctNow(), 'src' => $src, 'name' => $name] + ($kind === 'full' ? ['kind' => 'full'] : []) + ($go !== '' ? ['go' => ['words' => $go, 'via' => 'server']] : []) + (defined('DESK_GO') ? ['go' => ['words' => DESK_GO, 'via' => defined('DESK_VIA') ? DESK_VIA : '']] : []);
        if (!ctSave($A)) return ['error' => 'The agreement could not be saved.', 'code' => 500];
        dlLog(['t' => 'ct-template', 'v' => $v, 'by' => $me, 'src' => $src, 'placeholder' => ctIsPh($t)] + (defined('DESK_GO') ? ['via' => defined('DESK_VIA') ? DESK_VIA : '', 'go' => DESK_GO] : [])); return ['ok' => true, 'v' => $v, 'placeholder' => ctIsPh($t)];
    });
}
/** the text of an uploaded .docx, .pdf or .txt (nothing is saved: the admin checks it, adds the fields, then saves) */
function ctTplRead(array $b): array {
    $name = strtolower(clean($b['name'] ?? '', 160)); $raw = base64_decode((string) ($b['file'] ?? ''), true);
    if ($raw === false || $raw === '') return ['error' => 'That file did not come through.'];
    if (strlen($raw) > 8 * 1048576) return ['error' => 'Keep the file under 8 MB.'];
    if (substr($raw, 0, 2) === 'PK') { $x = ctZipEntry($raw, 'word/document.xml'); if ($x === null) return ['error' => 'That does not look like a Word (.docx) file. Save it as .docx, or paste the text.']; $text = ctDocxText($x); $src = 'docx'; }
    elseif (substr($raw, 0, 5) === '%PDF-') { $text = ctPdfText($raw); if ($text === null) return ['error' => 'The text could not be read out of that PDF. Copy the text from it and paste it instead.']; $src = 'pdf'; }
    elseif (preg_match('//u', $raw) && !preg_match('/[\x00-\x08\x0E-\x1F]/', $raw)) { $text = $raw; $src = 'txt'; }
    else return ['error' => 'Upload a .docx, a .pdf or a .txt file, or paste the text.'];
    $text = trim((string) preg_replace("/\n{3,}/", "\n\n", str_replace(["\r\n", "\r", "\f"], "\n", $text)));
    if ($text === '') return ['error' => 'There was no text in that file' . ($src === 'pdf' ? ' (a scanned PDF has none). Paste the text instead.' : '.')];
    return ['ok' => true, 'text' => mb_substr($text, 0, 80000), 'src' => $src, 'name' => $name];
}
/** one file out of a zip (a .docx), stored or deflated */
function ctZipEntry(string $zip, string $want): ?string {
    $e = strrpos($zip, "PK\x05\x06"); if ($e === false || $e + 22 > strlen($zip)) return null;
    $n = unpack('v', substr($zip, $e + 10, 2))[1]; $off = unpack('V', substr($zip, $e + 16, 4))[1];
    for ($i = 0; $i < $n && $off + 46 <= strlen($zip); $i++) {
        if (substr($zip, $off, 4) !== "PK\x01\x02") return null;
        $h = unpack('vmethod/vtime/vdate/Vcrc/Vcsize/Vusize/vnlen/velen/vclen/vdisk/viattr/Veattr/Vlh', substr($zip, $off + 10, 36));
        $nm = substr($zip, $off + 46, $h['nlen']); $off += 46 + $h['nlen'] + $h['elen'] + $h['clen'];
        if ($nm !== $want) continue;
        $lh = $h['lh']; if (substr($zip, $lh, 4) !== "PK\x03\x04") return null;
        $l = unpack('vnlen/velen', substr($zip, $lh + 26, 4)); $data = substr($zip, $lh + 30 + $l['nlen'] + $l['elen'], $h['csize']);
        if ($h['usize'] > 40 * 1048576) return null;
        if ($h['method'] === 0) return $data;
        if ($h['method'] === 8) { $x = @gzinflate($data); return $x === false ? null : $x; }
        return null;
    }
    return null;
}
function ctDocxText(string $xml): string {
    $x = (string) preg_replace('~<w:tab\b[^>]*/>~', "\t", $xml); $x = (string) preg_replace('~<w:(br|cr)\b[^>]*/>~', "\n", $x); $x = (string) preg_replace('~</w:p>~', "\n", $x);
    $x = (string) preg_replace('~<w:instrText\b.*?</w:instrText>~s', '', $x);
    return html_entity_decode(strip_tags($x), ENT_QUOTES | ENT_XML1, 'UTF-8');
}
/** a PDF's text: pdftotext where it is installed, else Ghostscript's text device (the server has gs); null when neither reads it */
function ctPdfText(string $pdf): ?string {
    $tmp = tempnam(sys_get_temp_dir(), 'ctpdf'); if ($tmp === false) return null; file_put_contents($tmp, $pdf);
    try {
        foreach ([['/usr/bin/pdftotext', '-layout', '-enc', 'UTF-8', $tmp, '-'], ['/usr/local/bin/pdftotext', '-layout', '-enc', 'UTF-8', $tmp, '-'], ['/usr/bin/gs', '-q', '-dNOPAUSE', '-dBATCH', '-dSAFER', '-sDEVICE=txtwrite', '-sOutputFile=-', $tmp], ['/bin/gs', '-q', '-dNOPAUSE', '-dBATCH', '-dSAFER', '-sDEVICE=txtwrite', '-sOutputFile=-', $tmp]] as $cmd) {
            if (!is_executable($cmd[0])) continue;
            $p = proc_open($cmd, [0 => ['pipe', 'r'], 1 => ['pipe', 'w'], 2 => ['pipe', 'w']], $pp); if (!is_resource($p)) continue;
            fclose($pp[0]); $o = (string) stream_get_contents($pp[1]); fclose($pp[1]); fclose($pp[2]); $rc = proc_close($p);
            if ($rc === 0 && trim($o) !== '') return mb_convert_encoding($o, 'UTF-8', 'UTF-8');
        }
        return null;
    } finally { @unlink($tmp); }
}

/* ---- the settings (admins) ---- */
/* the welcome email (3 Dec 2026, Matthew: Blake's welcome to Castle Rock Hormone Health is the standard; matthew/clients/peak-pickleball/templates/
   sponsor-welcome-email.html). Plain words here: the desk email adds the seller's signature and Peak's address, so no name is typed in it. */
function ctWelcomeDefaults(): array {
    return [
        'subject' => 'Welcome to Peak Pickleball, {company}',
        'body' => "Hi {first},\n\nWelcome to Peak Pickleball, and congratulations on coming on board as a sponsor! We're excited to have {company} with us, and our members are going to love getting to know you.\n\n{pay_line}\n\n"
            . "We'd like to start introducing you to our members and followers. When you get a chance, could you send over:\n- Your logo (a high-quality PNG or vector file if you have one)\n- A few good photos of your team or your space\n- Your business name as you'd like it shown, and your social media handles\n\n"
            . "You can just reply to this email with them. I'll follow up in the next few days with the rest of the details.\n\nThanks again, and welcome!",
        'perks' => '',
    ];
}
function ctConf(?array $A = null): array {
    $s = ($A ?? ctAll())['set']; $d = ctWelcomeDefaults(); $w = is_array($s['welcome'] ?? null) && (int) ($s['welcomeV'] ?? 1) >= CT_WELCOME_V ? $s['welcome'] : [];
    $words = []; foreach ($d as $k => $v) $words[$k] = is_string($w[$k] ?? null) && trim($w[$k]) !== '' ? (string) $w[$k] : $v;
    $mode = in_array($s['sigMode'] ?? '', CT_MODES, true) ? (string) $s['sigMode'] : (!empty($s['countersign']) ? 'person' : 'none');
    return ['auto' => !empty($s['auto']), 'countersign' => $mode === 'person', 'sigMode' => $mode, 'adopt' => is_array($s['adopt'] ?? null) ? $s['adopt'] : null,
        'sigBy' => (string) ($s['sigBy'] ?? ''), 'sigAt' => (int) ($s['sigAt'] ?? 0), 'csName' => (string) ($s['csName'] ?? CT_SIGNER), 'csEmail' => (string) ($s['csEmail'] ?? CT_SIGNER_EMAIL),
        'ccMatthew' => (string) ($s['ccMatthew'] ?? ''), 'peakLegal' => (string) ($s['peakLegal'] ?? ''), 'peakSigner' => (string) ($s['peakSigner'] ?? CT_SIGNER), 'peakTitle' => (string) ($s['peakTitle'] ?? ''),
        'days' => max(1, min(90, (int) ($s['days'] ?? 30))), 'welcome' => $words, 'wcustom' => $words !== $d, 'by' => (string) ($s['by'] ?? ''), 'at' => (int) ($s['at'] ?? 0),
        'autoBy' => (string) ($s['autoBy'] ?? ''), 'autoAt' => (int) ($s['autoAt'] ?? 0),
        'early' => is_array($s['early'] ?? null) ? array_values(array_map('strval', $s['early'])) : CT_EARLY,
        'live' => !empty($s['live']), 'liveBy' => (string) ($s['liveBy'] ?? ''), 'liveAt' => (int) ($s['liveAt'] ?? 0),
        'terms' => is_array($s['terms'] ?? null) && !empty($s['terms']['url']) ? $s['terms'] + CT_TERMS : CT_TERMS,
        'flow' => ($s['flow'] ?? '') === 'new' ? 'new' : 'classic', 'flowBy' => (string) ($s['flowBy'] ?? ''), 'flowAt' => (int) ($s['flowAt'] ?? 0)];   /* 13 Dec: Close flow (desk-closeflow.php) */
}
/* ---- Peak's signature (3 Dec 2026) ---- */
/** Peak's signer as the settings have it: name, title, email. In 'none' the name is peakSigner (as before); otherwise the countersigner, kept the same */
function ctSigner(array $conf): array {
    $name = $conf['sigMode'] === 'none' ? $conf['peakSigner'] : $conf['csName'];
    $email = strcasecmp($name, $conf['csName']) === 0 ? $conf['csEmail'] : '';
    if ($email === '') foreach (CT_PEAK_PEOPLE as $p) if (strcasecmp($p['name'], $name) === 0) $email = $p['email'];
    return ['name' => $name, 'title' => $conf['peakTitle'], 'email' => $email];
}
/** the adoption that automatic signing may use now: adopted, by the signer the settings name (name and email), its PNG on file; else null */
function ctAdoptOk(array $conf): ?array {
    $a = $conf['adopt']; if (!$a || ($a['state'] ?? '') !== 'adopted' || empty($a['adopted']['sig'])) return null;
    if (strcasecmp((string) $a['email'], $conf['csEmail']) !== 0 || strcasecmp((string) $a['name'], $conf['csName']) !== 0) return null;
    return is_file(dlDir() . '/' . $a['adopted']['sig']) ? $a : null;
}
/** the mode a sponsor's signature meets now: 'auto' only with a good adoption (else none: the sponsor's signature alone) */
function ctModeNow(array $conf): string { return $conf['sigMode'] === 'auto' && !ctAdoptOk($conf) ? 'none' : $conf['sigMode']; }
/** who {peak.signer} names: with automatic on, the name and title adopted; with a person, the countersigner; else peakSigner */
function ctPeakName(array $conf): array {
    if (ctModeNow($conf) === 'auto') { $a = ctAdoptOk($conf); return ['name' => (string) $a['adopted']['typed'], 'title' => (string) $a['adopted']['title']]; }
    $w = ctSigner($conf); return ['name' => $w['name'], 'title' => $w['title']];
}
function ctAdoptTok(array $a): string { return substr(hash_hmac('sha256', 'ct|adopt|' . $a['id'] . '|' . (int) $a['at'], dlKey()), 0, 32); }
function ctAdoptUrl(array $a): string { return ctBase() . '?adopt=' . $a['id'] . '&token=' . ctAdoptTok($a); }
/** asked | adopted | expired | void */
function ctAdoptState(?array $a): string { if (!$a) return ''; $s = (string) ($a['state'] ?? 'asked'); return $s === 'asked' && (int) $a['exp'] < ctNow() ? 'expired' : $s; }
/** void the adoption (inside the lock, on the loaded settings) */
function ctAdoptVoid(array &$s, string $by, string $why): bool {
    if (!is_array($s['adopt'] ?? null) || !in_array((string) ($s['adopt']['state'] ?? ''), ['asked', 'adopted'], true)) return false;
    $s['adopt']['state'] = 'void'; $s['adopt']['void'] = ['by' => $by, 'at' => ctNow(), 'why' => $why]; return true;
}
/** an admin emails Peak's signer the one-time link to adopt a signature for automatic signing (one tap; never from J.A.R.V.I.S.) */
function ctAdoptAsk(string $me): array {
    $res = dlLock(function () use ($me) {
        $A = ctAll(); $s = $A['set']; $conf = ctConf($A); $w = ctSigner($conf);
        if ($conf['sigMode'] === 'none' && strcasecmp($conf['peakSigner'], $conf['csName']) !== 0) return ['error' => 'Pick who signs for Peak and save first.'];
        if ($w['name'] === '' || !filter_var($w['email'], FILTER_VALIDATE_EMAIL)) return ['error' => 'Pick who signs for Peak (a name and their email) and save first.'];
        $old = $s['adopt'] ?? null; ctAdoptVoid($s, $me, 'a new link was sent');
        if (is_array($old)) { $h = (array) ($s['adoptOld'] ?? []); $h[] = $s['adopt']; $s['adoptOld'] = array_slice($h, -10); }
        $now = ctNow(); $a = ['id' => 'a' . bin2hex(random_bytes(5)), 'name' => $w['name'], 'title' => $w['title'], 'email' => strtolower($w['email']), 'state' => 'asked', 'at' => $now, 'exp' => $now + CT_ADOPT_DAYS * 86400, 'by' => $me];
        $s['adopt'] = $a; $A['set'] = $s; if (!ctSave($A)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => 'ct-adopt-ask', 'id' => $a['id'], 'for' => $a['name'], 'by' => $me]); return ['ok' => true, 'a' => $a];
    });
    if (empty($res['ok'])) return $res; $a = $res['a'];
    $r = ctInternalMail($a['email'], 'Adopt your signature for Peak Pickleball sponsorship agreements', 'Hi ' . ctFirst($a['name']) . ",\n\n" . $me . ' asked you to adopt a signature for Peak Pickleball’s sponsorship agreements. '
        . CT_ADOPT_FOR . "\n\nOpen this link to see what it is for, type your name and title, and draw your signature:\n" . ctAdoptUrl($a) . "\n\nThe link is for you only and works once, until " . date('F j, Y', (int) $a['exp']) . ". If you did not expect this, ignore it.\n", ['kind' => 'adopt', 'key' => 'adopt', 'on' => ['t' => 'adopt', 'id' => $a['id']]]);
    dlLock(function () use ($a, $r) { $A = ctAll(); if (($A['set']['adopt']['id'] ?? '') === $a['id']) { $A['set']['adopt']['mail'] = ['ok' => !empty($r['ok']), 'at' => ctNow(), 'stage' => (string) ($r['stage'] ?? '')] + (!empty($r['queued']) ? ['queued' => true] : []); ctSave($A); } });
    if (!empty($r['queued'])) return ['error' => 'Microsoft did not take the email just now (' . (string) ($r['stage'] ?? '') . '). It tries again by itself and Matthew was told: no need to send it again.', 'code' => 502];
    if (empty($r['ok'])) return ['error' => 'The email did not go (' . ((string) ($r['stage'] ?? '') ?: 'the mail helper') . '). Try again.', 'code' => 502];
    return ['ok' => true, 'to' => $a['email'], 'exp' => (int) $a['exp']];
}
/** the adoption a link opens: the record, or ['why', 'code'] */
function ctAdoptOpen(string $id, string $tok): array {
    $a = ctConf()['adopt']; if (!preg_match('/^a[0-9a-f]{10}$/', $id) || !$a || $a['id'] !== $id || !hash_equals(ctAdoptTok($a), $tok)) return ['why' => 'That link did not work.', 'code' => 404];
    return ['a' => $a];
}
/** Peak's signer adopts their signature (sign.php ?adopt=): checked again under the lock; the link works once */
function ctAdopt(string $id, array $in, string $sig): array {
    $name = clean($in['typed'] ?? '', 100); $title = clean($in['title'] ?? '', 100);
    if ($name === '' || $title === '') return ['why' => 'Type your name and title.'];
    $png = ctSigOk($sig); if ($png === null) return ['why' => 'Draw your signature in the box first.'];
    $how = ctSigMethod($in, $name, $png); if (is_array($how)) return $how;
    if (empty($in['agree'])) return ['why' => 'Tick the box to authorize it.'];
    return dlLock(function () use ($id, $name, $title, $png, $how) {
        $A = ctAll(); $s = $A['set']; $a = $s['adopt'] ?? null; if (!is_array($a) || $a['id'] !== $id) return ['why' => 'That link no longer works: an admin sent a newer one, or turned this off.'];
        $st = ctAdoptState($a); if ($st === 'adopted') return ['why' => 'You have adopted your signature already. Thank you!'];
        if ($st !== 'asked') return ['why' => $st === 'expired' ? 'This link has expired. Ask an admin to send a new one.' : 'That link no longer works: an admin sent a newer one, or changed who signs for Peak.'];
        $sf = 'psig-' . $id . '.png'; $t = dlDir() . '/' . $sf . '.tmp'; if (file_put_contents($t, $png) === false) return ['why' => 'It could not be saved. Try again.']; @chmod($t, 0600); rename($t, dlDir() . '/' . $sf);
        $s['adopt']['state'] = 'adopted';
        $s['adopt']['adopted'] = ['typed' => $name, 'title' => $title, 'at' => ctNow(), 'ip' => (string) ($_SERVER['REMOTE_ADDR'] ?? ''), 'ua' => mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300), 'device' => dlDevice(), 'sig' => $sf, 'for' => CT_ADOPT_FOR, 'words' => CT_ADOPT_WORDS, 'method' => $how];
        $A['set'] = $s; if (!ctSave($A)) return ['why' => 'It was not saved. Try again.'];
        dlLog(['t' => 'ct-adopted', 'id' => $id, 'by' => $name]); return ['ok' => true];
    });
}
/** the adoption as the admin's page sees it (no tokens, no file names, no browser string) */
function ctAdoptCard(?array $a): ?array {
    if (!$a) return null; $o = ['name' => (string) $a['name'], 'email' => (string) $a['email'], 'state' => ctAdoptState($a), 'at' => (int) $a['at'], 'exp' => (int) $a['exp'], 'by' => (string) ($a['by'] ?? ''), 'mail' => $a['mail'] ?? null, 'void' => $a['void'] ?? null];
    if (!empty($a['adopted'])) $o['adopted'] = ['name' => $a['adopted']['typed'], 'title' => $a['adopted']['title'], 'at' => (int) $a['adopted']['at'], 'device' => $a['adopted']['device']];
    return $o;
}

/** the Sponsorship Terms of one contract: the version it was sent with (3 Dec 2026), else the current one */
function ctTermsOf(array $c, array $conf): array { return is_array($c['terms'] ?? null) && !empty($c['terms']['url']) ? $c['terms'] : $conf['terms']; }
function ctTermsHref(array $t): string { $u = (string) $t['url']; return preg_match('#^https?://#i', $u) ? $u : 'https://' . $u; }
/** '' when this login may send a contract now; while "Online signing live" is off only Matthew's own login may (to test with his own email) */
function ctGate(array $conf, string $me): string {
    if ($conf['live']) return '';
    if (defined('DESK_VIA') && !defined('DESK_GO')) return CT_OFF;   /* never through J.A.R.V.I.S. while it is off, unless Matthew's own words go with this send (4 Dec 2026) */
    $early = in_array(strtolower(trim($me)), array_map(fn($n) => strtolower(trim((string) $n)), (array) ($conf['early'] ?? [])), true) && $me !== '';
    return (function_exists('inIsOwner') && inIsOwner($me)) || $early ? '' : CT_OFF;   /* 3 Dec evening: Matthew and the early list (Brandon Long) */
}
function ctSetSave(array $b, string $me): array {
    return dlLock(function () use ($b, $me) {
        $A = ctAll(); $s = $A['set']; $now = ctNow(); $was = ctConf($A); $wasWho = ctSigner($was);
        /* 3 Dec 2026: Peak's signer, one person for {peak.signer} and the countersign / adoption link */
        if (array_key_exists('signerName', $b) || array_key_exists('signerEmail', $b) || array_key_exists('signerTitle', $b)) {
            $n = clean($b['signerName'] ?? $wasWho['name'], 80); $e = strtolower(clean($b['signerEmail'] ?? $wasWho['email'], 160));
            if ($e !== '' && !filter_var($e, FILTER_VALIDATE_EMAIL)) return ['error' => 'The email of who signs for Peak does not look right.'];
            $s['peakSigner'] = $s['csName'] = $n; $s['csEmail'] = $e; if (array_key_exists('signerTitle', $b)) $s['peakTitle'] = clean($b['signerTitle'], 100);
        }
        foreach (['csName' => 80, 'peakLegal' => 160, 'peakSigner' => 120, 'peakTitle' => 100] as $k => $n) if (array_key_exists($k, $b)) $s[$k] = clean($b[$k], $n);
        foreach (['csEmail', 'ccMatthew'] as $k) if (array_key_exists($k, $b)) { $e = strtolower(clean($b[$k], 160)); if ($e !== '' && !filter_var($e, FILTER_VALIDATE_EMAIL)) return ['error' => ($k === 'csEmail' ? 'The countersigner’s' : 'Matthew’s copy') . ' email does not look right.']; $s[$k] = $e; }
        if (array_key_exists('days', $b)) { $d = (int) $b['days']; if ($d < 1 || $d > 90) return ['error' => 'A signing link lasts 1 to 90 days.']; $s['days'] = $d; }
        /* Peak's signature: none | person | auto ('countersign' true/false is the older switch: person or none) */
        $mode = null; if (array_key_exists('sigMode', $b)) { $mode = (string) $b['sigMode']; if (!in_array($mode, CT_MODES, true)) return ['error' => 'Pick one of the three choices for Peak’s signature.']; }
        elseif (array_key_exists('countersign', $b)) $mode = !empty($b['countersign']) ? 'person' : 'none';
        $nowName = (string) ($s['csName'] ?? CT_SIGNER); $nowEmail = (string) ($s['csEmail'] ?? CT_SIGNER_EMAIL);
        $voided = '';
        if (strcasecmp($nowName, $was['csName']) !== 0 || strcasecmp($nowEmail, $was['csEmail']) !== 0) { if (ctAdoptVoid($s, $me, 'who signs for Peak changed')) $voided = 'who signs for Peak changed'; }
        if ($mode !== null) {
            if ($mode !== 'none' && ($nowName === '' || !filter_var($nowEmail, FILTER_VALIDATE_EMAIL))) return ['error' => $mode === 'person' ? 'Pick who countersigns for Peak (a name and their email) first.' : 'Pick who signs for Peak (a name and their email) first.'];
            if ($mode === 'auto') { $tmp = ctConf(['set' => ['sigMode' => 'auto', 'adopt' => $s['adopt'] ?? null, 'csName' => $nowName, 'csEmail' => $nowEmail]] + $A);
                if (!ctAdoptOk($tmp)) return ['error' => ($nowName !== '' ? $nowName : 'Peak’s signer') . ' has not adopted a signature yet' . ($voided !== '' ? ' (' . $voided . ', so they adopt it again)' : '') . '. Tap “Email the link to adopt a signature” first; Automatic signature can be picked once they have.']; }
            if ($was['sigMode'] === 'auto' && $mode !== 'auto') ctAdoptVoid($s, $me, 'automatic signature turned off');
            if ($mode !== $was['sigMode']) { $s['sigBy'] = $me; $s['sigAt'] = $now; }
            $s['sigMode'] = $mode; $s['countersign'] = $mode === 'person';
        } elseif ($was['sigMode'] === 'auto' && $voided !== '') { $s['sigMode'] = 'none'; $s['countersign'] = false; $s['sigBy'] = $me; $s['sigAt'] = $now; }   /* the signer changed under automatic: back to none */
        if ($nowName !== '' && ($s['sigMode'] ?? '') !== '' && $s['sigMode'] !== 'none') $s['peakSigner'] = $nowName;   /* {peak.signer} is who signs */
        if (is_array($b['welcome'] ?? null)) {
            $w = []; foreach (ctWelcomeDefaults() as $k => $v) $w[$k] = trim(str_replace("\r", '', (string) ($b['welcome'][$k] ?? '')));
            foreach ($w as $k => $v) { if ($v === '' && $k !== 'perks') return ['error' => 'The welcome email’s ' . ($k === 'subject' ? 'subject' : 'words') . ' can’t be empty.'];
                if (preg_match_all('/\{([^{}\n]{1,40})\}/', $v, $m)) foreach ($m[1] as $f) if (!in_array($f, CT_WFIELDS, true)) return ['error' => '{' . $f . '} is not one of the welcome fields: {' . implode('}, {', CT_WFIELDS) . '}.']; }
            if (mb_strlen($w['body']) > 5000 || mb_strlen($w['subject']) > 160) return ['error' => 'Keep the welcome email under 5,000 characters and its subject under 160.'];
            if ($w !== ($s['welcome'] ?? null) || (int) ($s['welcomeV'] ?? 1) < CT_WELCOME_V) { $s['welcome'] = $w; $s['welcomeV'] = CT_WELCOME_V; $s['wby'] = $me; $s['wat'] = $now; }
        }
        if (array_key_exists('early', $b)) {   /* 3 Dec evening: who may Send to sign while it is off (names of desk logins, a list or one a line) */
            $L = []; foreach (is_array($b['early']) ? $b['early'] : preg_split('/[\n,;]+/', (string) $b['early']) as $n) { $n = clean((string) $n, 60); if ($n !== '' && !in_array(strtolower($n), array_map('strtolower', $L), true)) $L[] = $n; }
            if (count($L) > 10) return ['error' => 'Keep the early list to 10 people.'];
            $s['early'] = $L;
        }
        if (array_key_exists('live', $b)) { $on = !empty($b['live']); if ($on !== !empty($s['live'])) { $s['liveBy'] = $me; $s['liveAt'] = $now; } $s['live'] = $on; }
        if (array_key_exists('termsDate', $b) || array_key_exists('termsUrl', $b) || array_key_exists('termsLong', $b)) {
            $t = is_array($s['terms'] ?? null) ? $s['terms'] + CT_TERMS : CT_TERMS;
            if (array_key_exists('termsDate', $b)) $t['date'] = clean($b['termsDate'], 40);
            if (array_key_exists('termsUrl', $b)) $t['url'] = (string) preg_replace('#^https?://#i', '', clean($b['termsUrl'], 200));
            if (array_key_exists('termsLong', $b)) $t['long'] = clean($b['termsLong'], 300);
            if ($t['date'] === '' || !preg_match('#^[a-z0-9.-]+\.[a-z]{2,}(/[A-Za-z0-9._~/-]*)?$#i', $t['url'])) return ['error' => 'Type the Terms’ date and their link (like links.peakpickleball.us/t/k5zget).'];
            if ($t['long'] !== '' && !preg_match('#^https://[^\s]+$#', $t['long'])) return ['error' => 'The Terms’ long link starts with https://.'];
            if ($t['date'] !== ($s['terms']['date'] ?? CT_TERMS['date']) || $t['url'] !== ($s['terms']['url'] ?? CT_TERMS['url'])) $t['v'] = $t['date'] === CT_TERMS['date'] && $t['url'] === CT_TERMS['url'] ? CT_TERMS['v'] : date('Y-m-d', $now) . '-' . substr(sha1($t['date'] . '|' . $t['url']), 0, 6);
            $s['terms'] = $t;
        }
        if (array_key_exists('auto', $b)) { $on = !empty($b['auto']); if ($on !== !empty($s['auto'])) { $s['autoBy'] = $me; $s['autoAt'] = $now; } $s['auto'] = $on; }
        /* 13 Dec 2026: Close flow, New (the in-person step, Scott's full agreement) or Classic (the deposit sends the welcome and the one-page agreement) */
        if (array_key_exists('flow', $b)) { if (!in_array($b['flow'], ['new', 'classic'], true)) return ['error' => 'Pick New or Classic.']; if ($b['flow'] !== (($s['flow'] ?? '') === 'new' ? 'new' : 'classic')) { $s['flowBy'] = $me; $s['flowAt'] = $now; } $s['flow'] = (string) $b['flow']; }
        $s['by'] = $me; $s['at'] = $now; $A['set'] = $s;
        if (!ctSave($A)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => 'ct-settings', 'by' => $me, 'keys' => array_values(array_intersect(array_keys($b), ['flow', 'live', 'early', 'termsDate', 'termsUrl', 'termsLong', 'auto', 'countersign', 'sigMode', 'signerName', 'signerTitle', 'signerEmail', 'csName', 'csEmail', 'ccMatthew', 'peakLegal', 'peakSigner', 'peakTitle', 'days', 'welcome']))]);
        return ['ok' => true];
    });
}

/* ---- filling it in ---- */
function ctMoney(int $c): string { return dlUsd($c); }
function ctDay(string $d): string { return okDay($d) ? date('F j, Y', (int) strtotime($d)) : $d; }
/** the sponsor's details as typed (cleaned; '' for anything missing) */
function ctFieldsIn($in): array {
    $o = []; $in = is_array($in) ? $in : [];
    foreach (CT_SP as $k => $_) { $v = $k === 'address' ? trim(preg_replace('/[ \t]+/', ' ', str_replace("\r", '', (string) ($in[$k] ?? ''))) ?? '') : clean($in[$k] ?? '', 200); $o[$k] = mb_substr($v, 0, 300); }
    foreach (['email', 'billing_email'] as $k) $o[$k] = strtolower($o[$k]);
    return $o;
}
/** the values of every field for one proposal version and these details */
function ctVals(array $D, array $ver, array $f, array $conf, int $when, array $c = []): array {
    $blank = '________________'; $v = [];
    foreach (CT_SP as $k => $_) $v['sponsor.' . $k] = trim((string) ($f[$k] ?? '')) !== '' ? (string) $f[$k] : $blank;
    $nm = fn(array $l) => ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'];
    $pk = array_map($nm, array_values(array_filter($ver['lines'], fn($l) => $l['kind'] === 'pk')));
    $ad = array_map($nm, array_values(array_filter($ver['lines'], fn($l) => $l['kind'] !== 'pk')));
    $v['packages'] = $pk ? implode(', ', $pk) : 'None'; $v['addons'] = $ad ? implode(', ', $ad) : 'None';
    $rows = []; foreach ($ver['lines'] as $l) $rows[] = '- ' . $nm($l) . ': ' . dlPerText($l) . '; ' . ctMoney((int) $l['value']) . ' over the term';
    $rows[] = 'Total: ' . ctMoney((int) $ver['totals']['total']) . ' (' . ctMoney((int) $ver['totals']['perYear']) . ' a year' . ((int) $ver['totals']['once'] ? ', ' . ctMoney((int) $ver['totals']['once']) . ' one-time' : '') . ')';
    $v['lines_table'] = implode("\n", $rows);
    $v['term'] = (int) $ver['months'] . ' months'; $v['start_date'] = ctDay((string) $ver['start']); $v['total'] = ctMoney((int) $ver['totals']['total']);
    $v['first_payment'] = ctMoney((int) $ver['totals']['first']);
    $s = [DL_PLANS[$ver['plan']] . ', ' . count($ver['schedule']) . ' payment' . (count($ver['schedule']) === 1 ? '' : 's') . ':'];
    foreach ($ver['schedule'] as $p) $s[] = '- ' . ($p['date'] === '' ? 'First payment' . (!empty($ver['deposit']) && empty($ver['depOf']) ? ' (deposit)' : '') : ctDay((string) $p['date'])) . ': ' . ctMoney((int) $p['amount']);
    $v['schedule'] = implode("\n", $s);
    $v['peak.legal_name'] = $conf['peakLegal'] !== '' ? $conf['peakLegal'] : $blank;
    $pn = ctPeakName($conf); $v['peak.signer'] = ($pn['name'] !== '' ? $pn['name'] : $blank) . ', ' . ($pn['title'] !== '' ? $pn['title'] : '[title]');   /* who actually signs for Peak (3 Dec) */
    $v['date'] = date('F j, Y', $when);
    if (str_contains($v['sponsor.address'], "\n")) $v['sponsor.address'] = (string) preg_replace('/\s*\n\s*/', ', ', trim($v['sponsor.address']));
    /* 3 Dec 2026: the fields of Peak's own agreement */
    $T = $ver['totals']; $plan = (string) $ver['plan']; $st = okDay((string) $ver['start']) ? (string) $ver['start'] : date('Y-m-d', $when);
    $v['end_date'] = ctDay((new DateTime(substr($st, 0, 7) . '-01'))->modify('+' . (int) $ver['months'] . ' months')->modify('-1 day')->format('Y-m-d'));
    $I = $ver['intro'] ?? null;
    $v['fee'] = ($plan === 'full' ? ctMoney((int) $T['total'] - (int) $T['once']) . ', paid in full' : ($I ? ctMoney((int) $I['amount']) . ' per payment for the first ' . ((int) $I['n'] === 1 ? 'payment' : (int) $I['n'] . ' payments') . ', then ' : '') . ctMoney((int) $T['period']) . ($plan === 'quarterly' ? ' per quarter' : ' per payment'))   /* 4 Dec: per payment (every 28 days) */
        . ((int) $T['once'] ? ', plus ' . ctMoney((int) $T['once']) . ' one-time' : '');
    $first = (int) $T['first']; $what = '';
    if ($first === (int) $T['period'] + (int) $T['once'] && $plan === 'quarterly') $what = ' for the first quarter';   /* 4 Dec: no "first month" now payments run every 28 days */
    $P = array_values(array_filter((array) ($D['pays'] ?? []), fn($p) => (int) ($p['amount'] ?? 0) > 0)); $in = array_sum(array_column($P, 'amount'));
    $day = fn(array $p) => ctDay(okDay((string) ($p['day'] ?? '')) ? (string) $p['day'] : date('Y-m-d', (int) $p['at']));
    $pd = fn(array $p) => ctMoney((int) $p['amount']) . ' paid on ' . $day($p);
    $dI = !$P && !empty($D['dpay']['inv']) && empty($D['dpay']['paid']) && function_exists('cfFlowWhy') && cfFlowWhy($D)[0] === 'new' ? min($first, (int) $D['dpay']['amount']) : 0;   /* 13 Dec: the bubble's deposit invoice, not paid yet */
    if ($dI) $v['first_payment_terms'] = ctMoney($first) . $what . ', in two parts: a ' . ctMoney($dI) . ' deposit, invoiced on ' . ctDay(date('Y-m-d', (int) ($D['dpay']['at'] ?? time()))) . ($dI < $first ? ', and the remaining ' . ctMoney($first - $dI) . ', which Peak invoices once this agreement is signed' : '');
    elseif (!$P) $v['first_payment_terms'] = ctMoney($first) . $what . ', which Peak invoices once this agreement is signed';
    elseif ($in >= $first) $v['first_payment_terms'] = ctMoney($first) . $what . ', ' . (count($P) === 1 ? 'paid on ' . $day($P[0]) : 'paid in parts: ' . implode(' and ', array_map($pd, $P)));
    else $v['first_payment_terms'] = ctMoney($first) . $what . ', in two parts: ' . (count($P) === 1 ? 'a ' . ctMoney($in) . ' deposit, paid on ' . $day($P[0]) : implode(' and ', array_map($pd, $P)) . ' (together ' . ctMoney($in) . ')')
        . ', and the remaining ' . ctMoney($first - $in) . ', which Peak invoices once this agreement is signed';
    $rest = array_slice((array) $ver['schedule'], 1);
    if (!$rest) $v['next_payments'] = 'nothing more is due';
    elseif (count($rest) === 1) $v['next_payments'] = 'the balance of ' . ctMoney((int) $rest[0]['amount']) . ' is due on ' . ctDay((string) $rest[0]['date']);
    elseif ($plan !== 'quarterly') {   /* 4 Dec 2026 (Matthew, Brandon): every 28 days after the deposit is taken, not the 1st of the month */
        $each = (int) $rest[0]['amount']; $last = (int) end($rest)['amount']; $n = count($rest); $tail = $last !== $each ? ', the last one ' . ctMoney($last) : '';
        $runs = []; foreach ($rest as $p) { $a = (int) $p['amount']; if ($runs && $runs[count($runs) - 1][1] === $a) $runs[count($runs) - 1][0]++; else $runs[] = [1, $a]; }
        $what = 'each payment of ' . ctMoney($each) . ' is due';
        if (count($runs) === 2 && $runs[0][1] !== $runs[1][1] && $runs[1][0] > 1) { $tail = '';   /* the intro price: the first few lower, then the usual (4 Dec, Toms) */
            $what = ($runs[0][0] === 1 ? 'the next payment of ' . ctMoney($runs[0][1]) : 'the next ' . $runs[0][0] . ' payments of ' . ctMoney($runs[0][1])) . ', then ' . $runs[1][0] . ' payments of ' . ctMoney($runs[1][1]) . ', are due'; }
        if ($P) { $d0 = okDay((string) ($P[0]['day'] ?? '')) ? (string) $P[0]['day'] : date('Y-m-d', (int) $P[0]['at']); $at = fn(int $k) => ctDay(date('Y-m-d', (int) strtotime($d0 . ' +' . (28 * $k) . ' days')));
            $v['next_payments'] = $what . ' every 28 days after the deposit taken on ' . ctDay($d0) . ', starting ' . $at(1) . ' (' . $n . ' payments' . $tail . ', the last on ' . $at($n) . ')'; }
        else $v['next_payments'] = $what . ' every 28 days after the first payment (' . $n . ' payments' . $tail . ')'; }
    else { $each = (int) $rest[0]['amount']; $last = (int) end($rest)['amount'];
        $v['next_payments'] = 'each quarterly payment of ' . ctMoney($each) . ' is due on the 1st of the month, every three months, starting ' . ctDay((string) $rest[0]['date'])
            . ' (' . count($rest) . ' payments' . ($last !== $each ? ', the last one ' . ctMoney($last) : '') . ')'; }
    $t = ctTermsOf($c, $conf); $v['terms_date'] = (string) $t['date']; $v['terms_url'] = (string) $t['url'];
    $sp = trim((string) ($ver['special'] ?? '')); $v['special_terms'] = $sp === '' ? '' : "Special terms for this sponsor\n" . $sp;   /* 4 Dec 2026: an admin's, per proposal */
    return function_exists('cfVals') ? cfVals($D, $ver, $v) : $v;   /* 13 Dec 2026: Scott's summary, 1.1, 1.2 and the short form's fields */
}
function ctMerge(string $text, array $vals): string { return (string) preg_replace("/\n{3,}/", "\n\n", (string) preg_replace_callback('/\{([a-z_.]{1,40})\}/', fn($m) => array_key_exists($m[1], $vals) ? (string) $vals[$m[1]] : $m[0], $text)); }   /* an empty field on a line of its own leaves no gap (4 Dec) */
/** why this template can't go out yet with these settings, or '' */
function ctBlock(array $tpl, array $conf): string {
    if ($tpl['placeholder']) return ($tpl['kind'] ?? '') === 'full' ? CF_FULL_WAIT : CT_WAIT;
    if (str_contains((string) $tpl['text'], '{peak.legal_name}') && $conf['peakLegal'] === '') return 'Peak’s legal name is not set yet. An admin types it in More, Proposals, Sponsorship agreement.';
    $pn = ctPeakName($conf);
    if (str_contains((string) $tpl['text'], '{peak.signer}') && $pn['name'] === '') return 'Who signs for Peak is not set yet. An admin picks them in More, Proposals, Peak’s signature.';
    if (str_contains((string) $tpl['text'], '{peak.signer}') && $pn['title'] === '') return 'The title of who signs for Peak is not set yet ([title]). An admin types it in More, Proposals, Peak’s signature.';
    return '';
}

/* ---- the contracts ---- */
function ctTok(array $c, string $what): string { return substr(hash_hmac('sha256', 'ct|' . $what . '|' . $c['cid'] . '|' . (int) $c['at'], dlKey()), 0, 32); }
function ctUrl(array $c): string { return ctBase() . '?c=' . $c['cid'] . '&token=' . ctTok($c, 'sign'); }
function ctPdfUrl(array $c): string { return ctBase() . '?pdf=' . $c['cid'] . '&token=' . ctTok($c, 'pdf'); }
function ctCsUrl(array $c): string { return ctBase() . '?cs=' . $c['cid'] . '&token=' . ctTok($c, 'cs'); }
/** sent | void | expired | countersign | signed */
function ctState(array $c): string { $s = (string) ($c['state'] ?? 'sent'); return $s === 'sent' && (int) $c['exp'] < ctNow() ? 'expired' : $s; }
function ctLastFields(string $id, array $A): array { $best = null; foreach ($A['c'] as $c) if ($c['id'] === $id && (!$best || $c['at'] > $best['at'])) $best = $c; return $best ? (array) ($best['signed']['fields'] ?? $best['fields'] ?? []) : []; }
/** the company's details as the card has them: name, website, phone, the best contact */
function ctFromCard(array $R, array $A): array {
    $p = null; foreach (function_exists('people') ? people('sponsor', $R) : ($R['people'] ?? []) as $x) if (!empty($x['email']) && ($x['name'] ?? '') !== 'general inbox') { if (!$p || !empty($x['best'])) $p = $x; if (!empty($x['best'])) break; }
    $f = ['legal_name' => (string) $R['name'], 'address' => '', 'signer_name' => (string) ($p['name'] ?? ''), 'signer_title' => (string) ($p['role'] ?? ''), 'email' => strtolower((string) ($p['email'] ?? '')),
        'phone' => (string) ($p['phone'] ?? '') ?: (string) ($R['phone'] ?? ''), 'billing_email' => '', 'website' => (string) ($R['site'] ?? '')];
    foreach (ctLastFields((string) $R['id'], $A) as $k => $v) if (isset(CT_SP[$k]) && trim((string) $v) !== '') $f[$k] = (string) $v;   /* what was typed for this company last time */
    return ctFieldsIn($f);
}
/** the proposal a contract can be sent for: [D, last version, R] or an error */
function ctDealFor(string $did): array {
    $D = dlAll()[$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
    if (!empty($D['signed'])) return ['error' => 'That proposal is already signed.', 'code' => 409];
    $ver = dlLast($D); $a = $ver['appr'] ?? null;
    if ($a && $a['state'] === 'wait') return ['error' => 'This proposal needs Matthew’s OK on the price before it can be sent to sign.', 'code' => 409];
    if ($a && $a['state'] === 'no') return ['error' => 'Matthew declined this price. Change the proposal first.', 'code' => 409];
    $R = recs('sponsor')[$D['id']] ?? null; if (!$R || !empty($R['off'])) return ['error' => 'That company is off the desk.', 'code' => 404];
    return [$D, $ver, $R];
}
function ctFirst(string $name): string { return tmFirst($name, ''); }
/** a short note of the seller's in the send-to-sign email, above the link (4 Dec 2026, Matthew: Toms' list of documents goes in the email) */
function ctNoteIn($t): string { $t = trim(str_replace(["\r\n", "\r"], "\n", (string) $t)); return mb_substr((string) preg_replace("/\n{3,}/", "\n\n", $t), 0, 2500); }
/** the email that carries the link */
function ctSendWords(array $D, array $ver, array $f, string $url, int $exp, string $note = ''): array {
    $what = implode(', ', array_map(fn($l) => ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'], $ver['lines']));
    $co = trim($f['legal_name']) !== '' ? $f['legal_name'] : (string) $D['company'];
    if ($cu = ctCustom($D)) return ['subject' => 'Your ' . $cu['title'] . ' with Peak Pickleball to sign',   /* 11 Dec 2026: an agreement of its own */
        'text' => 'Hi ' . ctFirst($f['signer_name']) . ",\n\nHere is the " . $cu['title'] . ' between ' . $co . ' and Peak Pickleball to review and sign.' . "\n\n" . ($note !== '' ? $note . "\n\n" : '')
            . "Review and sign it here:\n" . $url . "\n\nOn that page you can fill in or correct your company’s details before you sign. The link works until " . date('F j, Y', $exp) . ".\n\nIf anything looks wrong, reply to this email.\n\nThanks,"];
    return ['subject' => 'Your Peak Pickleball sponsorship agreement to sign',
        'text' => 'Hi ' . ctFirst($f['signer_name']) . ",\n\nHere is " . $co . '’s sponsorship agreement with Peak Pickleball to review and sign.' . "\n\n" . ($note !== '' ? $note . "\n\n" : '')
            . "Review and sign it here:\n" . $url . "\n\nOn that page you can fill in or correct your company’s details before you sign. The link works until " . date('F j, Y', $exp) . ".\n\nIf anything looks wrong, reply to this email.\n\nThanks,"];
}
/** Send to sign, the preview: the details from the card (or typed), what is missing, the contract and the email as they would go */
function ctPrep(array $b, string $me): array {
    $x = ctDealFor((string) ($b['did'] ?? '')); if (isset($x['error'])) return $x; [$D, $ver, $R] = $x;
    $A = ctAll(); $conf = ctConf($A); $tpl = ctTpl($A, null, cfKind($D, $A));   /* 13 Dec: Scott's full agreement in the new close */
    $f = function_exists('acFields') ? acFields($D, $R) : ctFromCard($R, $A); if (is_array($b['fields'] ?? null)) $f = ctFieldsIn($b['fields']);   /* 8 Dec: the details saved on the proposal (dealctf) first */
    $now = ctNow(); $exp = $now + $conf['days'] * 86400;
    $open = null; foreach ($A['c'] as $c) if ($c['did'] === $D['did'] && in_array(ctState($c), ['sent', 'countersign'], true)) $open = ctCard($c);
    $m = ctSendWords($D, $ver, $f, ctBase() . '?c=…', $exp, ctNoteIn($b['note'] ?? '')); $mine = dmMine($me); $cu = ctCustom($D);
    $to = $f['email']; $can = filter_var($to, FILTER_VALIDATE_EMAIL) ? dmMayGet($R, $to) : 'type the signer’s email';
    return ['ok' => true, 'fields' => $f, 'labels' => CT_SP, 'need' => array_values(array_filter(array_keys(CT_SP), fn($k) => $k !== 'website' && trim($f[$k]) === '')), 'must' => CT_MUST,
        'text' => $cu ? (string) $cu['text'] : ctMerge((string) $tpl['text'], ctVals($D, $ver, $f, $conf, $now)), 'tv' => $cu ? 0 : (int) $tpl['v'], 'kind' => $cu ? 'custom' : (($tpl['kind'] ?? '') === 'full' ? 'full' : 'classic'), 'placeholder' => $cu ? false : $tpl['placeholder'], 'block' => ($cu ? '' : ctBlock($tpl, $conf)) ?: ctGate($conf, $me), 'live' => $conf['live'],
        'custom' => $cu ? ['kind' => $cu['kind'], 'title' => $cu['title'], 'party' => $cu['party'], 'fee' => dlCustomFee($cu), 'cs' => $cu['cs']['name'] . ', ' . $cu['cs']['title']] : null,
        'email' => ['subject' => $m['subject'], 'text' => rtrim($m['text']) . "\n" . $mine['sig'], 'from' => dmOut(false, $me)['from'], 'replyto' => $mine['replyto']], 'can' => $can, 'days' => $conf['days'],
        'exp' => $exp, 'v' => (int) $ver['v'], 'open' => $open, 'deskmail' => dmConf()['on']];
}
/** void every open link of one proposal (inside the deals lock): sending again, or a new version of the proposal */
function ctVoidOpen(array &$A, string $did, string $by, string $why): int {
    $n = 0; foreach ($A['c'] as $k => $c) if ($c['did'] === $did && in_array((string) ($c['state'] ?? 'sent'), ['sent'], true)) { $A['c'][$k]['state'] = 'void'; $A['c'][$k]['void'] = ['by' => $by, 'at' => ctNow(), 'why' => $why]; $n++; }
    return $n;
}
/** desk-deals.php dlSave calls this inside its lock when a proposal gets a new version: the old link would show old terms */
function ctOnNewVersion(string $did, string $by): void {
    $A = ctAll(); if (ctVoidOpen($A, $did, $by, 'the proposal changed (a new version)')) { ctSave($A); dlLog(['t' => 'ct-void', 'did' => $did, 'by' => $by, 'why' => 'new version']); }
}
/** Change terms (9 Dec 2026, desk-deals.php dlTerms): "Email them the updated agreement" when the link was kept: the SAME link, a short note
    of what changed, through the desk's own email path (dmSend: desk emails on, Don't contact). Kept on the contract (updated.mail). */
function ctTermsMail(string $cid, array $D, array $R, string $me): array {
    $c = ctAll()['c'][$cid] ?? null; if (!$c || ctState($c) !== 'sent') return ['ok' => false, 'why' => 'The link is no longer open.'];
    $f = (array) ($c['fields'] ?? []); $line = (string) ($c['updated']['line'] ?? 'the terms changed');
    $text = 'Hi ' . ctFirst((string) ($f['signer_name'] ?? '')) . ",\n\nAs we talked about, your sponsorship agreement with Peak Pickleball is updated: " . $line . ".\n\nIt is the same link as before. Review and sign it here:\n"
        . ctUrl($c) . "\n\nThe link works until " . date('F j, Y', (int) $c['exp']) . ".\n\nIf anything looks wrong, reply to this email.\n\nThanks,";
    $mx = dmSend('sponsor', $R, ['to' => (string) $c['to'], 'name' => (string) ($f['signer_name'] ?? ''), 'subject' => 'Your Peak Pickleball sponsorship agreement is updated', 'text' => $text], $me, ['tx' => 1]);
    $m = ['ok' => !empty($mx['ok']), 'state' => (string) ($mx['state'] ?? ''), 'ref' => (string) ($mx['ref'] ?? ''), 'why' => (string) ($mx['why'] ?? $mx['error'] ?? ''), 'to' => (string) $c['to'], 'at' => ctNow(), 'by' => $me];
    dlLock(function () use ($cid, $m) { $A = ctAll(); if (!isset($A['c'][$cid]['updated'])) return; $A['c'][$cid]['updated']['mail'] = $m; ctSave($A); });
    return $m + ['sameLink' => 1];
}
/** Send: ONE email (the seller's one tap), from Peak Partnerships with the seller's signature, with the link. Never without the tap. */
/** $o (8 Dec 2026, desk-auto.php): auto = sent by the desk itself after the deposit (as Peak Partnerships, PE_BY), gateAs = whose "Online signing live" gate it passes (the proposal's maker, or who turned the switch on) */
function ctSend(array $b, string $me, array $o = []): array {
    $x = ctDealFor((string) ($b['did'] ?? '')); if (isset($x['error'])) return $x; [$D, $ver, $R] = $x;
    if ((int) ($b['v'] ?? 0) !== (int) $ver['v']) return ['error' => 'The proposal changed since this was opened (now version ' . $ver['v'] . '). Look at the new one and send that.', 'code' => 409];
    $A = ctAll(); $conf = ctConf($A); $tpl = ctTpl($A, null, cfKind($D, $A)); $cu = ctCustom($D);   /* 13 Dec: the new close sends Scott's full agreement */
    if (ctDealHeld((string) $D['did'], $A)) return ['error' => 'This proposal’s agreement is on hold. Take it off hold on the card first, then send it again.', 'code' => 409];   /* 16 Dec 2026 */
    if ($cu && !empty($o['auto'])) return ['error' => 'This proposal has an agreement of its own: it is sent by hand.', 'code' => 409];
    $why = ($cu ? '' : ctBlock($tpl, $conf)) ?: ctGate($conf, (string) ($o['gateAs'] ?? $me)); if ($why !== '') return ['error' => $why, 'code' => 409];
    $f = ctFieldsIn($b['fields'] ?? []); $to = $f['email'];
    if (!filter_var($to, FILTER_VALIDATE_EMAIL)) return ['error' => 'Type the signer’s email: the link goes there.'];
    if (!dmConf()['on']) return ['error' => 'Desk emails are off. They turn on once Matthew says go.', 'code' => 409];
    $no = dmMayGet($R, $to); if ($no !== '') return ['error' => 'Not sent: ' . $no . '.', 'code' => 409];
    $now = ctNow(); $cid = 'c' . bin2hex(random_bytes(5));
    $c = ['cid' => $cid, 'did' => $D['did'], 'v' => (int) $ver['v'], 'id' => (string) $D['id'], 'company' => (string) $R['name'], 'tv' => (int) $tpl['v'], 'by' => $me, 'at' => $now,
        'exp' => $now + $conf['days'] * 86400, 'to' => $to, 'fields' => $f, 'state' => 'sent', 'views' => [], 'terms' => $conf['terms']];   /* the Terms version it goes with (3 Dec 2026) */
    if (defined('DESK_GO')) $c['go'] = ['words' => DESK_GO, 'via' => defined('DESK_VIA') ? DESK_VIA : ''];   /* sent by J.A.R.V.I.S. on Matthew's words (4 Dec 2026) */
    if (!empty($o['auto'])) $c['auto'] = ['via' => (string) ($o['via'] ?? AC_VIA), 'rule' => (string) ($o['rule'] ?? AC_RULE), 'gateAs' => (string) ($o['gateAs'] ?? '')];   /* 8 Dec 2026: sent by itself after the deposit; 13 Dec: or after the in-person step */
    if (!$cu && ($tpl['kind'] ?? '') === 'full') { unset($c['terms']); $c['kind'] = 'full'; $c['noTerms'] = 1; }   /* 13 Dec 2026: Scott's agreement is complete on its own: no Sponsorship Terms link or tick */
    if ($cu) { unset($c['terms']); $c['tv'] = 0; $c['text'] = (string) $cu['text'];   /* 11 Dec 2026: its own words, kept on the contract as sent */
        $c['custom'] = ['kind' => (string) $cu['kind'], 'title' => (string) $cu['title'], 'party' => (string) $cu['party'], 'fee' => (string) $cu['fee'], 'feeRef' => (string) ($cu['feeRef'] ?? ''), 'th' => (string) $cu['th'], 'src' => (string) ($cu['src'] ?? ''), 'cs' => $cu['cs']]; }
    else $c['text'] = ctMerge((string) $tpl['text'], ctVals($D, $ver, $f, $conf, $now, $c));
    $res = dlLock(function () use ($c, $me) {
        $A = ctAll(); $n = ctVoidOpen($A, $c['did'], $me, 'sent again'); $A['c'][$c['cid']] = $c;
        if (!ctSave($A)) return ['error' => 'The contract could not be saved.', 'code' => 500];
        dlLog(['t' => 'ct-send', 'cid' => $c['cid'], 'did' => $c['did'], 'v' => $c['v'], 'tv' => $c['tv'], 'by' => $me, 'to' => $c['to'], 'voided' => $n]); return ['ok' => true, 'voided' => $n];
    });
    if (empty($res['ok'])) return $res;
    $m = ctSendWords($D, $ver, $f, ctUrl($c), (int) $c['exp'], ctNoteIn($b['note'] ?? ''));
    $mx = dmSend('sponsor', $R, ['to' => $to, 'name' => $f['signer_name'], 'subject' => $m['subject'], 'text' => $m['text']], $me, ['tx' => 1] + ($me === PE_BY ? ['sig' => CT_PEAK_SIG, 'replyto' => ''] : []));
    dlLock(function () use ($cid, $mx) { $A = ctAll(); if (!isset($A['c'][$cid])) return; $A['c'][$cid]['mail'] = ['ok' => !empty($mx['ok']), 'state' => (string) ($mx['state'] ?? ''), 'ref' => (string) ($mx['ref'] ?? ''), 'why' => (string) ($mx['why'] ?? $mx['error'] ?? '')];
        if (empty($mx['ok'])) { $A['c'][$cid]['state'] = 'void'; $A['c'][$cid]['void'] = ['by' => 'the desk', 'at' => ctNow(), 'why' => 'the email was not sent']; } ctSave($A); });
    if (empty($mx['ok'])) return ['error' => (string) ($mx['error'] ?? 'It did not send.'), 'code' => 409];
    return ['ok' => true, 'cid' => $cid, 'state' => (string) ($mx['state'] ?? ''), 'why' => (string) ($mx['why'] ?? ''), 'to' => $to, 'voided' => (int) $res['voided']];
}
/** Use the newest agreement: an open link (sent, not yet signed) shows the current wording from now on, same link, no email (4 Dec 2026, Matthew:
    "Are we able to add the new adjustments into his link before he signs?"). Kept on the contract and in the deals log. */
function ctReTpl(array $b, string $me): array {
    return dlLock(function () use ($b, $me) {
        $A = ctAll(); $cid = (string) ($b['cid'] ?? ''); $c = $A['c'][$cid] ?? null; if (!$c) return ['error' => 'No such contract.', 'code' => 404];
        if (ctState($c) !== 'sent') return ['error' => 'Only a link that is still open (sent, not signed, not expired) can take the newest agreement.', 'code' => 409];
        if (ctCu($c)) return ['error' => 'This link carries an agreement of its own, not the sponsorship template.', 'code' => 409];
        $tpl = ctTpl($A, null, cfTplKindOf($A, (int) $c['tv'])); if ($tpl['placeholder']) return ['error' => CT_WAIT, 'code' => 409];   /* 13 Dec: the newest of its own kind (a one-page link never turns into Scott's) */
        if ((int) $c['tv'] === (int) $tpl['v']) return ['ok' => true, 'tv' => (int) $tpl['v'], 'same' => true];
        $from = (int) $c['tv']; $A['c'][$cid]['tv'] = (int) $tpl['v'];
        $A['c'][$cid]['retpl'][] = ['from' => $from, 'to' => (int) $tpl['v'], 'by' => $me, 'at' => ctNow()] + (defined('DESK_GO') ? ['go' => DESK_GO, 'via' => defined('DESK_VIA') ? DESK_VIA : ''] : []);
        if (!ctSave($A)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => 'ct-retpl', 'cid' => $cid, 'did' => $c['did'], 'from' => $from, 'to' => (int) $tpl['v'], 'by' => $me] + (defined('DESK_GO') ? ['via' => defined('DESK_VIA') ? DESK_VIA : '', 'go' => DESK_GO] : []));
        return ['ok' => true, 'tv' => (int) $tpl['v'], 'from' => $from];
    });
}
function ctVoid(array $b, string $me): array {
    return dlLock(function () use ($b, $me) {
        $A = ctAll(); $cid = (string) ($b['cid'] ?? ''); $c = $A['c'][$cid] ?? null; if (!$c) return ['error' => 'No such contract.', 'code' => 404];
        if (in_array((string) $c['state'], ['signed', 'countersign'], true)) return ['error' => 'It is signed: the link can’t be voided.', 'code' => 409];
        if ($c['state'] === 'void') return ['ok' => true, 'dup' => true];
        /* 7 Dec 2026 (Matthew: "yes change the rule so you can void test links"): through J.A.R.V.I.S. only a link whose proposal was removed */
        if (defined('DESK_VIA') && empty((dlAll()[(string) $c['did']] ?? [])['off'])) return ['error' => 'J.A.R.V.I.S. voids only a test link: one whose proposal was removed. Matthew voids a live one on the desk.', 'code' => 409];
        $A['c'][$cid]['state'] = 'void'; $A['c'][$cid]['void'] = ['by' => $me, 'at' => ctNow(), 'why' => clean($b['why'] ?? '', 200) ?: 'voided'] + (defined('DESK_GO') ? ['go' => DESK_GO, 'via' => defined('DESK_VIA') ? DESK_VIA : ''] : []); ctSave($A);
        dlLog(['t' => 'ct-void', 'cid' => $cid, 'by' => $me] + (defined('DESK_GO') ? ['via' => defined('DESK_VIA') ? DESK_VIA : '', 'go' => DESK_GO] : [])); return ['ok' => true];
    });
}
/** On hold (16 Dec 2026, Matthew: "Mark toms contract on hold anywhere the contract is", then "On hold, link stays dead"): a label on a contract
    that is not signed, shown wherever the contract shows (the card, the Proposals page, the Contracts page). Putting it on hold closes its
    signing link if it was still open (voided, "put on hold"); taking it off hold only takes the label away: the link stays closed, nothing is
    sent or opened again, and going ahead means Send to sign again (a new link). While a proposal's agreement is on hold no new link goes out
    (ctSend refuses, so the automatic agreement and Change terms stop too). On the Contracts page it counts as neither open, out to sign,
    waiting on Peak nor signed value. Kept on the contract (hold, and holdOff for the times it came off) and in the deals log. */
function ctHeld(array $c): bool { return !empty($c['hold']) && !in_array((string) ($c['state'] ?? ''), ['signed', 'countersign'], true); }
function ctDealHeld(string $did, ?array $A = null): ?array {
    $A = $A ?? ctAll(); $n = null; foreach ($A['c'] as $c) if (($c['did'] ?? '') === $did && empty($c['superseded']) && (!$n || (int) $c['at'] >= (int) $n['at'])) $n = $c;   /* the same second: the later one */
    return $n && ctHeld($n) ? $n : null;
}
function ctHold(array $b, string $me): array {
    return dlLock(function () use ($b, $me) {
        $A = ctAll(); $cid = (string) ($b['cid'] ?? ''); $c = $A['c'][$cid] ?? null; if (!$c) return ['error' => 'No such contract.', 'code' => 404];
        $on = !empty($b['on']); $go = defined('DESK_GO') ? ['go' => DESK_GO, 'via' => defined('DESK_VIA') ? DESK_VIA : ''] : [];
        if (in_array((string) $c['state'], ['signed', 'countersign'], true)) return ['error' => 'It is signed: it can’t go on hold.', 'code' => 409];
        if ($on) {
            if (!empty($c['hold'])) return ['ok' => true, 'dup' => true];
            $open = ctState($c) === 'sent';
            if ($open && defined('DESK_VIA') && empty((dlAll()[(string) $c['did']] ?? [])['off'])) return ['error' => 'Its signing link is still open. Matthew puts a live one on hold on the desk (it closes the link).', 'code' => 409];
            $why = clean($b['why'] ?? '', 200);
            $A['c'][$cid]['hold'] = ['by' => $me, 'at' => ctNow(), 'why' => $why] + $go;
            if ((string) $c['state'] === 'sent') { $A['c'][$cid]['state'] = 'void'; $A['c'][$cid]['void'] = ['by' => $me, 'at' => ctNow(), 'why' => 'put on hold' . ($why !== '' ? ': ' . $why : '')] + $go; }
        } else {
            if (empty($c['hold'])) return ['ok' => true, 'dup' => true];
            $A['c'][$cid]['holdOff'][] = (array) $c['hold'] + ['off' => $me, 'offAt' => ctNow()] + ($go ? ['offGo' => $go['go']] : []); unset($A['c'][$cid]['hold']);
        }
        if (!ctSave($A)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => $on ? 'ct-hold' : 'ct-unhold', 'cid' => $cid, 'did' => (string) $c['did'], 'by' => $me] + ($on && !empty($open) ? ['closed' => 1] : []) + $go);
        return ['ok' => true, 'hold' => $on, 'closed' => $on && !empty($open)];
    });
}
/** what the page gets for one contract: no tokens, no file names, no browser string */
function ctCard(array $c): array {
    $o = ['cid' => $c['cid'], 'did' => $c['did'], 'v' => $c['v'], 'id' => $c['id'], 'company' => $c['company'], 'tv' => $c['tv'], 'by' => $c['by'], 'at' => $c['at'], 'exp' => $c['exp'], 'to' => $c['to'],
        'state' => ctState($c), 'views' => count(array_filter((array) ($c['views'] ?? []), fn($v) => empty($v['bot']) && empty($v['ours']))), 'seen' => ctLastSeen($c), 'mail' => $c['mail'] ?? null, 'void' => $c['void'] ?? null, 'go' => $c['go'] ?? null];
    if (!empty($c['signed'])) { $s = $c['signed']; $o['signed'] = ['name' => $s['typed'], 'title' => $s['fields']['signer_title'], 'legal' => $s['fields']['legal_name'], 'at' => $s['at'], 'device' => $s['device'], 'ip' => $s['ip'], 'logo' => !empty($s['logo']), 'logoName' => (string) ($s['logoName'] ?? '')] + (!empty($s['method']) ? ['method' => (string) $s['method']] : []); }
    if (!empty($c['counter'])) $o['counter'] = ['name' => $c['counter']['name'], 'title' => $c['counter']['title'], 'at' => $c['counter']['at'], 'auto' => !empty($c['counter']['auto'])] + (!empty($c['counter']['method']) ? ['method' => (string) $c['counter']['method']] : []);
    if (!empty($c['csWho'])) $o['csWho'] = (string) $c['csWho']['name'];
    if (!empty($c['paper'])) $o['paper'] = array_intersect_key((array) $c['paper'], ['sponsor' => 1, 'peak' => 1, 'note' => 1]) + ['on' => 1];   /* 1 Jan 2027: signed on paper (Oak & Loom) */
    if ($cu = ctCu($c)) $o['custom'] = ['kind' => (string) $cu['kind'], 'title' => (string) $cu['title']];   /* 11 Dec 2026 */
    /* 10 Dec 2026 (Matthew: see whether Tyler opened his countersign link): the countersign link's own opens, apart from the sponsor's views */
    if (!empty($c['csWho']) || !empty($c['csViews']) || !empty($c['csMail'])) {
        $cv = array_values(array_filter((array) ($c['csViews'] ?? []), fn($v) => empty($v['bot'])));
        $o['csOpened'] = count($cv); $o['csSeen'] = $cv ? (int) end($cv)['at'] : 0; $o['csSent'] = !empty($c['csMail']['ok']) ? (int) $c['csMail']['at'] : 0;
    }
    $o['pdf'] = !empty($c['pdf']) && is_file(dlDir() . '/' . $c['pdf']); $o['post'] = $c['post'] ?? new stdClass();
    /* 9 Dec 2026 (Change terms): the same link showing a newer version; the versions it showed before, their views and when replaced */
    if (!empty($c['updated'])) $o['updated'] = array_intersect_key($c['updated'], ['at' => 1, 'by' => 1, 'v' => 1, 'line' => 1, 'why' => 1, 'mail' => 1, 'go' => 1]);
    if (!empty($c['vhist'])) $o['vhist'] = array_map(fn($h) => ['v' => (int) $h['v'], 'replaced' => (int) $h['replaced'], 'views' => count(array_filter((array) $h['views'], fn($x) => empty($x['bot']) && empty($x['ours']))), 'line' => (string) ($h['line'] ?? '')], (array) $c['vhist']);
    if (!empty($c['superseded'])) $o['superseded'] = $c['superseded'];
    if (ctHeld($c)) $o['hold'] = array_intersect_key((array) $c['hold'], ['by' => 1, 'at' => 1, 'why' => 1]);   /* 16 Dec 2026: On hold */
    return $o;
}
function ctLastSeen(array $c): int { $t = 0; foreach ((array) ($c['views'] ?? []) as $v) if (empty($v['bot']) && empty($v['ours'])) $t = max($t, (int) $v['at']); return $t; }
/** a visit's device, scrambled (the IP and browser never kept): tells our own visits from the sponsor's (4 Dec 2026) */
function ctDevice(): string { return substr(hash_hmac('sha256', 'dv|' . (string) ($_SERVER['REMOTE_ADDR'] ?? '') . '|' . (string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), dlKey()), 0, 10); }
/** Not the sponsor: an admin marks the visits up to a time (or one device's) as ours, so Opened shows only the sponsor's (4 Dec 2026, Matthew:
    "maybe we should reset the counters?"). Kept, never deleted. */
function ctViewsOurs(array $b, string $me): array {
    return dlLock(function () use ($b, $me) {
        $A = ctAll(); $cid = (string) ($b['cid'] ?? ''); if (!isset($A['c'][$cid])) return ['error' => 'No such contract.', 'code' => 404];
        $upto = (int) ($b['upto'] ?? 0); $dv = (string) ($b['dv'] ?? ''); if ($upto <= 0 && $dv === '') return ['error' => 'Say up to when, or which device.'];
        $n = 0; foreach ($A['c'][$cid]['views'] ?? [] as $k => $v) if (empty($v['ours']) && (($upto > 0 && (int) $v['at'] <= $upto) || ($dv !== '' && ($v['dv'] ?? '') === $dv))) { $A['c'][$cid]['views'][$k]['ours'] = $me; $n++; }
        if (!ctSave($A)) return ['error' => 'Not saved.', 'code' => 500];
        dlLog(['t' => 'ct-views-ours', 'cid' => $cid, 'n' => $n, 'by' => $me] + (defined('DESK_GO') ? ['via' => defined('DESK_VIA') ? DESK_VIA : '', 'go' => DESK_GO] : [])); return ['ok' => true, 'n' => $n];
    });
}
function ctOut(): array { $o = []; foreach (ctAll()['c'] as $c) $o[] = ctCard($c); $o = array_reverse($o); usort($o, fn($a, $b) => $b['at'] <=> $a['at']); return $o; }   /* 16 Dec: sent the same second, the later one first */
function ctConfOut(bool $admin, string $me = ''): array {
    $A = ctAll(); $conf = ctConf($A); $tpl = ctTpl($A);
    $full = ctTpl($A, null, 'full'); $sf = cfSf($A);
    $o = ['flow' => $conf['flow'], 'blockFull' => ctBlock($full, $conf) ?: ctGate($conf, $me), 'full' => $full['placeholder'] ? null : ['v' => (int) $full['v'], 'at' => (int) $full['at'], 'by' => (string) $full['by'], 'name' => (string) ($full['name'] ?? '')],
        'sf' => $sf['v'] ? ['v' => (int) $sf['v'], 'draft' => $sf['draft'], 'at' => (int) $sf['at']] : null, 'tiers' => cfTiersOut(), 'flowBy' => $conf['flowBy'], 'flowAt' => $conf['flowAt'],   /* 13 Dec 2026 */
        'placeholder' => $tpl['placeholder'], 'tv' => (int) $tpl['v'], 'wait' => CT_WAIT, 'block' => ctBlock($tpl, $conf) ?: ctGate($conf, $me), 'live' => $conf['live'], 'auto' => $conf['auto'], 'countersign' => $conf['countersign'], 'sigMode' => $conf['sigMode'], 'days' => $conf['days'], 'logoMax' => CT_LOGO_MAX];
    if ($admin) $o['early'] = $conf['early'];
    if ($admin) {
        $o += ['text' => $tpl['text'], 'fields' => CT_FIELDS, 'wfields' => CT_WFIELDS, 'versions' => array_map(fn($t) => ['v' => (int) $t['v'], 'kind' => (string) ($t['kind'] ?? 'classic'), 'by' => (string) $t['by'], 'at' => (int) $t['at'], 'src' => (string) ($t['src'] ?? ''), 'name' => (string) ($t['name'] ?? ''), 'placeholder' => ctIsPh((string) $t['text']), 'chars' => mb_strlen((string) $t['text'])], array_reverse($A['tpl'])),
            'welcome' => $conf['welcome'], 'wdefaults' => ctWelcomeDefaults(), 'wcustom' => $conf['wcustom'], 'csName' => $conf['csName'], 'csEmail' => $conf['csEmail'], 'ccMatthew' => $conf['ccMatthew'],
            'peakLegal' => $conf['peakLegal'], 'peakSigner' => $conf['peakSigner'], 'peakTitle' => $conf['peakTitle'], 'autoBy' => $conf['autoBy'], 'autoAt' => $conf['autoAt'],
            'liveBy' => $conf['liveBy'], 'liveAt' => $conf['liveAt'], 'terms' => $conf['terms'],
            'signer' => ctSigner($conf), 'people' => CT_PEAK_PEOPLE, 'adopt' => ctAdoptCard($conf['adopt']), 'adoptOk' => ctAdoptOk($conf) !== null, 'sigBy' => $conf['sigBy'], 'sigAt' => $conf['sigAt'], 'adoptFor' => CT_ADOPT_FOR];
    }
    return $o;
}

/* ---- the signing page's side (sign.php) ---- */
/** the contract a public link opens: ['c' => ..., 'D' => ..., 'R' => ...] or ['why' => words for the visitor, 'code' => http] */
function ctOpen(string $cid, string $tok, string $what): array {
    if (!preg_match('/^c[0-9a-f]{10}$/', $cid)) return ['why' => 'That link did not work.', 'code' => 404];
    $A = ctAll(); $c = $A['c'][$cid] ?? null; if (!$c || !hash_equals(ctTok($c, $what), $tok)) return ['why' => 'That link did not work.', 'code' => 404];
    $D = dlAll()[$c['did']] ?? null; $R = recs('sponsor')[$c['id']] ?? ['id' => $c['id'], 'name' => $c['company']];
    return ['c' => $c, 'D' => $D, 'R' => $R, 'conf' => ctConf($A)];
}
/** 10 Dec 2026: an open of the countersign link (not the POST that signs), kept in csViews, never in views; the first real one alerts Matthew once.
    10 Dec .4: $app = opened from Contracts in the Peak app (desk-cosign.php ccOpen adds via=app): marked app, never a bot */
function ctCsSeen(string $cid, bool $bot, bool $app = false): void {
    $first = false; $co = ''; $who = 'Peak'; if ($app) $bot = false;
    dlLock(function () use ($cid, $bot, $app, &$first, &$co, &$who) {
        $A = ctAll(); if (!isset($A['c'][$cid])) return; $c = $A['c'][$cid]; $v = (array) ($c['csViews'] ?? []);
        $first = !$bot && !array_filter($v, fn($x) => empty($x['bot'])); $co = (string) $c['company']; $who = ctFirst((string) ($c['csWho']['name'] ?? 'Peak'));
        $v[] = ['at' => ctNow(), 'dv' => ctDevice()] + ($bot ? ['bot' => 1] : []) + ($app ? ['app' => 1] : []); $A['c'][$cid]['csViews'] = array_slice($v, -50); ctSave($A);
    });
    if ($first) { try { if (alReach(IN_OWNER)) { $id = (string) (ctAll()['c'][$cid]['id'] ?? ''); alertNew('cs-open:' . $cid, 'inbox', $who . ' opened the countersign link: ' . $co, './#card/sponsor/' . $id, [IN_OWNER]); } } catch (Throwable $e) { error_log('peak cs-open alert: ' . $e->getMessage()); } }
}
function ctSeen(string $cid, bool $bot): void { dlLock(function () use ($cid, $bot) { $A = ctAll(); if (!isset($A['c'][$cid])) return; $v = (array) ($A['c'][$cid]['views'] ?? []); $v[] = ['at' => ctNow(), 'dv' => ctDevice()] + ($bot ? ['bot' => 1] : []); $A['c'][$cid]['views'] = array_slice($v, -50); ctSave($A); }); }
/** what a signature PNG must be (as the tablet's dlSign checks it) */
/** how they signed (11 Dec 2026, sign.php ctPadHtml): drawn, or typed (the name drawn in a script, which must be the name typed, on a canvas
    that isn't blank). Returns 'drawn' | 'typed', or ['why' => ...] */
function ctSigMethod(array $in, string $name, string $png) {
    if ((string) ($in['sigm'] ?? 'drawn') !== 'typed') return 'drawn';
    $norm = fn($s) => mb_strtolower(trim((string) preg_replace('/\s+/u', ' ', (string) $s)));
    if ($norm($in['sigtext'] ?? '') === '' || $norm($in['sigtext'] ?? '') !== $norm($name)) return ['why' => 'Your typed signature must be the name you typed. Check your name and sign again.'];
    if (ctSigBlank($png)) return ['why' => 'Your signature came through blank. Type your name again, or pick Draw it.'];
    return 'typed';
}
/** a signature with (almost) nothing drawn on it */
function ctSigBlank(string $png): bool {
    if (!function_exists('imagecreatefromstring')) return false; $im = @imagecreatefromstring($png); if (!$im) return true;
    $w = imagesx($im); $h = imagesy($im); $dark = 0; $sx = max(1, intdiv($w, 160)); $sy = max(1, intdiv($h, 60));
    for ($y = 0; $y < $h; $y += $sy) for ($x = 0; $x < $w; $x += $sx) { $c = imagecolorsforindex($im, imagecolorat($im, $x, $y)); if ($c['alpha'] < 100 && $c['red'] + $c['green'] + $c['blue'] < 450) $dark++; }
    imagedestroy($im); return $dark < 25;
}
/** the line on the PDF that says how it was signed */
function ctSigHow(array $r): string { $m = (string) ($r['method'] ?? ''); return $m === 'typed' ? 'Signed electronically — typed name adopted as signature.' : ($m === 'drawn' ? 'Signed electronically — signature drawn on screen.' : ''); }
function ctSigOk(string $data): ?string {
    if (!preg_match('#^data:image/png;base64,([A-Za-z0-9+/=]+)$#', $data, $m)) return null; $png = (string) base64_decode($m[1], true);
    if (strlen($png) < 200 || strlen($png) > 900000 || substr($png, 0, 8) !== "\x89PNG\r\n\x1a\n" || substr($png, 12, 4) !== 'IHDR') return null;
    $wd = unpack('N', substr($png, 16, 4))[1]; $ht = unpack('N', substr($png, 20, 4))[1]; if ($wd < 100 || $ht < 40 || $wd > 4000 || $ht > 3000) return null;
    return $png;
}
/** a logo for signage: png, svg or pdf, at most CT_LOGO_MAX; [ext, bytes] or an error */
function ctLogoOk(array $file): array {
    if (in_array($file['error'] ?? 0, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) || (int) ($file['size'] ?? 0) > CT_LOGO_MAX) return ['error' => 'The logo is too big: keep it under ' . (CT_LOGO_MAX / 1048576) . ' MB.'];
    if (($file['error'] ?? UPLOAD_ERR_NO_FILE) === UPLOAD_ERR_NO_FILE || (int) ($file['size'] ?? 0) === 0) return [];
    if (($file['error'] ?? 0) !== UPLOAD_ERR_OK) return ['error' => 'The logo did not upload. Try again, or leave it out and email it later.'];
    $tmp = (string) ($file['tmp_name'] ?? ''); $raw = (PHP_SAPI === 'cli' || is_uploaded_file($tmp)) ? (string) @file_get_contents($tmp) : '';
    if ($raw === '' || strlen($raw) > CT_LOGO_MAX) return ['error' => 'The logo did not upload. Try again, or leave it out and email it later.'];
    if (substr($raw, 0, 8) === "\x89PNG\r\n\x1a\n") return ['ext' => 'png', 'raw' => $raw];
    if (substr($raw, 0, 5) === '%PDF-') return ['ext' => 'pdf', 'raw' => $raw];
    $head = strtolower(substr(ltrim($raw, "\xEF\xBB\xBF \t\r\n"), 0, 2000)); if ((str_starts_with($head, '<?xml') || str_starts_with($head, '<svg') || str_starts_with($head, '<!--')) && str_contains($head, '<svg')) return ['ext' => 'svg', 'raw' => $raw];
    return ['error' => 'The logo must be a PNG, SVG or PDF file.'];
}
/** the sponsor signs (or Peak countersigns): everything checked again under the lock. $in: the form; $sig: the PNG; $logo: ctLogoOk's answer */
function ctSign(string $cid, array $in, string $sig, array $logo): array {
    $f = ctFieldsIn($in); $typed = clean($in['typed'] ?? '', 100);
    foreach (CT_MUST as $k) if (trim($f[$k]) === '') return ['why' => 'Fill in ' . strtolower(CT_SP[$k]) . '.'];
    if (!filter_var($f['billing_email'], FILTER_VALIDATE_EMAIL)) return ['why' => 'The billing email does not look right.'];
    if (strlen(preg_replace('/\D/', '', $f['phone'])) < 7) return ['why' => 'The phone number does not look right.'];
    if ($typed === '') return ['why' => 'Type your full name to sign.'];
    if (empty($in['agree'])) return ['why' => 'Tick “I agree” to sign.'];
    $c0 = ctAll()['c'][$cid] ?? null; $cu0 = ctCu($c0); if ($cu0) $logo = [];   /* 11 Dec 2026: an agreement of its own has no Sponsorship Terms tick and no logo */
    if (!$cu0 && empty($c0['noTerms']) && empty($in['terms']))   /* 13 Dec 2026: nor Scott's full agreement (complete on its own) */ return ['why' => 'Tick that you have read and agree to the Sponsorship Terms.'];
    $png = ctSigOk($sig); if ($png === null) return ['why' => 'Draw your signature in the box first.'];
    $how = ctSigMethod($in, $typed, $png); if (is_array($how)) return $how;
    $res = dlLock(function () use ($cid, $f, $typed, $png, $logo, $in, $how) {
        $A = ctAll(); $c = $A['c'][$cid] ?? null; if (!$c) return ['why' => 'That link did not work.'];
        $st = ctState($c); if ($st !== 'sent') return ['why' => ctClosedWhy($st)];
        $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$c['did']] ?? null;
        if (!$D || !empty($D['off']) || !empty($D['signed']) || (int) dlLast($D)['v'] !== (int) $c['v']) return ['why' => 'This agreement was replaced by a newer one. Use the link in the newest email from Peak, or reply to it.'];
        /* 9 Dec 2026 (Change terms): the page posts the version it showed; a change since then means reading the new one first */
        if (isset($in['cv']) && (string) $in['cv'] !== '' && (int) $in['cv'] !== (int) $c['v']) return ['why' => 'This agreement was updated while you had it open. Reload the page, read the new version, then sign.'];
        /* 12 Dec 2026: an agreement of its own can take new words on the same link (ctCustomText): the words the page showed must be the words now */
        if (isset($in['cth']) && (string) $in['cth'] !== '' && !hash_equals(substr(hash('sha256', (string) ($c['text'] ?? '')), 0, 16), (string) $in['cth'])) return ['why' => 'This agreement was updated while you had it open. Reload the page, read the new version, then sign.'];
        if (ctWaitsOk($D)) return ['why' => ctWaitWhy()];
        $conf = ctConf($A); $now = ctNow(); $ver = dlLast($D);
        $f['email'] = (string) $c['to'];   /* the address the link went to: it is who signed */
        $sf = 'csig-' . $cid . '.png'; $t = dlDir() . '/' . $sf . '.tmp'; if (file_put_contents($t, $png) === false) return ['why' => 'The signature could not be saved. Try again.']; @chmod($t, 0600); rename($t, dlDir() . '/' . $sf);
        $lf = ''; if (!empty($logo['raw'])) { $lf = 'clogo-' . $cid . '.' . $logo['ext']; $t = dlDir() . '/' . $lf . '.tmp'; file_put_contents($t, $logo['raw']); @chmod($t, 0600); rename($t, dlDir() . '/' . $lf); }
        $cu = ctCu($c); $text = $cu ? (string) $c['text'] : ctMerge((string) ctTpl($A, (int) $c['tv'])['text'], ctVals($D, $ver, $f, $conf, $now, $c)); $T = ctTermsOf($c, $conf);
        $c['signed'] = ['fields' => $f, 'typed' => $typed, 'at' => $now, 'ip' => (string) ($_SERVER['REMOTE_ADDR'] ?? ''), 'ua' => mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300), 'device' => dlDevice(),
            'sig' => $sf, 'method' => $how, 'logo' => $lf, 'logoName' => $lf !== '' ? clean($in['logoName'] ?? '', 120) : '', 'text' => $text, 'th' => substr(hash('sha256', $text), 0, 16), 'v' => (int) $c['v'],
            'terms' => ['v' => (string) ($T['v'] ?? ''), 'date' => (string) $T['date'], 'url' => ctTermsHref($T), 'long' => (string) ($T['long'] ?? ''), 'agreed' => 1]];   /* the Terms they ticked (3 Dec 2026) */   /* Traverse's privacy policy: the name as signed, the time, the IP address and the device */
        if ($cu || !empty($c['noTerms'])) unset($c['signed']['terms']);
        $mode = $cu ? 'person' : ctModeNow($conf); $c['sigMode'] = $mode;   /* Peak's signature (3 Dec): none, a person countersigns, or the adopted signature at once; 11 Dec: its own countersigner for an agreement of its own */
        $c['state'] = $mode === 'person' ? 'countersign' : 'signed'; $c['csWho'] = $mode === 'person' ? ($cu ? ['name' => (string) $cu['cs']['name'], 'email' => (string) $cu['cs']['email'], 'title' => (string) $cu['cs']['title']] : ['name' => $conf['csName'], 'email' => $conf['csEmail']]) : null;
        if ($mode === 'auto') { $ad = ctAdoptOk($conf); $pf = 'cpsig-' . $cid . '.png'; $t = dlDir() . '/' . $pf . '.tmp';
            if (!@copy(dlDir() . '/' . $ad['adopted']['sig'], $t)) return ['why' => 'It was not saved. Try again.']; @chmod($t, 0600); rename($t, dlDir() . '/' . $pf);
            $x = $ad['adopted']; $c['counter'] = ['name' => $x['typed'], 'title' => $x['title'], 'at' => $now, 'auto' => 1, 'sig' => $pf,
                'adopt' => ['id' => $ad['id'], 'at' => (int) $x['at'], 'email' => (string) $ad['email'], 'ip' => (string) $x['ip'], 'device' => (string) $x['device'], 'ua' => (string) $x['ua'], 'words' => (string) $x['words'], 'by' => (string) ($ad['by'] ?? ''), 'method' => (string) ($x['method'] ?? '')]]; }
        $A['c'][$cid] = $c;
        if ($c['state'] === 'signed') { $x = ctFinalIn($A, $all, $cid); if (isset($x['why'])) return $x; }
        if (!ctSave($A)) return ['why' => 'It was not saved. Try again.'];
        if ($c['state'] === 'signed' && !dlW('deals.json', $all)) return ['why' => 'It was not saved. Try again.'];
        dlLog(['t' => 'ct-signed', 'cid' => $cid, 'did' => $c['did'], 'signer' => $typed, 'state' => $c['state']]);
        return ['ok' => true, 'state' => $c['state']];
    });
    if (empty($res['ok'])) return $res;
    if ($res['state'] === 'signed') ctAfterFinal($cid); else { ctAskCountersign($cid); ctToSignAlert($cid); }
    try { acSigned($cid); } catch (Throwable $e) { error_log('peak signed notice: ' . $e->getMessage()); }   /* 8 Dec: J.A.R.V.I.S. tells Matthew (desk-auto.php) */
    return $res;
}
/** a changed price under the floor waits for Matthew's OK: the link shows nothing to sign meanwhile (9 Dec 2026) */
function ctWaitsOk(array $D): bool { $a = dlLast($D)['appr'] ?? null; return is_array($a) && ($a['state'] ?? '') !== 'ok'; }
function ctWaitWhy(): string { return 'Peak is updating this agreement. You will hear from Peak when it is ready to sign.'; }
function ctClosedWhy(string $st): string {
    return ['void' => 'This link was withdrawn or replaced. Use the link in the newest email from Peak Pickleball, or reply to that email.', 'expired' => 'This link has expired. Reply to the email it came in, and Peak will send you a new one.',
        'signed' => 'This agreement is already signed. Thank you!', 'countersign' => 'You have signed. Peak countersigns next, and you will get the final copy by email.'][$st] ?? 'That link did not work.';
}
/** make it final (inside the lock, on the loaded files): the deal is Signed with the contract's words, the signed copy and the PDF are kept */
function ctFinalIn(array &$A, array &$all, string $cid): array {
    $c = &$A['c'][$cid]; $D = $all['deals'][$c['did']] ?? null; if (!$D) return ['why' => 'This agreement was replaced by a newer one.']; $s = $c['signed'];
    $c['state'] = 'signed';
    $D['signed'] = ['v' => (int) $c['v'], 'name' => $s['typed'], 'title' => $s['fields']['signer_title'], 'email' => (string) $c['to'], 'billing' => $s['fields']['billing_email'], 'at' => $s['at'], 'peakBy' => (string) $c['by'],
        'terms' => $s['text'], 'th' => $s['th'], 'sig' => $s['sig'], 'ip' => $s['ip'], 'ua' => $s['ua'], 'device' => $s['device'], 'cid' => $cid, 'online' => 1]
        + (!empty($s['method']) ? ['method' => (string) $s['method']] : [])
        + (!empty($s['terms']) ? ['termsDoc' => $s['terms']] : [])
        + (!empty($c['counter']) ? ['counter' => ['name' => $c['counter']['name'], 'title' => $c['counter']['title'], 'at' => $c['counter']['at']] + (!empty($c['counter']['method']) ? ['method' => (string) $c['counter']['method']] : []) + (!empty($c['counter']['auto']) ? ['auto' => 1, 'adoptedAt' => (int) $c['counter']['adopt']['at']] : [])] : []);
    $D['at'] = max((int) ($D['at'] ?? 0), (int) $s['at']); $all['deals'][$c['did']] = $D;
    @file_put_contents(dlDir() . '/copy-' . $D['did'] . '.html', dlCopyHtml($D, true)); @chmod(dlDir() . '/copy-' . $D['did'] . '.html', 0600);
    $pf = 'contract-' . $cid . '.pdf'; $t = dlDir() . '/' . $pf . '.tmp';
    if (file_put_contents($t, ctPdfFor($c, $D)) !== false) { @chmod($t, 0600); rename($t, dlDir() . '/' . $pf); $c['pdf'] = $pf; }
    unset($c); return ['ok' => true];
}
/** after it is final: the card to Signed (as the tablet does), the alert to the seller and Matthew, the automatic emails if they are on */
function ctAfterFinal(string $cid): void {
    $A = ctAll(); $c = $A['c'][$cid] ?? null; $D = $c ? dlAll()[$c['did']] ?? null : null; if (!$c || !$D) return;
    try { dlSignedCard($D, (string) $c['by']); } catch (Throwable $e) { error_log('peak contract card: ' . $e->getMessage()); }
    try {
        $v = dlLast($D); $who = array_values(array_unique(array_filter([(string) $c['by'], IN_OWNER], fn($n) => $n !== '' && alReach($n))));
        alertNew('ct-signed:' . $cid, 'inbox', 'Signed online: ' . $c['company'] . ', ' . ctMoney((int) $v['totals']['total']) . ' (' . $c['signed']['typed'] . ')', './#card/sponsor/' . $c['id'], $who);
    } catch (Throwable $e) { error_log('peak contract alert: ' . $e->getMessage()); }
    /* 3 Dec 2026 (Matthew): the signer always gets their signed copy by email once it is final; the welcome package keeps its own switch */
    try { ctPost(['cid' => $cid, 'what' => 'copy'], PE_BY); } catch (Throwable $e) { error_log('peak contract copy: ' . $e->getMessage()); }
    if (ctConf($A)['auto'] && !ctCu($c)) ctPost(['cid' => $cid, 'what' => 'welcome'], PE_BY);   /* 11 Dec: never for an agreement of its own */
    try { dlAfterSign((string) $c['did'], (string) $c['by']); } catch (Throwable $e) { error_log('peak contract rest: ' . $e->getMessage()); }   /* 3 Dec: Close this sponsor, step 4 */
}
/** 10 Dec 2026 (Matthew: "yes add the alert when a sponsor signs"): the sponsor signed and it waits on Peak's countersigner: one alert
    (key ct-tosign:<cid>, so once) to the seller and Matthew, as ctAfterFinal's. Not when Peak's signature goes on at once (final straight
    away): the Signed online alert covers that, and it stays as is when Peak countersigns. */
function ctToSignAlert(string $cid): void {
    try {
        $c = ctAll()['c'][$cid] ?? null; if (!$c || ($c['state'] ?? '') !== 'countersign') return;
        $D = dlAll()[$c['did']] ?? null; if (!$D) return;
        $who = array_values(array_unique(array_filter([(string) $c['by'], IN_OWNER], fn($n) => $n !== '' && alReach($n)))); if (!$who) return;
        $cs = trim((string) ($c['csWho']['name'] ?? '')); $v = dlLast($D);
        alertNew('ct-tosign:' . $cid, 'inbox', 'Signed by ' . $c['signed']['typed'] . ': ' . $c['company'] . ', ' . ctMoney((int) $v['totals']['total']) . '. Waiting on ' . ($cs !== '' ? $cs : 'Peak') . ' to countersign', './#card/sponsor/' . $c['id'], $who);
    } catch (Throwable $e) { error_log('peak contract to-sign alert: ' . $e->getMessage()); }
}
/** the countersign link to Peak's countersigner (from Peak Partnerships since 10 Dec .5: ctInternalMail) */
function ctAskCountersign(string $cid): void {
    $c = ctAll()['c'][$cid] ?? null; if (!$c || empty($c['csWho']['email'])) return;
    $t = ctTitleOf(ctCu($c));   /* 11 Dec 2026: an agreement of its own is called by its title */
    $r = ctInternalMail((string) $c['csWho']['email'], 'Countersign: ' . $c['company'] . ' ' . $t, 'Hi ' . ctFirst((string) $c['csWho']['name']) . ",\n\n" . $c['signed']['typed'] . ' signed ' . $c['company']
        . "'s " . $t . " with Peak Pickleball. It is final once Peak countersigns:\n" . ctCsUrl($c) . ctAppLine() . "\n\nThe link works until " . date('F j, Y', (int) $c['exp'] + 14 * 86400) . ".\n", ['kind' => 'cs', 'key' => 'cs:' . $cid, 'on' => ['t' => 'cs', 'cid' => $cid]]);   /* 10 Dec .4: the app line (the email landed in Tyler's junk); .5: only while Contracts is open to the team, and from Peak Partnerships */
    dlLock(function () use ($cid, $r) { $A = ctAll(); if (isset($A['c'][$cid])) { $A['c'][$cid]['csMail'] = ['ok' => !empty($r['ok']), 'at' => ctNow(), 'stage' => (string) ($r['stage'] ?? '')] + (!empty($r['queued']) ? ['queued' => true] : []); ctSave($A); } });
}
/** an email to one of Peak's own people (the countersigner, Peak's signer): through Peak Partnerships in Peak's own Microsoft tenant
    (desk-staffmail.php smSend, 10 Dec .5; it was the Traverse website's Gmail, and Tyler's countersign email landed in Junk). Queued and
    tried again when Microsoft does not take it; never sent from another mailbox. */
function ctInternalMail(string $to, string $subject, string $body, array $o = []): array { return smSend($to, $subject, $body, $o); }
/** "Or sign in the Peak app: Contracts." only while Matthew has opened Contracts to Peak's team (contracts-team.json, desk-cosign.php; 10 Dec .5) */
function ctAppLine(): string {
    $j = jread('contracts-team.json', null); if (!is_array($j) || ($j['on'] ?? false) !== true) return '';
    return "\n\nOr sign in the Peak app: Contracts.\n" . (defined('DESK_URL') ? DESK_URL : 'https://traverseplatforms.com/peak-desk-28d38d/') . "contracts/";
}
/** Peak countersigns (only when that setting was on as the sponsor signed) */
function ctCountersign(string $cid, array $in, string $sig): array {
    $c0 = ctAll()['c'][$cid] ?? null; if ($c0 && !empty((dlAll()[$c0['did']] ?? [])['off'])) return ['why' => CT_REMOVED];   /* 4 Dec: a removed proposal is never made final */
    $name = clean($in['typed'] ?? '', 100); $title = clean($in['title'] ?? '', 100);
    if ($name === '' || $title === '') return ['why' => 'Type your name and title.']; if (empty($in['agree'])) return ['why' => 'Tick “I agree” to countersign.'];
    $png = ctSigOk($sig); if ($png === null) return ['why' => 'Draw your signature in the box first.'];
    $how = ctSigMethod($in, $name, $png); if (is_array($how)) return $how;
    $res = dlLock(function () use ($cid, $name, $title, $png, $how) {
        $A = ctAll(); $c = $A['c'][$cid] ?? null; if (!$c || $c['state'] !== 'countersign') return ['why' => $c && $c['state'] === 'signed' ? 'It is already countersigned.' : 'That link did not work.'];
        $all = dlJ('deals.json', ['deals' => []]); $D = $all['deals'][$c['did']] ?? null; if (!$D || !empty($D['signed'])) return ['why' => 'This agreement was replaced.'];
        $sf = 'cpsig-' . $cid . '.png'; $t = dlDir() . '/' . $sf . '.tmp'; file_put_contents($t, $png); @chmod($t, 0600); rename($t, dlDir() . '/' . $sf);
        $A['c'][$cid]['counter'] = ['name' => $name, 'title' => $title, 'at' => ctNow(), 'ip' => (string) ($_SERVER['REMOTE_ADDR'] ?? ''), 'ua' => mb_substr((string) ($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 300), 'device' => dlDevice(), 'sig' => $sf, 'method' => $how];
        $x = ctFinalIn($A, $all, $cid); if (isset($x['why'])) return $x;
        if (!ctSave($A) || !dlW('deals.json', $all)) return ['why' => 'It was not saved. Try again.'];
        dlLog(['t' => 'ct-countersigned', 'cid' => $cid, 'by' => $name]); return ['ok' => true];
    });
    if (!empty($res['ok'])) { ctAfterFinal($cid);
        try { acCountersigned($cid); } catch (Throwable $e) { error_log('peak countersigned notice: ' . $e->getMessage()); } }   /* 12 Dec: J.A.R.V.I.S. tells Matthew (desk-auto.php) */
    return $res;
}

/* ---- after signing: the signed copy and the welcome package (by hand, or automatic once that switch is on) ---- */
function ctWelcomeVals(array $c, array $D, array $conf): array {
    $v = dlLast($D); foreach ($D['versions'] as $x) if ($x['v'] === $c['v']) $v = $x; $s = $c['signed'];
    return ctWVals($D, $v, ctFirst($s['typed']), $s['fields']['legal_name'] ?: $c['company'], !empty($s['logo']), $conf);
}
/** the welcome fields for one proposal version: who it greets, the company, whether their logo came in; a deal's own note (wnote, 8 Dec 2026, Matthew: Active Nutrition will become a tenant sponsor later) follows the payment line */
function ctWVals(array $D, array $v, string $first, string $company, bool $logo, array $conf): array {
    $bought = implode("\n", array_map(fn($l) => '- ' . ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'], $v['lines']));
    $perks = false; foreach ($v['lines'] as $l) if ($l['kind'] === 'ad' && in_array((string) $l['k'], ['starter', 'tier-100', 'tier-250', 'deal'], true)) $perks = true;
    $paid = !empty($D['pay']['link']) && !empty($D['pay']['payOk']);
    return ['first' => $first !== '' ? $first : 'there', 'company' => $company, 'pay_line' => ctPayLine($D, $v) . (ctQbRoute($D, $v) ? ' ' . QB_AUTOPAY_LINE : '') . (trim((string) ($D['wnote'] ?? '')) !== '' ? "\n\n" . trim((string) $D['wnote']) : ''), 'bought' => $bought, 'term' => (int) $v['months'] . ' months', 'start_date' => ctDay((string) $v['start']),
        'total' => ctMoney((int) $v['totals']['total']), 'first_payment' => ctMoney((int) $v['totals']['first']),
        'logo_line' => $logo ? 'Thank you for sending your logo with the agreement; we have it.' : 'Please reply to this email with your logo (a PNG, SVG or PDF works best).',
        'invoice_line' => !empty($D['pay']['paid']) ? 'It is paid. Thank you!' : (!empty($D['signed']) && ctAchFirst($D, $v) ? 'It comes out of your bank account by ACH once you set up autopay (the link is in the email with your signed agreement).' : ($paid ? 'The link to pay it online is in the email with your signed agreement.' : 'We’ll send your first invoice.')) . (empty($D['pay']['paid']) && ctQbRoute($D, $v) ? ' ' . QB_AUTOPAY_LINE : ''),
        'perks_line' => $perks && trim($conf['welcome']['perks']) !== '' ? $conf['welcome']['perks'] . "\n" : ''];
}
/** 14 Dec 2026 (Matthew: "yes do all three"): QuickBooks' own autopay (desk-ach.php's pulls off) and something is still to pay under this
    version: the emails add QB_AUTOPAY_LINE (desk-qbo.php) */
function ctQbRoute(array $D, array $v): bool {
    if (!function_exists('achApiOn') || achApiOn()) return false;
    if (dlCustomMonthly($D)) return true;
    $in = array_sum(array_column((array) ($D['pays'] ?? []), 'amount'));
    return count((array) $v['schedule']) > 1 || ($in < (int) $v['totals']['first'] && empty($D['pay']['paid']));
}
/** 8 Dec 2026 (Matthew: "fix the email wording for no deposit deals"): a deal with no deposit, nothing paid yet and autopay open: the first payment
    comes out by ACH when the sponsor sets up autopay (desk-ach.php takes it on the first-payment invoice, so never twice), so the emails say that, not "invoice" */
function ctAchFirst(array $D, array $v): bool {
    return empty($v['deposit']) && empty($D['pay']['paid']) && array_sum(array_column((array) ($D['pays'] ?? []), 'amount')) <= 0
        && function_exists('achLive') && empty($D['ach']['on']) && achLive();
}
/** the welcome email's payment line (3 Dec 2026): what is in, and what comes next (the agreement to sign, then the invoice for the rest) */
function ctPayLine(array $D, array $v): string {
    $T = $v['totals']; $first = (int) $T['first']; $in = array_sum(array_column((array) ($D['pays'] ?? []), 'amount')); $rest = max(0, $first - $in);
    $unit = $v['plan'] !== 'full' && $first === (int) $T['period'] + (int) $T['once'] ? ($v['plan'] === 'quarterly' ? 'first quarter' : 'first month') : 'first payment';
    if (empty($D['signed'])) {
        if ($in <= 0) return 'Your sponsorship agreement will follow by email for you to review and sign.';
        if ($in >= $first) return 'We’ve received your ' . ($unit === 'first payment' ? 'first payment' : 'payment for the ' . $unit) . ' of ' . ctMoney($in) . ', thank you. Your sponsorship agreement will follow by email for you to review and sign.';
        return 'We’ve received your deposit of ' . ctMoney($in) . ', thank you. Your sponsorship agreement will follow by email for you to review and sign, and once it’s signed we’ll send the invoice for the remaining ' . ctMoney($rest) . ' of your ' . $unit . '.';
    }
    if (ctAchFirst($D, $v)) return 'Your sponsorship agreement is signed. Your ' . $unit . ' (' . ctMoney($first) . ') comes out of your bank account by ACH as soon as you set up autopay; the link is in the email with your signed agreement.';
    if ($in >= $first) return 'Your sponsorship agreement is signed and your ' . ($unit === 'first payment' ? 'first payment' : 'payment for the ' . $unit) . ' is in. Thank you!';
    if (!empty($D['pay']['link']) && !empty($D['pay']['payOk'])) return 'Your sponsorship agreement is signed. The link to pay ' . ($in > 0 ? 'the remaining ' . ctMoney($rest) . ' of your ' . $unit : 'your ' . $unit . ' (' . ctMoney($first) . ')') . ' is in the email with your signed agreement.';
    return 'Your sponsorship agreement is signed, and we’ll send ' . ($in > 0 ? 'the invoice for the remaining ' . ctMoney($rest) . ' of your ' . $unit : 'your first invoice, for ' . ctMoney($first)) . '.';
}
function ctFill(string $s, array $vals): string { return (string) preg_replace_callback('/\{(' . implode('|', CT_WFIELDS) . ')\}/', fn($m) => (string) ($vals[$m[1]] ?? ''), $s); }
/** the words of one post-sign email: subject, text (without the signature), to, cc */
function ctPostWords(array $c, array $D, string $what, array $conf, ?array $pay): array {
    $s = $c['signed']; $v = dlLast($D); foreach ($D['versions'] as $x) if ($x['v'] === $c['v']) $v = $x;
    /* 15 Dec 2026 (Matthew: "yes fix the full deposit gap"): the deposit's own invoice (not paid yet) covers the whole first payment: it is that invoice, never a new one */
    $inDue = max(0, (int) $v['totals']['first'] - array_sum(array_column((array) ($D['pays'] ?? []), 'amount')));
    $dpo = $inDue > 0 && !empty($D['dpay']['inv']) && empty($D['dpay']['paid']) && empty($D['pay']['inv']) && empty($D['pay']['paid']) && (int) ($D['dpay']['amount'] ?? 0) >= $inDue;
    $dpoLink = $dpo && !empty($D['dpay']['payOk']) && preg_match('#^https://#', (string) ($D['dpay']['link'] ?? '')) ? (string) $D['dpay']['link'] : '';
    if ($what === 'welcome') { $W = ctWelcomeVals($c, $D, $conf); return ['subject' => trim(ctFill($conf['welcome']['subject'], $W)), 'text' => trim((string) preg_replace("/\n{3,}/", "\n\n", ctFill($conf['welcome']['body'], $W)))]; }
    if ($cu = ctCu($c)) {   /* 11 Dec 2026: an agreement of its own: its title, its one payment and who pays it, the autopay link for that one payment */
        $fee = dlCustomFee($cu); $amt = ctMoney((int) $v['totals']['first']); $co = (string) ($s['fields']['legal_name'] ?: $c['company']);
        if (!empty($D['signed']) && ctAchFirst($D, $v) && !(is_array($pay) && !empty($pay['paid'])))
            $p = ($M = dlCustomMonthly($D))   /* 11 Dec 2026, late: and the monthly series, from month 4 counted from the Operational Start Date */
                ? 'Under the agreement, ' . $co . ' pays Peak Pickleball the one-time ' . $fee . ' of ' . $amt . ', and then the ' . achSeriesFee($M) . ': ' . achSeriesRule($M) . ". You can pay both by ACH from your bank account. Set it up here (your bank details go straight to Intuit, Peak's payment processor; Peak never asks for them by email):\n" . achUrl($D)
                    . "\n\nThe " . $amt . ' is taken from your bank account once, after you set it up. Each ' . dlUsd($M['amount']) . ' is taken on its date; Peak emails you the exact dates once the Operational Start Date is set.'
                : 'Under the agreement, ' . $co . ' pays Peak Pickleball the one-time ' . $fee . ' of ' . $amt . ". You can pay it by ACH from your bank account. Set it up here (your bank details go straight to Intuit, Peak's payment processor; Peak never asks for them by email):\n" . achUrl($D) . "\n\nThe " . $amt . ' is taken from your bank account once, after you set it up.';
        elseif (is_array($pay) && !empty($pay['paid'])) $p = 'The ' . $fee . ' is paid. Thank you!';
        elseif ($dpo) $p = 'Under the agreement, ' . $co . ' pays Peak Pickleball the one-time ' . $fee . ' of ' . $amt . '. It is on the invoice already sent to you' . ($dpoLink !== '' ? ", and can be paid online here:\n" . $dpoLink : '.');   /* 15 Dec 2026 */
        elseif (is_array($pay) && !empty($pay['payOk']) && !empty($pay['link'])) $p = 'Under the agreement, ' . $co . ' pays Peak Pickleball the one-time ' . $fee . ' of ' . $amt . ". It can be paid online by bank transfer (ACH) here:\n" . $pay['link'];
        else $p = 'Under the agreement, ' . $co . ' pays Peak Pickleball the one-time ' . $fee . ' of ' . $amt . '. Peak will send the invoice for it.';
        if (ctQbRoute($D, $v) && !(is_array($pay) && !empty($pay['paid']) && !dlCustomMonthly($D))) $p .= "\n\n" . QB_AUTOPAY_LINE;   /* 14 Dec 2026 */
        return ['subject' => 'Your signed ' . $cu['title'] . ' with Peak Pickleball', 'text' => 'Hi ' . ctFirst($s['typed']) . ",\n\nThank you for signing. Here is the signed " . $cu['title'] . ' between ' . $co . " and Peak Pickleball (PDF):\n" . ctPdfUrl($c) . "\n\n" . $p
            . "\n\nSigned " . date('F j, Y', (int) $s['at']) . ' by ' . $s['typed'] . (!empty($c['counter']) ? ', and countersigned ' . date('F j, Y', (int) $c['counter']['at']) . ' by ' . $c['counter']['name'] . ' for Peak Pickleball' : '') . ".\n\nThanks,"];
    }
    $due = max(0, (int) $v['totals']['first'] - array_sum(array_column((array) ($D['pays'] ?? []), 'amount')));   /* 3 Dec: part of the first payment may be in already */
    /* 13 Dec 2026 (Matthew: "yes fix it"): the first payment already paid in full (Lux & Lav paid her $1,000 by card first) read "the remaining $0" */
    $firstIn = $due <= 0 && (int) $v['totals']['first'] > 0;
    $payTxt = $firstIn ? 'Your first payment is in. Thank you!' : ($pay === null ? ($due < (int) $v['totals']['first'] ? 'We’ll send the invoice for the remaining ' . ctMoney($due) . ' of your first payment.' : 'We’ll send your first invoice for ' . ctMoney((int) $v['totals']['first']) . '.')
        : ($pay === [] ? '(When QuickBooks is connected, the link to pay the first ' . ctMoney((int) $v['totals']['first']) . ' online goes here.)'
        : (!empty($pay['paid']) ? 'Your first payment is in. Thank you!' : (!empty($pay['payOk']) && !empty($pay['link']) ? 'Your first payment, ' . ctMoney((int) $pay['amount']) . ", can be paid online by bank transfer (ACH) here:\n" . $pay['link'] : 'We’ll send your first invoice for ' . ctMoney((int) $v['totals']['first']) . '.'))));
    if ($dpo && !$firstIn) $payTxt = 'Your first payment, ' . ctMoney($due) . ', is on the invoice already sent to you' . ($dpoLink !== '' ? ", and can be paid online here:\n" . $dpoLink : '.');   /* 15 Dec 2026: the deposit's invoice covers all of it */
    if (!$dpo && !$firstIn && !empty($D['signed']) && ctAchFirst($D, $v) && !(is_array($pay) && !empty($pay['paid'])))   /* 8 Dec: no deposit: the first payment is the first ACH pull */
        $payTxt = 'Your first payment, ' . ctMoney($due) . ", comes out of your bank account by ACH as soon as you set up autopay, and every payment after it on its day, as the agreement says. Set up autopay here (your bank details go straight to Intuit, Peak's payment processor; Peak never asks for them by email):\n" . achUrl($D);
    /* 7 Dec 2026 (ACH autopay, desk-ach.php): the link to turn on autopay for the payments after this one, once autopay is open */
    elseif (function_exists('achLive') && !empty($D['signed']) && empty($D['ach']['on']) && achLive() && array_filter(achPlan($D, achToday()), fn($p) => empty($p['skip']) && $p['k'] > 0))
        $payTxt .= "\n\nSet up autopay: every payment after this one is taken from your bank account by ACH on its day, as the agreement says. Turn it on here (your bank details go straight to Intuit, Peak's payment processor; Peak never asks for them by email):\n" . achUrl($D);
    if (ctQbRoute($D, $v)) $payTxt .= "\n\n" . QB_AUTOPAY_LINE;   /* 14 Dec 2026: QuickBooks' own autopay */
    return ['subject' => 'Your signed Peak Pickleball sponsorship agreement',
        'text' => 'Hi ' . ctFirst($s['typed']) . ",\n\nThank you for signing. Here is your signed sponsorship agreement with Peak Pickleball (PDF):\n" . ctPdfUrl($c) . "\n\n" . $payTxt
            . "\n\nTotal: " . ctMoney((int) $v['totals']['total']) . ' over ' . (int) $v['months'] . ' months, from ' . ctDay((string) $v['start']) . ".\nSigned " . date('F j, Y', (int) $s['at']) . ' by ' . $s['typed'] . ".\n\nThanks,"];
}
/** preview or send one post-sign email ('copy' or 'welcome'). $by: the seller who tapped (their signature, replies to the card) or PE_BY (automatic: Peak Partnerships' signature, replies Matthew's) */
function ctPost(array $b, string $by): array {
    $cid = (string) ($b['cid'] ?? ''); $what = ($b['what'] ?? '') === 'welcome' ? 'welcome' : 'copy'; $prev = !empty($b['preview']);
    $A = ctAll(); $c = $A['c'][$cid] ?? null; if (!$c) return ['error' => 'No such contract.', 'code' => 404];
    if ($c['state'] !== 'signed') return ['error' => $c['state'] === 'countersign' ? 'Peak has not countersigned yet.' : 'It is not signed yet.', 'code' => 409];
    if ($what === 'welcome' && ctCu($c)) return ['error' => 'This agreement has no welcome email.', 'code' => 409];   /* 11 Dec 2026 */
    /* 1 Jan 2027 (Oak & Loom, signed on paper): a paper agreement's signed copy is never emailed from the desk (both sides hold the paper; the
       PDF is the scan). Preview only; no QuickBooks invoice is made for it. */
    if ($what === 'copy' && !empty($c['paper']) && !$prev) return ['error' => 'Signed on paper: the signed copy is not emailed from the desk.', 'code' => 409];
    $D = dlAll()[$c['did']] ?? null; $R = recs('sponsor')[$c['id']] ?? null; if (!$D || !$R) return ['error' => 'No such proposal.', 'code' => 404];
    $conf = ctConf($A); $done = $c['post'][$what] ?? null;
    if ($what === 'welcome' && !$done && (($D['post']['welcome']['state'] ?? '') === 'sent')) $done = $D['post']['welcome'] + ['from' => 'proposal'];   /* sent with the payment (1 Dec): never twice */
    if (!$prev && is_array($done) && ($done['state'] ?? '') === 'sent') return ['ok' => true, 'dup' => true, 'state' => 'dup', 'at' => (int) $done['at']];
    $auto = $by === PE_BY; $mine = $auto ? ['sig' => CT_PEAK_SIG, 'replyto' => ''] : dmMine($by);
    $cc = []; if ($what === 'copy') { $sm = dmMine((string) $c['by'])['replyto']; foreach ([$sm, $conf['ccMatthew']] as $a) if ($a !== '' && filter_var($a, FILTER_VALIDATE_EMAIL) && strcasecmp($a, (string) $c['to']) !== 0) $cc[strtolower($a)] = ['address' => strtolower($a), 'name' => '']; }
    $qOn = !empty(qbOut(false)['on']); $pay = null;
    if ($what === 'copy' && !empty($D['pay']['paid'])) $pay = $D['pay'];   /* paid before signing (1 Dec): the copy says it is paid, with or without QuickBooks */
    elseif ($what === 'copy' && $qOn) {
        if ($prev) $pay = !empty($D['pay']['inv']) ? $D['pay'] : [];
        else { $x = qbTakePay(['did' => $c['did']], $auto ? 'automatic' : $by); $pay = isset($x['error']) ? null : (array) ($x['pay'] ?? null); if (isset($x['error'])) dlLog(['t' => 'ct-pay', 'cid' => $cid, 'why' => (string) $x['error']]); }
    }
    $m = ctPostWords($c, $D, $what, $conf, $pay); $to = (string) $c['to'];
    $hole = preg_match('/\[[^\]\n]{3,}\]/', $m['subject'] . "\n" . $m['text'], $hm) ? $hm[0] : '';
    $out = ['ok' => true, 'what' => $what, 'to' => $to, 'cc' => array_keys($cc), 'subject' => $m['subject'], 'text' => rtrim($m['text']) . "\n" . $mine['sig'], 'from' => dmOut(false, $by)['from'], 'auto' => $conf['auto'],
        'hole' => $hole, 'can' => dmMayGet($R, $to), 'qbo' => $qOn, 'done' => $done];
    if ($prev) return $out;
    if ($hole !== '') return ['error' => 'Not sent: the ' . ($what === 'welcome' ? 'welcome email' : 'email') . ' still has ' . $hole . ' in it. Matthew fills that in (More, Proposals) before it goes.', 'code' => 409];
    $x = dmSend('sponsor', $R, ['to' => $to, 'name' => (string) $c['signed']['typed'], 'subject' => $m['subject'], 'text' => $m['text']], $by, ['tx' => 1, 'sig' => $mine['sig'], 'replyto' => $mine['replyto']] + ($cc ? ['cc' => array_values($cc)] : []));
    $row = ['state' => !empty($x['ok']) ? (string) ($x['state'] ?? 'failed') : 'failed', 'why' => (string) ($x['why'] ?? $x['error'] ?? ''), 'ref' => (string) ($x['ref'] ?? ''), 'by' => $by, 'at' => ctNow()];
    if ($row['state'] === 'dup') $row['state'] = 'sent';
    dlLock(function () use ($cid, $what, $row) { $A = ctAll(); if (isset($A['c'][$cid])) { $A['c'][$cid]['post'][$what] = $row; ctSave($A); } });
    dlLog(['t' => 'ct-post', 'cid' => $cid, 'what' => $what, 'by' => $by, 'state' => $row['state']]);
    if (empty($x['ok'])) return ['error' => (string) ($x['error'] ?? 'It did not send.'), 'code' => 409];
    return ['ok' => true, 'state' => $row['state'], 'why' => $row['why'], 'to' => $to, 'cc' => array_keys($cc)];
}
/* ---- the close order (1 Dec 2026): the receipt and the welcome package from a paid proposal, before any contract ---- */
/** the payments on a proposal as the receipt lists them: amount, the day, how */
function ctPaysOf(array $D): array {
    $o = []; foreach ((array) ($D['pays'] ?? []) as $p) $o[] = ['amount' => (int) $p['amount'], 'day' => okDay((string) ($p['day'] ?? '')) ? (string) $p['day'] : date('Y-m-d', (int) $p['at']), 'how' => DL_HOW[(string) ($p['how'] ?? '')] ?? 'other'];
    return $o;
}
/** the receipt: the company, what they have (packages and add-ons), each payment (amount, day, how), a reference. Plain words, nothing legal. */
function ctReceiptWords(array $D, array $v, string $first): array {
    $nm = fn(array $l) => ($l['qty'] > 1 ? $l['qty'] . ' × ' : '') . $l['name'];
    $pk = array_map($nm, array_values(array_filter($v['lines'], fn($l) => $l['kind'] === 'pk'))); $ad = array_map($nm, array_values(array_filter($v['lines'], fn($l) => $l['kind'] !== 'pk')));
    $P = ctPaysOf($D); $sum = array_sum(array_column($P, 'amount'));
    $t = 'Hi ' . $first . ",\n\nThank you for your payment to Peak Pickleball. Here is your receipt.\n\nCompany: " . $D['company'] . "\n";
    $t .= 'Package' . (count($pk) === 1 ? '' : 's') . ': ' . ($pk ? implode(', ', $pk) : 'none') . "\n";
    if ($ad) $t .= 'Add-on' . (count($ad) === 1 ? '' : 's') . ': ' . implode(', ', $ad) . "\n";
    $t .= "\nPaid:\n"; foreach ($P as $p) $t .= '- ' . ctMoney($p['amount']) . ' on ' . ctDay($p['day']) . ', by ' . $p['how'] . "\n";
    if (count($P) > 1) $t .= 'Total paid: ' . ctMoney($sum) . "\n";
    $t .= "\nYour sponsorship: " . ctMoney((int) $v['totals']['total']) . ' over ' . (int) $v['months'] . ' months, from ' . ctDay((string) $v['start']) . ".\nReference: " . $D['did'] . '-v' . (int) $v['v'] . "\n\nThanks,";
    return ['subject' => 'Your Peak Pickleball receipt', 'text' => $t];
}
/** preview or send the receipt or the welcome package from a paid proposal ($b: did, what receipt|welcome, to (optional), preview). One tap, once. */
function ctDealPost(array $b, string $by): array {
    $did = (string) ($b['did'] ?? ''); $what = ($b['what'] ?? '') === 'welcome' ? 'welcome' : 'receipt'; $prev = !empty($b['preview']);
    $D = dlAll()[$did] ?? null; if (!$D || !empty($D['off'])) return ['error' => 'No such proposal.', 'code' => 404];
    $R = recs('sponsor')[$D['id']] ?? null; if (!$R || !empty($R['off'])) return ['error' => 'That company is off the desk.', 'code' => 404];
    if (ctCustom($D)) return ['error' => 'This proposal has an agreement of its own: no welcome email or receipt from the desk.', 'code' => 409];   /* 11 Dec 2026 (Matthew: "by pass the welcome email") */
    $cfNew = cfFlow($D) === 'new'; $cfFin = $cfNew && !empty($D['ip']['done']);   /* 13 Dec 2026: the new close: the welcome goes once the in-person step is finished, deposit or not */
    if ($cfNew && !$cfFin && $what === 'welcome') return ['error' => 'Finish the in-person step first: take deposit, go over the full contract, sign the short form (each can be skipped).', 'code' => 409];
    if (!($cfFin && $what === 'welcome') && empty($D['pay']['paid']) && array_sum(array_column((array) ($D['pays'] ?? []), 'amount')) <= 0) return ['error' => 'Take the deposit first: the welcome email and the receipt go once a payment is in.', 'code' => 409];   /* 3 Dec: a deposit is enough (was: the whole first payment) */
    $A = ctAll(); $conf = ctConf($A); $done = $D['post'][$what] ?? null;
    if ($what === 'welcome' && !(is_array($done) && ($done['state'] ?? '') === 'sent')) foreach ($A['c'] as $c) if ($c['did'] === $did && (($c['post']['welcome']['state'] ?? '') === 'sent')) $done = $c['post']['welcome'];   /* a contract's welcome went already */
    if (!$prev && is_array($done) && ($done['state'] ?? '') === 'sent') return ['ok' => true, 'dup' => true, 'state' => 'dup', 'at' => (int) $done['at']];
    /* 4 Dec 2026 (Matthew, Castle Rock: "where is the skip the welcome letter"): a welcome already sent outside the desk is marked sent, no email */
    if (!$prev && $what === 'welcome' && !empty($b['outside'])) {
        $row = ['state' => 'sent', 'outside' => 1, 'why' => '', 'ref' => '', 'to' => '', 'by' => $by, 'at' => ctNow()];
        dlLock(function () use ($did, $row) { $all = dlJ('deals.json', ['deals' => []]); if (isset($all['deals'][$did])) { $all['deals'][$did]['post']['welcome'] = $row; dlW('deals.json', $all); } });
        dlLog(['t' => 'deal-post', 'did' => $did, 'what' => 'welcome', 'by' => $by, 'state' => 'outside']);
        return ['ok' => true, 'state' => 'outside'];
    }
    $who = dlEmailOf($D); $to = strtolower(clean($b['to'] ?? '', 160)); if ($to === '') $to = $who['email'];
    $P = function_exists('people') ? people('sponsor', $R) : []; $name = $to !== '' && $to === $who['email'] ? $who['name'] : '';
    $pick = []; foreach ($P as $p) { if (empty($p['email']) || !empty($p['dnc'])) continue; $e = strtolower((string) $p['email']); if ($e === $to && $name === '') $name = (string) $p['name']; $pick[$e] = ['email' => $e, 'name' => (string) $p['name'], 'role' => (string) $p['role']]; }
    if ($who['email'] !== '' && !isset($pick[$who['email']])) $pick = [$who['email'] => ['email' => $who['email'], 'name' => $who['name'], 'role' => !empty($D['signed']) ? 'Signed' : '']] + $pick;
    if ($name === 'general inbox') $name = '';
    if ($name === '' && trim((string) ($b['name'] ?? '')) !== '') $name = clean($b['name'], 100);   /* 8 Dec: the signer named on the proposal's saved details (desk-auto.php) */
    $v = dlLast($D); if (!empty($D['signed'])) foreach ($D['versions'] as $x) if ($x['v'] === (int) $D['signed']['v']) $v = $x;
    $first = ctFirst($name);
    if ($what === 'welcome') { $W = ctWVals($D, $v, $first, (string) $D['company'], false, $conf); $m = ['subject' => trim(ctFill($conf['welcome']['subject'], $W)), 'text' => trim((string) preg_replace("/\n{3,}/", "\n\n", ctFill($conf['welcome']['body'], $W)))]; }
    else $m = ctReceiptWords($D, $v, $first);
    $mine = $by === PE_BY ? ['sig' => CT_PEAK_SIG, 'replyto' => ''] : dmMine($by);   /* 8 Dec: sent by itself after the deposit: Peak Partnerships' signature */
    $hole = preg_match('/\[[^\]\n]{3,}\]/', $m['subject'] . "\n" . $m['text'], $hm) ? $hm[0] : '';
    $ok = filter_var($to, FILTER_VALIDATE_EMAIL);
    $out = ['ok' => true, 'what' => $what, 'to' => $to, 'cc' => [], 'subject' => $m['subject'], 'text' => rtrim($m['text']) . "\n" . $mine['sig'], 'from' => dmOut(false, $by)['from'], 'auto' => $conf['auto'],
        'hole' => $hole, 'can' => $ok ? dmMayGet($R, $to) : ($to === '' ? 'pick or type their email' : 'that email does not look right'), 'done' => $done, 'people' => array_values($pick), 'deskmail' => dmConf()['on']];
    if ($prev) return $out;
    if ($hole !== '') return ['error' => 'Not sent: the ' . ($what === 'welcome' ? 'welcome email' : 'receipt') . ' still has ' . $hole . ' in it. Matthew fills that in (More, Proposals) before it goes.', 'code' => 409];
    if (!$ok) return ['error' => 'Pick or type their email.'];
    $x = dmSend('sponsor', $R, ['to' => $to, 'name' => $name, 'subject' => $m['subject'], 'text' => $m['text']], $by, ['tx' => 1, 'sig' => $mine['sig'], 'replyto' => $mine['replyto']]);
    $row = ['state' => !empty($x['ok']) ? (string) ($x['state'] ?? 'failed') : 'failed', 'why' => (string) ($x['why'] ?? $x['error'] ?? ''), 'ref' => (string) ($x['ref'] ?? ''), 'to' => $to, 'by' => $by, 'at' => ctNow()];
    if ($row['state'] === 'dup') $row['state'] = 'sent';
    dlLock(function () use ($did, $what, $row) { $all = dlJ('deals.json', ['deals' => []]); if (isset($all['deals'][$did])) { $all['deals'][$did]['post'][$what] = $row; dlW('deals.json', $all); } });
    dlLog(['t' => 'deal-post', 'did' => $did, 'what' => $what, 'by' => $by, 'state' => $row['state']]);
    if (empty($x['ok'])) return ['error' => (string) ($x['error'] ?? 'It did not send.'), 'code' => 409];
    return ['ok' => true, 'state' => $row['state'], 'why' => $row['why'], 'to' => $to];
}
/** Preview the contract (4 Dec 2026, Matthew: "There needs to be a preview the contract button on the peak app for step 3"): the agreement as the
    PDF will look, filled from the proposal and the card, with empty signature lines and PREVIEW on it. Nothing is sent or kept. */
function ctPdfPreview(string $did, string $me): void {
    $p = ctPrep(['did' => $did], $me);
    if (empty($p['ok'])) { http_response_code(isset($p['code']) ? (int) $p['code'] : 400); header_remove('Content-Type'); header('Content-Type: text/plain; charset=utf-8'); echo (string) ($p['error'] ?? 'It could not be filled in.'); exit; }
    $D = dlAll()[$did] ?? []; $f = (array) ($p['fields'] ?? []); $co = (string) (($f['legal_name'] ?? '') ?: ($D['company'] ?? '')); $cu = ctCustom($D);   /* 11 Dec 2026: an agreement of its own */
    $B = ctPdfHead($co, 'PREVIEW: not sent and not signed. Blanks are what the ' . ($cu ? strtolower((string) $cu['party']) : 'sponsor') . ' fills in on the signing page.', $cu ? mb_strtoupper((string) $cu['title']) : 'SPONSORSHIP AGREEMENT', CT_DRAFT_LINE);
    if (($p['kind'] ?? '') === 'full') {   /* 13 Dec 2026: Scott's full agreement, his sections and both signature blocks */
        foreach (cfPdfBody((string) $p['text']) as $bk) $B[] = $bk; $pn = ctPeakName(ctConf());
        foreach (cfPdfSigs(null, $f, $pn['name']) as $bk) $B[] = $bk;
        $pdf = ctPdf($B, 'PREVIEW · Peak Pickleball sponsorship agreement · ' . $co, 'sponsorship agreement · PREVIEW');
        header_remove('Content-Type'); header('Content-Type: application/pdf'); header('Content-Disposition: inline; filename="Peak-agreement-PREVIEW-' . preg_replace('/[^a-z0-9]+/i', '-', $co) . '.pdf"');
        header('Cache-Control: private, no-store'); header('X-Content-Type-Options: nosniff'); echo $pdf; exit;
    }
    foreach (ctPdfBody((string) $p['text'], $cu ? (string) $cu['title'] : '') as $bk) $B[] = $bk;
    $B[] = ['h2', 'Signatures'];
    $B[] = ['b', 'For the ' . ($cu ? (string) $cu['party'] : 'sponsor') . ': ' . $co]; $B[] = ['gap', 30]; $B[] = ['p', '______________________________']; $B[] = ['p', (($f['signer_name'] ?? '') ?: 'Name') . ', ' . (($f['signer_title'] ?? '') ?: 'title')];
    $B[] = ['small', 'Signed online: the date, time, IP address and device are added when they sign.'];
    $B[] = ['gap', 10]; $B[] = ['b', 'For Peak Pickleball']; $B[] = ['gap', 30]; $B[] = ['p', '______________________________'];
    $set = ctAll()['set'] ?? []; $B[] = ['p', $cu ? $cu['cs']['name'] . ', ' . $cu['cs']['title'] : trim((string) ($set['peakSigner'] ?? '') . ', ' . (string) ($set['peakTitle'] ?? ''), ', ')];
    $pdf = ctPdf($B, 'PREVIEW · Peak Pickleball ' . ctTitleOf($cu) . ' · ' . $co, ctTitleOf($cu) . ' · PREVIEW');
    header_remove('Content-Type'); header('Content-Type: application/pdf'); header('Content-Disposition: inline; filename="Peak-agreement-PREVIEW-' . preg_replace('/[^a-z0-9]+/i', '-', $co) . '.pdf"');
    header('Cache-Control: private, no-store'); header('X-Content-Type-Options: nosniff'); echo $pdf; exit;
}
/** the signed PDF or the logo, for a signed-in seller or admin */
function ctFileOut(string $cid, string $k): void {
    $c = ctAll()['c'][$cid] ?? null; $f = $c ? ($k === 'logo' ? (string) ($c['signed']['logo'] ?? '') : (string) ($c['pdf'] ?? '')) : '';
    if ($f === '' || !is_file(dlDir() . '/' . $f)) { http_response_code(404); header('Content-Type: text/plain'); echo 'Not found.'; exit; }
    ctStream(dlDir() . '/' . $f, $k === 'logo' ? 'logo-' . preg_replace('/[^a-z0-9]+/i', '-', (string) $c['company']) : (ctCu($c) ? 'Peak-agreement-' : 'Peak-sponsorship-') . preg_replace('/[^a-z0-9]+/i', '-', (string) $c['company']));
}
function ctStream(string $path, string $base): void {
    $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION)); $type = ['pdf' => 'application/pdf', 'png' => 'image/png', 'svg' => 'image/svg+xml'][$ext] ?? 'application/octet-stream';
    header_remove('Content-Type'); header('Content-Type: ' . $type); header('Cache-Control: private, no-store'); header('X-Content-Type-Options: nosniff'); header("Content-Security-Policy: sandbox; default-src 'none'");
    header('Content-Disposition: ' . ($ext === 'svg' ? 'attachment' : 'inline') . '; filename="' . trim($base, '-') . '.' . $ext . '"'); header('Content-Length: ' . filesize($path)); readfile($path); exit;
}

/* ---- the actions (desk.php handleIn sends ct* here; the role checks are here) ---- */
const CT_SELLER = ['ctprep', 'ctsend', 'ctvoid', 'cthold', 'ctpost', 'ctdealpost'];   /* cthold: 16 Dec 2026, whoever may void a link */
const CT_ADMIN = ['ctset', 'cttplsave', 'cttplread', 'ctadopt', 'ctretpl', 'ctviewsours'];
function ctAction(string $action, bool $isPost, array $body, string $ME, string $ROLE): array {
    if (!in_array($ROLE, ['admin', 'seller'], true) && !prMakes($ME, $ROLE)) fail('Contracts are for the sellers and admins.', 403);   /* 8 Dec: and whoever may make proposals */
    if ($action === 'ctfile') { ctFileOut((string) ($_GET['cid'] ?? ''), (string) ($_GET['k'] ?? 'pdf')); }
    if ($action === 'ctpdfprev') ctPdfPreview((string) ($_GET['did'] ?? ''), $ME);
    if (!$isPost) fail('POST required', 405);
    if (in_array($action, CT_ADMIN, true) && $ROLE !== 'admin' && !($action === 'ctretpl' && prAll($ME, $ROLE))) fail('Only an admin does that.', 403);   /* 13 Dec 2026: moving one agreement to the newest wording = the proposal leads too */
    $look = $action === 'ctprep' || (in_array($action, ['ctpost', 'ctdealpost'], true) && !empty($body['preview']));
    if ($ME === 'Claude Check' && !$look) fail('This account only looks, so nothing is saved.', 403);
    /* 8 Dec 2026 (Matthew): a proposal someone else made is read only (only its maker, Matthew and Brandon act on it) */
    if (!$look && in_array($action, CT_SELLER, true)) { $cid0 = (string) ($body['cid'] ?? ''); $did0 = (string) ($body['did'] ?? '') ?: (string) (ctAll()['c'][$cid0]['did'] ?? ''); $D0 = $did0 !== '' ? (dlAll()[$did0] ?? null) : null;
        if ($D0 && !prAll($ME, $ROLE) && !prMaker($D0, $ME)) fail('This proposal is ' . first2((string) ($D0['by'] ?? '')) . '’s: you can see it, not change it.', 403);
        if ($D0 && !prAll($ME, $ROLE) && !prMakes($ME, $ROLE)) fail(PR_VIEW_ONLY, 403); }   /* 8 Dec .3 later: view only, even one they made before */
    if (defined('DESK_VIA') && !$look) {   /* 4 Dec 2026: as Matthew, the welcome marked outside, and the welcome or a contract sent on his words for that send */
        $outside = $action === 'ctdealpost' && !empty($body['outside']);
        if (!defined('DESK_PREP') || !in_array($action, ['ctsend', 'ctdealpost', 'cttplsave', 'ctretpl', 'ctviewsours', 'ctvoid', 'cthold'], true) || (!$outside && !defined('DESK_GO'))) fail('Contracts, the welcome package and the agreement stay with the people on the desk.', 403);
    }
    $x = match ($action) {
        'ctprep' => ctPrep($body, $ME), 'ctsend' => ctSend($body, $ME), 'ctvoid' => ctVoid($body, $ME), 'cthold' => ctHold($body, $ME), 'ctretpl' => ctReTpl($body, $ME), 'ctviewsours' => ctViewsOurs($body, $ME), 'ctpost' => ctPost($body, $ME), 'ctdealpost' => ctDealPost($body, $ME),
        'ctset' => ctSetSave($body, $ME), 'cttplsave' => ctTplSave($body, $ME), 'cttplread' => ctTplRead($body), 'ctadopt' => ctAdoptAsk($ME),
        default => ['error' => 'Unknown action.', 'code' => 404] };
    if (isset($x['error'])) fail((string) $x['error'], (int) ($x['code'] ?? 400));
    unset($x['code']); return $x;
}

/* ---- the signed PDF: a small PDF writer (Letter, Helvetica, text that wraps, the signature drawn on white) ---- */
/* the agreement's text as PDF blocks (4 Dec 2026, Peak's look): the numbered headings ("1. The sponsorship") in Peak navy, the rest as it reads */
function ctPdfBody(string $text, string $custom = ''): array {
    $B = []; foreach (explode("\n", $text) as $ln) {
        if ($ln === '') { $B[] = ['gap', 7]; continue; }
        if ($custom !== '') {   /* 11 Dec 2026, an agreement of its own: its title (the PDF's heading says it), headings in capitals, "6A. Profit Share." bold; every word as written */
            $t = trim($ln); if (mb_strtoupper($t) === mb_strtoupper($custom)) continue;
            if (preg_match('/^[^a-z]{4,80}$/', $t) && preg_match('/[A-Z]{3}/', $t)) { $B[] = ['gap', 3]; $B[] = ['sec', $t]; continue; }
            if (preg_match('/^(\d{1,2}[A-Z]?\. [^.\n]{1,70}\.)\s+(.*)$/s', $t, $m)) { $B[] = ['b', $m[1]]; $B[] = ['p', $m[2]]; continue; }
            $B[] = ['p', $ln]; continue;
        }
        if ((preg_match('/^\d{1,2}\. \S/', $ln) && mb_strlen($ln) < 60) || $ln === 'Special terms for this sponsor') { $B[] = ['gap', 3]; $B[] = ['sec', $ln]; continue; }
        if (trim($ln) === 'SPONSORSHIP AGREEMENT') continue;   /* the PDF's own heading says it */
        $B[] = ['p', $ln];
    }
    return $B;
}
/* the top of every agreement PDF: Peak's logo, the cyan rule, the label and the company (4 Dec 2026, Matthew: "add peak logos and colors") */
function ctPdfHead(string $company, string $small, string $label = 'SPONSORSHIP AGREEMENT', string $date = ''): array {
    $B = []; $logo = ctPngDecode((string) base64_decode(CT_PEAK_LOGO_B64)); if ($logo) $B[] = ['logo', $logo];
    $B[] = ['rule']; $B[] = ['k', $label]; $B[] = ['h1', $company]; if ($date !== '') $B[] = ['b', $date]; if ($small !== '') $B[] = ['small', $small]; $B[] = ['gap', 6];
    return $B;
}
/** 16 Dec 2026 (Matthew: "all of our contract should have a signed date on them"; Zenith and Sky Vending asked for the date at the top for filing):
    the date line under the company name on every agreement. Signed: "Date signed: <the sponsor's day>" (Colorado time), and "Countersigned: <day>"
    when Peak signed on another day. Not signed yet: "Date sent: <day>". Rendering only: the signed record is read, never changed. */
function ctDateLine(array $c): string {
    $d = fn($t) => date('F j, Y', (int) $t);
    if (!empty($c['signed']['at'])) { $o = 'Date signed: ' . $d($c['signed']['at']);
        if (!empty($c['counter']['at']) && $d($c['counter']['at']) !== $d($c['signed']['at'])) $o .= ' · Countersigned: ' . $d($c['counter']['at']);
        return $o; }
    return !empty($c['at']) ? 'Date sent: ' . $d($c['at']) : 'Draft, not signed';
}
const CT_DRAFT_LINE = 'Draft, not signed';
function ctPdfFor(array $c, array $D): string {
    $s = $c['signed']; $cu = ctCu($c);   /* 11 Dec 2026: an agreement of its own: its title, its words, "For the Vendor" */
    $B = ctPdfHead((string) ($s['fields']['legal_name'] ?: $c['company']), 'Reference ' . $c['cid'] . ' · proposal ' . $c['did'] . ' version ' . $c['v'] . ' · ' . ($cu ? $cu['title'] . ' (text ' . $cu['th'] . ')' : 'agreement version ' . $c['tv']), $cu ? mb_strtoupper((string) $cu['title']) : 'SPONSORSHIP AGREEMENT', ctDateLine($c));
    if (($c['kind'] ?? '') === 'full') {   /* 13 Dec 2026: Scott's full agreement: his sections, then his two signature blocks */
        foreach (cfPdfBody((string) $s['text']) as $bk) $B[] = $bk; foreach (cfPdfSigs($c, (array) $s['fields'], '') as $bk) $B[] = $bk;
        return ctPdf($B, 'Peak Pickleball sponsorship agreement · ' . ($s['fields']['legal_name'] ?: $c['company']), 'Reference ' . $c['cid']);
    }
    foreach (ctPdfBody((string) $s['text'], $cu ? (string) $cu['title'] : '') as $bk) $B[] = $bk;
    $B[] = ['h2', 'Signatures'];
    $B[] = ['b', 'For the ' . ($cu ? (string) $cu['party'] : 'sponsor') . ': ' . $s['fields']['legal_name']];
    $img = ctPngDecode((string) @file_get_contents(dlDir() . '/' . $s['sig'])); if ($img) $B[] = ['img', $img];
    $B[] = ['p', $s['typed'] . ', ' . $s['fields']['signer_title'] . ' · ' . $c['to']];
    $B[] = ['small', 'Signed online ' . date('F j, Y \a\t g:i a', (int) $s['at']) . ' (Colorado time) from IP address ' . $s['ip'] . ', ' . $s['device'] . '.'];
    if (ctSigHow($s) !== '') $B[] = ['small', ctSigHow($s)];
    if (!empty($c['counter'])) {
        $k = $c['counter']; $B[] = ['gap', 8]; $B[] = ['b', 'For Peak Pickleball'];
        $im2 = ctPngDecode((string) @file_get_contents(dlDir() . '/' . $k['sig'])); if ($im2) $B[] = ['img', $im2];
        if (!empty($k['auto'])) { $ad = $k['adopt'];
            $B[] = ['p', $k['name'] . ', ' . $k['title'] . ' — signature adopted ' . date('j F Y', (int) $ad['at']) . ' and applied automatically on ' . date('j F Y', (int) $k['at']) . '.'];
            $B[] = ['small', 'Adoption record ' . $ad['id'] . ': adopted ' . date('F j, Y \a\t g:i a', (int) $ad['at']) . ' (Colorado time) through a one-time link sent to ' . $ad['email'] . ($ad['by'] !== '' ? ' at ' . $ad['by'] . '’s request' : '') . ', from IP address ' . $ad['ip'] . ', ' . $ad['device'] . '. Authorized: “' . $ad['words'] . '”'];
            $B[] = ['small', 'Applied automatically when the sponsor signed, ' . date('F j, Y \a\t g:i a', (int) $k['at']) . ' (Colorado time).'];
            if (ctSigHow($ad) !== '') $B[] = ['small', ctSigHow($ad)]; }
        else { $B[] = ['p', $k['name'] . ', ' . $k['title']]; $B[] = ['small', 'Countersigned ' . date('F j, Y \a\t g:i a', (int) $k['at']) . ' (Colorado time) from IP address ' . $k['ip'] . ', ' . $k['device'] . '.']; if (ctSigHow($k) !== '') $B[] = ['small', ctSigHow($k)]; }
    } else { $B[] = ['gap', 8]; $B[] = ['small', 'Sent for Peak Pickleball by ' . $c['by'] . ' on ' . date('F j, Y', (int) $c['at']) . '.']; }
    if (!empty($s['terms']['url'])) { $B[] = ['gap', 6]; $B[] = ['b', 'Sponsorship Terms']; $B[] = ['p', 'The Peak Pickleball Sponsorship Terms dated ' . $s['terms']['date'] . ' are part of this agreement: ' . $s['terms']['url']];
        if (!empty($s['terms']['long'])) $B[] = ['small', 'The same version, by its full address: ' . $s['terms']['long']];
        $B[] = ['small', 'The signer ticked “I have read and agree to the Sponsorship Terms dated ' . $s['terms']['date'] . '” before signing.']; }
    if (!empty($s['logo'])) $B[] = ['small', 'A logo for signage came with the signature (' . ($s['logoName'] ?: strtoupper(pathinfo($s['logo'], PATHINFO_EXTENSION)) . ' file') . ').'];
    return ctPdf($B, 'Peak Pickleball ' . ctTitleOf($cu) . ' · ' . ($s['fields']['legal_name'] ?: $c['company']), 'Reference ' . $c['cid']);
}
const CT_W_REG = [32 => 278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const CT_W_BOLD = [32 => 278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];
function ctW1252(string $s): string { $s = strtr($s, ["\t" => '    ', '→' => '->', '≥' => '>=', '≤' => '<=', '✓' => 'v']); $x = @mb_convert_encoding($s, 'CP1252', 'UTF-8'); return is_string($x) ? $x : (string) preg_replace('/[^\x20-\x7E]/', '?', $s); }
function ctTw(string $s, bool $bold, float $size): float {
    $T = $bold ? CT_W_BOLD : CT_W_REG; $w = 0;
    for ($i = 0, $n = strlen($s); $i < $n; $i++) { $o = ord($s[$i]); $w += $T[$o] ?? ([0x96 => 556, 0x97 => 1000, 0x91 => 222, 0x92 => 222, 0x93 => 333, 0x94 => 333, 0x95 => 350, 0xA0 => 278, 0xB7 => 278][$o] ?? 556); }
    return $w * $size / 1000;
}
/** words to lines that fit $max points (a word longer than a line is broken) */
function ctWrap(string $s, bool $bold, float $size, float $max): array {
    $lead = strlen($s) - strlen(ltrim($s, ' ')); $ind = str_repeat(' ', min($lead, 12)); $words = preg_split('/ +/', ltrim($s, ' ')) ?: ['']; $L = []; $cur = $ind;
    foreach ($words as $w) {
        $try = $cur === $ind ? $ind . $w : $cur . ' ' . $w;
        if (ctTw($try, $bold, $size) <= $max) { $cur = $try; continue; }
        if ($cur !== $ind) { $L[] = $cur; $cur = $ind; }
        while (ctTw($ind . $w, $bold, $size) > $max && strlen($w) > 1) { $k = strlen($w) - 1; while ($k > 1 && ctTw($ind . substr($w, 0, $k), $bold, $size) > $max) $k--; $L[] = $ind . substr($w, 0, $k); $w = substr($w, $k); }
        $cur = $ind . $w;
    }
    $L[] = $cur; return $L;
}
function ctPdfStr(string $s): string { return '(' . strtr($s, ['\\' => '\\\\', '(' => '\\(', ')' => '\\)', "\r" => '', "\n" => '']) . ')'; }
/** the blocks to a PDF: k (a small green label), h1, h2, b (bold line), p, small, gap, img (ctPngDecode's answer) */
function ctPdf(array $blocks, string $title, string $foot): string {
    $W = 612.0; $H = 792.0; $M = 54.0; $max = $W - 2 * $M; $pages = []; $ops = ''; $y = $H - $M; $imgs = []; $pimg = [];
    $newPage = function () use (&$pages, &$ops, &$y, &$pimg, $H, $M) { if ($ops !== '') $pages[] = [$ops, $pimg]; $ops = ''; $pimg = []; $y = $H - $M - 14; };
    $text = function (string $s, bool $bold, float $size, array $rgb = [0, 0, 0]) use (&$ops, &$y, $M, $max, $newPage, $H) {
        foreach (ctWrap(ctW1252($s), $bold, $size, $max) as $ln) {
            if ($y - $size * 1.35 < $M + 20) $newPage();
            $y -= $size * 1.35; $ops .= sprintf("BT /%s %.1F Tf %.3F %.3F %.3F rg %.2F %.2F Td %s Tj ET\n", $bold ? 'F2' : 'F1', $size, $rgb[0], $rgb[1], $rgb[2], $M, $y, ctPdfStr($ln));
        }
    };
    $newPage(); $y = $H - $M;
    foreach ($blocks as $bk) {
        [$k, $v] = [$bk[0], $bk[1] ?? ''];
        if ($k === 'gap') { $y -= (float) $v; continue; }
        if ($k === 'page') { $newPage(); continue; }   /* 17 Dec 2026: a new page (the signing record of Matthew's own agreement, desk-agreement.php) */
        /* Peak's colours (4 Dec 2026, Cammie's brand kit): Navy #1F3D67 for headings, Peak Cyan #23C5E2 for rules */
        if ($k === 'k') { $text((string) $v, true, 9, [0.137, 0.62, 0.72]); continue; }
        if ($k === 'h1') { $y -= 4; $text((string) $v, true, 20, [0.122, 0.239, 0.404]); $y -= 4; continue; }
        if ($k === 'h2') { $y -= 12; if ($y < $M + 90) $newPage(); $text((string) $v, true, 13, [0.122, 0.239, 0.404]); $ops .= sprintf("0.137 0.773 0.886 RG 1.6 w %.2F %.2F m %.2F %.2F l S\n", $M, $y - 4, $W - $M, $y - 4); $y -= 10; continue; }
        if ($k === 'sec') { if ($y < $M + 60) $newPage(); $text((string) $v, true, 11, [0.122, 0.239, 0.404]); $y -= 1; continue; }
        if ($k === 'rule') { $y -= 8; $ops .= sprintf("0.137 0.773 0.886 rg %.2F %.2F %.2F 3 re f\n", $M, $y, $W - 2 * $M); $y -= 10; continue; }
        if ($k === 'logo' && is_array($v)) { $ih = 22.0; $iw = $ih * $v['w'] / $v['h']; $n = count($imgs); $imgs[] = $v; $pimg[] = $n; $y -= $ih; $ops .= sprintf("q %.2F 0 0 %.2F %.2F %.2F cm /Im%d Do Q\n", $iw, $ih, $M, $y, $n); continue; }
        if ($k === 'b') { $text((string) $v, true, 11, [0.122, 0.239, 0.404]); continue; }
        if ($k === 'small') { $text((string) $v, false, 8.5, [0.33, 0.33, 0.33]); continue; }
        if ($k === 'p') { $text((string) $v, false, 10.5); continue; }
        if ($k === 'kv') {   /* 13 Dec 2026: a bold lead and its words on the same lines ("2.1 Financial Commitment and Payment. Sponsor agrees ...") */
            $runs = []; foreach (preg_split('/ +/', trim(ctW1252((string) $v))) as $w) if ($w !== '') $runs[] = [$w, true];
            foreach (preg_split('/ +/', trim(ctW1252((string) ($bk[2] ?? '')))) as $w) if ($w !== '') $runs[] = [$w, false];
            $sz = 10.5; $line = []; $wid = 0.0; $flush = function () use (&$line, &$wid, &$ops, &$y, $sz, $M, $newPage) {
                if (!$line) return; if ($y - $sz * 1.35 < $M + 20) $newPage(); $y -= $sz * 1.35;
                $o = sprintf('BT 0 0 0 rg %.2F %.2F Td ', $M, $y); $cur = null; $seg = '';
                foreach ($line as $i => [$w, $bd]) { if ($bd !== $cur) { if ($seg !== '') $o .= ctPdfStr($seg) . ' Tj '; $o .= sprintf('/%s %.1F Tf ', $bd ? 'F2' : 'F1', $sz); $cur = $bd; $seg = ''; } $seg .= ($i ? ' ' : '') . $w; }
                $ops .= $o . ctPdfStr($seg) . " Tj ET\n"; $line = []; $wid = 0.0; };
            foreach ($runs as [$w, $bd]) { $ww = ctTw(($line ? ' ' : '') . $w, $bd, $sz); if ($line && $wid + $ww > $max) { $flush(); $ww = ctTw($w, $bd, $sz); } $line[] = [$w, $bd]; $wid += $ww; }
            $flush(); continue;
        }
        if ($k === 'img' && is_array($v)) {
            $iw = min(240.0, (float) $v['w']); $ih = $iw * $v['h'] / $v['w']; if ($ih > 90) { $ih = 90.0; $iw = $ih * $v['w'] / $v['h']; }
            if ($y - $ih - 8 < $M + 20) $newPage();
            $n = count($imgs); $imgs[] = $v; $pimg[] = $n; $y -= $ih + 6;
            $ops .= sprintf("0.8 0.8 0.8 RG 0.6 w %.2F %.2F %.2F %.2F re S q %.2F 0 0 %.2F %.2F %.2F cm /Im%d Do Q\n", $M - 2, $y - 2, $iw + 4, $ih + 4, $iw, $ih, $M, $y, $n);
        }
    }
    $pages[] = [$ops, $pimg]; $N = count($pages);
    /* objects: 1 catalog, 2 pages, 3 Helvetica, 4 Helvetica-Bold, 5 info, then the images, then each page and its content */
    $obj = []; $obj[3] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>'; $obj[4] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
    $obj[5] = '<< /Title ' . ctPdfStr(ctW1252($title)) . ' /Producer (Peak desk) /CreationDate (D:' . date('YmdHis') . ') >>';
    $next = 6; $imgId = [];
    foreach ($imgs as $i => $im) { $z = (string) gzcompress($im['data'], 6); $imgId[$i] = $next; $obj[$next++] = "<< /Type /XObject /Subtype /Image /Width {$im['w']} /Height {$im['h']} /ColorSpace /{$im['cs']} /BitsPerComponent 8 /Filter /FlateDecode /Length " . strlen($z) . " >>\nstream\n" . $z . "\nendstream"; }
    $kids = [];
    foreach ($pages as $pi => [$o, $pim]) {
        $o = "0.137 0.773 0.886 rg 0 786 612 6 re f\n" . $o . sprintf("0.137 0.773 0.886 RG 0.8 w %.2F 44 m %.2F 44 l S\n", $M, $W - $M);   /* Peak Cyan bar on top, a thin rule over the footer */
        $o .= sprintf("BT /F1 8 Tf 0.45 0.45 0.45 rg %.2F %.2F Td %s Tj ET\n", $M, 30.0, ctPdfStr(ctW1252('Peak Pickleball · ' . $foot . ' · Page ' . ($pi + 1) . ' of ' . $N)));
        $z = (string) gzcompress($o, 6); $cid = $next++; $obj[$cid] = '<< /Length ' . strlen($z) . " /Filter /FlateDecode >>\nstream\n" . $z . "\nendstream";
        $xo = ''; foreach (array_unique($pim) as $ii) $xo .= '/Im' . $ii . ' ' . $imgId[$ii] . ' 0 R ';
        $pid = $next++; $kids[] = $pid . ' 0 R';
        $obj[$pid] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 3 0 R /F2 4 0 R >>" . ($xo !== '' ? ' /XObject << ' . $xo . '>>' : '') . " >> /Contents $cid 0 R >>";
    }
    $obj[1] = '<< /Type /Catalog /Pages 2 0 R >>'; $obj[2] = '<< /Type /Pages /Kids [' . implode(' ', $kids) . '] /Count ' . $N . ' >>';
    ksort($obj); $out = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n"; $off = [];
    foreach ($obj as $i => $body) { $off[$i] = strlen($out); $out .= $i . " 0 obj\n" . $body . "\nendobj\n"; }
    $x = strlen($out); $n = max(array_keys($obj)) + 1; $out .= "xref\n0 $n\n0000000000 65535 f \n";
    for ($i = 1; $i < $n; $i++) $out .= isset($off[$i]) ? sprintf("%010d 00000 n \n", $off[$i]) : "0000000000 65535 f \n";
    return $out . "trailer\n<< /Size $n /Root 1 0 R /Info 5 0 R >>\nstartxref\n$x\n%%EOF\n";
}
/** a PNG (8-bit, not interlaced: what a canvas gives) to raw pixels on white: ['w', 'h', 'cs' => DeviceGray|DeviceRGB, 'data'], or null */
function ctPngDecode(string $png): ?array {
    if (substr($png, 0, 8) !== "\x89PNG\r\n\x1a\n") return null;
    $p = 8; $n = strlen($png); $idat = ''; $w = $h = $bd = $ct = $il = 0;
    while ($p + 8 <= $n) {
        $len = unpack('N', substr($png, $p, 4))[1]; $type = substr($png, $p + 4, 4); $data = substr($png, $p + 8, $len); $p += 12 + $len;
        if ($type === 'IHDR') { $w = unpack('N', substr($data, 0, 4))[1]; $h = unpack('N', substr($data, 4, 4))[1]; $bd = ord($data[8]); $ct = ord($data[9]); $il = ord($data[12]); }
        elseif ($type === 'IDAT') $idat .= $data; elseif ($type === 'IEND') break;
    }
    if ($bd !== 8 || $il !== 0 || !in_array($ct, [0, 2, 4, 6], true) || $w < 1 || $h < 1 || $w * $h > 4000000) return null;
    $raw = @gzuncompress($idat); if ($raw === false) return null;
    $bpp = [0 => 1, 2 => 3, 4 => 2, 6 => 4][$ct]; $st = $w * $bpp; if (strlen($raw) < $h * ($st + 1)) return null;
    $prev = array_fill(0, $st, 0); $out = '';
    for ($y = 0; $y < $h; $y++) {
        $f = ord($raw[$y * ($st + 1)]); $cur = array_values(unpack('C*', substr($raw, $y * ($st + 1) + 1, $st)));
        if ($f === 1) { for ($i = $bpp; $i < $st; $i++) $cur[$i] = ($cur[$i] + $cur[$i - $bpp]) & 255; }
        elseif ($f === 2) { for ($i = 0; $i < $st; $i++) $cur[$i] = ($cur[$i] + $prev[$i]) & 255; }
        elseif ($f === 3) { for ($i = 0; $i < $st; $i++) $cur[$i] = ($cur[$i] + (($i >= $bpp ? $cur[$i - $bpp] : 0) + $prev[$i] >> 1)) & 255; }
        elseif ($f === 4) { for ($i = 0; $i < $st; $i++) { $a = $i >= $bpp ? $cur[$i - $bpp] : 0; $b = $prev[$i]; $c = $i >= $bpp ? $prev[$i - $bpp] : 0; $pp = $a + $b - $c; $pa = abs($pp - $a); $pb = abs($pp - $b); $pc = abs($pp - $c); $cur[$i] = ($cur[$i] + ($pa <= $pb && $pa <= $pc ? $a : ($pb <= $pc ? $b : $c))) & 255; } }
        elseif ($f !== 0) return null;
        $prev = $cur;
        if ($ct === 0 || $ct === 2) { $out .= pack('C*', ...$cur); continue; }
        $row = []; $chan = $ct === 4 ? 1 : 3;
        for ($i = 0; $i < $st; $i += $bpp) { $al = $cur[$i + $chan]; for ($k = 0; $k < $chan; $k++) $row[] = intdiv($cur[$i + $k] * $al + 255 * (255 - $al), 255); }
        $out .= pack('C*', ...$row);
    }
    return ['w' => $w, 'h' => $h, 'cs' => in_array($ct, [0, 4], true) ? 'DeviceGray' : 'DeviceRGB', 'data' => $out];
}
