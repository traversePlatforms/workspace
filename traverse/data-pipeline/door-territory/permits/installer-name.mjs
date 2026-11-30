/* The installer on a solar permit, as a company name or nothing (2026-11-30, solarexit).
 * Company names only, never a person's: a contractor field holds the homeowner ("OWNER", "HOMEOWNER", "SELF") or a person's name on
 * owner-builder permits, and those must never reach a door card. So a name is kept only when it plainly reads as a business: a legal
 * ending (LLC, Inc, Corp ...) or a trade word (Solar, Energy, Electric, Roofing ...), or one of the national installers whose trading name
 * has neither (Sunrun, Tesla ...). Anything else is dropped, even if it might be a company: a missed installer costs a blank line, a kept
 * person's name is the thing that must not happen.
 *   installerName('SUNRUN INSTALLATION SERVICES INC') -> 'Sunrun Installation Services'
 *   installerName('JOHN SMITH') -> null      installerName('HOMEOWNER') -> null */
const OWNER = /\b(HOME\s*-?\s*OWNERS?|OWNER|OWNERS|SELF|OWNER[-\s]?BUILDER|HOMEOWNER[-\s]?BUILDER|N\/?A|NONE|UNKNOWN|TBD|NOT\s+APPLICABLE)\b/i;
const LEGAL = /\b(L\.?\s?L\.?\s?C|INC|INCORPORATED|CORP|CORPORATION|CO|COMPANY|LTD|LIMITED|L\.?\s?P|LLP|PLLC|PC|LLLP|GROUP|ENTERPRISES?|HOLDINGS)\b\.?/i;
/* trade words, whole words only; no word that is also a common surname (Power, Green, Wind, Sun alone) */
const TRADE = /\b(SOLAR|SOLARWORKS|ENERGY|ENERGIES|ELECTRIC|ELECTRICAL|ELECTRICIANS?|ROOFING|CONSTRUCTION|CONTRACTING|CONTRACTORS?|BUILDERS?|SERVICES?|SYSTEMS?|PHOTOVOLTAICS?|PV|RENEWABLES?|INSTALLATIONS?|INSTALLERS?|TECHNOLOGIES|TECHNOLOGY|TECH|HOMES|EXTERIORS|REMODELING|RESTORATION|HVAC|PLUMBING|MECHANICAL|INDUSTRIES|SOLUTIONS|INNOVATIONS|BATTERY|LIGHTING|POWERED)\b/i;
const BRANDS = /\b(SUNRUN|SUNPOWER|SUNNOVA|TESLA|VIVINT|FREEDOM FOREVER|BLUE RAVEN|PALMETTO|MOMENTUM|NAMASTE|PHOTON BROTHERS|LIGHTHOUSE|ADT|SOLARCITY|TITAN SOLAR|ELEVATION|AURIC|LUMINALT|SUNSHARE|GRID ALTERNATIVES)\b/i;
/* a legal ending to drop from the shown name (the filter has already used it) */
const TAIL = /[,.\s]+(L\.?\s?L\.?\s?C\.?|INC\.?|INCORPORATED|CORP\.?|CORPORATION|CO\.?|LTD\.?|LIMITED|L\.?P\.?|LLP|PLLC|P\.?C\.?|LLLP)\s*$/i;
const SMALL = new Set(['and', 'of', 'the', 'for', 'a', 'an', 'in', 'on', 'at', 'by', 'to']);
const KEEPUP = /^(PV|LLC|USA|US|CO|HVAC|ADT|DBA|SPS|RMS|ACS|II|III|IV|AC|DC|EV)$/;
function titleCase(s) {
  return s.toLowerCase().split(/(\s+|-|\/)/).map((w, i) => {
    if (!w.trim() || w === '-' || w === '/') return w;
    if (KEEPUP.test(w.toUpperCase())) return w.toUpperCase();
    if (i > 0 && SMALL.has(w)) return w;
    return w.replace(/^([^a-z]*)([a-z])/, (m, a, b) => a + b.toUpperCase()).replace(/(['’]s)\b/i, (m) => m.toLowerCase()).replace(/\bMc([a-z])/, (m, c) => 'Mc' + c.toUpperCase());
  }).join('');
}
export function installerName(raw) {
  let s = String(raw ?? '').replace(/\*+[^*]*\*+/g, ' ').replace(/\s+(ATTN|ATTENTION|C\/O)\b.*$/i, '').replace(/\s+/g, ' ').trim();   /* "**DUPLICATE**", "Attn A/P" */
  if (!s || s.length < 3) return null;
  if (OWNER.test(s)) return null;
  if (/\d{3}[-.\s]?\d{3}[-.\s]?\d{4}|@/.test(s)) return null;   /* a phone or an email in the field: not a plain company name */
  if (!LEGAL.test(s) && /^[A-Z]{2,}\s*,\s*[A-Z]{2,}(\s+[A-Z]\.?)?$/i.test(s)) return null;   /* "SMITH, JOHN" / "SMITH, JOHN A" */
  if (/\b(TRUST|ESTATE|REVOCABLE|LIVING)\b/i.test(s)) return null;   /* an owner's trust */
  if (!(LEGAL.test(s) || TRADE.test(s) || BRANDS.test(s) || /SOLAR|ENERGY/i.test(s))) return null;
  /* "DBA" names: the trading name after it is what the house knows */
  const dba = s.match(/\b(?:D\/?B\/?A|DOING BUSINESS AS)\b[:\s]*(.+)$/i); if (dba && dba[1].trim().length > 2) s = dba[1].trim();
  s = s.replace(/[,\s]+(D\/?B\/?A|DOING BUSINESS AS)[:\s]*$/i, '').trim();   /* "... INC dba" with the trading name cut off */
  let out = s; for (let i = 0; i < 2; i++) out = out.replace(TAIL, '').trim();
  out = out.replace(/[,.;:\s]+$/, '').replace(/^[,.;:\s]+/, '');
  if (out.length < 3) return null;
  const shown = /[a-z]/.test(out) && /[A-Z]/.test(out) && out !== out.toUpperCase() ? out : titleCase(out);
  return personLike(shown) ? null : shown;
}
/* what is left after the legal ending reads like a person's name ("Mona Lee" from "MONA LEE LLC"): two or three plain words, the first a common
   given name followed by a word that is not a trade word ("John Smith Construction" too). A company named after its owner is dropped: the
   owner is a person. Names like "Freedom Forever Colorado", "Brs Field Ops" or "Grace Solar" stay. */
const GIVEN = new Set(('aaron adam alan albert alex alice amanda amy andrea andrew angela ann anna anne anthony arthur barbara ben benjamin beth betty bill billy bob bobby '
  + 'brad brandon brenda brian bruce carl carol caroline catherine charles cheryl chris christine christopher cindy craig cynthia dale dan daniel danny david dawn dean debbie '
  + 'deborah debra dennis diane donald donna doris dorothy doug douglas ed edward elizabeth emily eric eugene evelyn frank fred gary george gerald gloria grace greg gregory '
  + 'harold harry heather helen henry howard jack jacob james jamie jane janet janice jason jean jeff jeffrey jennifer jerry jesse jessica jim jimmy joan joe joel john johnny '
  + 'jon jonathan jose joseph joshua joyce juan judith judy julie justin karen kate katherine kathleen kathy keith kelly ken kenneth kevin kim kimberly kyle larry laura lauren '
  + 'lawrence linda lisa lori louis lynn margaret maria marie marilyn mark martha martin mary matt matthew melissa michael michelle mike mona nancy nathan nicholas nicole '
  + 'pamela pat patricia patrick paul peter philip phillip rachel ralph randy ray raymond rebecca richard rick rob robert roger ronald rose roy russell ruth ryan sam samantha '
  + 'samuel sandra sara sarah scott sean sharon shirley stephanie stephen steve steven susan teresa terry thomas tim timothy todd tom tony tyler victoria vincent virginia '
  + 'walter wayne william willie').split(' '));
export function personLike(name) {
  const w = String(name || '').trim().split(/\s+/);
  /* "John Smith Construction", "Mark Smith": a given name, then a word that is not a trade word = a person's name, wherever it sits */
  return w.length >= 2 && GIVEN.has(w[0].toLowerCase().replace(/[^a-z]/g, '')) && !(TRADE.test(w[1]) || BRANDS.test(w[0] + ' ' + w[1]) || /SOLAR|ENERGY/i.test(w[1]));
}
