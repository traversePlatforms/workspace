# Every word of the 10 Dec 2026 Peak email versions. Drafts only.
# Block kinds: ('p', text) ('h2', text) ('list', [..]) ('facts', [(label, value)]) ('btn', label, linkkey)
#   ('link', text, linkkey) ('small', text) ('offer', big, line, note) ('tiles', [(imgkey, title, text, linklabel, linkkey)])
#   ('prices', [(name, price, line)]) ('stat', big, line)
# Promo emails also carry hero (imgkey) and band (eyebrow, headline, pill or None).
# **bold** is allowed in text. Merge fields stay as {first_name} etc.

L = {
    'free_class': 'https://app.courtreserve.com/Online/Events/List/11811/G4A31KWFRE11811',
    'ppu': 'https://app.courtreserve.com/Online/Events/List/11811/PH9MXCRBS811811',
    'gop': 'https://app.courtreserve.com/Online/Events/List/11811/HPD4A9BCX711811',
    'classes': 'https://app.courtreserve.com/Online/Events/List/11811/WF1ZXMT7OM11811',
    'openplay': 'https://app.courtreserve.com/Online/Events/List/11811/WA5NF6FGDO11811',
    'leagues': 'https://app.courtreserve.com/Online/Events/List/11811/3ZAOTOKFQ511811',
    'senior': 'https://app.courtreserve.com/Online/Events/List/11811/3KBXMKOKI711811',
    'womens': 'https://app.courtreserve.com/Online/Events/List/11811/CJEBGYSSYM11811',
    'dupr': 'https://app.courtreserve.com/Online/Events/List/11811/S7K8LHTIRD11811',
    'book': 'https://app.courtreserve.com/Online/publicbookings/11811/landing',
    'members': 'https://app.courtreserve.com/Online/Memberships/Public/11811',
    'fb_starter': 'https://www.facebook.com/groups/824012599966242',
    'review': 'https://www.google.com/maps/place/Peak+Pickleball/@38.9485116,-104.7972428,17z/data=!4m8!3m7!1s0x87134ff6e67e34a9:0xdff4ce111a0609ff!8m2!3d38.9485116!4d-104.7946679!9m1!1b1!16s%2Fg%2F11wbdqrp16',
    'map': 'https://www.google.com/maps/search/?api=1&query=Peak+Pickleball+1730+Briargate+Blvd+Colorado+Springs+CO',
    'tel': 'tel:+17193774725',
    'polaris': 'https://peakpickleball.us/[FILL: current Hotel Polaris booking link with the Peak rate]',
}

# photo slots: key -> (what photo Cammie should pick, shown w, h, preview stand-in from website-mock/img or None)
IMG = {
    'hero_class': ('A real Learn to Play class on a Peak court, coach and new players smiling, 1200 x 640', 600, 320, 'class-group.webp'),
    'hero_ppu': ('A PPU class: coach demonstrating a dink at the kitchen line, 1200 x 640', 600, 320, 'courts-in-play.webp'),
    'hero_gear': ('Peak-branded shirts and hats on the pro shop rack (real Peak gear), 1200 x 640', 600, 320, None),
    'hero_friends': ('Two friends high-fiving at Open Play, 1200 x 640', 600, 320, 'lounge-social.webp'),
    'hero_courts': ('Wide shot of busy Peak courts during Open Play, 1200 x 640', 600, 320, 'hero-courts.webp'),
    'hero_laugh': ('Players laughing between games at Peak, 1200 x 640', 600, 320, 'players-laughing.webp'),
    'hero_evening': ('Members mid-rally on a busy evening at Peak, 1200 x 640', 600, 320, 'womens-play.webp'),
    'hero_regular': ('A regular in a fast Open Play rally, 1200 x 640', 600, 320, 'open-play-action.webp'),
    'hero_smiles': ('A friendly group of players smiling on court, 1200 x 640', 600, 320, 'members-smiles.webp'),
    'hero_group': ('A group of Peak regulars together on court, 1200 x 640', 600, 320, 'senior-group.webp'),
    't_ppu': ('PPU class drilling at the kitchen line, 560 x 360', 280, 180, 'open-play-action.webp'),
    't_gop': ('Guided Open Play: newer players in a game, coach watching, 560 x 360', 280, 180, 'courts-in-play.webp'),
    't_open': ('Open Play in action, 560 x 360', 280, 180, 'open-play-action.webp'),
    't_leagues': ('League night or tournament players, 560 x 360', 280, 180, 'tournament-podium.webp'),
    't_senior': ('55+ players at Senior Open Play, 560 x 360', 280, 180, 'senior-group.webp'),
    't_womens': ("Women's Play group, 560 x 360", 280, 180, 'womens-play.webp'),
    't_dupr': ('A DUPR Play game in progress, 560 x 360', 280, 180, 'dupr-serve.webp'),
    't_class': ('A real free Intro (Learn to Play) class, 560 x 360', 280, 180, 'class-group.webp'),
    't_clinic': ('A clinic or drilling session, 560 x 360', 280, 180, 'junior-play.webp'),
    't_shirt': ('A member wearing a Peak shirt on court, 560 x 360', 280, 180, 'members-smiles.webp'),
    't_shop': ('The Peak pro shop counter or paddle wall, 560 x 360', 280, 180, None),
    't_social': ('Courtside Social: players, music and drinks courtside, 560 x 360', 280, 180, 'neon-nights.webp'),
}

TILE = {
    'ppu': ('t_ppu', 'Peak Pickleball University', 'Classes 101 and 102 take you from beginner to intermediate skills.', 'See PPU classes', 'ppu'),
    'gop': ('t_gop', 'Guided Open Play', 'Real games with players at your level, while a coach guides the session.', 'See Guided Open Play', 'gop'),
    'open': ('t_open', 'Open Play', 'Come in, meet other players and play games at your level. No partner needed.', 'See Open Play times', 'openplay'),
    'leagues': ('t_leagues', 'Leagues and ladders', 'Regular, competitive games and a group to play with every week.', 'See leagues', 'leagues'),
    'senior': ('t_senior', 'Senior Play (55+)', 'Senior Open Play, drilling sessions and 55+ DUPR days.', 'See Senior Play', 'senior'),
    'womens': ('t_womens', "Women's Play", 'Games and sessions for women players of every level.', "See Women's Play", 'womens'),
    'dupr': ('t_dupr', 'DUPR Play', 'Rated games for players who want to track their level.', 'See DUPR Play', 'dupr'),
    'class': ('t_class', 'Free Intro class', 'Rules, court positions and scoring. Paddles provided, and your first class is free.', 'See free class dates', 'free_class'),
    'clinics': ('t_clinic', 'Classes and clinics', 'Focused sessions for the part of your game you want to sharpen.', 'See classes', 'classes'),
}

