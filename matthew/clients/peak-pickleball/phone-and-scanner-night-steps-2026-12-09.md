# Peak night visit: check-in scanner and phones (field sheet, 9 Dec 2026)

One evening after Peak closes (Tyler: any weekday at 9 pm works). Plan on 2 to 3 hours. Two jobs: **(a) the check-in kiosk** and **(b) the phones**. Tyler OKs the greeting wording first (`phone-greeting-DRAFT-2026-12-09.md`). Say what you changed to Tyler before you leave.

## Before you go

- [ ] Tyler has OKed the greeting and menu wording, the hours to state, and who gets voicemail email.
- [ ] Nextiva admin invite accepted (Tyler re-sent it 9 Dec) and you can sign in from your own laptop. Do this at home first.
- [ ] Tyler's texted photos of the phone backs: note the make and model.
- [ ] Thursday's three checks answered (see `thursday-at-peak-2026-12-10.md`): is the kiosk included in Peak's CourtReserve plan, which Windows version is on the mini PC, is there a spare scanner.
- [ ] Bring: your laptop, your cell phone (to be the caller), a USB drive or the chargers you need, a notepad.
- [ ] Peak's CourtReserve admin sign-in (Tyler or Cammie). The kiosk is created in CourtReserve admin.

## (a) Check-in kiosk (about 60 to 90 min)

**Why:** the QR scanners type into whatever window is in front, so scans land in chat or the wrong tab (PK-14). The two scanners plug into the two front desk computers (Tyler, 9 Dec). The fix is a dedicated PC showing only CourtReserve's Self Check-In Kiosk, with a scanner plugged in.

