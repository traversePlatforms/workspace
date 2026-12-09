// Peak Pickleball: Meta ads, one row per campaign per day (9 Dec 2026, Tyler: "a simple report showing what we spent and what converted").
// READ-ONLY: GET requests to graph.facebook.com only (pull-lib getJson). Token: ~/.ssh/traverse-meta-token.txt, sent as a Bearer header,
// never printed or written. Peak's two ad accounts only. meta-pull.mjs keeps the ad accounts' day totals; this keeps them per campaign, so the
// Ads report in Peak numbers can say what each campaign spent. Counts and dollars only: no audiences, no people.
// Writes data/pulls/store/meta/ads-campaign-daily/YYYY-MM.json.gz (gitignored): { key, date, account, campaign, campaignName, spend,
// impressions, reach, linkClicks, landingViews }. First run backfills from 2025-12-01; later runs re-read the last 14 days (Meta restates).
// Usage: node ads-campaign-pull.mjs [--backfill]
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { getJson, readStore, writeGz, STORE, denverDate, addDays } from './pull-lib.mjs';

const V = 'https://graph.facebook.com/v21.0/';
const ADS = [['act_1188880533429803', 'Peak Pickleball'], ['act_3855284241380919', 'Social DFY']];
const TOKEN = readFileSync(join(homedir(), '.ssh', 'traverse-meta-token.txt'), 'utf8').trim();
const today = denverDate();
const num = (v) => (v == null || v === '' ? 0 : Number(v));
const act = (a, k) => num(((a || []).find((x) => x.action_type === k) || {}).value);
const first = readStore('meta/ads-campaign-daily').length === 0 || process.argv.includes('--backfill');
const problems = [], rows = [];

async function page(url) {
  const r = await getJson(url, { Authorization: 'Bearer ' + TOKEN }, { pace: 250 });
  if (r.status !== 200 || !r.json || r.json.error) return { error: (r.json && r.json.error && `${r.json.error.code} ${String(r.json.error.message).slice(0, 120)}`) || `http ${r.status}` };
  return r.json;
}
for (const [id] of ADS) {
  const from = first ? '2025-12-01' : addDays(today, -14);
  for (let a = from; a <= today; a = addDays(a, 90)) {
    const b = addDays(a, 89) < today ? addDays(a, 89) : today;
    const u = new URL(V + id + '/insights');
    for (const [k, v] of Object.entries({ level: 'campaign', fields: 'campaign_id,campaign_name,spend,impressions,reach,inline_link_clicks,actions', time_increment: 1, time_range: JSON.stringify({ since: a, until: b }), limit: 200 })) u.searchParams.set(k, v);
    let url = u.toString();
    for (let i = 0; i < 20 && url; i++) {
      const r = await page(url);
      if (r.error) { problems.push(id + ' ' + r.error); break; }
      for (const x of r.data || []) rows.push({ key: x.campaign_id + ':' + x.date_start, date: x.date_start, account: id, campaign: x.campaign_id, campaignName: x.campaign_name, spend: num(x.spend), impressions: num(x.impressions), reach: num(x.reach), linkClicks: num(x.inline_link_clicks), landingViews: act(x.actions, 'landing_page_view') });
      url = r.paging && r.paging.next ? (() => { const n = new URL(r.paging.next); n.searchParams.delete('access_token'); return n.toString(); })() : '';
    }
  }
}
if (rows.length) {
  const old = readStore('meta/ads-campaign-daily'), m = new Map(old.map((r) => [r.key, r]));
  for (const r of rows) m.set(r.key, r);
  const by = {};
  for (const r of m.values()) (by[r.date.slice(0, 7)] ||= []).push(r);
  for (const [mo, xs] of Object.entries(by)) writeGz(join(STORE, 'meta', 'ads-campaign-daily', mo + '.json.gz'), xs.sort((a, b) => a.key.localeCompare(b.key)));
}
const sp = rows.reduce((s, r) => s + r.spend, 0);
console.log(`ads-campaign ok day=${today} rows=${rows.length} campaigns=${new Set(rows.map((r) => r.campaign)).size} spend_read=$${sp.toFixed(2)} problems=${problems.length}`);
if (problems.length) { console.error('ads-campaign problems: ' + problems.join(' | ')); process.exit(1); }