CHECKIN = ['Get the CourtReserve app (search "CourtReserve" in the App Store or Google Play). You book courts, see your reservations and find your check-in code there.',
           'Check in at the front desk every time you play: show the QR code in your CourtReserve app, or a photo ID. No check-in, no court.',
           'Cancel a court at least 4 hours ahead to avoid a fee.',
           'List every player on the reservation. Players who are not listed are still charged. More than four is fine as long as everyone is registered.']
CANCEL = 'To cancel your membership, call us or stop by the front desk at least 15 days before your next billing date. Cancelling is not available in the app.'
QUESTIONS = 'Questions? Reply to this email or ask a Player Assistant at the front desk.'
ANNUAL = 'Pay yearly and save 5%. Annual plans are non-refundable if cancelled.'
VETS = 'Veterans get 5% off: ask the front desk. Discounts do not combine.'
DROPIN_FILL = '[FILL: per person or per court?]'
FLEX_FILL = '[FILL: at all hours, or only Mon-Sat 12-5 pm and all day Sunday? CourtReserve and the website disagree]'
PATCH_OFFER = 'Patch 2025 offer, off since Jul 2025: [FILL: Tyler to confirm Peak still gives it, or delete the offer box]'

def welcome(slug, aid, plan, subject, alts, pre, intro, facts, extra=None, btn=('Book a court', 'book'), change=''):
    body = [('p', 'Hi {first_name},'), ('p', intro), ('h2', 'Your plan'), ('facts', facts)]
    if extra:
        body += extra
    body += [('h2', 'Getting started'), ('list', CHECKIN), ('btn',) + btn, ('p', QUESTIONS)]
    return dict(slug=slug, aid=aid, kind='S', subject=subject, alts=alts, pre=pre, h1='Welcome to ' + plan, body=body, change=change)

E = []
def add(no, **k):
    k['no'] = no; E.append(k)

# ---------------------------------------------------------------- 01-05
add('01', slug='free-class-reminder', aid='free-class-reminder', kind='S',
    subject='Your free Intro class is tomorrow at {class_time}',
    alts=['See you tomorrow for your free Intro class', 'Tomorrow at {class_time}: your first pickleball class'],
    pre='Where to go, what to bring, and how check-in works.',
    h1='See you tomorrow',
    body=[('p', 'Hi {first_name},'),
          ('p', 'You are booked for our **free Intro to Pickleball class tomorrow at {class_time}.** We cannot wait to get you on court.'),
          ('facts', [('When', 'Tomorrow, {class_time}'), ('Where', 'Peak Pickleball, 1730 Briargate Blvd, Colorado Springs. Enter off Jamboree Drive, between Dillard\'s and American Freight (no entrance from the mall).'), ('Bring', 'Comfortable athletic clothes, court shoes, a water bottle. Paddles are provided.')]),
          ('h2', 'What you will learn'),
          ('list', ['The basic rules and how scoring works', 'Where to stand on court', 'Your first real shots, with a coach beside you']),
          ('h2', 'When you arrive'),
          ('p', 'Check in at the front desk with the QR code in your CourtReserve app. Set up your CourtReserve profile tonight and check-in takes seconds. Please arrive [FILL: how many minutes early, Cammie].'),
          ('btn', 'Get directions', 'map'),
          ('p', 'Something come up? Call us at (719) 377-4725 so we can open your spot to someone else.')],
    change='Shorter (about 130 words, was about 220). Date, place and what to bring in one box at the top. Hotel Polaris block removed: a reminder is a service email and should land in Primary. One button (directions).')

add('02', slug='free-class-unlock-starter', aid='free-class-follow-up', kind='P',
    subject='Nice work today. Your Starter plan is ready',
    alts=['You finished Intro. Here is your next step', 'Welcome to the game, {first_name}'],
    pre='Two PPU classes included, $7 court time and booking a week ahead.',
    hero='hero_class', band=('YOU FINISHED INTRO', 'WELCOME TO THE GAME', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'Great work today. You hit your first shots, and now the fun part starts. Peak Starter is a plan only for players who have taken our Intro class, and it is built to get you from first game to real rallies.'),
          ('offer', '$35/mo', 'Peak Starter: for Intro graduates only', 'Monthly only. No long-term contract.'),
          ('list', ['**Two PPU classes included:** 101 (Dinking, Dropping and Resetting) and 102 (Serve, Return and Gameplay).', 'Court time at $7 an hour.', 'Book courts up to 7 days ahead.', 'Add family members with the Family Plan.', VETS]),
          ('p', 'To claim it, stop by the front desk or call us within [FILL: confirm the 48-hour window] hours and tell us you finished Intro. We will set you up.'),
          ('btn', 'Call to claim: (719) 377-4725', 'tel'),
          ('tiles', [TILE['ppu'], TILE['gop']]),
          ('p', 'New players swap game times in the Peak Pickleball Starter Community on Facebook. [Join the group](fb_starter).')],
    change='Patch\'s version (Sep 2025-Sep 2026: 555 delivered, 26.8% opened, 2.7% clicked) had no button. New: one big call-to-claim button, the price up front, two path tiles. Kept Tyler\'s 9 Dec facts ($35, $7, veterans 5%).')

add('03', slug='drop-in-welcome', aid='new-free-account', kind='S',
    subject='You are in. Here is how to play at Peak',
    alts=['Welcome to Peak Drop In', 'Your first game at Peak starts here'],
    pre='Book a court, check in, and where new players meet up.',
    h1='Welcome to Peak',
    body=[('p', 'Hi {first_name},'),
          ('p', 'Welcome to Peak Drop In. Pay as you play, no monthly fee, and a whole community of players to meet.'),
          ('facts', [('Court time', '$12 an hour ' + DROPIN_FILL), ('Booking', 'Up to 3 days ahead'), ('Gear', 'Balls on every court and free loaner paddles')]),
          ('h2', 'How it works'), ('list', CHECKIN),
          ('btn', 'Book a court', 'book'),
          ('p', 'Want a game without organising one? [Open Play](openplay) puts you with players at your level, no partner needed. If you start playing a lot, a membership can cost less: [compare memberships](members).'),
          ('p', 'See you on the courts.')],
    change='Patch\'s Drop In welcome (Sep 2025-Jul 2026: 1,216 delivered, 23.7% opened, 1.5% clicked) had two pointing-finger emoji buttons and the Hotel Polaris block. New: one button, the price question still a [FILL], booking window added from peakpickleball.us/membership/ (3 days).')

