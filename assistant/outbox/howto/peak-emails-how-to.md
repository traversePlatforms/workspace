# How to use Peak's Emails app

For Peak's team in the Emails app (the Member emails & texts tile on the Peak home). It covers the app as of 12 December 2026. The pictures use made-up names and companies.

> Nothing in the Automations, Approvals, Newsletters, Results and Status tabs sends an email. They work out who each email would go to and wait for approval. Sending is switched off for every automation in this build.

## 1. Signing in

1. On the Peak home, tap **Member emails & texts**. The app opens signed in as you.
2. If Matthew gave you a code of your own, open the app's address, type the code and tap **Sign in**.
3. Your name and your role show at the top right: **View only**, **editor**, **approver** or **owner**.

![Phone: the sign-in box. 1 your code, 2 Sign in.](shots/e-signin.png)

What each role can do:

| Role | Can |
|---|---|
| View only | Look at everything. No changes and no comments. |
| Editor | Change the words and the rules, start the shadow run, send an automation for approval, comment |
| Approver | Approve, ask for changes, pause, comment |
| Owner | Settings for the workspace |

## 2. Finding your way around

![The top of the app: 1 Home (back to the Peak home), 2 the workspace, 3 the tabs, 4 your name and role.](shots/e-header.png)

The tabs:

- **Automations:** every automatic email, one row each.
- **Approvals:** what is waiting for the approver.
- **Newsletters:** one-off emails.
- **Results:** opens and clicks on emails really sent, and the shadow day by day.
- **Status:** the shadow for each automation, day by day.
- **Settings:** the workspace (owners only).

The yellow bar at the top says **Shadow only: nothing sends** on these tabs.

## 3. Automations

Each automation is an email (or a few emails in a row) that starts from something in CourtReserve, such as a check-in, a birthday or a new plan.

To find one:

1. Type in **Search name or trigger**, or pick a status in **Status: all** (Draft, Shadow, Awaiting approval, Approved, Paused).
2. Tap the name to open it.

![Automations: 1 the status filter. Each row shows its status, its kind and who it would match this week.](shots/e-automations.png)

The statuses, in order:

| Status | What it means |
|---|---|
| Draft | Being written. Does nothing. |
| Shadow | Works out who it would email each day. Sends nothing. |
| Awaiting approval | Waiting for the approver |
| Approved | Approved. Still sends nothing in this build. |
| Live | Needs a sender. Not in this build. |

An open automation shows its trigger, who it goes to, the email type and **How it works** (When, Who, Then, Exit).

![An open automation: its status, the rule, and How it works.](shots/e-drawer.png)

## 4. Changing the words (editors)

1. Open the automation, then tap the email (or **Open in the editor**).
2. Change the **Subject** and the **Preview text**.
3. Change the blocks. **+ Text**, **+ Image**, **+ Button**, **+ Divider** and **+ Spacer** add one. The arrows move a block, the **×** removes it.
4. Use the merge fields, such as `{first_name}`, where the person's details go.
5. Check the preview on the right. **Phone** and **Desktop** switch its size.
6. Tap **Save**. Each save is a new version. **Put this back** under Versions returns to an older one.
7. Any change to an approved automation sends it back for approval.

![The editor: 1 Save, 2 the subject, 3 add a block, 4 the preview on a phone.](shots/e-editor.png)

**Inbox checks** under the preview must all be ticked before it can go for approval. `[Brackets]` are blanks still to fill in. An email can go for approval with blanks in it; they must be filled in before it can be approved.

## 5. Approving (approvers)

1. Tap **Approvals**. The number on the tab is how many are waiting.
2. Read each one. **Open in the editor** shows the whole email.
3. Tap **Approve**, or write what to change in the comment box and tap **Ask for changes**.

![Approvals: 1 Approve, 2 Ask for changes, 3 the comment box, 4 Open in the editor.](shots/e-approvals.png)

> Only the workspace's approver approves. Approving does not turn sending on.

**Filling in the blanks.** Some emails have blanks in `[brackets]`, like `[FILL: front counter or pro shop]`. They are marked yellow in the email, and **Approve** stays grey until they are filled in.

1. Open the email in **Approvals**. Under **Decision** it says "Fill in the 2 blanks below to approve."
2. Type what goes in each blank. A link needs its web address (starting https://). A blank on a line of its own can be left out: tick **Leave this line out**.
   For a photo blank, tap **Upload a photo** and pick one of your own (on a phone: your photos or the camera). The box fills in by itself and the photo shows under it. JPG, PNG or WebP, up to 10 MB; it is made email-sized and the photo's location data is taken out. You can still paste a photo's web address instead.
3. Tap **Save the blanks**. That makes a new version, and the email stays waiting for approval.
4. If the automation's other emails have blanks too, the links under the blanks open them.
5. When the last blank is filled in, **Approve** turns on.

When Cammie finishes the brand guide interview in Posts, J.A.R.V.I.S. redrafts every email to it. Each one is a new version waiting here, side by side with the one before (kept: **Restore** puts it back), and anything already approved waits for approval again. Links, facts, pictures and the footer stay the same, and nothing sends.

View only shows the same page with no buttons.

![View only: 1 the role under your name. No Approve, no comments.](shots/e-viewer.png)

## 6. Newsletters

1. Tap **Newsletters**.
2. Editors tap **New newsletter**, write it, pick who gets it and check the count.
3. Preview it, then send it for approval. The approver approves it the same way as an automation.

![Newsletters: one row per newsletter, with its status and how many would get it.](shots/e-newsletters.png)

## 7. Results

Opens and clicks count only emails really sent. Below them is the shadow: who each automation would have emailed each day, and who was left out and why.

![Results.](shots/e-results.png)

## 8. Sending (Matthew only)

The **Sending** tab is for Matthew's own sign-in. It lists every Peak email that really goes out: the list blasts, tour confirmations and the desk's emails.

1. The numbers at the top: sent today, waiting, failed, needs attention.
2. The line under the notes says whether Microsoft is connected and when the last hourly run was.
3. **Peak controls** opens the Peak sender's own page: the lists, the email, the preview, Start and Pause.

![Sending: the day's numbers, what needs attention, 1 the Microsoft line.](shots/e-sending.png)

The switch on each row starts or pauses a list blast. It asks first. Tour confirmations and desk emails are switched in the Peak desk.

![The Sending list: 1 each row's switch.](shots/e-sending-list.png)

> Can't: the team never sees Sending. Only Matthew starts or pauses a list.

## 9. On a phone

The app works the same on a phone. The tabs scroll sideways under the header, and each list stacks into cards.

![Phone: Approvals.](shots/e-phone.png)

## 10. Help

The round chat button at the bottom right opens J.A.R.V.I.S. It answers questions about the app. Changes you ask for go to Matthew. J.A.R.V.I.S. never sends, starts or pauses an email, and never changes settings.

For anything else, ask Matthew.
