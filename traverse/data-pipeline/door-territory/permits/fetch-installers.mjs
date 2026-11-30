/* Solar installer companies per permit (2026-11-30, the solar contract-exit proof of concept, edition `solarexit`).
 * A separate pass beside the permit fetchers, which still never read a name: this one reads ONLY the contractor / permit-holder
 * company field, ONLY for the solar permits already kept in <src>-permits.json, and keeps it only when it reads as a company
 * (installerName below: never a person, never "owner" or "homeowner"). Nothing else about the permit is read.
 *
 *   pprbd       Pikes Peak Regional Building Department public map service, ContractorName (building and electrical layers)
 *   boulder     City of Boulder Construction Permits (CC0 1.0), ContractorCompanyName
 *   centennial  City of Centennial EnerGov public search, HolderCompanyName (only the company field; the holder's first, middle and
 *               last name fields are never read)
 *   thornton    the City of Thornton permit report (records request), Contractor Name   } read by installers-local.py, filtered
 *   parker      the Town of Parker monthly reports, Excel months only, APPLICANT NAME    } here before anything is written
 * Douglas County, Aurora and Longmont publish no contractor field: no installer there.
 *
 *   node fetch-installers.mjs [pprbd boulder centennial thornton parker]   writes installers-<src>.json { source, fetched, field, permits: { permitNum: company } }
 * build-permits.mjs puts the company of the permit that set a door's solar month on the door as `si` (only the solarexit edition keeps it:
 * build-editions.cjs permitKinds). */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
import { installerName } from './installer-name.mjs';

const HERE = process.env.TRAVERSE_MAIN ? join(process.env.TRAVERSE_MAIN, 'traverse', 'data-pipeline', 'door-territory', 'permits') : dirname(fileURLToPath(import.meta.url));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const SINCE = '2016-01-01';
const solarNums = (src) => { const j = JSON.parse(readFileSync(join(HERE, src + '-permits.json'), 'utf8')); return new Set(Object.entries(j.permits).filter(([, p]) => p[2] === 'solar' || p[2] === 'rr').map(([n]) => n)); };

async function arcgis(url, where, fields, oid, page) {
  const out = []; let off = 0;
  for (;;) {
    const q = new URLSearchParams({ where, outFields: fields, returnGeometry: 'false', orderByFields: oid, resultOffset: String(off), resultRecordCount: String(page), f: 'json' });
    let j = null;
    for (let t = 0; t < 4 && !j; t++) {
      try { const r = await fetch(url, { method: 'POST', body: q }); j = await r.json(); if (j.error) throw new Error(JSON.stringify(j.error)); }
      catch (e) { j = null; console.log(`  offset ${off}: ${e.message.slice(0, 120)}; retrying`); await sleep(5000 * (t + 1)); }
    }
    if (!j) throw new Error(`gave up at offset ${off}`);
    out.push(...j.features.map((f) => f.attributes));
    process.stdout.write(`\r  ${out.length}`);
    if (j.features.length < page && !j.exceededTransferLimit) break;
    off += j.features.length; await sleep(400);
  }
  process.stdout.write('\n');
  return out;
}

