# Radio stations for the drive-time ad-listening pilot (Peak sponsor leads)

**Update 4 Dec, afternoon: the pilot is built and runs on verbal OKs; see the Pilot section.** Checked Fri 4 Dec 2026, 10:00-10:45 am Mountain (America/Denver). Research only: nothing recorded, nothing sent. Stream checks fetched 1 KB at most (a range request to read the content type) and saved no audio.

## Summary for Matthew

**Under their own terms, none of the stations can be recorded now.** Every big owner's terms limit use to personal, non-commercial listening and forbid copying or downloading. Pulling sponsor leads is a business use, and recording is a copy. So the pilot can't start until a station gives written permission. That leaves three local owners to ask:

| Ask | Station(s) | Why them | Who to ask |
|---|---|---|---|
| 1st | **KDZA 101.9 FM Pueblo / 107.3 FM + 1530 AM (KQSC) Colorado Springs**, classic hits | Locally run (Mountain Radio Group under an LMA with Colorado Radio Marketing). Its website has no general terms of use; the only terms are for its Alexa skill. Its player shows local sponsors. Its Springs office is at 1935 Jamboree Dr, Ste 170, 80920 (Briargate area). | (719) 359-9336, or the form at kdzaradio.com/contact-us; email privacy@kdzaradio.com (the address its terms list) |
| 2nd | **KRDO NewsRadio 105.5 FM / 1240 AM** (news/talk) | Locally owned group (News-Press & Gazette Co.). Talk format means many spots. Its player carries a local law-office sponsor. Its terms forbid it without "prior written consent," which is the opening to ask. | krdo.com, "Contact KRDO" / "Advertise with Us" pages |
| 3rd | **94.3 KILO** (rock, #1 in the Oct 2026 Springs ratings) and sister **KRXP 103.9** (alternative) | Owned by Bahakel, a family group, run locally as Colorado Springs Radio Broadcasters. Has the biggest audience in town. Its terms forbid copying, but an owner this size can say yes. | (719) 633-5456 (station line from kilo943.com); Bahakel legal: RSchwartz@bahakel.com |

**Recommended pilot, once permission is in writing:** KDZA/KQSC plus KRDO NewsRadio, with KILO if Bahakel agrees. Record 6-10 am and 3-7 pm Mountain for 1-2 weekdays.

**Ruled out (one line each):**
- **KVOR 740 AM, KKFM 98.1, KKMG 98.9 Magic, KKPK 92.9, KATC 95.1, KCSF 1300 (Cumulus):** The terms forbid reproducing or downloading, and also "any business use... or high-volume or automated use." It's a national owner, so a local yes is unlikely.
- **KCCY 96.9, KVUU 99.9, KIBT, KKLI, KBPL, KPHT, KCSJ 590 Pueblo (iHeartMedia):** The terms forbid reproducing or downloading without written permission. They also bar using iHeart content for "natural language processing," which covers machine transcription.
- **KILO / KRXP without permission:** The terms say "personal, noncommercial use only" and "You may not... copy, reproduce."
- **KRDO without permission:** The terms say "private, non-commercial purposes" only, with no copying "without our prior written consent."
- **KRCC 91.5 (public radio, Colorado College / CPR):** No ads, only underwriting credits. CPR's terms forbid copying or downloading without written permission. (Its underwriters are local businesses, though: a person could note them by ear.)
- **KBIQ 102.7 (K-Love):** Listener-supported Christian network with no local commercial spots. kbiq.com is now a parked domain.

**Not checked / unclear:** KFCS 1580 AM (listed in a Wikipedia mirror as Regional Mexican, licensee Greeley Broadcasting). I couldn't confirm its format, owner or website from a primary source, so I've left it out. I found no locally owned Spanish-language station in the Springs. Monument/Tri-Lakes has no station of its own. Castle Rock / Denver south metro was not checked; it's last in line and Denver stations are mostly the same iHeart, Audacy and Cumulus groups.

**Two options that need no permission (your call, not mine to choose):**
1. **Listen by ear, no recording.** Someone listens during drive time and writes down the local advertisers. No copy is made, so the website terms don't come into it.
2. **Off-air receiver instead of the web stream.** Website terms govern the website and stream, not a radio tuned to the air signal. Recording off air still copies copyrighted audio, though, and whether transcribing it for an advertiser list is fair use is a legal question I can't answer. I'd treat it as **unclear**, not allowed, until you decide. It would also need a receiver in the Springs (the laptop with a USB radio), because the cloud computer is in an Azure data centre, not in Colorado.

## Pilot (built Fri 4 Dec 2026, TASKS PK-37)

**Permission, as it stands.** Matthew, Fri 4 Dec: "go ahead and run all four on the phone oks alone. I spoke with higher ups directly and
explained what i was doing and they said they would allow it." So all four stations below run on a **verbal OK by phone from station
management, nothing in writing** (his decision). The table above still holds: KRDO's terms ask for "prior written consent" and KILO/KRXP's
terms forbid copying, so a written OK (an email is enough) is worth filing when it comes; put its date or email id in `proof`.

**What runs.** `radio.cjs` on the cloud machine (Jarvis), started by systemd --user `peak-radio.timer`, Monday to Friday at 6:00 am and
3:00 pm America/Denver. Each run is one window (6-10 am or 3-7 pm):

1. **The gate.** `radio-permissions.json` is read at the start and again every 30 seconds. A station is recorded only when its entry has
   `"permitted": true` (that exact value) **and** a non-empty `"proof"`. Only the four stations in `radio-streams.json` can ever be recorded:
   KDZA/KQSC (StreamOn aac), KRDO NewsRadio (ice9 mp3), 94.3 KILO and KRXP 103.9 (StreamTheWorld mp3; KRXP's stream found the same way as
   KILO's, `KRXPFM.mp3`, checked with a 1 KB range request). A missing or broken permissions file records nothing.
2. **Recording.** One ffmpeg per permitted station, stream copied (no re-encoding) into ~10-minute chunks in `~/peak-radio/audio/`
   (mode 700, outside the repo and outside the nightly backups). Generic User-Agent (`LocalSponsorWatch/1.0`). A dropped stream is tried
   again (30 s, doubling to 5 minutes); a station that gives no audio all window is a note in the report, and the others go on.
3. **Text.** As each chunk finishes, whisper.cpp (`~/jarvis/tools/whisper.cpp`, model `ggml-base.en-q5_1.bin`, 2 threads, nice 15) turns it
   to captions, and **the chunk is deleted the moment its transcript is written** (a chunk that can't be read is deleted too; audio is
   never kept). Transcripts: `~/peak-radio/transcripts/<day>/<station>.tsv`, deleted after 14 days.
4. **Finds.** When the window is over and every chunk is text: a keyword sieve ("brought to you by", "call today", "free estimate", "719",
   trades...) picks passages, one haiku pass through the claude CLI (no key in code) names the LOCAL businesses advertising or sponsoring,
   the finders' `blocklist.json` drops chains, and people's names, the stations themselves and news mentions are left out. A business heard
   more than once in a window is one find ("heard 3 times, also on KILO"); across windows the desk merges it like the other finders. They go
   to Suggested through `push.cjs` as type `radio`, with a note like "KRDO NewsRadio, Mon Dec 7, 7:42 am: '<short quote>'". No people-search,
   never Hunter. Each window's finds: `~/peak-radio/finds/` (30 days); the run's summary line: `~/peak-radio/run.log` and the journal.
5. **Disk.** Nothing starts with under 3 GB free, and recording stops if it falls under 3 GB. Audio peaks at about one chunk per station
   (~5-10 MB each); transcripts are ~50 KB per station-hour.

**Speed (measured 4 Dec on this VM, 2 CPUs).** 10 minutes of speech: base.en 108 s (5.5x real time), tiny.en 65 s (9x, more mistakes),
small.en far too slow. Four stations x 4 hours = 16 station-hours a window = ~2.9 hours of transcription, so it keeps up during the window
(about three quarters of both cores); the backlog, if any, drains right after. Ceiling: about 5 stations live, or ~100+ station-hours a day if
left to drain.

**Failures.** A station down, low disk, Claude unavailable, or the desk refusing finds makes the run end "failed", which the overnight
check's line for `peak-radio` shows (it lists every `peak-*.timer`); the run itself carries on for the other stations.

**Switch a station off:** set its `"permitted"` to `false` in `radio-permissions.json` (commit it). A window that is running stops that
station within 30 seconds; the next window skips it.
**Switch a station on (or back on):** `"permitted": true` and a `"proof"` saying where the OK is (e.g. "Email from <station> to Matthew,
7 Dec 2026, subject ..."). Only the four stations in `radio-streams.json` can be switched on; a new station needs its stream added there too.
**Stop everything now:** `systemctl --user stop peak-radio.service` (ends the run, ffmpeg with it; leftover chunks are transcribed and
deleted at the start of the next run). **Stop for good:** `systemctl --user disable --now peak-radio.timer`, then
`rm -rf ~/peak-radio/audio` (and `~/peak-radio/transcripts` if wanted).
**By hand:** `node radio.cjs gate` (who may be recorded and why not); `node radio.cjs window --until 19:00 [--no-push] [--dry-run]`;
`node radio.cjs test-clip <file> --station krdo --at "YYYY-MM-DD HH:MM" --dry-run --show` (a clip you made, nothing recorded).
**Tests:** `node ../../tests/radio-test.cjs` (the gate, a window with stand-in ffmpeg and whisper, low disk, a station down).

## Per-station table

All terms were read on 4 Dec 2026 from the pages named. "Stream works" means the URL answered from this machine with an audio content type on a 1 KB range request.

| Station | Format | Owner (source) | Player page | Direct stream (checked) | Terms that govern | Read | Local spots likely? |
|---|---|---|---|---|---|---|---|
| KVOR 740 AM | News/talk | Cumulus Media (cumulusmedia.com press releases; kvor.com footer) | https://www.kvor.com/player/ | `https://playerservices.streamtheworld.com/api/livestream-redirect/KVORAM.mp3` → 206 audio/mpeg (works) | https://www.kvor.com/terms/ (same text as cumulusmedia.com/terms-of-service/, "UPDATED AS OF AUGUST 11, 2022") | **Not allowed** | Yes, talk format carries local spots, but moot |
| KKFM 98.1 | Classic rock | Cumulus (FCC licensee Radio License Holding CBC, LLC) | not opened | `.../livestream-redirect/KKFMFM.mp3` → 206 audio/mpeg (works) | Cumulus terms | **Not allowed** | Moot |
| KKMG 98.9 Magic | Top 40 | Cumulus (FCC: Radio License Holding CBC, LLC) | not opened | `.../livestream-redirect/KKMGFM.mp3` → 206 audio/mpeg (works) | Cumulus terms | **Not allowed** | Moot |
| KKPK 92.9, KATC 95.1, KCSF 1300 | AC / country / sports | Cumulus | their sites | not probed | Cumulus terms | **Not allowed** | Moot |
| KCCY 96.9 (Y96.9) | Country | iHeartMedia (Radio Online ratings table, Oct 2026) | iheart.com (station ID 349) | `https://stream.revma.ihrhls.com/zc349` → 200 audio/aac (works) | https://www.iheart.com/legal/terms/ → /content/terms-of-use/, "Effective Date: November 18, 2026" | **Not allowed** | Moot |
| KVUU, KIBT, KKLI, KBPL, KPHT, KCSJ 590 | various | iHeartMedia (same table) | iheart.com | not probed | iHeart terms | **Not allowed** | Moot |
| KRDO NewsRadio 105.5 FM / 1240 AM | News/talk | News-Press & Gazette Co. (krdo.com terms) | https://krdo.com/radio/ → listen-live opens https://radio.securenetsystems.net/v5/index.cfm?stationCallSign=KRDO | `https://ice9.securenetsystems.net/KRDOM` → 200 audio/mpeg (works) | https://krdo.com/terms-of-use/, "Updated December 19, 2019" (the player is hosted by SecureNet Systems; its own terms weren't checked) | **Not allowed without consent; ask** | Yes: its player shows a "Law Office of Kevin R. Hancock" sponsor button |
| KILO 94.3 | Rock | Bahakel, as Colorado Springs Radio Broadcasters, Inc. (kilo943.com terms; FCC; ratings table) | https://kilo943.com/listen-live/ (Field59 player) | `https://playerservices.streamtheworld.com/api/livestream-redirect/KILOFM.mp3` → 206 audio/mpeg (works) | https://kilo943.com/terms-of-use/, "Last Updated: 12/17/2020" | **Not allowed without permission; ask** | Yes: on-site sponsorship ("McDivitt Law Firm's Law Frog"); advertise page at kilo943.com/contact/advertise-with-us/ |
| KRXP 103.9 | Alternative | Same as KILO (ratings table) | not opened | not probed | Assumed the same Bahakel terms; **not confirmed** | Ask with KILO | Likely |
| KDZA 1230 AM / 101.9 FM Pueblo; KQSC 1530 AM / 107.3 FM Colorado Springs | Classic hits | "owned by Colorado Radio Marketing and operated by Mountain Radio Group Inc. under a Local Marketing Agreement" (kdzaradio.com Alexa terms) | https://listen.streamon.fm/kdza (Futuri StreamOn) | `https://ais-sa1.streamon.fm/10012_96k.aac` → 200 audio/aac (works) | No site-wide terms found. The footer links only a Privacy Policy, Contest Rules and the "KDZA Radio Alexa Skill Terms of Use" (effective 9 Oct 2026). The StreamOn player links only Futuri's privacy policy. | **Unclear; ask** (the best candidate) | Yes: the player shows Leo's Drains and Discount Motors banners; the advertise page sells a "Drive at 5" sponsorship |
| KRCC 91.5 | Public radio | The Colorado College; site now at cpr.org/krcc | cpr.org/krcc | not probed | CPR terms (cpr.org/privacy-policy/); fetch refused with a 403 from here, so the clause below is from a search excerpt of that page | **Not allowed** | No ads (underwriting only) |
| KBIQ 102.7 | Christian CHR | K-Love (ratings table) | kbiq.com is parked | not probed | n/a | Out | No local spots |
| KFCS 1580 | Regional Mexican (unverified) | Greeley Broadcasting Corp. (Wikipedia mirror only) | not found | not probed | not found | **Unclear, not checked** | Unknown |

### robots.txt (player domains)

- **kvor.com** (Cumulus/SoCast): `User-agent: *` blocks only admin, search, ad-unit and log paths; `Crawl-delay: 1`. The player and terms pages aren't blocked. (robots.txt covers crawlers; it doesn't override the terms.)
- **iheart.com**: blocks AI training crawlers (anthropic-ai, ClaudeBot, GPTBot and others) from the whole site; for `*` it blocks now-playing, search, library and login paths.
- **krdo.com** (Cloudflare managed): "As a condition of accessing this website, you agree to abide by the following content signals"; `User-agent: * Content-Signal: search=yes,ai-train=no,use=reference`, `Allow: /`. It blocks a long list of AI crawlers (ClaudeBot, anthropic-ai, GPTBot, CCBot and others).
- **kilo943.com**: blocks CCBot, ChatGPT-User, GPTBot and Google-Extended; `User-agent: *` is otherwise allowed.
- **kdzaradio.com**: blocks only `/wp-admin/` and the WPForms uploads folder.

### Ratings context

Radio Online, Colorado Springs, October 2026 Trends, persons 12+, Mon-Sun 6a-mid (updated 24 Nov 2026), https://ratings.radio-online.com/cgi-bin/rol.exe/arb233: KILO 6.3, KVUU 5.6, KBIQ 4.2, KRCC 4.2, KIBT 3.5, KCCY 3.3, KRXP 2.8, KKLI 2.1, KBPL 1.4, KDZA 1.4, KPHT 0.5, KCSJ 0.2. Cumulus stations and KRDO aren't in the table, which lists Nielsen subscribers only. KDZA's own advertise page says it ranks "among the Top 10" in Colorado Springs (Sept 2026) and "#1" in Pueblo (Spring 2026), counting subscribing stations.

## Quoted terms (exact text)

### Cumulus Media (KVOR, KKFM, KKMG, KKPK, KATC, KCSF)
Source: https://www.kvor.com/terms/ and https://www.cumulusmedia.com/terms-of-service/, "UPDATED AS OF AUGUST 11, 2022", read 4 Dec 2026.

- Scope: "This site or application is owned or managed by Cumulus Media Inc. or one of its subsidiaries ... which includes, without limitation, quality entertainment brands such as broadcast and Internet radio stations ... each of which operates or manages one or more websites or applications (each a "Cumulus Site,"...)"
- "Cumulus provides this Cumulus Site and related services for your personal non‐commercial use only"
- "Except as we specifically agree in writing, no Content from any Cumulus Site may be used, reproduced, transmitted, distributed or otherwise exploited in any way other than as part of any Cumulus Site ... Any business use, "re‐mailing" or high‐volume or automated use of any Cumulus Site is prohibited."
- "Any software that is made available ... including applications, podcasts, audio streaming, or video streaming ... Your use of the Software is limited to private, non‐commercial use"
- "You may not, and agree that you will not, reproduce, download, license, publish, enter into a database, display, modify, create derivative works from, transmit, post, distribute or perform publicly by any means, method, or process now known or later developed ... any Intellectual Property, information, software or products obtained from or through this Cumulus Site, in whole or in part, without the express written permission of Cumulus."

### iHeartMedia (KCCY, KVUU, KIBT, KKLI, KBPL, KPHT, KCSJ)
Source: https://www.iheart.com/legal/terms/ (redirects to /content/terms-of-use/), "Effective Date: November 18, 2026", read 4 Dec 2026.

- §5: "Obtain or attempt to obtain any materials or information through any means not intentionally made available through this iHeart Site"
- §14: "Any software that is made available ... including applications, podcasts, audio streaming, or video streaming ("iHeart Software"), is owned by iHeart ... Your use of the iHeart Software is subject to a limited, revocable, license to use the iHeart Software for your private, non-commercial use."
- AI clause: "You also agree not to use, nor to authorize the use of, any Intellectual Property ... (i) to create, train ... and/or improve any generative or other artificial intelligence and/or machine learning models, applications, systems or technologies ... (e.g., machine learning, generative technology, data mining, cognitive computing, natural language processing ...) ("AI Technology"); (ii) to create, generate, edit, reproduce, translate, copy ... any iHeart IP & Data ... (iv) to extract, scrape, harvest or collect any iHeart IP & Data for use in connection with AI Technology"
- "You may not, and agree that you will not, reproduce, download, license, publish, enter into a database, display, modify, create derivative works from, transmit, post, distribute or perform publicly by any means, method, or process now known or later developed ... any Intellectual Property, in whole or in part, without the express written permission of iHeart."

### KRDO NewsRadio (News-Press & Gazette Co.)
Source: https://krdo.com/terms-of-use/, "Updated December 19, 2019", read 4 Dec 2026.

- "This website at www.krdo.com/ ... is owned and operated by a subsidiary or affiliate of News-Press & Gazette Company ... The following terms of use ("Terms") govern your use of our Website on any platform and in any format."
- "You will not manipulate this Website by any means, including but not limited to the use of bots, botnets, automated scripts, or other automated or electronic means."
- "You will not circumvent, disable, or otherwise interfere with security-related features of the Website or any features that prevent or restrict use or copying of any content"
- "You will use this Website only for private, non-commercial purposes."
- "Except as explicitly permitted by these Terms or the functionality of this Website, NPG Content may not be used, copied, reproduced, distributed, transmitted, broadcast, displayed, sold, licensed, modified, adapted, sideloaded, used in derivative works, or otherwise exploited for any other purposes whatsoever without our prior written consent."

### 94.3 KILO (Bahakel)
Source: https://kilo943.com/terms-of-use/, "Last Updated: 12/17/2020", read 4 Dec 2026.

- "This Site is provided to you by KILO-FM ("we," "us" or the "Station"), a Bahakel station. ... BY VIEWING, BROWSING, ACCESSING OR USING THIS SITE, THROUGH AUTOMATED PROCESSES OR OTHERWISE, YOU AGREE TO BE LEGALLY BOUND BY THESE TERMS OF USE."
- "Unless otherwise specified, the Site is intended for your personal, noncommercial use only. You may not modify, copy, reproduce, republish, upload, post, transmit or distribute in any way any Content or material, including code or software, from the Site. You may download material from the Site and may use the Site for your personal, non-commercial use only, provided you keep intact all copyright and other proprietary notices."
- "no Associated Press materials nor any portion thereof may be stored in a computer except for personal and non-commercial use."
- Copyright agent: "Russell J. Schwartz, Senior Vice President/General Counsel, Bahakel Communications, One Television Place, Charlotte, NC 28232 or by email to RSchwartz@bahakel.com"

### KDZA / KQSC (Mountain Radio Group)
Source: https://www.kdzaradio.com/alexa-terms/, "Effective Date: October 9, 2026", read 4 Dec 2026. These are the only terms on the site, and they cover the Alexa skill, not the website or the StreamOn player.

- "KDZA Radio is owned by Colorado Radio Marketing and operated by Mountain Radio Group Inc. under a Local Marketing Agreement (LMA)."
- "The KDZA Radio Alexa Skill is provided for personal, non-commercial use only. The skill may not be used for unauthorized commercial redistribution, rebroadcasting, or other purposes that violate applicable laws or the rights of KDZA Radio or third parties."
- Website footer, "CONTACT & LEGAL": only "Privacy Policy", "General Contest Rules", "KDZA Radio Alexa Skill Terms of Use". The StreamOn player page (listen.streamon.fm/kdza) links only https://futurimedia.com/futuri-privacy-policy/; futurimedia.com/terms-of-use returned 404.
- My read: there are no terms covering the stream, but the station clearly means its audio for personal listening. Treat it as **unclear** and get a written yes before recording.

### KRCC / Colorado Public Radio
Source: https://www.cpr.org/privacy-policy/ ("Privacy Policy & Terms of Service"). Fetches from this machine got 403, so this wording is from the search-engine excerpt of that page on 4 Dec 2026 and isn't independently confirmed: "Except as otherwise provided in these Terms, you may not use, copy, reproduce, distribute, republish, download, modify, display, post or transmit Content or Trademarks in any form or by any means without our express prior written permission."

## Fact-check log

- **Verified from primary pages, 4 Dec 2026:** the Cumulus terms (cumulusmedia.com and kvor.com/terms, same text); iHeart terms (iheart.com); KRDO terms; KILO terms; KDZA Alexa terms, contact page and advertise page; robots.txt for kvor.com, iheart.com, krdo.com, kilo943.com and kdzaradio.com; the stream content types (1 KB range requests, nothing kept).
- **Owners:** Cumulus is from cumulusmedia.com and the kvor.com footer. iHeart, Bahakel/CSRB and K-Love are from the Radio Online ratings table (Oct 2026) plus the station terms pages. KDZA is from its own Alexa terms. KCCY's iHeart stream ID (349) is from iHeart's public station API.
- **Not verified:** the KRCC/CPR wording (403 here, search excerpt only); KFCS's format and owner (Wikipedia mirror only, left out); KRXP's terms (assumed the same as KILO's); SecureNet Systems' and Futuri StreamOn's own terms (not found or not checked).
- **Not legal advice:** the reads above apply the stations' own terms strictly, as asked. Whether off-air recording for an advertiser list is fair use is left open.
