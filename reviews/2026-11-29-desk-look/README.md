# Peak desk: proposed look changes (30 Nov 2026), for Matthew to OK

None of these are live. The "after" pictures were made by adding `proposal.css` to the page in a test browser, on a throwaway copy of the desk.
The "after" pictures also show the small fixes that did go live (the chat button no longer covers More on a phone, 44px buttons, "this month" wording).

| | What changes | Where | Pictures |
|---|---|---|---|
| P1 | **Phone header in one row**: the mark, Sponsors / Expo leads and your initials. The sun/moon button and Sign out move into More (Look, and a Sign out line). Gives back about 100px at the top of every phone screen. | Phone only | `before-390-*` / `after-390-*` (any tab) |
| P2 | **Phone Leads opens on the list**: search, List / Board (icons) and Filters on one line. The list chips (All, New leads, Peak sponsors ...), the stage chips and Stages at a glance move inside Filters. Add a company becomes a + button by the title. The first company shows about 220px higher. | Phone only | `before-390-*-leads` / `after-390-*-leads` |
| P3 | **A louder "Next to reach" card on Today**: tinted in the list's colour with an outline and a bigger company name, so the one thing to do now stands out from the tiles under it. | Phone and computer | `before-*-today` / `after-*-today` |

At 1440 only P3 changes anything; the 1440 Leads pictures are there to show that.

Say which to build (all, some, or none). Each is a CSS change plus, for P1 and P2, moving two buttons and three rows into existing places; nothing is taken away.