add('04', slug='google-review', aid='google-review', kind='S',
    subject='Thanks for playing at Peak',
    alts=['How are we doing, {first_name}?', 'A quick favour from the Peak team'],
    pre='Thirty seconds on Google helps other players find Peak.',
    h1='Thanks for playing',
    body=[('p', 'Hi {first_name},'),
          ('p', 'Thanks for making Peak part of your week. If you have a minute, would you tell other players what it is like here? A short Google review helps people in Colorado Springs find their place to play.'),
          ('btn', 'Leave a Google review', 'review'),
          ('p', 'If something was not right, reply to this email instead. It comes straight to our team and we will fix it.')],
    change='Patch\'s email (Feb 2025-Nov 2026: 2,595 delivered, 29.2% opened, 2.7% clicked) used "Friend", a five-star image and an emoji button. The text version did far better (1,572 delivered, 309 clicks, 19.7%). New: a short personal note with one plain button, no stars (no rating gate), problems invited by reply. When texting is set up, the text should lead.')

add('05', slug='birthday-members', aid='birthday', kind='P',
    subject='Happy birthday from Peak: half off Peak gear',
    alts=['A birthday gift from the Peak team', 'Your birthday month at Peak'],
    pre='50% off any full-price Peak clothing item, good for one month.',
    hero='hero_gear', band=('HAPPY BIRTHDAY', 'A GIFT FROM ALL OF US AT PEAK', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'Happy birthday from the whole Peak team. Thanks for being part of this community. Here is a little something to wear on court.'),
          ('offer', '50% OFF', 'any full-price Peak clothing item', 'Good for one month from today. One item.'),
          ('p', 'Show this email at the [FILL: front counter or pro shop] to redeem it.'),
          ('btn', 'Get directions', 'map'),
          ('tiles', [('t_shirt', 'Wear your Peak colours', 'Pick a shirt, then take it out on court.', 'Book a court', 'book'),
                     ('t_shop', 'Visit the pro shop', 'Paddles, shoes and Peak gear, plus a 30-day paddle demo program.', 'Get directions', 'map')]),
          ('small', 'Family in town for your birthday? Hotel Polaris gives Peak players its own rate, minutes from the courts. [See the Hotel Polaris rate](polaris).')],
    change='Patch\'s member birthday email (Feb 2025-Nov 2026: 12,405 delivered, 19.0% opened, 1.2% clicked, 40 unsubscribes) was dark (#231F20) with a teal button colour that is not in Peak\'s kit and no link for the gift. New: Peak navy and cyan, the offer in a big box, a real directions button.')

# ---------------------------------------------------------------- 06-11 welcomes
E.append(dict(no='06', **welcome('welcome-starter', 'welcome-starter', 'Peak Starter', 'Welcome to Peak Starter',
    ['Your Starter plan is live', 'From Intro to game on'], 'Your two PPU classes, your rates, and how check-in works.',
    'Your Peak Starter membership is live. You finished Intro, and this plan is built to take you from first game to real rallies.',
    [('Price', '$35 a month. Starter is monthly only.'), ('Classes', 'Two PPU classes included: 101 (Dinking, Dropping and Resetting) and 102 (Serve, Return and Gameplay)'), ('Court time', '$7 an hour'), ('Booking', 'Up to 7 days ahead'), ('Family', 'Add family members with the Family Plan'), ('Discounts', VETS), ('Cancelling', CANCEL)],
    extra=[('p', 'Book your first PPU class now while Intro is fresh: [see PPU class times](ppu). Then try [Guided Open Play](gop): real games with light coaching.')],
    btn=('Book PPU 101', 'ppu'),
    change='Patch\'s Starter welcome (Sep 2025-Nov 2026: 311 delivered, 42.8% opened, 10.0% clicked, the best click rate of any Patch email). Kept its strength: the next step is a class. Now one button (Book PPU 101) instead of four, plan facts in a box, Tyler\'s 9 Dec facts kept, Hotel Polaris removed.')))

E.append(dict(no='07', **welcome('welcome-play', 'welcome-play', 'Peak Play', 'Welcome to Peak Play',
    ['Your Peak Play membership is live', 'Peak Play: here is everything you need'], 'Your rates, booking window and how check-in works.',
    'Your Peak Play membership is live: a lower court rate and a longer booking window, every time you play.',
    [('Price', '$39 a month'), ('Court time', '$7 an hour'), ('Booking', 'Up to 7 days ahead'), ('Family', 'Add family members with the Family Plan'), ('Discounts', VETS), ('Yearly', ANNUAL), ('Cancelling', CANCEL)],
    change='Patch (360 delivered, 31.1% opened, 3.3% clicked). Same facts (Tyler 9 Dec), one button, facts box, no Facebook Starter group button (it is the Starter group), Hotel Polaris removed.')))

E.append(dict(no='08', **welcome('welcome-unlimited', 'welcome-unlimited', 'Peak Unlimited', 'Welcome to Peak Unlimited',
    ['Your Peak Unlimited membership is live', 'No hourly fees, starting today'], 'No hourly court fees, your guest pass, and how check-in works.',
    'Your Peak Unlimited membership is live. No hourly court fees: just book and play.',
    [('Price', '$159 a month. Players 60 and over get 5% off ($151.05 a month): ask the front desk to apply it.'), ('Court time', 'No hourly court fees'), ('Booking', 'Up to 10 days ahead'), ('Guests', '1 guest pass a month (12 a year). Passes expire monthly, are non-transferable and must be used with you there. Not valid Thanksgiving week (Mon-Sun) or Dec 18 - Jan 1.'), ('Family', 'Add family members with the Family Plan'), ('Yearly', ANNUAL), ('Cancelling', CANCEL)],
    change='Patch (247 delivered, 38.5% opened, 2.0% clicked). Guest-pass policy folded into the facts box; Tyler\'s 9 Dec 60+ discount kept; Hotel Polaris removed.')))

E.append(dict(no='09', **welcome('welcome-senior-play', 'welcome-senior-play', 'Peak Senior Play', 'Welcome to Peak Senior Play',
    ['Your Senior Play membership is live', 'Mornings at Peak just got better'], 'Your senior rate, Senior Open Play, and how check-in works.',
    'Your Peak Senior Play membership is live: an easy, affordable way for players 55+ to stay active and play with friends.',
    [('Price', '$29 a month'), ('Senior programming', '$6 an hour'), ('Other court time', '[FILL: Patch said $10 an hour; Drop In is $12. Tyler to confirm]'), ('Yearly', ANNUAL), ('Cancelling', CANCEL)],
    extra=[('p', 'Senior Open Play, drilling sessions and 55+ DUPR days are all on the [Senior Play schedule](senior).')],
    btn=('See Senior Play times', 'senior'),
    change='Patch (138 delivered, 47.8% opened, the best open rate of the welcomes; 2.2% clicked). One button to the Senior schedule; the $10 off-programme rate is a [FILL], not kept as fact.')))

