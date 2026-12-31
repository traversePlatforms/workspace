#!/usr/bin/env node
/* Documents: every PDF and document made for each company, for Matthew to review (9 Dec 2026, Matthew: "with my homepage for each company we
   should just have another section that is PDF/Documents. Where I can review all the pdfs and documents we've made for each company.
   Organized appropriately and what note." Then: "yes add the personal page").

   This builds the index for Peak, Traverse, Sixfold, Surge and Personal from the git-tracked files in /home/yard/main, and uploads it with
   the files to the private folder beside public_html (docs-private/), where the gate (assistant/docs/gate/index.php, at /docs-6c1f4e/)
   serves them only to Matthew's signed-in session. See assistant/docs/README.md.

     node assistant/docs/docs-index.mjs            build and upload what changed (the nightly run does this)
     node assistant/docs/docs-index.mjs --dry      build only; prints counts per company and folder, uploads nothing
     node assistant/docs/docs-index.mjs --list     as --dry, and prints every item (company, folder, status, date, path)
     node assistant/docs/docs-index.mjs --skipped  as --dry, and prints what was left out and why (paths only, never contents)
     node assistant/docs/docs-index.mjs --gate     also uploads the gate (index.php, .htaccess) and writes config.php on the server from the
                                                   sign-in code in ~/.ssh/docs-code.txt (only its hash goes; the code is never printed)

   What goes in: PDFs, Word files, HTML pages that are printable documents (they carry a print rule, or a PDF of the same name sits beside
   them) and Markdown documents, in each company's folders. What never goes in: Surge's restricted notes (surge/brand/notes/, never opened),
   personal/pay/, finance, anything under a codes, keys or secrets path, .env files, people-search and private lists (traverse commercial/out/,
   the door-territory owner lists), data exports (data/ folders), code, tests, READMEs, app and website builds, screenshots, and any file whose
   text holds something that looks like a code, password, token or key (checked against the patterns below and against every value in the
   ~/.ssh codes and key files, read here and never printed). */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync, readdirSync, rmSync, mkdtempSync, copyFileSync } from 'node:fs';
