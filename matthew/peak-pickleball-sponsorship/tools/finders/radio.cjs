#!/usr/bin/env node
/* Peak desk: the drive-time radio pilot (TASKS PK-37, 4 Dec 2026; Brandon via Matthew: reach local businesses that already advertise).
   One run = one weekday window (6-10 am or 3-7 pm Colorado time), started by the VM's peak-radio.timer:
     1. records each PERMITTED station (radio-permissions.json: permitted true AND a proof; only the four in radio-streams.json) with one
        ffmpeg each, stream copied into ~10-minute chunks in a private folder outside the repo and outside every backup (~/peak-radio);
     2. turns each finished chunk into text on this machine (whisper.cpp, base.en) and DELETES THE AUDIO as soon as its transcript is written:
        audio is never kept (a chunk ffmpeg cannot read is deleted too). Transcripts are kept 14 days, then deleted;
     3. once the window is over and every chunk is text: a keyword sieve picks the passages that sound like spots or sponsor reads, one cheap
        Claude pass (haiku, the claude CLI, no key here) names the LOCAL businesses in them, and push.cjs files them under Suggested on the
        desk (type 'radio'), where Claire keeps or rejects each one. Business names only, never a person; no people-search, never Hunter.
   A station that is down is a note in the report, never the end of the others. Free disk under 3 GB: nothing starts, or recording stops.
     node radio.cjs window [--until HH:MM | --for SECS] [--no-push] [--dry-run]   the timer's run (no --until: the window it is in, or nothing)
     node radio.cjs gate                                                which stations may be recorded now, and why not
     node radio.cjs test-clip <audio file> [--station id] [--at "YYYY-MM-DD HH:MM"] [--dry-run] [--no-push]
                                                                        transcribe + find from a clip you made (no recording at all)
   Env for tests: RADIO_HOME, RADIO_PERMS, RADIO_STREAMS, RADIO_FFMPEG, RADIO_WHISPER, RADIO_MODEL, RADIO_MIN_FREE_GB, RADIO_TICK_MS. */
'use strict';
const fs = require('fs'), path = require('path');
const { spawn } = require('child_process');
const L = require('./lib.cjs');

const HOME = process.env.RADIO_HOME || path.join(process.env.HOME, 'peak-radio');
const AUDIO = path.join(HOME, 'audio'), WORK = path.join(HOME, 'work'), TRANS = path.join(HOME, 'transcripts');
const PERMS = process.env.RADIO_PERMS || path.join(L.HERE, 'radio-permissions.json');
const STREAMS = process.env.RADIO_STREAMS || path.join(L.HERE, 'radio-streams.json');
const FFMPEG = process.env.RADIO_FFMPEG || 'ffmpeg';
const WDIR = path.join(process.env.HOME, 'jarvis/tools/whisper.cpp');
const WHISPER = process.env.RADIO_WHISPER || path.join(WDIR, 'build/bin/whisper-cli');
const MODEL = process.env.RADIO_MODEL || path.join(WDIR, 'models/ggml-base.en-q5_1.bin');   /* measured 4 Dec: 10 min of speech in 108 s on 2 threads (5.5x real time) */
const MIN_FREE = Number(process.env.RADIO_MIN_FREE_GB || 3) * 1e9;
const TICK = Number(process.env.RADIO_TICK_MS || 30000);
const CHUNK_S = 600, KEEP_DAYS = 14;
const WINDOWS = [[6, 10], [15, 19]];   /* Colorado time, Monday to Friday (radio-stations.md: the drive-time windows) */

const argv = process.argv.slice(2), has = f => argv.includes(f), val = f => { const i = argv.indexOf(f); return i >= 0 ? argv[i + 1] : null; };
const log = m => console.log(new Date().toLocaleTimeString('en-US', { timeZone: 'America/Denver', hour12: false }) + ' ' + m);
const sleep = L.sleep;