E.append(dict(no='10', **welcome('welcome-senior-unlimited', 'welcome-senior-unlimited', 'Peak Senior Unlimited', 'Welcome to Peak Senior Unlimited',
    ['Your Senior Unlimited membership is live', 'Unlimited mornings at Peak'], 'Unlimited play 8 AM to 2 PM, and how check-in works.',
    'Your Peak Senior Unlimited membership is live: all the morning pickleball you want, for players 55+.',
    [('Price', '$129 a month, billed month to month. Your rate is price protected until 1 October 2027.'), ('Unlimited play', '8:00 AM to 2:00 PM'), ('Other times', 'Court reservations and open play outside those hours at the Drop In rate, $12 an hour'), ('Yearly', ANNUAL), ('Cancelling', CANCEL)],
    extra=[('p', 'See Senior Open Play, drilling and 55+ DUPR days on the [Senior Play schedule](senior).')],
    btn=('See Senior Play times', 'senior'),
    change='Patch (38 delivered, 36.8% opened, 0 clicks). Tyler\'s price protection line kept; "Senior Open Play 8-2" now reads "unlimited play 8-2" because Peak\'s 16 Nov newsletter lists Senior Open Play as 8-12.')))

E.append(dict(no='11', **welcome('welcome-platinum', 'welcome-platinum', 'Peak Platinum', 'Welcome to Peak Platinum',
    ['Your Peak Platinum membership is live', 'Everything Peak has, starting today'], 'Guest passes, 14-day booking, tournaments and how check-in works.',
    'Your Peak Platinum membership is live: our top membership, with the longest booking window and free entry to our in-house events.',
    [('Price', '$199 a month'), ('Court time', 'No hourly court fees'), ('Booking', 'Up to 14 days ahead'), ('Guests', '2 guest passes a month (24 a year)'), ('Events', 'Free entry to all in-house tournaments and leagues (not PPL or Golden Ticket events)'), ('Family', 'Eligible for Family Plan add-ons'), ('Yearly', ANNUAL), ('Cancelling', CANCEL)],
    extra=[('p', 'See what is coming up in [leagues and ladders](leagues).')],
    change='Patch (2 delivered). Facts kept (Tyler 9 Dec); trophy emoji headline dropped; one button.')))

# ---------------------------------------------------------------- 12 win-back
add('12a', slug='win-back-day-36', aid='win-back', kind='P',
    subject='We miss you on the courts',
    alts=['Can we ask why you left?', 'Your spot at Peak is still here'],
    pre='Tell us why you left, and see the plans that might fit better now.',
    hero='hero_courts', band=('WE MISS YOU', 'THE COURTS ARE NOT THE SAME WITHOUT YOU', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'We noticed your membership ended, and we would like to know why. Just reply to this email: every answer goes to our team and we read them all.'),
          ('p', 'If it was the price or the hours, one of these may fit better now:'),
          ('prices', [('Peak Play', '$39/mo', '$7 an hour on court. Book 7 days ahead.'), ('Peak Flex', '$99/mo', 'No hourly fee ' + FLEX_FILL + '. Book 7 days ahead.'), ('Senior Play', '$29/mo', 'For players 55+. $6 an hour during senior programming.')]),
          ('btn', 'Compare memberships', 'members'),
          ('p', 'Memberships are month to month, with no long-term contract.')],
    change='New (Peak\'s own win-back; Patch\'s 2025 Expired Membership Winback emails got 32.6-34.1% opens but 0.0-0.7% clicks). Leads with a real question, not a discount. Flex hours are a [FILL] again: the 7 Dec version used the website hours as fact.')

add('12b', slug='win-back-day-46', aid='win-back', kind='P',
    subject='What is on at Peak this month',
    alts=['Open Play, leagues and more at Peak', 'A few good reasons to come back'],
    pre='Open Play, leagues, Senior Play and Women\'s Play.',
    hero='hero_friends', band=('BACK ON COURT', 'HERE IS WHAT IS ON AT PEAK', None),
    body=[('p', 'Hi {first_name}, pick a session and come play with us.'),
          ('tiles', [TILE['open'], TILE['leagues'], TILE['senior'], TILE['womens']]),
          ('offer', '[FILL: offer]', '[FILL: offer terms and end date, Tyler decides]', 'Delete this box if there is no offer.'),
          ('btn', 'Rejoin Peak', 'members')],
    change='Same plan as 7 Dec, with Peak\'s wording ("come play with us"). The offer box stays a [FILL]: no come-back offer has been agreed.')

add('12c', slug='win-back-day-60', aid='win-back', kind='P',
    subject='Our last note about your membership',
    alts=['Your spot is still here', 'One last note from Peak'],
    pre='No more reminders after this one. Here is how to come back if you want to.',
    hero='hero_laugh', band=('YOUR SPOT IS STILL HERE', 'COME BACK ANY TIME', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'This is the last email we will send about coming back. You will still get our regular Peak news unless you unsubscribe below.'),
          ('p', '[FILL: one line on what is new at Peak since they left, from Cammie, or delete this line.]'),
          ('p', 'Memberships are month to month with no long-term contract, so you can come back for a month and see how it feels. If you rejoin, it is at today\'s prices.'),
          ('btn', 'See memberships', 'members'),
          ('p', 'Or try a single visit first: Drop In court time is $12 an hour. [Book a court](book).')],
    change='Kept the honest "last note" framing. Shorter band headline, one button.')

# ---------------------------------------------------------------- 13-16
E.append(dict(no='13', **welcome('welcome-flex', 'welcome-flex', 'Peak Flex', 'Welcome to Peak Flex',
    ['Your Peak Flex membership is live', 'Peak Flex: one monthly price'], 'Your plan, how to book and how check-in works.',
    'Your Peak Flex membership is live: one monthly price, so you can play without counting hours.',
    [('Price', '$99 a month, no contract, billed monthly'), ('Court time', 'No hourly court fees ' + FLEX_FILL), ('Booking', 'Up to 7 days ahead'), ('Discounts and Family Plan', '[FILL: military/senior discount and Family Plan: CourtReserve says yes, the website says no]'), ('Cancelling', CANCEL)],
    change='The 10 Dec Outbox version, put into the same facts-box layout as the other welcomes. Flex [FILL]s kept.')))