const SRC = {
  pprbd: async () => {
    const B = 'https://maps.pprbd.org/server/rest/services';
    const w = `PermitDate >= DATE '${SINCE}' AND IsResidential = 1 AND (ProjectDesc LIKE '%SOLAR%' OR ProjectDesc LIKE '%PHOTOVOLT%' OR ProjectDesc LIKE '%PV %')`;
    const rows = [];
    for (const code of ['B', 'E']) rows.push(...await arcgis(`${B}/Permits_Full_${code}_WM/MapServer/0/query`, w, 'OBJECTID,PermitNum,ContractorName', 'OBJECTID', 5000));
    return { source: 'Pikes Peak Regional Building Department, public permit map service', field: 'ContractorName', rows: rows.map((a) => [a.PermitNum, a.ContractorName]) };
  },
  boulder: async () => {
    const w = `IssuedDate >= '${SINCE}' AND (PermitType = 'Roofing Replacement Permit' OR (PermitType = 'Electrical Permit' AND (PhotovoltaicKilowatt IS NOT NULL OR UPPER(Description) LIKE '%SOLAR%' OR UPPER(Description) LIKE '%PHOTOVOLT%' OR UPPER(Description) LIKE '%PV %')))`;
    const rows = await arcgis('https://services.arcgis.com/ePKBjXrBZ2vEEgWd/arcgis/rest/services/Construction_Permits/FeatureServer/0/query', w, 'ObjectId,PermitNum,ContractorCompanyName', 'ObjectId', 1000);
    return { source: 'City of Boulder, Construction Permits (Boulder open data, CC0 1.0)', field: 'ContractorCompanyName', rows: rows.map((a) => [a.PermitNum, a.ContractorCompanyName]) };
  },
  centennial: async () => {
    const H = 'https://cityofcentennialco-energovweb.tylerhost.net/apps/selfservice';
    const HD = { tenantId: '1', tenantName: 'CentennialCOProd', 'Tyler-TenantUrl': 'CentennialCOProd', 'Tyler-Tenant-Culture': 'en-US', 'Content-Type': 'application/json;charset=UTF-8', Accept: 'application/json' };
    const template = (await (await fetch(H + '/api/energov/search/criteria', { headers: HD })).json()).Result;
    const want = solarNums('centennial'), rows = [];
    for (const kw of ['solar', 'renewable', 'photovoltaic']) {
      let pages = null;
      for (let n = 1; pages === null || n <= pages; n++) {
        const c = structuredClone(template);
        Object.assign(c, { Keyword: kw, ExactMatch: false, SearchModule: 1, FilterModule: 2, PageNumber: n, PageSize: 100, SortBy: 'relevance', SortAscending: false });
        Object.assign(c.PermitCriteria, { PageNumber: n, PageSize: 100, SortBy: 'relevance' });
        let R = null;
        for (let t = 1; !R; t++) {
          try { const r = await fetch(H + '/api/energov/search/search', { method: 'POST', headers: HD, body: JSON.stringify(c) }); if (r.status !== 200) throw new Error('HTTP ' + r.status); R = JSON.parse(await r.text()).Result; }
          catch (e) { if (t >= 5) throw e; console.log(`   ${kw} p${n}: ${e.message}, retry ${t}`); await sleep(10000 * t); }
        }
        pages = Math.min(100, R.TotalPages || 0);
        /* the company field only: HolderFirstName / HolderMiddleName / HolderLastName are never read */
        for (const p of R.EntityResults || []) if (want.has(p.CaseNumber)) rows.push([p.CaseNumber, p.HolderCompanyName]);
        process.stdout.write(`\r  ${kw} ${n}/${pages}, ${rows.length}`);
        await sleep(1500);
      }
      process.stdout.write('\n');
    }
    return { source: 'City of Centennial public permit search (EnerGov self-service)', field: 'HolderCompanyName', rows };
  },
  /* the records-request files, read by installers-local.py (one JSON line per solar permit, nothing written there) */
  thornton: async () => ({ source: 'City of Thornton building permit report (records request)', field: 'Contractor Name', rows: local('thornton') }),
  parker: async () => ({ source: 'Town of Parker monthly permit reports, Excel months only (records request)', field: 'APPLICANT NAME', rows: local('parker') }),
};
function local(which) {
  const out = execFileSync('python3', ['-I', join(dirname(fileURLToPath(import.meta.url)), 'installers-local.py'), which], { encoding: 'utf8', maxBuffer: 64 << 20, env: process.env });
  return out.split('\n').filter(Boolean).map((l) => JSON.parse(l));
}

const want = process.argv.slice(2).filter((x) => SRC[x]);
for (const src of want.length ? want : Object.keys(SRC)) {
  console.log(src);
  const nums = solarNums(src), got = await SRC[src](), permits = {}; let seen = 0, kept = 0, dropped = 0;
  for (const [num, raw] of got.rows) {
    if (!nums.has(num) || num in permits) continue;
    seen++; const co = installerName(raw);
    if (co) { permits[num] = co; kept++; } else if (raw && String(raw).trim()) dropped++;
  }
  writeFileSync(join(HERE, `installers-${src}.json`), JSON.stringify({ source: got.source, field: got.field, fetched: new Date().toISOString().slice(0, 10), permits }));
  console.log(`installers-${src}.json: ${kept} of ${nums.size} solar permits with a company (${seen} found in the feed, ${dropped} names left out as not a company)`);
}
