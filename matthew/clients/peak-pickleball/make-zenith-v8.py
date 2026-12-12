# Makes Zenith & Sky v8 from the v7 clean copy (the version last sent to Zenith & Sky, 10 Dec 2026).
# Matthew, 11 Dec 2026: "Make these adjustments to the last contract that I last sent zenth" ... "dont send anything yet".
# Writes two files next to this script:
#   zenith-and-sky-placement-agreement-v8.html          clean copy (what Zenith would get)
#   zenith-and-sky-placement-agreement-v8-changes.html  same text with v7 wording struck through and new wording highlighted
# Run from anywhere: python3 make-zenith-v8.py
import os, sys
D = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(D, 'zenith-and-sky-placement-agreement-v7.html'), encoding='utf-8').read()

# (old v7 text, new v8 text). Each old text must appear exactly once in v7.
E = [
    ('Version 7, 10 December 2026.', 'Version 8, 11 December 2026.'),

    # 1: "4 machines to start / more can be added with consent based on necessity"
    ('Vendor will place no more than four (4) Machines at the Premises (the "Machine Limit"). Vendor shall not add any Machine beyond the Machine Limit.',
     'Vendor will start with four (4) Machines at the Premises. More Machines may be added only where there is a need for them, and only with both Parties\' prior written consent (email is enough).'),

    # 2: "2 machines will be in the pro shop 1 next to golf sim and 1 next to exit downstairs / we wont move machines unless mutual agreement and someone from zen has to move them"
    ('Location decides where each Machine is placed in the facility and may move a Machine when Location chooses, giving Vendor reasonable notice where it can. Location agrees in good faith to place the Machines in highly visible, high-traffic areas with direct customer access.',
     'The four (4) starting Machines will be placed as follows: two (2) in the pro shop, one (1) next to the golf simulator, and one (1) next to the downstairs exit. The Parties will agree in writing where any added Machine goes. No Machine will be moved except by mutual agreement of the Parties, and any move will be done by Vendor\'s personnel.'),

    # 3: "they exclusivity for vending machines and grab and go outside of the bar we have"
    ('During the Term, Vendor holds the exclusive right to operate unattended retail, vending, smart cooler, and micro-market services on the Premises. Location shall not permit any other competing vending operator, third-party snack or beverage vendor, micro-market, kiosk, or competing grab-and-go food or drink business to operate anywhere within the facility without Vendor\'s prior written consent. Existing non-vending hospitality offerings operated directly by Location\'s staff are not restricted.',
     'During the Term, Vendor holds the exclusive right to operate vending machines and grab-and-go food and drink at the Premises, including unattended retail, smart coolers and micro-markets. Location shall not permit any other vending operator, micro-market, kiosk, or grab-and-go food or drink business to operate anywhere within the facility without Vendor\'s prior written consent. This exclusivity does not cover the bar at the Premises, which may continue to sell food and drinks.'),
    ('; or (b) any tenant of Location under a lease, sublease or space agreement in place now or made in the future, including the food or drink that tenant sells.', '.'),

    # 6: "month 4 will be 1000 for the remainder of 12 months"
    ('Starting in Month 4 following the Launch Period, Vendor shall pay Location a flat monthly fee of One Thousand Dollars ($1,000.00) (the "Monthly Placement Fee"),',
     'Starting in Month 4 following the Launch Period and for the rest of the twelve (12) month Initial Term, Vendor shall pay Location a flat monthly fee of One Thousand Dollars ($1,000.00) (the "Monthly Placement Fee"),'),
    ('(including the Monthly Placement Fee and the Sales Share)', '(including the Monthly Placement Fee, the Profit Share and Location\'s share of MediaLink revenue)'),

    # 6A: "starting in month 4 a 5% profit share will start for any profit over $4000 per month"
    ('<b>6A. Sales Share.</b> In addition to the fees in Sections 5 and 6, Vendor shall pay Location five percent (5%) of Net Sales (sales, not profit; no costs may be deducted) from all Machines at the Premises, starting on the Operational Start Date. "Net Sales" means all money taken by the Machines at the Premises (cash, card and app), less sales tax collected and customer refunds. The Sales Share for each calendar month is due by the fifteenth (15th) day of the next month, together with a written sales report showing Net Sales for each Machine.',
     '<b>6A. Profit Share.</b> Starting in Month 4, in addition to the Monthly Placement Fee, Vendor shall pay Location five percent (5%) of the Net Profit above Four Thousand Dollars ($4,000.00) in each calendar month (the "Profit Share"). "Net Profit" for a month means Net Sales from all Machines at the Premises, less the cost of the products sold and the card and app processing fees on those sales. "Net Sales" means all money taken by the Machines at the Premises (cash, card and app), less sales tax collected and customer refunds. The Profit Share for each calendar month is due by the fifteenth (15th) day of the next month, together with a written report showing Net Sales, product cost and processing fees for each Machine, whether or not a Profit Share is owed that month.'),

    # 8: "we will go 50/50 on all media link sponsors"
    ('is shared as follows each calendar month. Until Vendor\'s share for the month equals that month\'s Monthly Placement Fee, the revenue is split fifty percent (50%) to Location and fifty percent (50%) to Vendor, and Vendor\'s share is credited against that month\'s Monthly Placement Fee. Once Vendor\'s share for the month has covered the full Monthly Placement Fee, all further MediaLink revenue for that month is paid one hundred percent (100%) to Location. Location\'s share is paid to Location with that month\'s Monthly Placement Fee. Vendor shall give Location a monthly statement of all MediaLink advertising and sponsorship revenue from the Premises.',
     'is split fifty percent (50%) to Location and fifty percent (50%) to Vendor. Vendor shall pay Location\'s share for each calendar month by the fifteenth (15th) day of the next month, together with a statement of all MediaLink advertising and sponsorship revenue from the Premises for that month. Location\'s share is in addition to, and does not reduce, the Monthly Placement Fee.'),

    # 13: "Change flex with repair times ... cant hold them to 2 day turn around"
    ('Vendor shall restock an empty or low Machine, and repair or replace a Machine that is not working, within two (2) business days of learning of it or of Location\'s notice.',
     'Vendor shall restock an empty or low Machine within two (2) business days of learning of it or of Location\'s notice. If a Machine is not working, Vendor shall respond within three (3) business days of learning of it or of Location\'s notice and repair or replace it as soon as reasonably possible. If a repair needs parts that have to be ordered or manufactured, Vendor shall, within that response time, give Location a written repair schedule with an expected completion date, keep Location updated, and complete the repair by that date unless the Parties agree a later date in writing.'),
]