E.append(dict(no='14', **welcome('welcome-student', 'welcome-student', 'Peak Student', 'Welcome to Peak Student',
    ['Your Peak Student membership is live', 'Student court time starts today'], 'Your student rate, how to book and how check-in works.',
    'Your Peak Student membership is live: court time at a student price, for players 14 to 22.',
    [('Price', '$9 a month (or $99 a year), no contract'), ('Court time', '[FILL: $6 or $7] an hour'), ('Booking', 'Up to 7 days ahead'), ('Cancelling', CANCEL)],
    extra=[('p', 'New to the game? [Peak Pickleball University](ppu) classes 101 and 102 take you from beginner to intermediate skills.')],
    change='The 10 Dec Outbox version in the facts-box layout. Student rate [FILL] kept (CourtReserve $6, website $7, read again 10 Dec).')))

add('15', slug='payment-failed', aid='payment-failed', kind='S', plain=True,
    subject='Your Peak membership payment did not go through',
    alts=['Action needed: your Peak membership payment', 'A quick note about your Peak membership'],
    pre='Update your card in CourtReserve or at the front desk to keep playing.',
    h1='Your payment did not go through',
    body=[('p', 'Hi {first_name},'),
          ('p', 'Your last Peak Pickleball membership payment did not go through, so your membership is on hold for now.'),
          ('p', 'To keep playing, update your card in the CourtReserve app, or stop by the front desk and we will help you sort it out.'),
          ('p', 'If you think this is a mistake, or you meant to cancel, call us at (719) 377-4725 or reply to this email.')],
    change='Unchanged words (Outbox 10 Dec version). Kept as a plain account notice: logo, text, no button, no images, so it lands in Primary.')

add('16', slug='birthday-open-play', aid='birthday-open-play', kind='P',
    subject='Happy birthday from Peak: half off Open Play',
    alts=['Bring a friend: a birthday gift from Peak', 'Celebrate on court this month'],
    pre='50% off Open Play for you and a friend, good for one month.',
    hero='hero_friends', band=('HAPPY BIRTHDAY', 'CELEBRATE WITH A GAME', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'Happy birthday from all of us at Peak. Grab a friend and come celebrate on court.'),
          ('offer', '50% OFF', 'Open Play for you and a friend', 'Good for one month from today. Show this email at the front counter.'),
          ('btn', 'See Open Play times', 'openplay'),
          ('small', 'Family in town for your birthday? Hotel Polaris gives Peak players its own rate, minutes from the courts. [See the Hotel Polaris rate](polaris).')],
    change='Patch\'s non-member birthday email (Mar 2025-Jul 2026: 2,195 delivered, 24.0% opened, 0 clicks) had no link for the gift, only a Hotel Polaris link. New: one button to Open Play times so a gift becomes a booking.')

# ---------------------------------------------------------------- 17-20 PPU
PPU101 = dict(kind='S', subject='Your PPU 101 class is tomorrow at {class_time}',
    alts=['PPU 101 tomorrow: dinks, drops and resets', 'See you tomorrow for PPU 101'],
    pre='Check-in, what to bring, and what you will work on.',
    h1='PPU 101 is tomorrow',
    body=[('p', 'Hi {first_name},'),
          ('p', 'You are booked for **PPU 101: Dinking, Dropping and Resetting tomorrow at {class_time}.** You will work on the soft shots that control the kitchen and slow a fast rally down.'),
          ('facts', [('When', 'Tomorrow, {class_time}'), ('Check in', 'Show the QR code in your CourtReserve app at the front desk, or a photo ID. The desk will point you to your court.'), ('Bring', 'Athletic clothes, court shoes, a water bottle, and your paddle if you have one (loaners available)')]),
          ('btn', 'Get directions', 'map'),
          ('p', 'If something comes up and you cannot make it, call us at (719) 377-4725. Any other questions, just reply.')],
    change='Same facts as the 10 Dec version; date, check-in and what to bring in one box; button is directions (the class is already booked).')
PPU101F = dict(kind='P', subject='Nice work in PPU 101. Here is what is next',
    alts=['101 done. Ready for 102?', 'Keep the momentum going after PPU 101'],
    pre='PPU 102, Guided Open Play, and where newer players meet up.',
    hero='hero_ppu', band=('PPU 101 DONE', 'GREAT WORK TODAY', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'You have the foundation now: dinks, drops and resets. The more you play, the faster it sticks. Here is how to keep building.'),
          ('facts', [('Next class', 'PPU 102: Serve, Return and Gameplay')]),
          ('btn', 'Book PPU 102', 'ppu'),
          ('tiles', [TILE['gop'], TILE['clinics']]),
          ('p', 'Instructors and newer players post beginner-friendly sessions in the Peak Pickleball Starter Community on Facebook. [Join the group](fb_starter).')],
    change='One clear next step (Book PPU 102) above the fold. Patch\'s named classes (Nick & Alli drilling, Alli Hazrati bootcamp, The Art Series) stay out: not confirmed as current.')
PPU102 = dict(kind='S', subject='Your PPU 102 class is tomorrow at {class_time}',
    alts=['PPU 102 tomorrow: serve, return and gameplay', 'See you tomorrow for PPU 102'],
    pre='Check-in, what to bring, and what you will work on.',
    h1='PPU 102 is tomorrow',
    body=[('p', 'Hi {first_name},'),
          ('p', 'You are booked for **PPU 102: Serve, Return and Gameplay tomorrow at {class_time}.** It builds on 101 and moves you from drills into live point play.'),
          ('facts', [('When', 'Tomorrow, {class_time}'), ('Check in', 'Show the QR code in your CourtReserve app at the front desk, or a photo ID. The desk will point you to your court.'), ('Bring', 'Athletic clothes, court shoes, a water bottle, and your paddle if you have one (loaners available)')]),
          ('btn', 'Get directions', 'map'),
          ('p', 'After 102, the next step is [Guided Open Play](gop): real games with coaching. If you cannot make it, call us at (719) 377-4725.')],
    change='Same facts as the 10 Dec version, same layout as 17.')
PPU102F = dict(kind='P', subject='You finished PPU 102. Time to play',
    alts=['Intro, 101, 102: done. Now the games', 'Your next step after PPU 102'],
    pre='Guided Open Play is the bridge from classes to Open Play.',
    hero='hero_ppu', band=('PPU 102 DONE', 'NOW IT IS TIME TO PLAY', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'You have finished Intro, 101 and 102. Take those skills into real games.'),
          ('p', '**Guided Open Play** is made for players who have finished the PPU classes: play real games with other developing players, get feedback from our coaches, and build up to regular Open Play.'),
          ('btn', 'See Guided Open Play', 'gop'),
          ('tiles', [TILE['open'], TILE['clinics']]),
          ('p', 'Newer players swap game times in the Peak Pickleball Starter Community on Facebook. [Join the group](fb_starter).')],
    change='One button to Guided Open Play; tiles for Open Play and clinics.')
