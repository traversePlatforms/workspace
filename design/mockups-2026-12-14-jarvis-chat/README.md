# J.A.R.V.I.S. chat: three looks (mockup, 14 Dec 2026)

Matthew, 14 Dec: the staff chat bots "just look eh ... so sterile and hospital like. This is an extension of jarvis which everyone knows
and loves and it needs to feel and represent that way."

**Mockups only.** Nothing here is deployed, and `shared/jv-chat/` and the apps are unchanged.

Open `index.html` in a browser. The toggles at the top switch the app behind the chat (light or dark) and what's shown (closed, open,
thinking). The buttons work: the launcher opens the chat, × closes it, a chip or Send shows the thinking state for a few seconds, and Undo
undoes the card. URL options: `?bg=dark`, `?view=closed|open|think`, `?only=A|B|C` (one look filling the window, as on a phone), and
`?shot=1` (skips the entrance animation for screenshots).

Everything comes from his own J.A.R.V.I.S. (`assistant/jarvis/index.html`): the palette (`--bg #03060c`, cyan `#3ee8ff`/`#1fb6d6`, ink
`#d8f6ff`, muted `#7fa3b4`, green `#4ade80`), the fonts (Rajdhani for the wordmark, JetBrains Mono for labels, Inter for text; copied into
`fonts/`), the corner-bracket frames, chips, the action card and the input. His globe is drawn on a canvas. Here it's redrawn as a small SVG
(tick ring, dashed ring, sweeping arc, a wireframe globe whose meridians turn, a lit core), so it costs nothing to show in every app. While
J.A.R.V.I.S. thinks, the rings speed up and the arc sweeps, the way his globe does in its `think` state. With reduced motion turned on,
everything holds still and the thinking words still show.

## The three looks

**A: Same as Matthew's.** His screen, shrunk into a panel. It's always dark, whatever the app: near-black navy with a faint grid and
scanlines, cyan corner brackets, the letter-spaced wordmark with its glow, mono uppercase labels ("PEAK DESK · ONLINE"), and his chips and
input exactly. When the conversation is short, the empty space holds his globe with "STANDING BY" under it. While it thinks, a scan line
runs down the conversation, a light sweeps along the header edge, and a typed line ("checking 7 open leads") with a blinking cursor and a
progress bar shows. The launcher is a bracketed HUD tile with the globe turning inside, and a mono "J.A.R.V.I.S." tag beside it.

**B: HUD-lite.** The same palette and globe, toned down. A navy header band holds the globe and wordmark. The body follows the app: white
bubbles on light apps, deep navy on dark ones. The cyan used for text is darkened to `#0a6f85` on light backgrounds so it stays readable.
Thinking is a small globe beside a shimmering "J.A.R.V.I.S. is thinking…". The launcher is a navy disc with the globe and an "Ask
J.A.R.V.I.S." tag. It changes the least from today and is the closest to a normal app chat.

**C: Glass.** Dark frosted glass over the app, with a cyan glow at the top and a violet one at the bottom. The panel springs up from the
launcher, and the messages rise in one after another. The greeting is a large glowing globe with "Good afternoon, Claire." and a warmer
line. Claire's own messages are cyan, and the done card glows green. While it thinks, rings ripple out of a small globe, "Looking through
your leads…" shimmers, and the panel's glow pulses. The launcher is the globe itself, floating, with a ripple ring, a green dot for news, and
a speech tag ("Hi Claire, need a hand? 1 callback due Thursday"). On light apps the glass is made more opaque so it doesn't go grey.

## Screenshots (`shots/`)

- `desktop-{light,dark}-{closed,open,think}.png`: all three side by side at 1440 wide.
- `phone-{A,B,C}-{light,dark}-{closed,open,think}.png`: each look alone at 390 × 844 (2x).

Text contrast was checked against the WCAG 4.5:1 minimum for the main pairs. The lowest is 4.7 (B's white-on-red badge). Muted text is 5.4
or more, and the rest is 6.7 to 12.8.

## What would change in shared/jv-chat to ship one

All of it is in `jv-chat.js` (the CSS block in `css()` / `mount()` and the markup it builds). The server side (`jv.php`, `jv-lib.php`,
`jv-look.php`) does not change.

1. **Colours:** the `.jvw` / `.jvdark` variables (`--jv:#1F5FAD` etc.) become his palette. The note in the file header ("J.A.R.V.I.S. stays
   blue in every look") is replaced.
2. **Fonts:** jv-chat would load Rajdhani + JetBrains Mono (about 100 KB) from one shared spot (e.g. `shared/jv-chat/fonts/`, deployed beside
   jv-chat.js), or fall back to the app's own font for the wordmark. Today it uses each app's `--sans`.
3. **The globe:** a small `orb(size)` function (the SVG in this mock) for the header, the launcher and the thinking row. Plain CSS
   animation, no canvas.
4. **Header:** the globe, the letter-spaced wordmark and a status line ("Peak desk · online" / "Thinking"). Clear, Earlier and × stay.
5. **Thinking:** the current `.jvwork` dots become the look's thinking row, and the panel gets a `thinking` class while a ticket is
   new or working (`ST.new` / `ST.working`), which speeds up the header globe.
6. **Action card:** replies that changed something already get "Refresh now". A done card ("Logged your call ... · Undo") needs the reply
   to say what it did. That's a small addition to the reply format in jv-lib.php. Until then the card can show for replies that carry a
   refresh. The Undo button would need its own server action per app, so it's out of scope for a looks-only change. The mock shows where it
   would go.
7. **Starter chips:** a new `chips` option in `JVChat.mount` (a per-app, per-role list), shown under the conversation. Today there are none.
8. **Launcher:** `.jvfab` becomes the look's launcher (tile, disc or floating globe) with the unread count from `seen()`. C's speech tag
   needs one line of text from the app (e.g. "1 callback due Thursday"), or it falls back to "Need a hand?".
9. **Reduced motion:** honoured with `prefers-reduced-motion`, as in the mock.

The phone layout (full screen, `offsetPhone`) stays as it is.

## What differs per app

- **Light vs dark apps:** A and C look the same everywhere (always dark). B uses `O.dark()` to choose its light or dark body, as `.jvdark`
  does today.
- **Status line and chips:** per app and per role, for example Peak desk research and outreach ("Who should I call next?", "Log a call",
  "Draft a follow-up"), Posts ("Draft a post", "What's waiting for approval?"), Hiring ("Who applied this week?"), Emails ("What went out
  today?"), and the Sixfold app (Jen and Brad's own). Ask-only roles get only questions as chips, never actions.
- **Greeting:** uses the signed-in person's first name (`O.me()`), and the time of day.
- **Peak desk Night Session** is already dark, so A or C sit naturally there. On the white apps (Emails, Hiring), A and C read as a dark
  J.A.R.V.I.S. window on top of the page, which is the point: it's his, not the app's.
- **Houston and the Sixfold app** use the same file, so they change with it.

## Recommendation

**A, with C's launcher and opening.** A is what people already know as J.A.R.V.I.S.: the same globe, brackets, wordmark and labels. It
answers "make it feel like my Jarvis" most directly, and it reads fine over both light and dark apps because it's always dark. C's floating
globe launcher with the speech tag has the most presence when closed, and its spring-open is a cheap bit of delight. B is the safe option
if A feels too loud for staff who spend all day in it.
