#!/usr/bin/env node
/* Peak desk radio pilot: tests for THE GATE and the window run (2026-12-04, TASKS PK-37). Nothing real is recorded or heard: ffmpeg and
   whisper are stand-in scripts, the gate and stream files are throwaway copies, Claude is off, nothing reaches the desk (--no-push).
     node tests/radio-test.cjs */
'use strict';
const fs = require('fs'), os = require('os'), path = require('path');
const { spawnSync } = require('child_process');
const SRC = path.join(__dirname, '..', 'tools', 'finders');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'radio-test-'));
let pass = 0, fail = 0; const ok = (c, m) => { if (c) { pass++; console.log('  ok  ' + m); } else { fail++; console.log('  FAIL  ' + m); } };
const R = require(path.join(SRC, 'radio.cjs'));
const W = (f, v) => { fs.writeFileSync(path.join(T, f), typeof v === 'string' ? v : JSON.stringify(v)); return path.join(T, f); };

const streams = W('streams.json', { stations: [
    { id: 'aaa', name: 'Station A', url: 'https://example.invalid/a.mp3', format: 'mp3', ext: 'mp3' },
    { id: 'bbb', name: 'Station B', url: 'https://example.invalid/b.mp3', format: 'mp3', ext: 'mp3' }] });
const perms = (a, b) => W('perms.json', { stations: [{ id: 'aaa', name: 'Station A', ...a }, { id: 'bbb', name: 'Station B', ...b }] });

console.log('The gate');
let g = R.gate(perms({ permitted: false, proof: '' }, { permitted: false, proof: '' }), streams);
ok(g.allowed.length === 0 && g.refused.length === 2, 'all permitted:false: no station may be recorded');
g = R.gate(perms({ permitted: true, proof: '' }, { permitted: true }), streams);
ok(g.allowed.length === 0 && g.refused.every(r => /proof/.test(r.why)), 'permitted:true without a proof: still refused');
g = R.gate(perms({ permitted: 'true', proof: 'email 4 Dec' }, { permitted: 1, proof: 'email 4 Dec' }), streams);
ok(g.allowed.length === 0, 'only the value true counts (not "true" or 1)');
g = R.gate(perms({ permitted: true, proof: 'email 4 Dec' }, { permitted: false, proof: 'email 4 Dec' }), streams);
ok(g.allowed.length === 1 && g.allowed[0].id === 'aaa', 'permitted:true AND a proof: that station only');
g = R.gate(W('p2.json', { stations: [{ id: 'zzz', permitted: true, proof: 'yes' }] }), streams);
ok(g.allowed.length === 0 && g.refused.some(r => r.id === 'zzz' && /radio-streams/.test(r.why)), 'a station with no stream in radio-streams.json can never be recorded');
g = R.gate(path.join(T, 'missing.json'), streams);
ok(g.allowed.length === 0 && g.error, 'the permissions file missing: nothing recorded');
g = R.gate(W('bad.json', '{not json'), streams);
ok(g.allowed.length === 0 && g.error, 'the permissions file broken: nothing recorded');
{ const real = R.gate(path.join(SRC, 'radio-permissions.json'), path.join(SRC, 'radio-streams.json'));
  ok(real.allowed.length + real.refused.length >= 4 && real.allowed.every(s => ['kdza', 'krdo', 'kilo', 'krxp'].includes(s.id)), 'the shipped files: only the four stations (KDZA/KQSC, KRDO, KILO, KRXP) can be recorded'); }

console.log('Small parts');
const srt = '1\n00:00:00,000 --> 00:00:04,000\n [Music]\n\n2\n00:00:04,000 --> 00:00:09,000\n Brought to you by Rampart Range Brewing.\n\n3\n00:00:09,000 --> 00:00:12,000\n Brought to you by Rampart Range Brewing.\n\n4\n00:01:05,500 --> 00:01:09,000\n Call today.\n';
const ps = R.parseSrt(srt);
ok(ps.length === 2 && ps[0].off === 4 && ps[1].off === 65, 'captions: [Music] dropped, a repeated line kept once, offsets read');
ok(R.chunkStart('krdo-20261207-074200.mp3').toISOString() === '2026-12-07T07:42:00.000Z' && R.heardAt(R.chunkStart('krdo-20261207-154200.mp3')) === 'Mon Dec 7, 3:42 pm', 'chunk names give the time heard ("Mon Dec 7, 3:42 pm")');
ok(R.SIEVE.test('this hour is brought to you by') && !R.SIEVE.test('the council voted on the budget'), 'the sieve keeps sponsor reads and drops plain news');