add('17', slug='ppu-101-reminder', aid='ppu-101-reminder', **PPU101)
add('18', slug='ppu-101-whats-next', aid='ppu-101-follow-up', **PPU101F)
add('19', slug='ppu-102-reminder', aid='ppu-102-reminder', **PPU102)
add('20', slug='ppu-102-whats-next', aid='ppu-102-follow-up', **PPU102F)
note21 = ' Same words as the wired copy; this Patch automation stays Off (never connected in Patch).'
for i, (suf, src) in enumerate([('a-ppu-101-reminder', PPU101), ('b-ppu-101-whats-next', PPU101F), ('c-ppu-102-reminder', PPU102), ('d-ppu-102-whats-next', PPU102F)]):
    d = dict(src); d['change'] = src['change'] + note21
    add('21' + suf[0], slug='patch-pipeline-' + suf[2:], aid='patch-02-not-connected', **d)

# ---------------------------------------------------------------- 22-28 Patch 2025 automations (Off / Draft)
MEMBER_PRICES = ('prices', [('Drop In', '$12/hr', 'What you pay now ' + DROPIN_FILL + '. No monthly fee.'), ('Peak Play', '$39/mo', 'Then $7 an hour. Book 7 days ahead.'), ('Peak Flex', '$99/mo', 'No hourly court fees ' + FLEX_FILL + '.')])

add('22', slug='convert-to-member', aid='patch-05-convert-to-member', kind='P',
    subject='The more you play, the further your money goes',
    alts=['Is a Peak membership worth it for you?', 'Play more, pay less per game'],
    pre='What a membership costs next to paying each time.',
    hero='hero_regular', band=('MEMBERSHIPS', 'PLAY MORE. PAY LESS PER GAME.', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'If Peak has become a regular part of your week, a membership can cost less than paying each time, and members book courts further ahead.'),
          MEMBER_PRICES,
          ('btn', 'Compare memberships', 'members'),
          ('p', 'Memberships are month to month, with no long-term contract. Not sure which fits? Call us at (719) 377-4725.')],
    change='Patch\'s monthly email (Feb-Jun 2025: 23,797 delivered, 21.0% opened, 0 clicks, 145 unsubscribes, 578 bounces) had a JOIN US TODAY button with no link. New: real prices and a working button. Do not restart as a monthly blast to everyone; Cammie\'s "Regulars" journey (30) does this job better.')

add('23a', slug='new-non-member-day-1', aid='patch-06-new-non-members', kind='P',
    subject='Pickleball is calling. Will you answer?',
    alts=['Your next game at Peak', 'Where to start at Peak'],
    pre='The easiest ways to get on court this week.',
    hero='hero_smiles', band=('WELCOME TO PEAK', 'PICK A WAY TO PLAY', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'Welcome to Peak. Whether you have played for years or never picked up a paddle, there is a game here for you.'),
          ('tiles', [TILE['class'], TILE['open'], TILE['gop'], TILE['womens']]),
          ('btn', 'Book a court', 'book')],
    change='Patch (Feb-Jul 2025: 3,280 delivered, 23.2% opened, 0.6% clicked). Patch\'s Visitor vs Member perks table is dropped: those 2025 perks (ball machine, 10-20% off lessons) are not in today\'s plan text. Overlaps the Drop In welcome (03): keep this Off or run one.')

add('23b', slug='new-non-member-day-8', aid='patch-06-new-non-members', kind='P',
    subject='Play more than a few hours a week?',
    alts=['What a Peak membership would cost you', 'Members book further ahead'],
    pre='See what a membership costs next to paying each time.',
    hero='hero_regular', band=('MEMBERSHIPS', 'THE MORE YOU PLAY, THE MORE YOU SAVE', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'If you are playing every week, it is worth a look at what a membership would cost against paying each time.'),
          MEMBER_PRICES,
          ('btn', 'Compare memberships', 'members')],
    change='Patch (3,080 delivered, 23.1% opened, 0.6% clicked). ALL CAPS lines and the unverified perks table replaced with current prices.')

for no, days, pct, subj, alts, n_patch in [('24a', 35, '10%', 'We miss you at Peak', ['It has been a while, {first_name}', 'Come play with us again'], 'Patch (3,213 delivered, 23.2% opened, 0.2% clicked)'),
                                         ('24b', 60, '15%', 'Come back and play', ['Your courts are waiting', 'Two months is too long'], 'Patch (2,993 delivered, 22.8% opened, 0.4% clicked)'),
                                         ('24c', 90, '20%', 'Still thinking about pickleball?', ['We saved you a spot', 'A gift to get you back on court'], 'Patch (2,602 delivered, 22.6% opened, 0.1% clicked)')]:
    add(no, slug='non-member-reengage-%d' % days, aid='patch-07-reengagement', kind='P', subject=subj, alts=alts,
        pre='%s off your next Open Play, lesson or court reservation.' % pct,
        hero='hero_courts', band=('WE MISS YOU', 'COME PLAY WITH US AGAIN', None),
        body=[('p', 'Hi {first_name},'),
              ('p', 'It has been a while since we saw you on court. Come back for a game: here is something to help.'),
              ('offer', pct + ' OFF', 'your next Open Play, lesson or court reservation', 'Show this email at the front desk. One use. ' + PATCH_OFFER),
              ('btn', 'Book a court', 'book'),
              ('tiles', [TILE['open'], TILE['gop']])],
        change=n_patch + '. Same offer, but "Patch 2025 offer" is flagged for Tyler. ALL CAPS and "how can you stay off the courts this long?" dropped; a real booking link (Patch\'s was a smartlink of unknown target).')

for no, label, days, pct, subj, n_patch in [('25a', 'At-Risk', 120, '15%', 'We have missed you at Peak', 'Patch (1,764 delivered, 19.5% opened, 0.2% clicked)'),
                                          ('25b', 'At-Risk + 7 days', 127, '20%', 'The game is better in doubles', 'Patch (1,609 delivered, 18.3% opened, 0.1% clicked)'),
                                          ('25c', 'Lost', 365, '15%', 'It has been a long time, {first_name}', 'Patch: never sent'),
                                          ('25d', 'Lost + 4 days', 369, '20%', 'Do you miss pickleball?', 'Patch: never sent')]:
    add(no, slug='non-member-winback-%d' % days, aid='patch-10-at-risk-lost', kind='P', subject=subj,
        alts=['Come back and play at Peak', 'A gift to get you back on court'],
        pre='%s off your next reservation. Come play with us.' % pct,
        hero='hero_laugh', band=('WE MISS YOU', 'YOUR COURT IS WAITING', None),
        body=[('p', 'Hi {first_name},'),
              ('p', 'We have missed you at Peak. Come back in for a game and see who is playing.'),
              ('offer', pct + ' OFF', 'your next reservation', 'Show this email at the front desk (screenshot or printed). One use. ' + PATCH_OFFER),
              ('btn', 'Book a court', 'book'),
              ('p', 'Playing a lot? A membership can cost less than paying each time: [compare memberships](members).')],
        change=n_patch + '. Visitor vs Member table dropped (2025 perks not in today\'s plans); offer kept but flagged; ALL CAPS removed; subject no longer repeats "Peak Pickleball here!".')