/* ---------- THE GATE ---------- */
/* the stations that may be recorded: in radio-streams.json AND permitted === true AND a non-empty proof. Anything else: not recorded. */
function gate(permsFile = PERMS, streamsFile = STREAMS) {
    const perms = L.readJson(permsFile, null), streams = L.readJson(streamsFile, null);
    const out = { allowed: [], refused: [] };
    if (!perms || !Array.isArray(perms.stations) || !streams || !Array.isArray(streams.stations)) { out.error = 'radio-permissions.json or radio-streams.json missing or unreadable: nothing is recorded'; return out; }
    for (const s of streams.stations) {
        const p = perms.stations.find(x => x && x.id === s.id);
        if (!p) out.refused.push({ id: s.id, why: 'not in radio-permissions.json' });
        else if (p.permitted !== true) out.refused.push({ id: s.id, why: 'permitted is not true' });
        else if (typeof p.proof !== 'string' || p.proof.trim().length < 5) out.refused.push({ id: s.id, why: 'no proof saved' });
        else if (!/^https:\/\//.test(String(s.url || ''))) out.refused.push({ id: s.id, why: 'no stream address' });
        else out.allowed.push({ ...s, name: p.name || s.name });
    }
    for (const p of perms.stations) if (p && p.id && !streams.stations.some(s => s.id === p.id)) out.refused.push({ id: p.id, why: 'not one of the stations in radio-streams.json' });
    return out;
}

/* ---------- time (Colorado) ---------- */
function nowParts(d = new Date()) {
    const f = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Denver', weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
    const p = Object.fromEntries(f.formatToParts(d).map(x => [x.type, x.value]));
    return { dow: p.weekday, y: +p.year, mo: +p.month, d: +p.day, h: +p.hour, mi: +p.minute, s: +p.second };
}
/* seconds until HH:MM today in Colorado (negative if past) */
function secsUntil(hh, mm) { const n = nowParts(); return (hh * 3600 + mm * 60) - (n.h * 3600 + n.mi * 60 + n.s); }
function currentWindow() {
    const n = nowParts(); if (n.dow === 'Sat' || n.dow === 'Sun') return null;
    for (const [a, b] of WINDOWS) if (n.h >= a && n.h < b) return { start: a, end: b, label: a < 12 ? 'am' : 'pm' };
    return null;
}
/* a chunk name kdza-20261207-074200.mp3 -> its Colorado wall-clock start (as a naive UTC Date: only ever formatted, never converted) */
function chunkStart(file) {
    const m = path.basename(file).match(/-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d)\.[a-z0-9]+$/i); if (!m) return null;
    return new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]));
}
const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function heardAt(t) {   /* "Mon Dec 7, 7:42 am" */
    const h = t.getUTCHours(), mi = String(t.getUTCMinutes()).padStart(2, '0');
    return `${DOW[t.getUTCDay()]} ${MON[t.getUTCMonth()]} ${t.getUTCDate()}, ${((h + 11) % 12) + 1}:${mi} ${h < 12 ? 'am' : 'pm'}`;
}
const isoDay = t => t.toISOString().slice(0, 10);

function freeBytes(dir) { try { const s = fs.statfsSync(dir); return s.bavail * s.bsize; } catch { return Infinity; } }
function ensureDirs() { for (const d of [HOME, AUDIO, WORK, TRANS]) fs.mkdirSync(d, { recursive: true, mode: 0o700 }); try { fs.chmodSync(HOME, 0o700); } catch { } }