/* stand-ins: ffmpeg records (writes a fake chunk named like the segment muxer would) or decodes; whisper writes a caption file */
const LOG = path.join(T, 'ffmpeg-calls.log');
const ff = W('ffmpeg', `#!/bin/bash
echo "$*" >> "${LOG}"
last="\${@: -1}"
if [[ " $* " == *" -f segment "* ]]; then out=$(TZ=America/Denver date +"$last"); head -c 40000 /dev/zero > "$out"; sleep 6; exit 0; fi
head -c 1000 /dev/zero > "$last"; exit 0
`);
const wh = W('whisper', `#!/bin/bash
while [ $# -gt 0 ]; do [ "$1" = -of ] && of="$2"; shift; done
printf '1\\n00:00:01,000 --> 00:00:05,000\\n This hour is brought to you by Rampart Range Brewing.\\n' > "$of.srt"
`);
fs.chmodSync(ff, 0o755); fs.chmodSync(wh, 0o755);
function windowRun(permsFile, extra = {}, args = []) {
    const home = fs.mkdtempSync(path.join(T, 'home-')); try { fs.unlinkSync(LOG); } catch { }
    const env = { ...process.env, RADIO_HOME: home, RADIO_PERMS: permsFile, RADIO_STREAMS: streams, RADIO_FFMPEG: ff, RADIO_WHISPER: wh, RADIO_MODEL: '/dev/null',
        RADIO_TICK_MS: '300', FINDERS_NO_AI: '1', TZ: 'America/Denver', ...extra };
    const r = spawnSync('node', [path.join(SRC, 'radio.cjs'), 'window', '--for', '25', '--no-push', ...args], { env, encoding: 'utf8', timeout: 120000 });
    let j = null; try { j = JSON.parse(r.stdout.trim().split('\n').pop()); } catch { }
    const calls = fs.existsSync(LOG) ? fs.readFileSync(LOG, 'utf8').trim().split('\n').filter(Boolean) : [];
    const audio = fs.existsSync(path.join(home, 'audio')) ? fs.readdirSync(path.join(home, 'audio')) : [];
    return { r, j, calls, audio, home, recCalls: calls.filter(c => c.includes(' -f segment ')) };
}

console.log('A window run');
let w = windowRun(perms({ permitted: false, proof: '' }, { permitted: false, proof: '' }));
ok(w.r.status === 0 && w.recCalls.length === 0 && w.calls.length === 0 && w.audio.length === 0, 'every station permitted:false: ffmpeg is never started, no audio exists');
w = windowRun(perms({ permitted: true, proof: '' }, { permitted: false, proof: 'x' }));
ok(w.recCalls.length === 0 && w.audio.length === 0, 'permitted:true with no proof: still nothing recorded');
w = windowRun(perms({ permitted: true, proof: 'phone OK 4 Dec' }, { permitted: false, proof: '' }));
ok(w.recCalls.length >= 1 && w.recCalls.every(c => c.includes('example.invalid/a.mp3')) && !w.calls.some(c => c.includes('b.mp3')), 'one station permitted: only that one is recorded');
ok(w.recCalls[0] && /-user_agent Mozilla\/5.0 \(compatible; LocalSponsorWatch\/1.0\)/.test(w.recCalls[0]), 'with the generic User-Agent');
ok(w.audio.length === 0 && w.j && w.j.transcribed >= 1, 'its chunk was transcribed and the audio deleted');
const tdir = path.join(w.home, 'transcripts'); const tf = fs.existsSync(tdir) ? fs.readdirSync(tdir).flatMap(d => fs.readdirSync(path.join(tdir, d)).map(f => path.join(tdir, d, f))) : [];
ok(tf.length === 1 && /aaa\.tsv$/.test(tf[0]) && /Rampart Range Brewing/.test(fs.readFileSync(tf[0], 'utf8')), 'the transcript is kept (transcripts/<day>/aaa.tsv)');
ok(w.j && w.j.passages === 1 && w.j.problems.some(p => /Claude/.test(p)), 'the sieve found the sponsor read; with Claude off it is reported, not guessed');
w = windowRun(perms({ permitted: true, proof: 'phone OK' }, { permitted: true, proof: 'phone OK' }), { RADIO_MIN_FREE_GB: '1000000' });
ok(w.recCalls.length === 0 && w.r.status === 1 && w.j && w.j.lowDisk === true, 'free disk under the floor: nothing recorded, the run fails (the overnight check sees it)');
{ const bad = W('streams-bad.json', { stations: [{ id: 'aaa', name: 'Station A', url: 'https://example.invalid/a.mp3', format: 'mp3', ext: 'mp3' }] });
  const ffBad = W('ffmpeg-bad', `#!/bin/bash\necho "$*" >> "${LOG}"\necho "Connection refused" >&2\nexit 1\n`); fs.chmodSync(ffBad, 0o755);
  w = windowRun(perms({ permitted: true, proof: 'phone OK' }, { permitted: false }), { RADIO_STREAMS: bad, RADIO_FFMPEG: ffBad });
  ok(w.r.status === 1 && w.j && w.j.stations.aaa && w.j.stations.aaa.down && w.j.problems.some(p => /Station A: no audio/.test(p)), 'a station that is down: a note in the report and a failed run, not a crash'); }

fs.rmSync(T, { recursive: true, force: true });
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0);