WEL11 = dict(kind='S', alts=['Welcome to Peak', 'Your Peak membership is live'],
    pre='How to book, check in and find events at Peak.', h1='Welcome to Peak Pickleball',
    body=[('p', 'Hi {first_name},'),
          ('p', 'Welcome to Peak. We are glad you are here: 24 courts, a community of players, and a full schedule of ways to play.'),
          ('h2', 'Getting started'), ('list', CHECKIN),
          ('p', 'Open Play, leagues, clinics and socials are all in CourtReserve. Choose "Reserve" to see open courts, or sign up for an event.'),
          ('btn', 'Book a court', 'book'), ('p', QUESTIONS)])
WEL11b = dict(kind='S', alts=['Ready for your next game?', 'One week in at Peak'],
    pre='It was great to play with you. Here is how to book your next game.', h1='Ready for the next one?',
    body=[('p', 'Hi {first_name},'),
          ('p', 'It was great to drop, drive and dink with you this week. We hope to hear you call "0-0-2" again soon.'),
          ('tiles', [TILE['open'], TILE['leagues']]),
          ('btn', 'Book a court', 'book')])
for no, src, subj, extra in [('26a', WEL11, 'Welcome to Peak Pickleball', ''), ('26b', WEL11b, 'Ready for your next game at Peak?', ''),
                             ('26c', WEL11, 'Welcome to Peak Pickleball', ' Duplicate of 26a (Patch held a second, unconnected copy).'), ('26d', WEL11b, 'Ready for your next game at Peak?', ' Duplicate of 26b.')]:
    d = dict(src); d['subject'] = subj
    d['change'] = ('Patch (2025: 138 and 133 delivered, 38.4% and 40.6% opened, 2.2-2.3% clicked). Superseded by the plan welcomes (06-14): leave this automation Off. Patch\'s "open every day 6am-10pm" and "monthly credits" are dropped (website hours differ; credits not in today\'s plans). 24 courts: peakpickleball.us/about/.' + extra)
    add(no, slug='new-paid-welcome-' + {'26a': 'day-0', '26b': 'day-7', '26c': 'day-0-copy', '26d': 'day-7-copy'}[no], aid='patch-11-new-paid-welcome', **d)

for no, days, subj, alts, offer, n_patch in [
        ('27a', 7, 'Your Peak membership has ended', ['Before we fix your drop, let us fix your membership', 'Want to keep playing at Peak?'], None, 'Patch (Feb-Jul 2025: 498 delivered, 34.1% opened, 0.4% clicked)'),
        ('27b', 17, 'It has not felt the same without you', ['Ready to come back to Peak?', 'Your courts are waiting'], None, 'Patch (449 delivered, 32.7% opened, 0.7% clicked)'),
        ('27c', 31, 'Renew today and your next court is on us', ['A thank-you for coming back', 'Come back to Peak'], ('FREE', 'your next court reservation when you renew', 'Renew and ask the front desk. ' + PATCH_OFFER), 'Patch (380 delivered, 32.6% opened, 0 clicks)')]:
    b = [('p', 'Hi {first_name},'),
         ('p', {7: 'Your Peak membership has ended. Before we can fix your drop, let us fix your membership: call us or stop by and we will help you pick the plan that fits.',
                17: 'It just has not felt the same here without you. Your courts are still here, and so is your group.',
                31: 'We would love to have you back on court. Here is a thank-you if you renew.'}[days])]
    if offer: b.append(('offer',) + offer)
    b += [('btn', 'Call us: (719) 377-4725', 'tel'), ('p', 'Or see every plan and price: [compare memberships](members).')]
    add(no, slug='expired-winback-%d' % days, aid='patch-12-expired-winback', kind='P', subject=subj, alts=alts,
        pre={7: 'Call us or stop by and we will help you pick the right plan.', 17: 'Your courts and your group are still here.', 31: 'Renew and your next court reservation is free.'}[days],
        hero='hero_courts', band=('WE MISS YOU', {7: 'LET US FIX YOUR MEMBERSHIP', 17: 'COME BACK TO PEAK', 31: 'A THANK-YOU FOR COMING BACK'}[days], None),
        body=b, change=n_patch + '. Patch kept its one playful line ("Before we can fix your drop...") and it stays. Perks table dropped. Overlaps Peak\'s own win-back (12): run one or the other.')

for no, days, pct, subj, n_patch in [('28a', 30, '15%', 'We have missed you on court', 'Patch: switched on Feb 2025, never sent'),
                                    ('28b', 37, '20%', 'The game is better in doubles', 'Never sent'),
                                    ('28c', 65, '15%', 'Your membership is waiting for you', 'Never sent'),
                                    ('28d', 69, '20%', 'Do you miss pickleball?', 'Never sent')]:
    add(no, slug='member-recapture-%d' % days, aid='patch-13-member-recapture', kind='P', subject=subj,
        alts=['Come play with us this week', 'Your court is waiting'],
        pre='%s off your next reservation, and a court waiting for you.' % pct,
        hero='hero_evening', band=('WE MISS YOU', 'YOUR COURT IS WAITING', None),
        body=[('p', 'Hi {first_name},'),
              ('p', 'It has been a while since your last game at Peak. Come back in, and here is something to help.'),
              ('offer', pct + ' OFF', 'your next reservation', 'Show this email at the front desk. One use. ' + PATCH_OFFER),
              ('btn', 'Book a court', 'book')],
        change=n_patch + '. Overlaps Cammie\'s "Members not playing" (29), which has no discount: keep this one Off.')

# ---------------------------------------------------------------- 29-32 Cammie's journeys
add('29a', slug='members-not-playing-14', aid='members-not-playing', kind='P',
    subject='Your court is waiting at Peak',
    alts=['We have missed you this week', 'Come play with us, {first_name}'],
    pre='Your membership is active, so a court is ready whenever you are.',
    hero='hero_evening', band=('WE MISS YOU', 'YOUR COURT IS WAITING', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'It has been a couple of weeks since your last visit, and we have missed seeing you. Your membership is active, so a court is ready whenever you are.'),
          ('btn', 'Book a court', 'book'),
          ('p', 'Rather just show up and play? [Open Play](openplay) puts you in games at your level.')],
    change='Same message, warmer; adds the Open Play option for members with no regular group.')

