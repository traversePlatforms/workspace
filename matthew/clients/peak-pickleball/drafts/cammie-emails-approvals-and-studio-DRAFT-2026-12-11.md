# Email to Cammie: Posts interview, email approvals, Design studio (DRAFT, 11 Dec 2026)

SENT 11 Dec 2026 4:32 pm MT to cammiewilson@peakpickleball.us from the Peak mailbox, on Matthew's word ("Go ahead and give it to cammie"). In Sent Items.
To: Cammie (Peak). From: Matthew's Peak mailbox (the signature block adds itself; the email ends at "Thanks,").

**Subject:** Your Posts calendar, email approvals and Design studio

---

Hi Cammie,

A few things are ready for you on the Peak home screen.

**1. Start with Posts (about 15 minutes)**
Open the Peak home screen and tap Posts. J.A.R.V.I.S. will greet you and ask 22 quick questions about how you want Peak to look and sound: where you post, who you're talking to, your voice, your favourite content, and what's coming up at Peak.

- Most answers are a tap. You can always type your own answer instead.
- Partway through it asks you to upload your best photos and posts, and any you don't like. That's the most useful part, so have a few ready on your phone or computer.
- You can stop anytime and pick up where you left off.
- There's no right answer. If you're not sure, pick the closest one or skip it.

When you finish, J.A.R.V.I.S. builds your first month of posts as drafts in your calendar.

**2. How the calendar works after that**
- Every post is a draft until you approve it. You can edit, move or delete anything.
- You can ask J.A.R.V.I.S. in the chat to make a post for a certain day. If there's already a post on that day, it will ask whether to replace it or add a second one.
- For now, approving a post marks it ready but doesn't publish it. Facebook and Instagram stay on hold until we switch posting on together, so nothing goes out by accident while you get used to it.
- The old sample posts from the demo are cleared, so the calendar starts with your plan.

**3. Design studio**
Once you finish the interview, a Design studio tile opens on your home screen. Describe what you need, like a flyer, a social post or something for print, and it designs it in Peak's colours using Peak's real photos and logos from the Drive. It follows your interview answers. You can move and resize pieces, change the size, and save versions. When it's ready you can download it or send it to your Posts calendar.

**4. Member email approvals**
Under Member emails & texts, then Approvals, you can review the new versions of Peak's automatic member emails. Each one shows the current version and the new one side by side. Approve it, decline it, leave a note, or edit the words and save it as a new version. Approving doesn't send anything. Nothing goes to members until sending is switched on. Once you've done the interview, we'll also check these emails against your answers and suggest changes.

**5. Review replies**
You can still answer 1-3 star Google reviews from the Reviews tile. The number on your home screen counts only those. We'll keep handling the 5-star replies.

Your Peak sign-in works for all of it. If anything looks off, tell J.A.R.V.I.S. in the chat or reply here.

Thanks,

---

## Before sending (for Matthew)
- **Tick the Design studio box first:** in the Design studio, About tab, tick "Open it for Cammie when her interview is finished". Without the tick, the studio stays closed after she finishes and section 3 would be wrong. Untick it, or cut section 3, if you'd rather open it later by hand.
- **Interview:** switched ON 11 Dec at 4:18 pm. It opens the next time she opens Posts.
- **"About 15 minutes"** is an estimate for 22 mostly-tap questions plus uploads. Change it if you'd rather not give a time.

## Fact-check log
- **Interview on:** peak-onboarding-on.sh ran 11 Dec. 24 demo posts were moved to Removed (backup posts-peak-demo-cleared-20261211-161804.json on the server). The one post Cammie made was kept. Roll forward is off. Practice approvals are on, with Facebook and Instagram held. Cammie's Posts level is full. The interview switch is on for Cammie with no answers yet.
- **22 questions** includes the video-or-graphics question added 11 Dec. Chips plus "Type my own" on every question. Uploads are q13 (best content) and q14 (content she dislikes). She can stop and resume.
- **The chat asks before replacing a post on the same day:** commit 1dcbe63b, live.
- **The chat is view-only until she finishes:** cal.php, commit 5bd16a76. After she finishes, the chat can draft posts.
- **Design studio:**
  - Opens on finish only if Matthew has ticked the box (commit 2c08a961). It isn't ticked as of 11 Dec.
  - Uses the brand guide, the Drive logos and photos, and Peak's own posts, with no AI pictures.
  - Canvas move and resize, the size picker, versions, downloads and Send to Posts are live (commits e747270a and da2e144d).
- **Approvals, reviews:** as in the earlier draft. Email approvals are on for Cammie. Reviews show 1-3 stars only for Tyler and Cammie. Workspace sending is off.
- **Tile names** checked on the Peak home: Posts, Design studio, Member emails & texts.