/* ---------- transcription ---------- */
function run(cmd, args, timeoutMs) {
    return new Promise(done => {
        let err = ''; const p = spawn(cmd, args, { stdio: ['ignore', 'ignore', 'pipe'] });
        p.stderr.on('data', b => { err = (err + b).slice(-2000); });
        const t = setTimeout(() => { try { p.kill('SIGKILL'); } catch { } }, timeoutMs);
        p.on('error', e => { clearTimeout(t); done({ code: -1, err: String(e.message) }); });
        p.on('close', code => { clearTimeout(t); done({ code, err }); });
    });
}
function parseSrt(txt) {
    const out = [];
    for (const b of String(txt).split(/\r?\n\r?\n/)) {
        const m = b.match(/(\d\d):(\d\d):(\d\d)[,.](\d+)\s*-->[^\n]*\n([\s\S]*)/); if (!m) continue;
        const text = m[5].replace(/\s+/g, ' ').trim();
        if (!text || /^[\[(][^\])]*[\])]$/.test(text) || /^[♪\s.]*$/.test(text)) continue;   /* [Music], (applause), ♪ */
        out.push({ off: +m[1] * 3600 + +m[2] * 60 + +m[3], text });
    }
    /* whisper's loop on music: the same line over and over is kept once */
    return out.filter((x, i) => i === 0 || x.text !== out[i - 1].text);
}
/* one chunk -> transcript lines; the audio is deleted whatever happens (never kept). Returns {lines, ok, why} */
async function transcribe(file, station) {
    const start = chunkStart(file); const base = path.join(WORK, path.basename(file).replace(/\.[^.]+$/, ''));
    const wav = base + '.wav'; let res = { lines: [], ok: false, why: '' };
    try {
        const a = await run(FFMPEG, ['-nostdin', '-v', 'error', '-y', '-i', file, '-ar', '16000', '-ac', '1', '-c:a', 'pcm_s16le', wav], 10 * 60000);
        if (a.code !== 0 || !fs.existsSync(wav)) { res.why = 'ffmpeg could not read it: ' + a.err.slice(-160); return res; }
        const w = await run('nice', ['-n', '15', WHISPER, '-m', MODEL, '-t', '2', '-l', 'en', '-np', '-osrt', '-of', base, '-f', wav], 40 * 60000);
        if (w.code !== 0 || !fs.existsSync(base + '.srt')) { res.why = 'whisper stopped (exit ' + w.code + '): ' + w.err.slice(-160); return res; }
        const lines = parseSrt(fs.readFileSync(base + '.srt', 'utf8')).map(x => ({ t: new Date(start.getTime() + x.off * 1000), text: x.text, station }));
        /* the transcript: transcripts/<day>/<station>.tsv, one line per caption, "HH:MM:SS<TAB>text" (Colorado time) */
        if (lines.length) {
            const f = path.join(TRANS, isoDay(start), station + '.tsv'); fs.mkdirSync(path.dirname(f), { recursive: true, mode: 0o700 });
            fs.appendFileSync(f, lines.map(x => x.t.toISOString().slice(11, 19) + '\t' + x.text.replace(/\t/g, ' ')).join('\n') + '\n', { mode: 0o600 });
        }
        res = { lines, ok: true, why: '' }; return res;
    } finally {
        for (const f of [file, wav, base + '.srt']) try { fs.unlinkSync(f); } catch { }   /* NEVER keep audio */
    }
}

/* ---------- the finds ---------- */
const SIEVE = /\b(brought to you by|sponsored by|presented by|sponsor\w*|powered by|in partnership with|call (us|today|now|them)|give us a call|visit (us|our|them)|stop (by|in)|come (in|see|on down)|located (at|on|in)|locations?|dot com|\.com|online at|free (estimate|quote|consultation|inspection)|family[- ]owned|locally owned|veteran[- ]owned|serving (colorado|the springs|pueblo|southern colorado)|since (19|20)\d\d|seven one nine|719|financing|sale|grand opening|now open|open (daily|every|today|seven|late)|schedule (your|an|a)|appointment|showroom|law (firm|office|offices)|attorney|injury|dental|dentist|clinic|plumbing|heating|cooling|roofing|auto|tires?|collision|brewing|brewery|restaurant|grill|furniture|mattress|jewel\w*|realty|real estate|insurance|credit union|bank|chiropract\w*|med ?spa|salon|landscap\w*|drains?|motors|dealership)\b/i;

