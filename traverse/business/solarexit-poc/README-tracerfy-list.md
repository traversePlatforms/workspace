# Solar homes for the phone lookup (Tracerfy), 11 Dec 2026

Built for Matthew's call test with Revlution (call center, not connected to National Solar Exit). **Files only:** nothing was
bought, no Tracerfy sign-up, nothing uploaded, no one contacted. The list files hold owner names, so they live in `out/`, which is
gitignored. This README holds no names.

## Ranking rule

Pool: every home with a **solar permit on record** in our permit files (the same signal as the 30 Nov proof of concept).

Dropped first (see "Skipped" below for counts):
1. panels removed after the solar permit (the permit files' `so` key);
2. no owner name on record;
3. owner name shows a business, trust (including living/revocable/family trusts), LLC, HOA, government, church, school or similar;
4. apartment or condo buildings (door kind `b`), common ground, and addresses with no house number (land);
5. owner name that cannot be split into a first and last name;
6. the same address twice.

Then ranked, in this order:
1. **owner lives at the house** first (door `occ` = `here`), then owner lives elsewhere;
2. **plain single-family house** before townhome, then mobile home;
3. **newest solar permit month first** (the newest install is likeliest to still be under its loan, lease or PPA);
4. installer company known before unknown; then town and address, so the order is repeatable.

System size is not used: permits don't carry it in our files. The top 500 and the top 10,000 are all owner-lived houses.

## Files

| File | In git | What |
|---|---|---|
| `out/tracerfy-trial-500.csv` | no | top 500: First Name, Last Name, Property Address, City, State, Zip, Mailing Address, Mailing City, Mailing State, Mailing Zip |
| `out/solar-homes-top-10000.csv` | no | top 10,000: Rank + the same ten columns + Solar Permit Month, Permit Source, Installer, Town, Owner Lives Here, Home Kind, Owner As Recorded |
| `out/summary.json` | no | every count below, per town |
| `out/build-tracerfy-list.mjs` | no | the builder (kept beside its output); rerun: `node traverse/business/solarexit-poc/out/build-tracerfy-list.mjs` |

One row per home, primary owner only (the first person named on the county record).

## Counts (built 11 Dec 2026)

| | Homes |
|---|---|
| Doors with a solar permit (20 towns) | 28,141 |
| Kept after the drops | 24,282 (owner lives here 22,981; elsewhere 1,301) |
| Top 500 | permit months Jun 2026 to Nov 2026; 496 with ZIP and mailing address; 208 with installer |
| Top 10,000 | permit months Feb 2023 to Nov 2026; 9,890 with ZIP, 9,892 with mailing address; 4,697 with installer |

Skipped: business/trust/HOA/government 3,685 · duplicate address 63 · no house number 33 · common ground 23 · no owner name 20 ·
name could not be split 20 · panels removed 15.

Top 500 by town: Aurora 146, Boulder 103, Longmont 55, Thornton 43, C. Springs SE 27, Centennial 26, Highlands Ranch 21, C. Springs
NW 17, C. Springs SW 19, C. Springs NE 15, Parker 6, Fountain 6, Black Forest 5, Security-Widefield 5, Monument 4, Franktown 1,
Sedalia 1.

The POC said 27,890 on 30 Nov; the 1 Dec permit refresh brought it to 28,141.

## Where each field comes from

| Field | Source | Date |
|---|---|---|
| Has solar, permit month | `traverse/app/data/rounds/permit-<town>.json` key `s` (built by `data-pipeline/door-territory/permits/`): PPRBD (El Paso towns, Woodland Park), Douglas County open data (Highlands Ranch, Franktown, Sedalia, Larkspur), City of Aurora (CC-BY-SA), City of Boulder (CC0), Longmont via Boulder County (CC BY 4.0), Thornton and Parker records requests, Centennial public search | files built 1 Dec 2026; sources run through 25 Nov to 1 Dec 2026 (Parker 29 Sep, Thornton 8 Oct). Starts: most 2016, Centennial 2018, Aurora Oct 2021, Parker 2023, Longmont Nov 2024 |
| Installer | permit key `si`, company names only | 30 Nov 2026 pass, refreshed 1 Dec |
| Owner name, owner-lives-here, home kind | town door files `traverse/app/data/rounds/<town>.json` (+ `-lookup.json`), from the county parcel layers | door files built Oct to Nov 2026 |
| Property address, city, ZIP | door address; when the owner lives there and the house number matches, the county's mailing line (it carries the direction, e.g. "E 23rd Ave", and the ZIP). Otherwise the town CSV's city/ZIP, or the town's city name with no ZIP | same parcel pulls |
| Mailing address | town CSV `owner_mailing` (`data-pipeline/door-territory/<town>.csv`), used only when that row's owner matches the door's owner exactly | same parcel pulls |

## Cost (Tracerfy, not bought)

Per Matthew's 11 Dec figures: about $0.02 per match with owner name + address.
- Trial: 500 x $0.02 = **about $10** at most (only matches are charged, per Tracerfy's page).
- Top 10,000: **about $200** at most.

## Fact-check log

**Verified**
- The solar signal is the permit `s` key, as the 30 Nov POC used (`permits/README.md`; POC PDF: "homes with a solar permit").
- Every solar-permit door in the 20 towns was found in its town door file (28,141 of 28,141).
- Name order per county, checked by sampling owners in every town: Douglas writes FIRST LAST; El Paso, Adams, Arapahoe, Boulder
  write LAST FIRST; Teller writes "LAST, FIRST". The Douglas part of Aurora (`aurora-douglas.csv`) is read as FIRST LAST.
- Business filter spot-checked: one organisation that got through ("... APPRENTICESHIP PROGRAM") led to more words being added; a
  scan of the 10,000 for organisation words afterwards found only people (Farmer, House, Temple, Carey as surnames).
- Tracerfy (tracerfy.com/how-it-works, read 11 Dec 2026): CSV only; needs address, city, state and owner first and last name, ZIP
  optional; columns are auto-detected and confirmed at upload; $0.02 per hit, no charge for no match.

**Assumed or open**
- **Upload minimum:** Tracerfy's page says 20 records per web batch; a search summary of the same page said 1,000. If the site asks
  for 1,000, upload the first 1,000 rows of the 10,000 file instead (about $20), or use their API, which has no minimum.
- Tracerfy also says "1 credit per lead" on the same page; whether a no-match costs a credit is unclear. Worst case the trial is $10.
- Tracerfy publishes no header template; the ten column names are the ones Matthew gave. Their mapper should pick them up.
- Double surnames in LAST FIRST order ("RAMIREZ RUVALCABA JOSE") come out wrong (first "Ruvalcaba"); there is no reliable way to
  tell them from a middle name. Address matching should still find the home.
- Newest-first puts permits from the last weeks (Oct to Nov 2026) at the top; some may not be installed yet. If that matters, the
  10,000 file can be re-sorted to start a few months back.
- Trusts are dropped as asked. 3,685 homes fall under the business/trust drop; many are family living trusts held by the people who
  live there. They could come back later by pulling the person's name out of the trust name.
- Aurora's permit data is CC-BY-SA (share-alike). For an internal call list it doesn't change anything; flag it before any resale.
- Denver has no solar permit layer, so Denver homes aren't in the pool. Older systems are undercounted where sources start late.

## Scored 5,000 (11 Dec 2026, replaces newest-first for the lookup)

Matthew 11 Dec: pull the 5,000 homes likeliest to want out. Builder: `out/build-solar-score.mjs`; files `out/tracerfy-scored-5000.csv`
(upload) and `out/solar-homes-scored-5000.csv` (rank, score, the reasons, permit month, last sale month). Facts about the house and the
install only, never about the person.

| Signal | Points | Source |
|---|---|---|
| New owner since the solar permit (last market sale month after the permit month); 25 if the install is over 5 years old | 50 / 25 | `moved-<town>.json` (county sale records) |
| Install under 6 months / 6-18 / 18-36 / 3-5 years / older (newer contracts first: contracts run about 10-25 years, Matthew 11 Dec) | 15 / 25 / 18 / 10 / 0 | permit month |
| Weak roof: yearly kWh per kW after shade in the bottom quarter of these homes (1,156 or less) / second quarter (to 1,233) | 20 / 8 | `solar-<town>.json` yk x sf (LiDAR + PVWatts) |
| Recent install (6-18 months) on a weak roof | +10 | both of the above |
| Hail 1 inch or bigger at the house after the permit | 8 | `hail-<town>.json` |
| Re-roof permit after the solar permit (panels came off) | 6 | permit `r` |
| Owner lives elsewhere | -10 | door `occ` |

Reweighted 11 Dec evening for newer contracts: lowest score kept 34; 1,970 new-owner homes in the 5,000 (862 on installs over 5 years old); 3,081 weak roofs; 3,750 of the 5,000 installed 2022 or later. First run's results: all 2,784 new-owner homes made the 5,000 (2,972 sold after the permit
before the person/duplicate filters); 2,394 weak roofs, 492 recent-on-weak, 3,780 with hail, 1,591 re-roofed; lowest score kept 33;
18,507 of the 24,282 homes have roof data. Not used yet: installer out of business (needs a sourced list per company).

## Call list in the app (11 Dec 2026)

The 5,000 scored homes are the **Call list** in the solarexit edition (traverseplatforms.com/tx-5e1f0a3c/), for Revlution's callers. Code:
`traverse/editions/solarexit/` (calls-api.php, calls-page.js, calls.css), put into this edition's build only by `editions/solarexit.cjs`;
the other editions build as before. Data on the server, in `traverse-solarexit-private/calllist/` (never served, not in git):
`homes.json` and `phones.json` (replaced whole by an import) and `calls.log` (every call, append-only; never touched by an import).

- Who: admins, managers, sales reps and **setters** (the role for callers: no prices, quotes, customers or payments). Not technicians.
- Outcomes: no answer, left voicemail, talked (interested / not interested), call back on a date (needs the day), appointment set, wrong
  number (that number is struck for everyone), do not call (the home's numbers are hidden from everyone, for good; no more calls logged).
  Who and when come from the sign-in. Each call also shows on the door card under "Call list".
- A number the lookup flags Do Not Call (registry or litigator column) is never shown and never a Call link; the row says one is held back.
- Nothing is sent: no texts, no emails, no dialer. A call is the caller's own phone (tel: link).

Commands (print counts only):
- `node traverse/editions/solarexit-calls.mjs homes`: after `out/build-solar-score.mjs` (its Door Id column) and a build of the edition
  (`node traverse/editions/build-editions.cjs solarexit`, from traverse/app); then `node traverse/editions/solarexit-calls.mjs upload homes`.
- When the phone lookup comes back: `node traverse/editions/solarexit-calls.mjs phones <results.csv>` (any CSV: matched by street address +
  ZIP, then address + city; every phone column with its type and DNC flags), read the counts it prints, then
  `node traverse/editions/solarexit-calls.mjs upload phones`. Re-running either replaces that file; calls stay.
- Test: `node traverse/app/review-solarexit-calls-1211/tests/calllist-test.mjs` (throwaway install, made-up numbers).