add('29b', slug='members-not-playing-30', aid='members-not-playing', kind='P',
    subject='It has been a month. Is everything OK?',
    alts=['Can we help you get back on court?', 'We would like to hear from you'],
    pre='Open Play, classes and courts are there when you want them.',
    hero='hero_smiles', band=('CHECKING IN', 'IT HAS BEEN ABOUT A MONTH', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'If something has got in the way, we would like to know. Reply and tell us what would help: a different time, a different kind of game, or something we could do better.'),
          ('tiles', [TILE['open'], TILE['gop']]),
          ('btn', 'Book a court', 'book')],
    change='Kept the reply ask (needs a reply-to address set in Outbox first).')

add('29c', slug='members-not-playing-45', aid='members-not-playing', kind='P',
    subject='Some new ways back onto the court',
    alts=['If your usual time no longer works', 'Try something different at Peak'],
    pre='If your usual time no longer works, here is what else is on.',
    hero='hero_friends', band=('WAYS BACK IN', 'TRY SOMETHING DIFFERENT', None),
    body=[('p', 'Hi {first_name}, it has been about six weeks since your last visit. Pick one and come try it. Your membership is active.'),
          ('tiles', [TILE['open'], TILE['gop'], TILE['womens'], TILE['dupr'], TILE['leagues'], TILE['ppu']]),
          ('btn', 'See everything on the schedule', 'book')],
    change='Same programme grid, now photo tiles.')

add('30a', slug='regulars-to-members', aid='regulars-to-members', kind='P',
    subject='You have been playing a lot. Here is what a membership would cost',
    alts=['{visits_60} visits in 60 days: thank you', 'Is a membership worth it for you?'],
    pre='Your visits, against what a membership would cost.',
    hero='hero_regular', band=('THANKS FOR PLAYING', 'YOU ARE ONE OF OUR REGULARS', None),
    body=[('stat', '{visits_60}', 'visits in the last 60 days'),
          ('p', 'Hi {first_name},'),
          ('p', 'Thank you for making Peak your place to play. When you play this often, it is worth seeing what a membership would cost against paying each time.'),
          ('p', '{saving_line}'),
          MEMBER_PRICES,
          ('btn', 'Compare memberships', 'members')],
    change='Same as 7 Dec; Drop In and Flex [FILL]s kept. Subject is long (66 characters): the shorter alternate is first choice if Cammie agrees.')

add('30b', slug='regulars-follow-up', aid='regulars-to-members', kind='P',
    subject='A quick follow-up on memberships',
    alts=['No pressure: here are the prices', 'Still playing a lot at Peak?'],
    pre='No pressure: here are the prices.',
    hero='hero_courts', band=('NO PRESSURE', 'A QUICK FOLLOW-UP', None),
    body=[('p', 'Hi {first_name},'), ('p', '{saving_line}'), MEMBER_PRICES,
          ('p', 'If a membership is not for you, keep playing the way you do now. If you would like help choosing, call us at (719) 377-4725.'),
          ('btn', 'Compare memberships', 'members')],
    change='Same words, new look.')

add('31a', slug='first-visit-7', aid='first-visit-no-return', kind='P',
    subject='How was your first visit to Peak?',
    alts=['Thanks for coming to Peak', 'Ready for game two?'],
    pre='We hope you enjoyed your first game. Come back and play.',
    hero='hero_smiles', band=('THANKS FOR COMING', 'HOW WAS YOUR FIRST VISIT?', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'Thanks for coming to Peak last week. We hope you had fun. Book a court in CourtReserve whenever you like, or come to Open Play and we will find you a game.'),
          ('btn', 'Book a court', 'book'),
          ('p', 'No partner? No problem: [see Open Play times](openplay).')],
    change='Adds the "no partner needed" Open Play route, Peak\'s own line on /play-pickleball/.')

add('31b', slug='first-visit-14', aid='first-visit-no-return', kind='P',
    subject='Not sure where to start at Peak?',
    alts=['The easiest ways back on court', 'A free class, and more'],
    pre='A free class, Guided Open Play and Open Play.',
    hero='hero_class', band=('WHERE TO START', 'PICK ONE AND TRY IT', None),
    body=[('p', 'Hi {first_name}, two weeks since your first visit. Here are the easiest ways back in.'),
          ('tiles', [TILE['class'], TILE['gop'], TILE['open'], TILE['womens']]),
          ('btn', 'See free class dates', 'free_class')],
    change='Same grid; removed the duplicate second link to free class dates.')

add('31c', slug='first-visit-30', aid='first-visit-no-return', kind='P',
    subject='We would love to see you again',
    alts=['Your spot at Peak is still open', 'Come play with us again'],
    pre='If something got in the way, we would like to know.',
    hero='hero_laugh', band=('COME PLAY WITH US', 'THE COURTS ARE OPEN WHENEVER YOU ARE', None),
    body=[('p', 'Hi {first_name},'),
          ('p', 'It has been about a month since your first visit to Peak. If something got in the way, we would like to know: reply and tell us.'),
          ('p', 'Drop In court time is $12 an hour, and the Intro class is free if you would like a proper start.'),
          ('btn', 'Book a court', 'book')],
    change='Same words, new look.')

for no, n, line in [('32a', 10, 'You have now made 10 visits to Peak. Thank you for coming back. We are glad you are part of the community.'),
                    ('32b', 25, 'You have now made 25 visits to Peak. Thank you for choosing to play with us so often.'),
                    ('32c', 50, 'You have now made 50 visits to Peak. That is a lot of games, and we are glad you spent them here.'),
                    ('32d', 100, 'You have now made 100 visits to Peak. Thank you for being one of the people who make this place what it is.')]:
    add(no, slug='milestone-%d' % n, aid='visit-milestones', kind='P',
        subject=('That was visit number 10 at Peak' if n == 10 else '%d visits at Peak. Thank you' % n),
        alts=['%d visits and counting' % n, 'Thanks for making Peak your place to play'],
        pre='Thanks for making Peak your place to play.',
        hero='hero_group', band=('MILESTONE', '%d VISITS AND COUNTING' % n, None),
        body=[('stat', str(n), 'visits and counting'), ('p', 'Hi {first_name},'), ('p', line),
              ('p', '[FILL: a reward for this milestone, if Peak decides on one; otherwise delete this line.]'),
              ('btn', 'Book your next game', 'book')],
        change='Recognition only, as Cammie\'s blueprint says; the reward line stays a [FILL].')