**What CourtReserve says** ([Self Check-in Kiosk](https://help.courtreserve.com/en/articles/4993563-self-check-in-kiosk), read 9 Dec): kiosks are created under **Organization Settings > Kiosks > Create Kiosk**; the **Is Active** box controls whether it shows on devices; the **Self Check-In** tab picks which activities it handles (reservations, lessons, events); you launch it by pasting the kiosk's URL into a browser on the device and entering the **PIN** set at creation; it runs on tablets, iPads or desktops; players enter a player number or scan a barcode from their CourtReserve app; any generic QR/barcode scanner will do. Menu names can shift: if one is not where it says, **check the menu name** on screen. Whether Peak's plan includes kiosks is not something I could confirm: look for "Kiosks" in Organization Settings.

### Steps

1. [ ] **Windows version (mini PC).** Settings > System > About. Write down the Edition and Version. (Tyler doesn't know it.) If it says Windows 10, note that; setup below is the same.
2. [ ] **Create the kiosk in CourtReserve:** Organization Settings > Kiosks > Create Kiosk. Name it "Front Desk Check-In". Turn on Self Check-In, choose the activities (reservations, lessons, events: ask Tyler which). Set a PIN. Leave reservations-booking off unless Tyler wants it. Tick Is Active. Copy the kiosk URL. [ ] Check the check-in rules and messages the member sees.
3. [ ] **Open it on the mini PC.** Paste the URL, enter the PIN. Do one test check-in with a member QR from your phone's CourtReserve app.
4. [ ] **Full-screen browser that starts on boot (Windows).** Make a shortcut with this target (Chrome; adjust the path for the install):
   `"C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk "<kiosk URL>"`
   or Edge:
   `"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe" --kiosk "<kiosk URL>" --edge-kiosk-type=fullscreen`
   Put the shortcut in the Startup folder (press Windows+R, type `shell:startup`). Also put a copy on the Desktop called "Peak Check-In". (The Chrome and Edge kiosk switches are from my knowledge, not checked in Peak's browser: if it doesn't go full screen, say so; the flag may differ with the version.)
5. [ ] **Auto sign-in.** If the mini PC stops at a Windows sign-in screen after a restart, the shortcut won't run. Check by restarting it once. If it stops, set the PC to sign in automatically (Windows+R, `netplwiz`), with Tyler's OK.
6. [ ] **Move one scanner** from a front desk computer to the mini PC (USB). Leave the other scanner on the other desk PC until the kiosk has proven itself.
7. [ ] **Five test scans.** Use real member QR codes from phones (you, Tyler or the desk):
   1. [ ] normal scan, member with a booking
   2. [ ] member with no booking today
   3. [ ] a second member right after
   4. [ ] after restarting the mini PC: does the kiosk come up on its own?
   5. [ ] **scan with another window open on top** (open Notepad). Expect the scan to type into Notepad, not CourtReserve. That is the failure we are removing: the point is the mini PC runs only the kiosk and nobody opens other windows on it. Close Notepad and scan again.
   Write down pass or fail for each.
8. [ ] **What the desk does if it closes.** Write on a card by the mini PC: *If the check-in screen is gone, double-click "Peak Check-In" on the desktop and, if asked, type the PIN. If that fails, check players in from the admin screen on the front desk computer and call Tyler.* Show Tyler.
9. [ ] Leave the old scanner path working until Tyler has used the kiosk for a day.

If the plan doesn't include kiosks, stop at step 1 and tell Tyler. The fallback in `TASKS.md` (PK-14) is a small script on the mini PC that keeps scans going into CourtReserve; that is a separate job.

## (b) Phones in Nextiva (about 60 to 90 min)

**Today (Tyler, 9 Dec):** a greeting sends callers to the website, "1 for hours", or "2 for the front desk"; if nobody answers, voicemail, and the front desk calls back. Tyler thinks the desk phones are on Wi-Fi.

**What Nextiva's help says** (found 9 Dec; paths differ between its guides, so check the menu names on screen):
- Auto attendant: Advanced Routing > Auto Attendants > Manage Auto Attendants > the pencil icon; there is a Business Hours Menu and an After Hours Menu, each with its own greeting ([Auto Attendant Setup](https://nextiva.com/support/?p=18953)).
- Hours: Company & Locations > the ellipsis > Voice Settings > Location Schedules; add an After Hours schedule, then pick it in the attendant's schedule dropdown ([Setting up schedules](https://www.nextiva.com/support/articles/how-to-set-up-a-schedule.html)).
- Voicemail to email is set per user: Features > Voicemail and Notification > Voicemail. There is an alert address and a copy address. **Transcription only works if the message stays on Nextiva's system**, not if it is emailed as a file ([Setting up Nextiva voicemail](https://help.nextiva.com/article/setting-up-nextiva-voicemail-np3)).

### Steps

1. [ ] **Look first, change nothing.** Sign in to the Nextiva admin. Screenshot the current attendant menu, the schedule, the users and phones, and the voicemail settings. Photograph the back of each desk phone; note the model.
2. [ ] **Phones on Wi-Fi?** On a desk phone, check its network settings (the menu name depends on the model). Note the Wi-Fi name and signal. A phone on weak Wi-Fi drops calls; if it is weak, tell Tyler: the fix may be a cable.
3. [ ] **Current behaviour.** Call the main number from your cell and write down exactly what you hear and how long each part takes.
4. [ ] **New greeting and menu** (after Tyler's OK): open-hours menu with the website, "1 hours", "2 front desk" wording from the greeting draft. Record or type the greeting (Nextiva offers a recording or text to speech: check the menu).
5. [ ] **Ring front desk, then roll to the back office.** Set option 2 to ring the front desk phones for about 20 seconds, then the back-office phone(s), then voicemail. Nextiva's menu for this may be a ring group or a no-answer forward: check the menu name, and write down what it is called.
6. [ ] **Voicemail to email.** One shared voicemail box, emailed to a front-desk address (Tyler picks it). Keep the message on Nextiva's system if you want a transcript.
7. [ ] **After-hours schedule.** Set Peak's hours (Tyler gives them; he said closing is 9 pm weekdays). Set the After Hours menu: the after-hours greeting, voicemail, no ringing.
8. [ ] **Test calls from your cell:**
   1. [ ] Menu plays; press 1 for hours; press 2.
   2. [ ] Press 2 and **let it ring out**: front desk rings, then the back office, then voicemail.
   3. [ ] Leave a voicemail; check it arrives by email.
   4. [ ] **Answering:** pick up each desk phone and confirm it rings and you hear the caller.
   5. [ ] After-hours: call and confirm the after-hours greeting.
   It is after 9 pm, so the schedule is already "closed". **To test the open-hours menu, switch the schedule to open for a short time, test, and put it back.** Then redo the after-hours test. Write the time you switched it so it is reversed before you leave.
9. [ ] **Leave a one-page card** at the desk: what the menu says, how to check voicemail, who to call. Send Tyler a short summary the next day.

## Don't

- Change the main number, the Nextiva plan, or anything billing. No switching providers (Tyler asked about the contract and early-leave fee, which the portal may show: look and write down, don't change).
- Leave the schedule on "open" when you go.
- Send or text anyone from Peak's accounts during the visit.

## Questions left open for Tyler

- Contract end date and early-leave fee for Nextiva (portal or the bill).
- Which email gets voicemail; who clears it each day.
- Hours text for the greeting.
