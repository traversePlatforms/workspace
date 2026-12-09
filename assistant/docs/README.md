# Documents

Every PDF and document made for each company, for Matthew to review. One section each for Peak Pickleball, Traverse, Sixfold, Surge and
Personal, sorted into folders, newest first in each, with a title, a date, a one-line note and a status where the file says one.

Matthew 9 Dec 2026: "with my homepage for each company we should just have another section that is PDF/Documents. Where I can review all
the pdfs and documents we've made for each company. Organized appropriately and what note." Then: "yes add the personal page".

## Where it is

- **https://traverseplatforms.com/docs-6c1f4e/** (Matthew only). `?c=peak`, `?c=traverse`, `?c=sixfold`, `?c=surge`, `?c=personal`.
- Tiles: Documents on the Traverse, Sixfold and Surge pages of the Traverse home (`/home-bb5624/traverse/`, `sixfold/`, `surge/`), Personal
  documents on the Traverse home itself (`/home-bb5624/`), and Documents on Matthew's Peak home (`/peak-desk-28d38d/home/`).
- Sign-in: its own code, in `~/.ssh/docs-code.txt` on the cloud machine (never in git, never printed; the server holds only its hash). From
  the Peak home no code is needed: the tile asks the desk for a one-use handoff (`homedocs` in `desk-qr.php`, Matthew's login only, 60
  seconds, signed under its own label) and posts it here. Peak's staff get no tile, and the desk refuses them a handoff (403).

## How it is built

`docs-index.mjs` reads the git-tracked files, picks the documents, groups a PDF with the page or Markdown it was made from, and writes
`index.json`. Markdown is rendered to a page here (marked, from `~/jarvis/tools/md2pdf`). Then it uploads only what changed to
`docs-private/` beside `public_html` (0700; files 0600), removes copies of files no longer listed, and checks the index's md5.

| Company | Folders read |
|---|---|
| Peak Pickleball | `matthew/clients/peak-pickleball/`, `matthew/peak-pickleball-sponsorship/` (documents only), `surge/clients/peak-pickleball/` (training packets made for Peak) |
| Traverse | `traverse/` |
| Sixfold | `sixfold/` |
| Surge | `surge/` (not Peak's packets) |
| Personal | `personal/` |

**Never listed** (checked on the path before a file is opened): `surge/brand/notes/` (RESTRICTED and Tier 1), `personal/pay/`, finance
(folders and files), anything under a codes, keys or secrets path, `.env`, people-search and private lists (`commercial/out/`, the door
territory owner lists, `traverse/data-pipeline/`), data exports (`data/` folders), the Desktop SURGE folder. Also left out as not documents:
code, tests, builds, app and website pages, READMEs and templates, `_part-` pieces of other PDFs, backup copies, J.A.R.V.I.S. instructions.
Any file whose text looks like it holds a code, password, token or key (by pattern, or a value from the `~/.ssh` codes and key files,
read and never printed) is left out with its whole group.

**Folders**: a folder name decides first (training, research, audits and comparisons, mail), then the file's own name, then its folder's
name: Agreements & contracts, Proposals & quotes, Plans, Training, How-to guides, Questions & asks, Reports & reviews, Research & lists,
Marketing & social, Brand, Website copy, Letters & emails, Meetings & notes, Operations, Other documents. Anything in a `_superseded/`,
`_archive*/` or `retired/` folder goes to **Superseded**, at the bottom, closed.

**Status**: only what the file says: Superseded (its folder or first lines), Draft (DRAFT or PREVIEW in the name or title, or "not sent" in
its first lines), Sent ("Status: sent", "sent on ..." or a `sent/` folder), Current ("Status: current/final/live/approved"). Otherwise blank.

**Date**: the date in the file's name (a month alone shows as the month), else the day it was first committed.

## Keep it current

```
node assistant/docs/docs-index.mjs            # rebuild and upload what changed
node assistant/docs/docs-index.mjs --dry      # counts per company and folder, nothing sent
node assistant/docs/docs-index.mjs --list     # every item: company, folder, status, date, files, path, title, note
node assistant/docs/docs-index.mjs --skipped  # what was left out and why (paths only)
node assistant/docs/docs-index.mjs --gate     # also (re)upload the gate and write config.php from ~/.ssh/docs-code.txt
node assistant/docs/tests/docs-test.mjs       # the tests (a local build and the gate on PHP's own server; nothing uploaded)
```

It runs every hour at :40 (Colorado time) on the cloud machine (nightly until 9 Dec) (`docs-index.timer`, a systemd user timer; the unit files are in
`assistant/docs/systemd/`). A new PDF or document shows up after its commit and the next run; run it by hand to see it at once.

9 Dec 2026 (Matthew: "add jarvis to the peak homepage for everyone ... Every application should have access to jarvis"): a blue J.A.R.V.I.S. button on the gate page opens Matthew's own J.A.R.V.I.S. app (/a-e018bb82/jarvis/); Documents is his alone, so there is no separate chat here. The Traverse home has the same button.

## Peak signed agreements (9 Dec 2026)

Matthew: "Put it in our peak home page pdf sections". Every final Peak sponsorship agreement (signed, and countersigned when Peak countersigns) is listed under Peak, Agreements & contracts, status **Signed**, with the amount, who signed and countersigned, and when. The PDFs never pass through git or this machine: the server lists them (peak-desk-data/deals/contracts.json, state signed, proposal not removed) and each run copies them server to server into docs-private/files/signed/ (0600), removing any no longer listed. A new one shows within the hour.