function passages(lines) {
    const by = new Map(); for (const x of lines) { if (!by.has(x.station)) by.set(x.station, []); by.get(x.station).push(x); }
    const out = [];
    for (const [station, ls] of by) {
        ls.sort((a, b) => a.t - b.t); let cur = null;
        ls.forEach((x, i) => {
            if (!SIEVE.test(x.text)) return;
            const a = Math.max(0, i - 2), b = Math.min(ls.length - 1, i + 3);
            if (cur && a <= cur.b + 1) cur.b = Math.max(cur.b, b); else { if (cur) out.push(cur); cur = { station, ls, a, b }; }
        });
        if (cur) out.push(cur);
    }
    return out.map(p => ({ station: p.station, t: p.ls[p.a].t, text: p.ls.slice(p.a, p.b + 1).map(x => x.text).join(' ').slice(0, 900) }));
}

function extract(lines, names) {
    const ps = passages(lines); const rep = { passages: ps.length, aiFailed: 0, finds: [] };
    const bl = L.blocklist(); const seen = new Map();
    const callLetters = /\b(K[A-Z]{3}|newsradio|news radio|classic hits)\b/i;
    for (let a = 0; a < ps.length; a += 30) {
        const chunk = ps.slice(a, a + 30);
        const rows = chunk.map((p, i) => ({ i, station: names[p.station] || p.station, text: p.text }));
        const prompt = `These are passages machine-transcribed from Colorado Springs area radio stations (spelling may be off). Pick out the LOCAL businesses that ADVERTISE or SPONSOR in them: a commercial spot, a "brought to you by" or "sponsored by" read, a sponsored segment, a live read. Local means an independent or regional business in or around Colorado Springs, Pueblo, Monument, Fountain, Woodland Park or Castle Rock (a local franchise location named with its town counts).
Place names transcription often garbles here: Pikes Peak, Briargate, Fountain, Monument, Manitou Springs, Cheyenne Mountain, Academy Boulevard, Powers, Woodmen, Pueblo, Falcon, Peyton.
Leave out: national or international chains and brands, the radio station itself and its shows, other media, government, the military, schools and colleges, political ads, businesses only mentioned in a news story (not advertising), and any person: a business name only, never a person's name on its own (a business named after a person, like "Law Office of Jane Roe", is a business and is fine).
For each: {"i": row number, "name": the business name as heard (fix obvious transcription spelling only when sure), "quote": the shortest line that shows it advertising, at most 15 words, copied from the text, "why": at most 6 plain words (for example "spot, free estimates, Fountain")}.
Answer with JSON only, a list (empty if none): [{"i":0,"name":"...","quote":"...","why":"..."}]
Rows:
${JSON.stringify(rows)}`;
        const ans = L.jsonFrom(L.askClaude(prompt));
        if (!Array.isArray(ans)) { rep.aiFailed += chunk.length; continue; }
        for (const v of ans) {
            const i = Number(v && v.i); if (!(i >= 0 && i < chunk.length)) continue;
            const p = chunk[i]; const name = L.cleanName(String(v.name || '').trim()).slice(0, 90);
            if (name.length < 3 || callLetters.test(name) || !L.keepFind(name, '', names[p.station] || '', '', bl)) continue;
            const key = L.normKey(name, '');
            const quote = String(v.quote || '').replace(/['"]/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);
            if (seen.has(key)) { const f = seen.get(key); f.n++; f.st.add(names[p.station] || p.station); continue; }
            seen.set(key, { name, p, quote, why: String(v.why || '').trim().slice(0, 60), n: 1, st: new Set([names[p.station] || p.station]) });
        }
    }
    for (const f of seen.values()) {
        const sname = names[f.p.station] || f.p.station;
        let note = `${sname}, ${heardAt(f.p.t)}: '${f.quote}'`;
        if (f.n > 1) note += ` (heard ${f.n} times${f.st.size > 1 ? ', also on ' + [...f.st].filter(s => s !== sname).join(', ') : ''})`;
        rep.finds.push({ name: f.name, site: '', type: 'radio', link: '', note: note.slice(0, 290), src: 'Radio: ' + sname,
            why: f.why || 'Advertises on local radio', date: isoDay(f.p.t), finder: 'radio' });
    }
    return rep;
}

/* ---------- cleanup ---------- */
function cleanup() {
    const cut = Date.now() - KEEP_DAYS * 86400000;
    try { for (const d of fs.readdirSync(TRANS)) { const t = Date.parse(d + 'T12:00:00Z'); if (t && t < cut) fs.rmSync(path.join(TRANS, d), { recursive: true, force: true }); } } catch { }
    try { for (const f of fs.readdirSync(WORK)) fs.rmSync(path.join(WORK, f), { force: true }); } catch { }
}

/* ---------- the window run ---------- */
async function windowRun() {
    ensureDirs(); cleanup();
    const rep = { day: L.today(), window: null, stations: {}, refused: [], chunks: 0, transcribed: 0, badChunks: 0, lines: 0, lowDisk: false, finds: [], pushed: null, problems: [] };
    let endS;
    if (val('--for')) { endS = Number(val('--for')); rep.window = 'for ' + endS + ' s'; }   /* tests */
    else if (val('--until')) { const [hh, mm] = val('--until').split(':').map(Number); endS = secsUntil(hh, mm); rep.window = 'until ' + val('--until'); }
    else { const w = currentWindow(); if (!w) { log('outside the drive-time windows (weekdays 6-10 am, 3-7 pm Colorado time): nothing to do'); return { rep, code: 0 }; } endS = secsUntil(w.end, 0); rep.window = w.label; }
    const endAt = Date.now() + Math.max(0, endS) * 1000;
    const g = gate(); rep.refused = g.refused; if (g.error) rep.problems.push(g.error);
    log(`window ${rep.window}: ${g.allowed.length} station(s) permitted (${g.allowed.map(s => s.id).join(', ') || 'none'}); refused: ${g.refused.map(r => r.id + ' (' + r.why + ')').join(', ') || 'none'}`);
    const names = {}; for (const s of (L.readJson(STREAMS, { stations: [] }).stations || [])) names[s.id] = s.name; for (const s of g.allowed) names[s.id] = s.name;

    const rec = new Map();   /* id -> {proc, starts, fails, lastErr, stopped} */
    let stopAll = false;
    if (freeBytes(HOME) < MIN_FREE) { rep.lowDisk = true; stopAll = true; rep.problems.push('free disk under ' + (MIN_FREE / 1e9) + ' GB: nothing recorded'); log(rep.problems.at(-1)); }

    function startStation(s) {
        const r = rec.get(s.id) || { proc: null, starts: 0, fails: 0, lastErr: '', stopped: false, nextTry: 0 }; rec.set(s.id, r);
        const secs = Math.floor((endAt - Date.now()) / 1000); if (secs < 20 || stopAll || r.stopped) return;
        r.starts++; let err = '';
        const args = ['-nostdin', '-hide_banner', '-loglevel', 'error', '-user_agent', L.UA,
            '-reconnect', '1', '-reconnect_streamed', '1', '-reconnect_on_network_error', '1', '-reconnect_delay_max', '30', '-rw_timeout', '30000000',
            '-i', s.url, '-vn', '-map', '0:a:0', '-c', 'copy', '-t', String(secs),
            '-f', 'segment', '-segment_time', String(CHUNK_S), '-segment_format', s.format || 'mp3', '-reset_timestamps', '1', '-strftime', '1',
            path.join(AUDIO, s.id + '-%Y%m%d-%H%M%S.' + (s.ext || 'mp3'))];
        const p = spawn(FFMPEG, args, { stdio: ['ignore', 'ignore', 'pipe'], env: { ...process.env, TZ: 'America/Denver' } });
        r.proc = p; p.stderr.on('data', b => { err = (err + b).slice(-600); });
        p.on('error', e => { err += e.message; });
        p.on('close', code => {
            r.proc = null;
            if (Date.now() < endAt - 20000 && !stopAll && !r.stopped) {
                r.fails++; r.lastErr = (err.trim().split('\n').pop() || 'exit ' + code).slice(0, 200);
                const wait = Math.min(300000, 30000 * 2 ** Math.min(r.fails - 1, 4)); r.nextTry = Date.now() + wait;
                log(`${s.id}: stream stopped (${r.lastErr}); trying again in ${Math.round(wait / 1000)} s`);
            }
        });
    }
    if (!stopAll) for (const s of g.allowed) startStation(s);

    const doneChunks = () => {
        let files = []; try { files = fs.readdirSync(AUDIO).filter(f => !f.startsWith('.')).sort(); } catch { }
        const open = new Set();
        for (const [id, r] of rec) if (r.proc) { const mine = files.filter(f => f.startsWith(id + '-')); if (mine.length) open.add(mine[mine.length - 1]); }
        return files.filter(f => !open.has(f) && chunkStart(f) && Date.now() - fs.statSync(path.join(AUDIO, f)).mtimeMs > 3000);
    };
    const lines = []; let busy = false;
    async function pump() {
        if (busy) return; busy = true;
        try {
            for (let f; (f = doneChunks()[0]);) {
                const id = f.split('-')[0]; const full = path.join(AUDIO, f);
                const size = fs.statSync(full).size; rep.chunks++; (rep.stations[id] ||= { chunks: 0, minutes: 0 }).chunks++;
                if (size < 20000) { try { fs.unlinkSync(full); } catch { } rep.badChunks++; continue; }   /* a stub from a dropped connection */
                const t0 = Date.now(); const r = await transcribe(full, id);
                if (!r.ok) { rep.badChunks++; log(`${f}: ${r.why} (audio deleted)`); continue; }
                rep.transcribed++; rep.lines += r.lines.length; lines.push(...r.lines);
                log(`${f}: ${r.lines.length} lines in ${Math.round((Date.now() - t0) / 1000)} s; audio deleted`);
            }
        } finally { busy = false; }
    }

    /* the watch: disk, the gate (a station switched off stops within a tick), restarts, transcription */
    while (true) {
        const free = freeBytes(HOME);
        if (free < MIN_FREE && !stopAll) { stopAll = true; rep.lowDisk = true; rep.problems.push('free disk fell under ' + (MIN_FREE / 1e9) + ' GB: recording stopped'); log(rep.problems.at(-1)); for (const r of rec.values()) if (r.proc) r.proc.kill('SIGINT'); }
        if (!stopAll && Date.now() < endAt) {
            const now = gate(); const ok = new Set(now.allowed.map(s => s.id));
            for (const [id, r] of rec) if (!ok.has(id) && !r.stopped) { r.stopped = true; if (r.proc) r.proc.kill('SIGINT'); log(`${id}: switched off in radio-permissions.json: stopped`); }
            for (const s of g.allowed) { const r = rec.get(s.id); if (r && !r.proc && !r.stopped && Date.now() >= r.nextTry) startStation(s); }
        }
        await pump();
        const recording = [...rec.values()].some(r => r.proc);
        if (!recording && (Date.now() >= endAt - 20000 || stopAll || g.allowed.length === 0 || [...rec.values()].every(r => r.stopped)) && !doneChunks().length) break;
        await sleep(TICK);
    }

    for (const s of g.allowed) {
        const r = rec.get(s.id) || {}; const st = (rep.stations[s.id] ||= { chunks: 0 });
        st.restarts = Math.max(0, (r.starts || 0) - 1); if (r.lastErr) st.lastError = r.lastErr;
        if (!st.chunks && !r.stopped && !rep.lowDisk) { st.down = true; rep.problems.push(`${s.name}: no audio this window (${r.lastErr || 'nothing came'})`); }
    }
    const found = extract(lines, names); rep.passages = found.passages; rep.aiFailed = found.aiFailed; rep.finds = found.finds;
    if (found.aiFailed) rep.problems.push(`Claude could not read ${found.aiFailed} passage(s)`);
    finish(rep);
    return { rep, code: rep.problems.length || (rep.pushed && rep.pushed.error) ? 1 : 0 };
}

function finish(rep) {
    const tag = rep.window && /^(am|pm)$/.test(rep.window) ? rep.window : 'run';
    if (!has('--dry-run')) L.writeJson(path.join(HOME, 'finds', `finds-radio-${rep.day}-${tag}.json`), rep.finds);
    if (rep.finds.length && !has('--no-push')) {
        rep.pushed = require('./push.cjs').push(rep.finds, { dry: has('--dry-run') });
        if (rep.pushed.error) rep.problems.push('the desk did not take the finds: ' + rep.pushed.error.slice(0, 120));
        else if (rep.pushed.errors) rep.problems.push(`the desk refused ${rep.pushed.errors} find(s)`);
    }
    try { for (const f of fs.readdirSync(path.join(HOME, 'finds'))) if (Date.now() - fs.statSync(path.join(HOME, 'finds', f)).mtimeMs > 30 * 86400000) fs.unlinkSync(path.join(HOME, 'finds', f)); } catch { }
    const summary = { finder: 'radio', day: rep.day, window: rep.window, stations: rep.stations, refused: rep.refused.length ? rep.refused : undefined, chunks: rep.chunks, transcribed: rep.transcribed, badChunks: rep.badChunks, lines: rep.lines, passages: rep.passages, suggested: rep.finds.length, pushed: rep.pushed, lowDisk: rep.lowDisk || undefined, problems: rep.problems };
    console.log(JSON.stringify(summary));
    try { fs.appendFileSync(path.join(HOME, 'run.log'), new Date().toISOString() + ' ' + JSON.stringify(summary) + '\n'); } catch { }
}

/* a clip you made (TTS), no recording: copied in as a chunk of a station, transcribed (and deleted), sieved, found, pushed (--dry-run) */
async function testClip(file) {
    ensureDirs(); const id = val('--station') || 'krdo';
    const at = val('--at') || '2026-12-07 07:42'; const m = at.match(/(\d{4})-(\d\d)-(\d\d) (\d\d):(\d\d)/); if (!m) throw new Error('--at "YYYY-MM-DD HH:MM"');
    const ext = path.extname(file).slice(1) || 'mp3'; const chunk = path.join(AUDIO, `${id}-${m[1]}${m[2]}${m[3]}-${m[4]}${m[5]}00.${ext}`);
    fs.copyFileSync(file, chunk);
    const names = {}; for (const s of (L.readJson(STREAMS, { stations: [] }).stations || [])) names[s.id] = s.name;
    const t0 = Date.now(); const r = await transcribe(chunk, id); const secs = (Date.now() - t0) / 1000;
    const rep = { day: `${m[1]}-${m[2]}-${m[3]}`, window: 'test', stations: { [id]: { chunks: 1 } }, refused: [], chunks: 1, transcribed: r.ok ? 1 : 0, badChunks: r.ok ? 0 : 1, lines: r.lines.length, problems: r.ok ? [] : [r.why], finds: [], pushed: null };
    log(`transcribed in ${secs.toFixed(1)} s; audio copy still there: ${fs.existsSync(chunk)}`);
    const found = extract(r.lines, names); rep.passages = found.passages; rep.finds = found.finds; if (found.aiFailed) rep.problems.push('Claude could not read ' + found.aiFailed);
    if (has('--show')) { for (const x of r.lines) console.log('   ' + x.t.toISOString().slice(11, 19) + ' ' + x.text); for (const f of rep.finds) console.log('  FIND ' + JSON.stringify(f)); }
    finish(rep); return { rep, code: rep.problems.length ? 1 : 0 };
}

if (require.main === module) {
    const cmd = argv[0];
    if (cmd === 'gate') { console.log(JSON.stringify(gate(), (k, v) => k === 'url' ? undefined : v, 1)); process.exit(0); }
    const go = cmd === 'window' ? windowRun() : cmd === 'test-clip' ? testClip(argv[1]) : null;
    if (!go) { console.error('usage: node radio.cjs window [--until HH:MM] [--no-push] [--dry-run] | gate | test-clip <file> [--station id] [--at "YYYY-MM-DD HH:MM"] [--dry-run] [--no-push] [--show]'); process.exit(2); }
    go.then(r => process.exit(r.code)).catch(e => { console.error('radio: ' + (e.stack || e)); process.exit(1); });
}
module.exports = { gate, parseSrt, passages, extract, chunkStart, heardAt, SIEVE };
