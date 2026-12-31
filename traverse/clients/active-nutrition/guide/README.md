# Active Nutrition: Online Presence Fix Plan for Angelica (31 Dec 2026)

**For:** Angelica Camuñez (client-facing; Traverse). Built after Matthew's meeting with her on 31 Dec (Matthew: "she isn't very tech savvy"; her daughter's personal account holds the shop's Instagram; Matthew's notes on generic auto-replies and the unanswered latest 1-star; tips to keep reviews coming).
**Files:** `active-nutrition-online-presence-fixes.html` (source) → `Active-Nutrition-Online-Presence-Fixes.pdf` (11 pages). **Build:** `node shared/tools/traverse-pdf.mjs <html> raw.pdf`, then add the tickable boxes with PyMuPDF (`pip install pymupdf` in a venv; script kept in the 31 Dec session scratchpad as addboxes.py: finds each hidden "cbx" marker in the checklist, draws an AcroForm checkbox over its box). Links are real `<a href>`s, clickable in the PDF.

**Rebuild 31 Dec (Matthew: "This pdf check lacks so much of what weve discuss"):** renamed from "online checklist"; Traverse branding; smaller date; intro, why-boxes and who/time tags removed; each section is "The issues" then the fixes. Sections: Google listing, review replies (same "Thank you for your support" reply on most of the last 10-20, per Matthew; the 1-star unanswered), more reviews, Facebook (herbalife.com link, "Suit 18" address, AOL email, /Active107 web address, name, posting, share link), Instagram move + double-n handle, one name, posting plan, website fixes (Hello world and sample page URLs, no address/hours, Review coming soon), SEO fixes (titles/descriptions table, H1, loaded tea, schema, share previews, Search Console, alt text, NAP), other listings, online ordering, health and money claims, checklist. Pictures in `../guide-img/`: Matthew's Google and Facebook screenshots (31 Dec) with red marks, and a screenshot of her Contact page (31 Dec).
**Status:** made, not sent. Matthew hands it over.

## Fact-check log

**Official help pages (read 31 Dec 2026; none shows a page date):**
- Claim / verify / request access: support.google.com/business/answer/2911778, /7107242, /14271705, /4566671 (3 days for the current owner to respond; review up to 5 business days; postcard codes 14 days).
- Website and hours: /3039617, /15300403. Review link and QR code ("Get more reviews", QR on computer only): /16816815. Replying: /3474050; tips /3474122. Photos: /6103862.
- People and access (owner/manager, invite): /3403100.
- Review policy (no incentives, no selective asking, no pressure on premises, no staff/family reviews, no scripted wording): support.google.com/contributionpolicy/answer/7400114.
- Facebook Page editing: facebook.com/help/160672070698623; address on a computer with the map pin: /197254963682414.
- Instagram: email and phone in Accounts Center: facebook.com/help/instagram/356648689595660; remove/add in Accounts Center: facebook.com/help/213446087365127; connect to a Page: /1148909221857370; switch to professional: facebook.com/help/instagram/502981923235522.
- Site Kit: wordpress.org/plugins/google-site-kit/ (modified 15 Dec 2026). Yoast social preview: yoast.com/help/custom-open-graph-tags/.

**From her public pages (31 Dec):** 126 Google reviews, 4.7, no website on the listing, "Own this business?" (Matthew's screenshots); Facebook 100% recommend from 20, herbalife.com link, "Suit 18", AOL contact email (Matthew's screenshot); site facts re-checked live 31 Dec (no address or hours, no tracking, no descriptions, two H1s, "Review coming soon", sample page and Hello world live, image sizes).

**Corrected:** "Own this business?" does not mean unclaimed. Her reviews have owner replies (Matthew, 31 Dec), so someone manages it; Google shows the link to anyone who isn't a manager (an inference; Google's pages don't say it in those words). The guide sends her to People and access, then Request access.

**Changes 31 Dec, later (Matthew's review):** Section 1 simplified: she writes her own review replies, and only an owner or manager can reply, so she very likely has access already; "Own this business?" shows to anyone not signed in as a manager. So: sign in with the account she replies from; Request access only if she can't get in. The People-and-access removal steps and the "turn off automatic replies" block are gone. Section 12 (health and money claims) and its checklist line removed (Matthew: "ill leave that up to her"); the checklist is now section 12. Links made clickable (19). The final checklist's 26 boxes are tickable form fields; a tick stays after save and reopen (tested with PyMuPDF).

**Full re-check 31 Dec, later (Matthew: "double check it"):** website facts re-read live (titles, two H1s, no descriptions, no "loaded tea", no street/hours/schema street, 3 "Review coming soon" on Contact, share link, phone-only buttons, Hello world comment form, image sizes 2.65 MB / 1.86 MB / 789 KB). Instructions checked against first-party help pages by a research agent. Corrected: "Own this business?" is not proof of no owner (support.google.com/business/answer/14509283, /4566671; replies need a verified owner/manager, /3474050, /3403100); posts = Posts > Add post, scheduling via "Schedule this post" (/7342169); ordering link = Food ordering > Add a link, not Edit profile (/10842217); "no offers in replies" is Google advice (/3474122); Facebook username change on a computer, by people with Facebook access (facebook.com/help/203523569682738); Instagram username: old links stop working at once, old name can be taken (facebook.com/help/instagram/876876079327341); switching to professional makes a private account public (help.instagram.com/502981923235522); "Meta Account" rename note; Site Kit doesn't submit sitemaps, Search Console > Sitemaps does (support.google.com/webmasters/answer/7451001); Yoast tab "Social media appearance", Local SEO is in Premium; Bing Places moved to bing.com/forbusiness (Oct 2025); Yelp claim link biz.yelp.com/claim; Large combo described accurately (two pairings, not "garbled"). Not confirmed first-party: Clover pickup ordering (Square and Toast confirmed).

**Added 31 Dec (rebuild):**
- Facebook Page username: facebook.com/help/203523569682738 (Settings & privacy, Page setup, Name, Edit next to username; admins only; letters/numbers/periods, 5+ characters; Page name change doesn't change the username). Suggested names not checked for availability.
- Google posts: support.google.com/business/answer/7342169 (Posts, Add post; can schedule). Button wording on the listing may differ ("Add update").
- Hello world and sample page re-checked live 31 Dec: both 200; readme.html and /wp-json/wp/v2/users both 200.
- SEO titles and descriptions in the table are suggestions, not facts. "Open 7 days" matches the Google hours.

**Unresolved / worded softly:**
- Yoast Local SEO is a paid add-on; the guide offers it or the web person.
- Instagram old-handle behaviour after a username change is worded as advice (update links the same day), not a stated rule.
- "Short videos tend to reach the most people" is general advice, not a cited figure.
- Instagram password change: the official step list wasn't found; the guide says to open "Password and security" in Accounts Center.
- Removing an account from Accounts Center in the Instagram app: official steps found only for Facebook's settings; the guide gives the common path.
- Facebook "Edit" screen: Meta says the feature isn't available to everyone yet; the computer About route is given too.
- The 1-star review's content wasn't read, so the reply is a fill-in template.
- No official Google AI-reply feature was found; the "automatic replies" are assumed to come from an outside tool or helper, so the guide says to check People and access.