import { join, dirname, basename, extname, posix } from 'node:path';
import { homedir, tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO = join(HERE, '..', '..');
const ARGS = new Set(process.argv.slice(2));
const DRY = ARGS.has('--dry') || ARGS.has('--list') || ARGS.has('--skipped') || ARGS.has('--out');
const GATE_DIR = 'docs-6c1f4e';   /* public_html/docs-6c1f4e/ (the gate); the files sit in docs-private/ beside public_html */
const SG = process.env.JARVIS_SG || `bash ${homedir()}/jarvis/bin/sg.sh trav`;
const SITE = '$HOME/www/traverseplatforms.com';

/* ---- the companies ---- */
const COMPANIES = [
  /* 12 Dec 2026: the apps' How to use guides that live outside a company's folder (Peak's Emails; the chat, Documents and home guides are Traverse's;
     the Sixfold 365 guides sit in traverse/app/howto/ but are Sixfold's) */
  { k: 'peak', name: 'Peak Pickleball', roots: ['matthew/clients/peak-pickleball/', 'matthew/peak-pickleball-sponsorship/', 'surge/clients/peak-pickleball/', 'assistant/outbox/howto/'] },
  { k: 'traverse', name: 'Traverse', roots: ['traverse/', 'matthew/hiring-system/', 'shared/jv-chat/howto/', 'assistant/docs/howto/', 'assistant/home/howto/'], not: ['traverse/app/howto/sixfold-', 'traverse/clients/active-nutrition/'] },
  /* 31 Dec 2026 (Matthew: "Active nutrition in terms of consultation will run under traverse. Make a new consultation bubble in traverse home page, then make a active nutrition bubble. In there include the documents we have + their socials"): a Traverse consulting client gets its own section, opened from Consulting on the Traverse home */
  { k: 'activenutrition', name: 'Active Nutrition', roots: ['traverse/clients/active-nutrition/'] },
  { k: 'sixfold', name: 'Sixfold', roots: ['sixfold/', 'traverse/app/howto/sixfold-'] },
  { k: 'surge', name: 'Surge', roots: ['surge/'], not: ['surge/clients/peak-pickleball/'] },
  { k: 'personal', name: 'Personal', roots: ['personal/'] }
];

/* ---- never, whatever the file: checked on the path before a file is opened ---- */
const NEVER = [
  [/^surge\/brand\/notes\//, 'Surge restricted notes (RESTRICTED.md and Tier 1): never opened'],
  [/^personal\/pay\//, 'pay note'],
  [/(^|\/)finance(\/|$)|(^|[-_/])finances?[-_.]|expenses|square-audit|payroll|\bpay-review/i, 'finance'],
  [/(^|\/)(codes?|keys?|secrets?|credentials?|\.ssh)(\/|$)|codes?\.txt$|(^|\/)\.env/i, 'codes, keys or secrets path'],
  [/commercial\/out\//, 'private list (commercial/out)'],
  [/people-?search|skip-?trace/i, 'people-search'],
  [/^traverse\/data-pipeline\//, 'door-territory owner lists and data'],
  [/(^|\/)Desktop\/SURGE(\/|$)|desktop-surge/i, 'the Desktop SURGE folder'],
  /* 9 Dec 2026, Matthew: "add the door territory sheets too" (the sixfold door-territory sheets are listed; data-pipeline stays out) */
  [/(^|\/)(data|desk-data-local|data-local|exports?)(\/|$)/, 'data export (data/ folder)']
];
/* ---- not documents: code, tests, builds, sites, apps ---- */
const NOT_DOCS = [
  [/(^|\/)\.[^/]+\//, 'hidden build folder'],
  [/(^|\/)(node_modules|dist|tests?|server|src|site-src|public|build|\.build|wp-restore|tools|app|apps|api|vendor|fonts|img|images)(\/|$)/, 'code, test or build folder'],
  [/(^|\/)(site|site-sixfold365|aeration365-site|website-mock|holding-page|retired-site|summit-[0-9a-f]+|marketing-site\/site|marketing-site\/preview|terms-site)(\/|$)/, 'website or app pages'],
  [/(^|\/)(README|CLAUDE|TASKS|CHANGELOG|AGENTS|LICENSE|NOTICE|_TEMPLATE|TEMPLATE)(\.[a-z]+)?$/i, 'README or template'],
  [/(^|\/)_part-/, 'a piece of another PDF (_part-, never sent on its own)'],
  [/\.(artifact)\.html$/, 'artifact copy of a page (the page itself is listed)'],
  [/(^|\/)(index)\.html$/, 'site or app page'],
  [/\.(pre-|before-)|\.bak|-bak\./i, 'backup copy of another file'],
  [/(^|[-_/])prompt\.md$|jarvis-learned/i, 'J.A.R.V.I.S. instructions (not a document)']
];
/* an app's How to use guide (<app>/howto/x.pdf) is a document even inside an app folder; its pictures and scripts are not */
const HOWTO = /(^|\/)howto\/[^/]+\.(pdf|md|html)$/;
const EXT_OK = new Set(['.pdf', '.docx', '.html', '.md']);

/* ---- folders, first match wins (lowercased path) ---- */
/* a folder name that decides it, before the file's own name */
const DIR_FIRST = [
  ['Training', /(^|\/)(training[^/]*|training-source|lessons)\//],
  ['Research & lists', /(^|\/)(research[^/]*)\//],
  ['Reports & reviews', /(^|\/)(social-audit[^/]*|audit-[^/]*|ad-comparison[^/]*|website-compare[^/]*|reviews?)\//],
  ['Letters & emails', /(^|\/)(mail|emails?)\//]
];
/* posts, captions and social drafts, by the file's own name */
const SOCIAL = /linkedin|facebook|instagram|tiktok|youtube|nextdoor|indeed|(^|[-_/])blog|carousel|caption|(^|[-_/])reel|(^|[-_/])posts?([-_.]|$)|(^|[-_/])post-\d|newsletter/;
const FOLDERS = [
  ['Superseded', /(^|\/)_?superseded(\/|$)|superseded|(^|\/)_archive[^/]*\/|(^|\/)_?retired[^/]*\/|(^|\/)old\//],
  ['Agreements & contracts', /agreement|contract|(^|[-_/])terms|waiver|consent|(^|[-_/])nda([-_.]|$)|docusign|signing|(^|[-_/])legal|privacy|terms-of-(use|service)|redline|counsel|addendum|cancellation-policy/],
  ['Proposals & quotes', /proposal|quote|pricing|price-?list|rate-?card|rates?[-_.]|offer|sponsor-sheet|sponsorship-sheet|tiers|add-?ons|packages?|invoice|estimate/],
  ['Training', /training|lesson|(^|[-_/])scripts?[-_./]|playbook|onboard|role-?play|objection|practice/],
  ['How-to guides', /how-?to|guide|walkthrough|walk-?through|manual|instructions|checklist|walk-sheet|setup|set-up|steps|process|sop[-_.]|field-/],
  ['Questions & asks', /question|(^|[-_/])asks?[-_.]|open-items|to-confirm|needs-from|follow-?ups?|waiting-on|decisions?[-_.]/],
  ['Plans', /plan([-_.s]|$)|strategy|brief([-_.]|$)|roadmap|game-plan|proposal-outline|launch|budget|go-to-market|gtm/],
  ['Reports & reviews', /report|review|summary|recap|stats|(^|[-_/])eod|audit|analysis|findings|results|briefing|compare|comparison|-vs-|one-pager|411|code-review|qa-|health-check/],
  ['Research & lists', /research|competitor|leads|prospect|(^|[-_/])lists?([-_.]|$)|market(?!ing)|survey|finders?|directory|fact-check/],
  ['Marketing & social', /social|(^|[-_/])ads?([-_./]|$)|flyer|infographic|newsletter|carousel|content|campaign|recruit|job-ad|hook|caption|video|reel|door-hanger|mailer|postcard|banner|poster|print|marketing|pamphlet|yard-sign|card-|referral|one-?sheet|script-kit|visual-set/],
  ['Brand', /brand(?!on)|logo|tagline|palette|identity|guidelines|wordmark|vehicle|magnet|shirt|uniform|ridge|badge|name-options|voice/],
  ['Website copy', /website|(^|[-_/])site([-_./]|$)|homepage|landing|(^|[-_/])seo([-_.]|$)|page-copy|bios/],
  ['Letters & emails', /email|letter|welcome|outreach|message|reply|note-to|memo/],
  ['Meetings & notes', /meeting|agenda|(^|[-_/.])notes([-_.]|$)|status|scorecard|sit-down/],
  ['Operations', /operations|(^|[-_/])ops(\/|$)|crew|schedule|territory|gear|closeout|job-|cost|equipment/]
];
const FOLDER_ORDER = ['Agreements & contracts', 'Proposals & quotes', 'Plans', 'Training', 'How-to guides', 'Questions & asks', 'Reports & reviews',
  'Research & lists', 'Marketing & social', 'Brand', 'Website copy', 'Letters & emails', 'Meetings & notes', 'Operations', 'Other documents', 'Superseded'];

/* ---- secrets: patterns in a file's text (the file is then left out; its path is listed, never the match) ---- */
const SECRET_PATTERNS = [
  /\bsk-(live|test|proj|ant)?[-_]?[A-Za-z0-9]{20,}/, /\bAKIA[0-9A-Z]{16}\b/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/, /\bxox[abpr]-[A-Za-z0-9-]{10,}/,
  /\bgh[pousr]_[A-Za-z0-9]{30,}/, /\beyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/, /\b(rk|pk|sk|whsec)_(live|test)_[A-Za-z0-9]{12,}/,
  /\bAIza[0-9A-Za-z_-]{30,}/, /\bEAA[A-Za-z0-9]{40,}/,
  /\b(api[ _-]?key|secret|password|passwd|pass ?code|access[ _-]?token|auth[ _-]?token|bearer|client[ _-]?secret|sign-?in code|login code|app password)\b["'\s]*[:=]\s*["'`]?(?=[A-Za-z0-9_\-./+]*\d)[A-Za-z0-9_\-./+]{8,}/i
];
function sshValues() {   /* every value in the ~/.ssh codes and key files, to make sure no document carries one; never printed */
  const d = join(homedir(), '.ssh'), out = new Set();
  let names = []; try { names = readdirSync(d); } catch { return out; }
  for (const n of names) {
    if (!/\.(txt|json)$/i.test(n) || /known_hosts|authorized_keys/.test(n)) continue;
    let s = ''; try { const p = join(d, n); if (!statSync(p).isFile() || statSync(p).size > 2e6) continue; s = readFileSync(p, 'utf8'); } catch { continue; }
    for (const t of s.match(/[A-Za-z0-9_\-+/=.]{8,}/g) || []) {
      if (t.includes('/') || /^[a-z.-]+$/.test(t)) continue;       /* paths, web addresses and plain lowercase words are not codes */
      if ((t.match(/\d/g) || []).length < 2 && t.length < 20) continue;   /* nor short names like us-west-2 */
      if (/^https?|^[a-z]+\.(com|us|net|org)$|\.(com|txt|json|php|html)$/i.test(t)) continue;
      if (/^\d{4}-\d{2}-\d{2}/.test(t) || /^[\d.]+$/.test(t)) continue;   /* dates and plain numbers (phone numbers live in documents) */
      out.add(t);
    }
  }
  return out;
}

/* ---- helpers ---- */
const git = (args, opts = {}) => execFileSync('git', ['-C', REPO, ...args], { encoding: 'utf8', maxBuffer: 1 << 28, ...opts });
const md5 = (b) => createHash('md5').update(b).digest('hex');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clip = (s, n = 170) => { s = String(s || '').replace(/\s+/g, ' ').trim(); if (s.length <= n) return s; const c = s.slice(0, n); const i = c.lastIndexOf(' '); return (i > n * 0.6 ? c.slice(0, i) : c).replace(/[,;:.\s-]+$/, '') + '…'; };
const stripMd = (s) => String(s).replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/[*_`~#>]+/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const htmlText = (s) => String(s).replace(/<(script|style|svg|template)[\s\S]*?<\/\1>/gi, ' ').replace(/<!--[\s\S]*?-->/g, ' ').replace(/<br\s*\/?>/gi, '\n').replace(/<\/(p|div|h\d|li|tr|section|header)>/gi, '\n').replace(/<[^>]+>/g, ' ')
  .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&rsquo;|&lsquo;/g, '’').replace(/&mdash;/g, '—').replace(/&ndash;/g, '–').replace(/&middot;/g, '·').replace(/&[a-z]+;/g, ' ');
function pdfText(abs, pages = 2) { try { return execFileSync('pdftotext', ['-l', String(pages), '-layout', abs, '-'], { encoding: 'utf8', maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } }
function pdfTextAll(abs) { try { return execFileSync('pdftotext', [abs, '-'], { encoding: 'utf8', maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } }
function pdfMeta(abs) { try { const o = execFileSync('pdfinfo', [abs], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); const m = {}; for (const l of o.split('\n')) { const i = l.indexOf(':'); if (i > 0) m[l.slice(0, i).trim()] = l.slice(i + 1).trim(); } return m; } catch { return {}; } }
function docxText(abs) { try { const x = execFileSync('unzip', ['-p', abs, 'word/document.xml'], { encoding: 'utf8', maxBuffer: 1 << 27, stdio: ['ignore', 'pipe', 'ignore'] }); return x.replace(/<\/w:p>/g, '\n').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'"); } catch { return ''; } }
function prettyName(stem) {
  let s = stem.replace(/\.(src|notes)$/i, '').replace(/\d{4}-\d{2}-\d{2}/g, '').replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/\b(DRAFT|PREVIEW|FILLABLE|SUPERSEDED)\b/gi, (m) => '(' + m.charAt(0).toUpperCase() + m.slice(1).toLowerCase() + ')');
  return s ? s.charAt(0).toUpperCase() + s.slice(1) : stem;
}
const BAD_TITLE = /^(untitled|document|microsoft word|print|page|index|pdf|preview|draft|output|slides?|\s*)$|\.(html?|md|docx?)$|^about:blank|^data:|^file:|localhost/i;

/* ---- 1. the files ---- */
function listFiles() { return git(['ls-files', '-z']).split('\0').filter(Boolean); }
function companyOf(p) { for (const c of COMPANIES) if (c.roots.some((r) => p.startsWith(r)) && !(c.not || []).some((r) => p.startsWith(r))) return c; return null; }

/* git: each file's first and last commit day, and the first commit's subject (one pass over the log) */
function gitDates(roots) {
  const out = {};
  const log = git(['log', '--format=%x01%as%x02%s', '--name-only', '--no-renames', '--', ...roots]);
  for (const block of log.split('\x01').slice(1)) {
    const nl = block.indexOf('\n'); const head = block.slice(0, nl); const [day, subj] = head.split('\x02');
    for (const f of block.slice(nl + 1).split('\n')) { if (!f) continue; const o = out[f] || (out[f] = { first: day, last: day, subj }); o.first = day; o.subj = subj; if (!o.last) o.last = day; }
  }
  return out;   /* log is newest first: last = first seen, first = last seen */
}

/* a page with no print rule still counts when its name says it is a document (the Traverse manual, a budget, an infographic, a guide) */
const DOC_NAME = /manual|budget|guide|infographic|agenda|meeting|welcome-email|-review-20\d\d|-vs-|-signs|report|plan([-_.]|$)|brief|proposal|one-?pager|packet|batch-\d+-review/i;
const NOT_DOC_NAME = /demo|signature|preview|builder|palettes|\.body\.|footer|mockup/i;
function isPrintableHtml(text) { return /@page\b|@media\s+print|<meta[^>]+name=["']?(doc|print)/i.test(text); }

/* ---- 2. group same-name files in one folder (x.pdf, x.html, x.src.html, x.md) into one item ---- */
const stemOf = (p) => basename(p).replace(/\.(pdf|docx|html|md)$/i, '').replace(/\.(src)$/i, '');

function main() {
  const t0 = Date.now();
  const all = listFiles();
  const tracked = new Set(all);
  const skipped = [];   /* [path, why] */
  const cand = [];
  for (const p of all) {
    const c = companyOf(p); if (!c) continue;
    const ext = extname(p).toLowerCase(); if (!EXT_OK.has(ext)) continue;
    const nv = NEVER.find(([re]) => re.test(p)); if (nv) { skipped.push([p, nv[1]]); continue; }
    const nd = !HOWTO.test(p) && NOT_DOCS.find(([re]) => re.test(p)); if (nd) { skipped.push([p, nd[1]]); continue; }
    if (!existsSync(join(REPO, p))) { skipped.push([p, 'in git but not on disk']); continue; }
    cand.push({ p, c, ext });
  }
  /* group */
  const groups = new Map();
  for (const f of cand) { const key = f.c.k + '|' + dirname(f.p) + '/' + stemOf(f.p).toLowerCase(); if (!groups.has(key)) groups.set(key, { c: f.c, files: [] }); groups.get(key).files.push(f); }
  const dates = gitDates([...new Set(COMPANIES.flatMap((c) => c.roots).map((r) => (r.endsWith('/') ? r : posix.dirname(r) + '/')))]);
  const secretVals = sshValues();
  const items = [];
  for (const [, g] of groups) {
    const by = (e) => g.files.find((f) => f.ext === e && !/\.src\.html$/i.test(f.p)) || g.files.find((f) => f.ext === e);
    const pdf = by('.pdf'), html = g.files.find((f) => f.ext === '.html' && !/\.src\.html$/i.test(f.p)), src = g.files.find((f) => /\.src\.html$/i.test(f.p)), md = by('.md'), docx = by('.docx');
    /* texts */
    const T = {}; const raw = {};
    for (const f of g.files) {
      const abs = join(REPO, f.p);
      if (f.ext === '.pdf') { raw[f.p] = pdfTextAll(abs); }
      else if (f.ext === '.docx') raw[f.p] = docxText(abs);
      else raw[f.p] = readFileSync(abs, 'utf8');
    }
    /* an HTML file on its own must be a printable document */
    const htmlOne = html || src;
    if (htmlOne && !pdf && !md && !docx && !(isPrintableHtml(raw[htmlOne.p]) || (DOC_NAME.test(basename(htmlOne.p)) && !NOT_DOC_NAME.test(basename(htmlOne.p))))) { for (const f of g.files) skipped.push([f.p, 'web page, not a printable document']); continue; }
    /* secrets: any file of the group with one keeps the whole group out */
    const leak = g.files.find((f) => { const s = (raw[f.p] || '').replace(/data:[a-z]+\/[a-z0-9.+-]+;base64,[A-Za-z0-9+\/=]+/gi, '');   /* inlined pictures: base64 can spell a token's shape by chance */ if (SECRET_PATTERNS.some((re) => re.test(s))) return true; for (const v of secretVals) if (s.includes(v)) return true; return false; });
    if (leak) { for (const f of g.files) skipped.push([f.p, 'its text looks like it holds a code, password, token or key']); continue; }
    /* the files we serve: the PDF, the printable page (not its .src), the Word file, the Markdown */
    const serve = [pdf, html || (src && !html ? src : null), docx, md].filter(Boolean);
    const primary = serve[0];
    /* title */
    let title = '', note = '';
    const mdT = md ? raw[md.p] : '';
    const hT = html ? raw[html.p] : (src ? raw[src.p] : '');
    if (md) { const m = mdT.match(/^#\s+(.+)$/m); if (m) title = stripMd(m[1]); }
    if (!title && hT) { const m = hT.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || hT.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i); if (m) title = htmlText(m[1]).replace(/\s+/g, ' ').trim(); }
    if (!title && pdf) { const m = pdfMeta(join(REPO, pdf.p)).Title || ''; if (m && !BAD_TITLE.test(m)) title = m; }
    if (!title && docx) title = prettyName(stemOf(docx.p));   /* a Word file's own name says what it is; its first line often runs into the next */
    if (!title || BAD_TITLE.test(title) || title.length > 140) title = prettyName(stemOf(primary.p));
    /* note: the first prose line that isn't the title */
    const prose = (lines) => lines.map((x) => x.trim()).filter((x) => x.length > 30 && !/^(#|\||---|```|<|!\[|\*\*?(date|status|from|to|prepared|for|by)\b)/i.test(x) && stripMd(x).toLowerCase() !== title.toLowerCase() && !/^[\d\s.,:/()-]+$/.test(x));
    if (md) { const body = mdT.replace(/^---[\s\S]*?\n---\n/, '').replace(/^#\s+.+$/m, ''); const l = prose(body.split('\n'))[0]; if (l) note = stripMd(l); }
    if (!note && hT) { const m = hT.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)/i); if (m) note = htmlText(m[1]); }
    if (!note && hT) { const l = prose(htmlText(hT.replace(/^[\s\S]*?<body[^>]*>/i, '')).split('\n'))[0]; if (l) note = l; }
    if (!note && pdf) { const l = prose(pdfText(join(REPO, pdf.p)).split('\n').map((x) => x.replace(/\s{2,}/g, ' · ')))[0]; if (l) note = l; }
    if (!note && docx) { const l = prose((raw[docx.p] || '').split('\n'))[0]; if (l) note = l; }
    const d0 = dates[primary.p] || g.files.map((f) => dates[f.p]).find(Boolean) || {};
    if (!note && d0.subj) note = d0.subj.replace(/\s*\(Matthew[^)]*\)?.*$/, '');
    note = clip(note);
    /* date: in the name or its folder's name, else the day it was first committed */
    let date = '';
    const dm = (primary.p.match(/(20\d{2})-(\d{2})-(\d{2})(?!.*20\d{2}-\d{2}-\d{2})/) || []);
    if (dm[0]) date = dm[0];
    else { const mm = primary.p.match(/(20\d{2})-(\d{2})(?![-\d])/); if (mm) date = mm[0]; }   /* a month only: kept as YYYY-MM */
    if (!date) date = d0.first || '';
    const changed = g.files.map((f) => (dates[f.p] || {}).last || '').sort().pop() || '';
    /* status: said by the name, the folder, or the document's own first lines; never guessed */
    const low = primary.p.toLowerCase();
    const head = [mdT, hT ? htmlText(hT) : '', pdf ? (raw[pdf.p] || '') : '', docx ? raw[docx.p] : ''].map((s) => String(s).slice(0, 1500)).join('\n');
    let status = '';
    if (g.files.some((f) => /(^|\/)_?superseded(\/|$)|superseded|(^|\/)_archive[^/]*\/|(^|\/)_?retired/i.test(f.p)) || /^\W*(status:?\s*)?superseded\b/im.test(head)) status = 'Superseded';
    else if (/(^|[-_. ])(draft|preview)([-_. ]|$)/i.test(basename(primary.p)) || /\bdrafts?\b/i.test(title) || /\b(DRAFT|not sent|nothing (is |was )?sent|unsent|status:?\s*\**\s*draft)\b/.test(head)) status = 'Draft';
    else if (/\bstatus:?\s*\**\s*(sent|emailed|delivered|signed)\b|\b(sent|emailed) (to [A-Z][a-z]+ )?on (mon|tue|wed|thu|fri|sat|sun|\d|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(head) || /(^|\/)sent\//.test(low)) status = 'Sent';
    else if (/\bstatus:?\s*\**\s*(current|live|final|in use|approved|active)\b/i.test(head)) status = 'Current';
    /* folder */
    let folder = 'Other documents';
    if (status === 'Superseded') folder = 'Superseded';
    else {
      const rel = primary.p.slice(g.c.roots.find((r) => primary.p.startsWith(r)).length).toLowerCase(), dir = posix.dirname(rel) + '/', base = posix.basename(rel);
      const d = DIR_FIRST.find(([, re]) => re.test(dir));
      if (HOWTO.test(primary.p)) folder = 'How-to guides';   /* 12 Dec 2026: every app's howto/ guide goes here, whatever its file or folder is called (the Posts guide was filed under Marketing & social) */
      else if (d) folder = d[0];
      else if (SOCIAL.test(base)) folder = 'Marketing & social';
      else { const f = FOLDERS.find(([n, re]) => n !== 'Superseded' && re.test(base)) || FOLDERS.find(([n, re]) => n !== 'Superseded' && re.test(dir)); if (f) folder = f[0]; }
    }
    /* the files' own references (images, styles) that must go up beside an HTML or Markdown document */
    const assets = [];
    for (const f of serve) if (f.ext === '.html' || f.ext === '.md') {
      const s = raw[f.p]; const refs = [...s.matchAll(/(?:src|href)\s*=\s*["']([^"'#?]+)["']/gi), ...s.matchAll(/url\(\s*["']?([^"')#?]+)["']?\s*\)/gi), ...s.matchAll(/!\[[^\]]*\]\(\s*<?([^)\s>#?]+)>?/g)].map((m) => m[1]);
      for (let r of refs) {
        if (/^(https?:|data:|mailto:|tel:|javascript:|\/\/|\/|#)/i.test(r)) continue;
        try { r = decodeURIComponent(r); } catch {}
        const a = posix.normalize(posix.join(posix.dirname(f.p), r));
        if (a.startsWith('..') || !tracked.has(a) || a === f.p) continue;
        if (!/\.(png|jpe?g|webp|gif|svg|css|woff2?|ttf|otf|pdf)$/i.test(a)) continue;
        if (NEVER.some(([re]) => re.test(a))) continue;
        assets.push(a);
      }
    }
    items.push({ id: md5(primary.p).slice(0, 12), c: g.c.k, folder, title: clip(title, 120), note, status, date, changed, path: primary.p,
      files: serve.map((f) => ({ p: f.p, t: f.ext.slice(1), kb: Math.max(1, Math.round(statSync(join(REPO, f.p)).size / 1024)) })), assets: [...new Set(assets)] });
  }
  /* a PDF and the page it was printed from, named differently in the same folder (Peak-Sales-Plan.pdf, peak-sales-plan.html): one item */
  const byT = new Map();
  for (const it of items) { const k = it.c + '|' + posix.dirname(it.path) + '|' + it.title.toLowerCase(); if (!byT.has(k)) byT.set(k, []); byT.get(k).push(it); }
  const drop = new Set();
  for (const [, L] of byT) {
    if (L.length !== 2) continue;
    const has = (it, t) => it.files.some((f) => f.t === t);
    const P = L.find((it) => has(it, 'pdf') && !has(it, 'html')), H = L.find((it) => has(it, 'html') && !has(it, 'pdf'));
    if (!P || !H || P === H) continue;
    P.files.push(...H.files); P.assets = [...new Set([...P.assets, ...H.assets])]; P.status = P.status || H.status; P.note = P.note || H.note;
    if (P.folder === 'Other documents') P.folder = H.folder;
    drop.add(H);
  }
  for (let i = items.length - 1; i >= 0; i--) if (drop.has(items[i])) items.splice(i, 1);
  /* the same title twice in one company (Sponsorship Agreement x3): the file's own name after it */
  const seen = new Map(); for (const it of items) { const k = it.c + '|' + it.title.toLowerCase(); seen.set(k, (seen.get(k) || 0) + 1); }
  for (const it of items) if (seen.get(it.c + '|' + it.title.toLowerCase()) > 1) { const n = prettyName(stemOf(it.path)); if (n.toLowerCase() !== it.title.toLowerCase()) it.title = clip(it.title + ' — ' + n, 140); }
  /* sort: folders in order; newest first inside */
  const order = (f) => { const i = FOLDER_ORDER.indexOf(f); return i < 0 ? 99 : i; };
  items.sort((a, b) => a.c.localeCompare(b.c) || order(a.folder) - order(b.folder) || b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
  return { items, skipped, t: Date.now() - t0 };
}

/* ---- 3. Markdown to a page (rendered here; the server never runs a Markdown parser) ---- */
let marked = null;
async function mdPage(title, md) {
  if (!marked) { try { marked = (await import(join(homedir(), 'jarvis/tools/md2pdf/node_modules/marked/lib/marked.esm.js'))).marked; } catch { marked = false; } }
  const body = marked ? marked.parse(md.replace(/^---[\s\S]*?\n---\n/, '')) : '<pre>' + esc(md) + '</pre>';
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
<title>${esc(title)}</title><style>
:root{color-scheme:light dark}body{margin:0;background:#f4f5f7;color:#1d232b;font:16px/1.6 -apple-system,"Segoe UI",Roboto,Arial,sans-serif}
main{max-width:820px;margin:0 auto;padding:28px 22px 60px;background:#fff;min-height:100vh;box-sizing:border-box}
h1{font-size:1.7rem;line-height:1.25}h2{font-size:1.3rem;margin-top:1.8em}h3{font-size:1.1rem}a{color:#1556b8}
table{border-collapse:collapse;width:100%;font-size:.92rem;display:block;overflow-x:auto}th,td{border:1px solid #d5dae0;padding:6px 8px;text-align:left;vertical-align:top}th{background:#eef1f4}
code{background:#eef1f4;padding:1px 4px;border-radius:4px;font-size:.9em}pre{background:#eef1f4;padding:12px;overflow-x:auto;border-radius:8px}pre code{background:none;padding:0}
blockquote{margin:1em 0;padding:.4em 1em;border-left:4px solid #9aa7b4;background:#f4f6f8;color:#38424d}img{max-width:100%}hr{border:0;border-top:1px solid #d5dae0}
@media (prefers-color-scheme:dark){body{background:#111418;color:#e3e7ec}main{background:#181c21}a{color:#7fb0ff}th{background:#232930}th,td{border-color:#323a43}code,pre,blockquote{background:#232930;color:#d3d9e0}}
@media print{body{background:#fff}main{padding:0;max-width:none}}
</style></head><body><main>${body}</main></body></html>`;
}

/* ---- 3b. Peak's signed sponsorship agreements (9 Dec 2026, Matthew: "Put it in our peak home page pdf sections") ----
   Final agreements (signed, and countersigned when Peak countersigns) live only on the server, in peak-desk-data/deals/contract-<cid>.pdf.
   They never come through git or this machine: the server lists them here, and upload() copies each one, server to server, into
   docs-private/files/signed/. Listed under Peak, Agreements & contracts, status Signed. A removed proposal's agreement is left out. */
const DEALS = `${SITE}/peak-desk-data/deals`;
const SIGNED_PHP = `<?php
$d = getenv('HOME') . '/www/traverseplatforms.com/peak-desk-data/deals';
$A = json_decode((string) @file_get_contents("$d/contracts.json"), true) ?: []; $D = (json_decode((string) @file_get_contents("$d/deals.json"), true) ?: [])['deals'] ?? [];
$o = [];
foreach ($A['c'] ?? [] as $c) {
  if (($c['state'] ?? '') !== 'signed' || empty($c['pdf']) || !preg_match('/^contract-[0-9a-f]+\\.pdf$/', (string) $c['pdf'])) continue;
  $f = "$d/" . $c['pdf']; if (!is_file($f)) continue;
  $deal = $D[$c['did']] ?? []; if (!$deal || !empty($deal['off'])) continue;
  $ver = null; foreach ($deal['versions'] ?? [] as $v) if ((int) ($v['v'] ?? 0) === (int) $c['v']) $ver = $v;
  $o[] = ['cid' => (string) $c['cid'], 'company' => (string) ($c['company'] ?? ''), 'pdf' => (string) $c['pdf'], 'kb' => max(1, (int) round(filesize($f) / 1024)),
    'signer' => (string) ($c['signed']['typed'] ?? ''), 'at' => (int) ($c['signed']['at'] ?? 0), 'counter' => (string) ($c['counter']['name'] ?? ''), 'cat' => (int) ($c['counter']['at'] ?? 0),
    'total' => (int) round(((int) ($ver['totals']['total'] ?? 0)) / 100), 'months' => (int) ($ver['months'] ?? 0)];
}
echo json_encode($o);
`;
function signedAgreements() {
  const L = JSON.parse(sgRaw('php', SIGNED_PHP) || '[]');
  const day = (t) => t ? new Date(t * 1000).toLocaleDateString('en-CA', { timeZone: 'America/Denver' }) : '';
  const nice = (t) => t ? new Date(t * 1000).toLocaleDateString('en-US', { timeZone: 'America/Denver', month: 'long', day: 'numeric', year: 'numeric' }) : '';
  return L.map((x) => {
    const slug = (x.company.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'sponsor').slice(0, 60);
    const p = `signed/${slug}-${x.cid}.pdf`;
    const money = x.total ? `${x.total.toLocaleString('en-US')}${x.months ? ', ' + x.months + ' months' : ''}. ` : '';
    const note = money + `Signed by ${x.signer || 'the sponsor'} on ${nice(x.at)}` + (x.counter ? `; countersigned by ${x.counter} on ${nice(x.cat)}.` : '.') + ' Reference ' + x.cid + '.';
    return { id: md5('signed/' + x.cid).slice(0, 12), c: 'peak', folder: 'Agreements & contracts', title: clip(`${x.company}: signed sponsorship agreement`, 120), note, status: 'Signed',
      date: day(x.cat || x.at), changed: day(x.cat || x.at), path: 'Peak desk · signed agreement ' + x.cid, files: [{ p, t: 'pdf', kb: x.kb }], assets: [], src: x.pdf };
  });
}

/* ---- 4. upload ---- */
function sgRaw(cmd, input) { return execFileSync('bash', ['-c', SG + ' "$CMD"'], { input, env: { ...process.env, CMD: cmd }, encoding: 'utf8', maxBuffer: 1 << 28 }); }

async function build({ items }) {
  const T = mkdtempSync(join(tmpdir(), 'docs-index-'));
  const F = join(T, 'files');
  const put = (rel, buf) => { const d = join(F, rel); mkdirSync(dirname(d), { recursive: true }); writeFileSync(d, buf); };
  const sent = new Set();
  for (const it of items) {
    if (it.src) continue;   /* a signed agreement: copied on the server in upload() */
    for (const f of it.files) {
      const buf = readFileSync(join(REPO, f.p));
      if (f.t === 'md') put(f.p + '.html', await mdPage(it.title, buf.toString('utf8')));
      else put(f.p, buf);
      sent.add(f.p);
    }
    for (const a of it.assets) if (!sent.has(a)) { put(a, readFileSync(join(REPO, a))); sent.add(a); }
  }
  const out = { built: new Date().toISOString(), companies: COMPANIES.map((c) => ({ k: c.k, name: c.name })), folders: FOLDER_ORDER,
    items: items.map(({ assets, src, ...x }) => x), assets: [...new Set(items.flatMap((i) => i.assets))] };
  writeFileSync(join(T, 'index.json'), JSON.stringify(out));
  build.signed = items.filter((it) => it.src);
  return T;
}
function walk(d, base = d, acc = []) { for (const n of readdirSync(d)) { const p = join(d, n); if (statSync(p).isDirectory()) walk(p, base, acc); else acc.push(p.slice(base.length + 1)); } return acc; }

async function upload(T) {
  const P = `${SITE}/docs-private`;
  const live = sgRaw(`mkdir -p ${P}/files ${P}/data && chmod 700 ${P} ${P}/data && cd ${P}/files && find . -type f -exec md5sum {} + 2>/dev/null | sed 's#  \\./#  #'`, '');
  const L = new Map(); for (const l of live.split('\n')) { const m = l.match(/^([0-9a-f]{32})  (.+)$/); if (m) L.set(m[2], m[1]); }
  const mine = walk(join(T, 'files'));
  const send = mine.filter((r) => L.get(r) !== md5(readFileSync(join(T, 'files', r))));
  const gone = [...L.keys()].filter((r) => !r.startsWith('signed/') && !mine.includes(r));
  if (send.length) {
    const list = join(T, 'send.txt'); writeFileSync(list, send.join('\n') + '\n');
    const tar = execFileSync('tar', ['-czf', '-', '-C', join(T, 'files'), '-T', list], { maxBuffer: 1 << 30 });
    sgRaw(`cd ${P}/files && tar -xzf - --no-same-owner && find . -type d -exec chmod 700 {} + && find . -type f -exec chmod 600 {} +`, tar);
  }
  if (gone.length) {   /* a file no longer listed (moved, removed, or now left out): its private copy goes; the gate serves only listed files anyway */
    const q = gone.map((r) => "'" + r.replace(/'/g, "'\\''") + "'").join(' ');
    sgRaw(`cd ${P}/files && rm -f -- ${q} && find . -type d -empty -delete`, '');
  }
  /* the signed agreements: copied on the server from the desk's own files; one no longer listed is removed */
  const S = (build.signed || []).map((it) => [it.src, it.files[0].p.slice('signed/'.length)]);
  sgRaw(`mkdir -p ${P}/files/signed && chmod 700 ${P}/files/signed && cd ${P}/files/signed && ` +
    (S.length ? S.map(([a, b]) => `cp ${DEALS}/${a} '${b}'`).join(' && ') + ' && ' : '') +
    `chmod 600 *.pdf 2>/dev/null; for f in *.pdf; do [ -e "$f" ] || continue; case " ${S.map(([, b]) => b).join(' ')} " in *" $f "*) ;; *) rm -f -- "$f";; esac; done; true`, '');
  sgRaw(`cd ${P} && cat > index.json.new && chmod 600 index.json.new && mv index.json.new index.json`, readFileSync(join(T, 'index.json')));
  const after = sgRaw(`cd ${P}/files && find . -type f | wc -l; md5sum < ${P}/index.json | cut -c1-32`, '').trim().split('\n');
  const ok = Number(after[0]) === mine.length + (build.signed || []).length && after[1] === md5(readFileSync(join(T, 'index.json')));
  console.log(`upload: ${send.length} file(s) sent, ${gone.length} removed, ${(build.signed || []).length} signed agreement(s), ${mine.length + (build.signed || []).length} on the server; index ${ok ? 'md5 match' : 'MISMATCH'}`);
  if (!ok) throw new Error('upload check failed');
}

async function gate() {
  const code = (() => { try { return readFileSync(join(homedir(), '.ssh', 'docs-code.txt'), 'utf8').split('\n').map((l) => l.trim()).filter((l) => l && !l.startsWith('#')).pop() || ''; } catch { return ''; } })();
  if (code.length < 12) throw new Error('~/.ssh/docs-code.txt is missing or too short (make one: 4 words or 16+ characters)');
  const hash = createHash('sha256').update('docs|' + code).digest('hex');
  sgRaw(`mkdir -p ${SITE}/docs-private && chmod 700 ${SITE}/docs-private && cd ${SITE}/docs-private && cat > config.php.new && chmod 600 config.php.new && mv config.php.new config.php`, `<?php return ['code_hash' => '${hash}'];\n`);
  const G = join(HERE, 'gate');
  for (const [f, mode] of [['index.php', '644'], ['htaccess.txt', '644']]) {
    const dst = f === 'htaccess.txt' ? '.htaccess' : f;
    sgRaw(`mkdir -p ${SITE}/public_html/${GATE_DIR} && cd ${SITE}/public_html/${GATE_DIR} && mkdir -p $HOME/upload-backups && { [ ! -f ${dst} ] || cp -p ${dst} $HOME/upload-backups/${GATE_DIR}_${dst}.before-docs-$(date +%Y%m%d%H%M); } && cat > ${dst}.new && chmod ${mode} ${dst}.new && { [ "${dst}" != index.php ] || php -l ${dst}.new >/dev/null; } && mv ${dst}.new ${dst}`, readFileSync(join(G, f)));
  }
  const live = sgRaw(`cd ${SITE}/public_html/${GATE_DIR} && md5sum < index.php | cut -c1-32; md5sum < .htaccess | cut -c1-32`, '').trim().split('\n');
  const ok = live[0] === md5(readFileSync(join(G, 'index.php'))) && live[1] === md5(readFileSync(join(G, 'htaccess.txt')));
  console.log('gate: ' + (ok ? 'uploaded, md5 match (config.php written from ~/.ssh/docs-code.txt, hash only)' : 'md5 MISMATCH'));
  if (!ok) throw new Error('gate upload check failed');
}

/* ---- run ---- */
const R = main();
const byC = {};
for (const it of R.items) { (byC[it.c] ||= {})[it.folder] = ((byC[it.c] || {})[it.folder] || 0) + 1; }
for (const c of COMPANIES) {
  const f = byC[c.k] || {}; const n = Object.values(f).reduce((a, b) => a + b, 0);
  console.log(`${c.name}: ${n} — ` + FOLDER_ORDER.filter((x) => f[x]).map((x) => `${x} ${f[x]}`).join(', '));
}
const why = {}; for (const [, w] of R.skipped) why[w] = (why[w] || 0) + 1;
console.log('left out: ' + R.skipped.length + ' file(s) — ' + Object.entries(why).sort((a, b) => b[1] - a[1]).map(([w, n]) => `${w} ${n}`).join('; '));
if (ARGS.has('--list')) for (const it of R.items) console.log([it.c, it.folder, it.status || '-', it.date, it.files.map((f) => f.t).join('+'), it.path, it.title, '|', it.note].join('\t'));
if (ARGS.has('--skipped')) for (const [p, w] of R.skipped) console.log('skip\t' + w + '\t' + p);
if (ARGS.has('--out')) {   /* the built tree (index.json, files/) into a folder here, for the tests; nothing uploaded */
  const dst = process.argv[process.argv.indexOf('--out') + 1]; const T = await build(R);
  execFileSync('cp', ['-a', T + '/.', dst]); rmSync(T, { recursive: true, force: true }); console.log('built into ' + dst);
} else if (!DRY) {
  if (ARGS.has('--gate')) await gate();
  { const S = signedAgreements(); R.items.push(...S); console.log(`Peak signed agreements: ${S.length}`);
    const order = (f) => { const i = FOLDER_ORDER.indexOf(f); return i < 0 ? 99 : i; };
    R.items.sort((a, b) => a.c.localeCompare(b.c) || order(a.folder) - order(b.folder) || b.date.localeCompare(a.date) || a.title.localeCompare(b.title)); }
  const T = await build(R);
  try { await upload(T); } finally { rmSync(T, { recursive: true, force: true }); }
  console.log('docs-index: OK');
}