clean, marked = src, src
for old, new in E:
    n = src.count(old)
    if n != 1:
        sys.exit(f'v7 text found {n} times, expected once: {old[:80]}')
    clean = clean.replace(old, new)
    if old.startswith('Version 7'):
        marked = marked.replace(old, 'Version 8 draft with Peak\'s changes to v7, 11 December 2026.')
    else:
        marked = marked.replace(old, f'<span class="del">{old}</span> <span class="chg">{new}</span>')

STYLE = '.chg{background:#fff2a8}\n.del{text-decoration:line-through;color:#a00}\n'
NOTE = ('<table style="margin:0 0 12pt"><tr><td style="width:100%;border:1px solid #c90;background:#fff8e1;font-size:9.5pt;padding:6pt 8pt">'
        '<b>How to read this draft.</b> It is v7, the version sent to Zenith &amp; Sky on 10 December, with Peak\'s changes after their reply. '
        'Text with a <span class="chg">yellow background</span> is new or changed. Text that is <span class="del">struck through</span> is removed. '
        'Changed: Sections 1, 2, 3, 6, 6A, 8 and 13. Everything else is as in v7.</td></tr></table>\n')
marked = marked.replace('</style>', STYLE + '</style>', 1)
i = marked.index('</p>', marked.index('class="sub"')) + 4
marked = marked[:i] + '\n' + NOTE + marked[i:]

open(os.path.join(D, 'zenith-and-sky-placement-agreement-v8.html'), 'w', encoding='utf-8').write(clean)
open(os.path.join(D, 'zenith-and-sky-placement-agreement-v8-changes.html'), 'w', encoding='utf-8').write(marked)
print('ok', len(E), 'changes')
