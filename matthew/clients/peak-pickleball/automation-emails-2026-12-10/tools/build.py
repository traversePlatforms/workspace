#!/usr/bin/env python3
"""Builds the 10 Dec 2026 Peak email versions (HTML + plain text), preview copies and manifest.json.
Drafts only: writes files into this folder, sends nothing, loads nothing.
Usage: python3 build.py <automations.json read-only copy>"""
import html, re, os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from content import E, L, IMG

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
MOCK = '/home/yard/main/matthew/clients/peak-pickleball/website-mock/img'
A = {a['id']: a for a in json.load(open(sys.argv[1]))['automations']}

NAVY = '#1F3D67'; CYAN = '#23C5E2'; INK = '#231F20'; BG = '#F3F5F7'; MUTED = '#5B6472'; BODY = '#3A3F47'
F = "Inter, 'Segoe UI', Arial, Helvetica, sans-serif"; HF = "'Golos Text', 'Segoe UI', Arial, Helvetica, sans-serif"
LOGO_BLACK = 'https://traverseplatforms.com/outbox-092b0f/auto/a.php?w=peak&amp;f=peak-logo-fit-black.png'
LOGO_WHITE = 'https://peakpickleball.us/[IMAGE: Peak logo, Logo Fit White, on solid navy #1F3D67 (not transparent), 480 x 46 px shown at 240 x 23]'
TAG = 'Learn. Play. Connect. Belong.'; SIGN = '— The Peak Pickleball Team'
ADDR = 'Peak Pickleball · 1730 Briargate Blvd, Colorado Springs, CO 80920 · (719) 377-4725'

def esc(t): return html.escape(t, quote=False)
def inline(t):
    t = esc(t)
    t = re.sub(r'\*\*(.+?)\*\*', r'<strong style="color:%s">\1</strong>' % INK, t)
    t = re.sub(r'\[([^\]]+)\]\((\w+)\)', lambda m: '<a href="%s" style="color:%s;text-decoration:underline;font-weight:600">%s</a>' % (html.escape(L[m.group(2)]), NAVY, m.group(1)), t)
    return t
def plain(t):
    t = re.sub(r'\*\*(.+?)\*\*', r'\1', t)
    return re.sub(r'\[([^\]]+)\]\((\w+)\)', lambda m: '%s (%s)' % (m.group(1), L[m.group(2)]), t)
def img_src(k): return 'https://peakpickleball.us/[IMAGE: %s]' % IMG[k][0]
def img(k, w, h, alt, radius=0):
    return ('<img src="%s" width="%d" height="%d" alt="%s" style="display:block;width:100%%;max-width:%dpx;height:%dpx;object-fit:cover;border:0;outline:none;text-decoration:none;%sbackground:#DDE3EA;color:%s;font:600 14px %s">'
            % (html.escape(img_src(k)), w, h, html.escape(alt), w, h, 'border-radius:%dpx;' % radius if radius else '', NAVY, F))
def P(t, size=16, color=BODY, m='0 0 16px'): return '<p style="margin:%s;font:%dpx/1.6 %s;color:%s">%s</p>' % (m, size, F, color, inline(t))
def button(label, key, big=False):
    pad = '17px 34px' if big else '13px 24px'; fs = 17 if big else 16
    return ('<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:8px 0 22px"><tr><td align="center" bgcolor="%s" style="background:%s;border-radius:8px">'
            '<a href="%s" style="display:inline-block;padding:%s;font:700 %dpx/1 %s;color:%s;text-decoration:none;border-radius:8px">%s</a></td></tr></table>'
            % (CYAN, CYAN, html.escape(L[key]), pad, fs, F, NAVY, esc(label)))

def blocks_html(body, promo):
    o = []
    for b in body:
        k = b[0]
        if k == 'p': o.append(P(b[1]))
        elif k == 'small': o.append(P(b[1], 14, MUTED, '18px 0 6px'))
        elif k == 'h2': o.append('<p style="margin:22px 0 8px;font:700 13px/1.4 %s;letter-spacing:2px;text-transform:uppercase;color:%s">%s</p>' % (F, NAVY, esc(b[1])))
        elif k == 'list':
            o.append('<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:0 0 14px">' + ''.join(
                '<tr><td valign="top" width="18" style="padding:2px 0 8px;font:700 16px/1.6 %s;color:%s">&bull;</td><td style="padding:2px 0 8px;font:16px/1.6 %s;color:%s">%s</td></tr>' % (F, CYAN, F, BODY, inline(x)) for x in b[1]) + '</table>')
        elif k == 'facts':
            rows = ''.join('<tr><td valign="top" width="112" style="padding:0 10px 12px 0;font:700 12px/1.6 %s;letter-spacing:1px;text-transform:uppercase;color:%s">%s</td><td valign="top" style="padding:0 0 12px;font:15px/1.55 %s;color:%s">%s</td></tr>'
                           % (F, NAVY, esc(l), F, INK, inline(v)) for l, v in b[1])
            o.append('<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%%" style="margin:4px 0 18px;background:%s;border-left:4px solid %s"><tr><td style="padding:18px 18px 6px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%%">%s</table></td></tr></table>' % (BG, CYAN, rows))
        elif k == 'btn': o.append(button(b[1], b[2], big=promo))
        elif k == 'offer':
            o.append('<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%%" style="margin:6px 0 20px"><tr><td align="center" bgcolor="%s" style="background:%s;border-radius:10px;padding:24px 20px">'
                     '<p style="margin:0;font:900 44px/1.1 %s;color:%s;letter-spacing:1px">%s</p><p style="margin:8px 0 0;font:700 17px/1.4 %s;color:#FFFFFF">%s</p><p style="margin:10px 0 0;font:14px/1.5 %s;color:#CFE6F2">%s</p></td></tr></table>'
                     % (NAVY, NAVY, HF, CYAN, inline(b[1]), F, inline(b[2]), F, inline(b[3])))
        elif k == 'stat':
            o.append('<p style="margin:0 0 4px;text-align:center;font:900 54px/1 %s;color:%s">%s</p><p style="margin:0 0 22px;text-align:center;font:700 12px/1.4 %s;letter-spacing:2px;text-transform:uppercase;color:%s">%s</p>' % (HF, NAVY, esc(b[1]), F, MUTED, esc(b[2])))
        elif k == 'prices':
            cells = []
            for i, (n, pr, line) in enumerate(b[1]):
                bg = [INK, NAVY, CYAN][i % 3]; fg = INK if bg == CYAN else '#FFFFFF'; sub = INK if bg == CYAN else '#CFE6F2'
                cells.append('<div style="display:inline-block;vertical-align:top;width:100%%;max-width:172px;margin:0 3px 8px"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%%"><tr><td align="center" bgcolor="%s" style="background:%s;border-radius:8px;padding:16px 10px">'
                             '<p style="margin:0;font:700 11px/1.4 %s;letter-spacing:1px;text-transform:uppercase;color:%s">%s</p><p style="margin:6px 0 6px;font:900 26px/1.1 %s;color:%s">%s</p><p style="margin:0;font:13px/1.45 %s;color:%s">%s</p></td></tr></table></div>'
                             % (bg, bg, F, sub, esc(n), HF, fg, esc(pr), F, sub, inline(line)))
            o.append('<div style="text-align:center;font-size:0;margin:4px 0 14px">' + ''.join(cells) + '</div>')
        elif k == 'tiles':
            cells = []
            for (ik, t, d, ll, lk) in b[1]:
                cells.append('<div style="display:inline-block;vertical-align:top;width:100%%;max-width:258px;margin:0 6px 14px;text-align:left"><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%%" style="background:#FFFFFF;border:1px solid #E2E6EB;border-radius:10px"><tr><td style="padding:0;line-height:0;font-size:0">%s</td></tr>'
                             '<tr><td style="padding:14px 16px 16px"><p style="margin:0 0 6px;font:700 17px/1.3 %s;color:%s">%s</p><p style="margin:0 0 10px;font:14px/1.5 %s;color:%s">%s</p><a href="%s" style="font:700 14px/1.4 %s;color:%s;text-decoration:none">%s &rarr;</a></td></tr></table></div>'
                             % (img(ik, 258, 166, t, 0), HF, NAVY, esc(t), F, BODY, esc(d), html.escape(L[lk]), F, NAVY, esc(ll)))
            o.append('<div style="text-align:center;font-size:0;margin:6px -6px 8px">' + ''.join(cells) + '</div>')
        else: raise ValueError(k)
    return '\n'.join(o)

def blocks_text(body):
    o = []
    for b in body:
        k = b[0]
        if k in ('p', 'small'): o.append(plain(b[1]))
        elif k == 'h2': o.append(b[1].upper())
        elif k == 'list': o.append('\n'.join('- ' + plain(x) for x in b[1]))
        elif k == 'facts': o.append('\n'.join('%s: %s' % (l, plain(v)) for l, v in b[1]))
        elif k == 'btn': o.append('%s: %s' % (b[1], L[b[2]]))
        elif k == 'offer': o.append('%s %s\n%s' % (plain(b[1]), plain(b[2]), plain(b[3])))
        elif k == 'stat': o.append('%s %s' % (b[1], b[2]))
        elif k == 'prices': o.append('\n'.join('%s: %s. %s' % (n, p, plain(l)) for n, p, l in b[1]))
        elif k == 'tiles': o.append('\n\n'.join('%s: %s\n%s: %s' % (t, d, ll, L[lk]) for (_, t, d, ll, lk) in b[1]))
    return '\n\n'.join(o)

def footer_table(promo=False):
    tag = '' if promo else '<tr><td align="center" style="padding:18px 24px 6px;font:700 13px/1.4 %s;color:%s;letter-spacing:1px">%s</td></tr>' % (F, NAVY, TAG)
    return ('<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px">' + tag +
            '<tr><td align="center" style="padding:16px 24px 28px;font:12px/1.6 Arial,Helvetica,sans-serif;color:%s">%s<br>You are getting this because you have an account with Peak Pickleball. '
            '<a href="{unsubscribe_url}" style="color:%s;text-decoration:underline">Unsubscribe</a></td></tr></table>' % (MUTED, esc(ADDR), MUTED))

def card(e):
    if e['kind'] == 'S':
        logo = ('<table role="presentation" cellpadding="0" cellspacing="0" border="0" style="margin:0 0 24px"><tr><td style="padding:0"><img src="%s" width="220" alt="Peak Pickleball" style="display:block;width:220px;max-width:100%%;height:auto;border:0;color:%s;font:700 18px %s"></td></tr></table>' % (LOGO_BLACK, NAVY, F))
        inner = (logo + '<h1 style="margin:0 0 18px;font:700 24px/1.3 %s;color:%s">%s</h1>\n' % (HF, NAVY, esc(e['h1'])) + blocks_html(e['body'], False) +
                 '<p style="margin:20px 0 0;font:16px/1.55 %s;color:%s">%s</p>' % (F, INK, SIGN))
        return ('<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%%;max-width:600px">\n<tr><td style="background:#FFFFFF;border-radius:12px;padding:30px 32px 30px">\n%s\n</td></tr>\n</table>' % inner)
    eb, hl, pill = e['band']; hk = e['hero']
    rows = [
        '<tr><td align="center" bgcolor="%s" style="background:%s;padding:22px 20px;border-radius:12px 12px 0 0"><img src="%s" width="240" alt="Peak Pickleball" style="display:block;width:240px;max-width:100%%;height:auto;margin:0 auto;border:0;color:#FFFFFF;font:700 20px %s"></td></tr>' % (INK, INK, html.escape(LOGO_WHITE), F),
        '<tr><td style="padding:0;line-height:0;font-size:0">%s</td></tr>' % img(hk, 600, 320, IMG[hk][0].split(',')[0]),
        '<tr><td align="center" bgcolor="%s" style="background:%s;padding:28px 30px 30px"><p style="margin:0;font:700 13px/1.4 %s;letter-spacing:3px;color:%s">%s</p><h1 style="margin:10px 0 0;font:900 32px/1.12 %s;color:#FFFFFF;letter-spacing:.5px">%s</h1></td></tr>' % (NAVY, NAVY, F, CYAN, esc(eb), HF, esc(hl)),
        '<tr><td style="background:#FFFFFF;padding:30px 34px 10px">\n%s\n<p style="margin:16px 0 0;font:700 16px/1.5 %s;color:%s">%s</p></td></tr>' % (blocks_html(e['body'], True), F, INK, SIGN.replace('— ', '')),
        '<tr><td align="center" bgcolor="%s" style="background:%s;padding:22px 20px;border-radius:0 0 12px 12px;font:800 16px/1.4 %s;letter-spacing:2px;color:#FFFFFF">LEARN. PLAY. CONNECT. <span style="color:%s">BELONG.</span></td></tr>' % (INK, INK, HF, CYAN),
    ]
    return '<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:100%%;max-width:600px;background:#FFFFFF;border-radius:12px">\n%s\n</table>' % '\n'.join(rows)

PRE_FILL = '&#847;&zwnj;&nbsp;' * 40
def doc(e, meta):
    subj = e['subject']
    head = ('DRAFT, 10 Dec 2026. Not sent, not loaded into Outbox. Peak Pickleball automation email, new version for Cammie and Tyler to review.\n'
            'Automation: %s (Outbox id: %s), email %d of %d in it (Outbox step %d; load with: php cli.php design peak %s %d <this file> <.txt> "<note>")\n'
            'Trigger and timing (live build): %s\nType: %s\nSubject: %s\nAlternate subjects: %s\nPreview text: %s\nMerge fields: %s\n'
            'What changed and why: %s\nImages are placeholders (https://peakpickleball.us/[IMAGE: ...]): real Peak photos only, Cammie picks; member photo consent is Peak\'s call. '
            'The footer table after the card is dropped by Outbox\'s loader, which adds the real footer. {unsubscribe_url} is filled by Outbox at send time.\n'
            % (meta['name'], e['aid'], meta['email_no'], meta['emails_in_auto'], meta['step_no'], e['aid'], meta['step_no'], meta['trigger'],
               'SERVICE (light layout: logo, short text, one button; built for Primary)' if e['kind'] == 'S' else 'PROMOTIONAL (Peak look: ink header, real photo, navy band, offer or tiles, big button)',
               subj, ' | '.join(e['alts']), e['pre'], ', '.join(meta['merge']) or 'none', e.get('change', '')))
    head = '<!DOCTYPE html>\n<!--\n' + head.replace('--', '-') + '-->\n'
    return (head + '<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="x-apple-disable-message-reformatting">'
            '<meta name="color-scheme" content="light"><meta name="supported-color-schemes" content="light"><title>%s</title></head>\n<body style="margin:0;padding:0;background:%s">\n'
            '<div style="display:none;max-height:0;overflow:hidden;opacity:0;mso-hide:all">%s%s</div>\n'
            '<table role="presentation" width="100%%" cellpadding="0" cellspacing="0" border="0" style="background:%s"><tr><td align="center" style="padding:24px 10px">\n%s\n%s\n</td></tr></table>\n</body></html>\n'
            % (esc(subj), BG, esc(e['pre']), PRE_FILL, BG, card(e), footer_table(e['kind'] == 'P')))

def text(e):
    h = e['h1'] if e['kind'] == 'S' else e['band'][1].capitalize()
    t = h + '\n\n' + blocks_text(e['body']) + '\n\n' + SIGN + '\n\n--\n' + TAG + '\n' + ADDR + '\nUnsubscribe: {unsubscribe_url}\n'
    return t

def main():
    seen = {}; man = []
    for e in E:
        a = A[e['aid']]
        emails = [i for i, s in enumerate(a['steps']) if s['ch'] == 'email']
        n = seen.get(e['aid'], 0); seen[e['aid']] = n + 1
        si = emails[n]; cur = a['steps'][si]['versions'][-1]
        all_text = json.dumps([e['subject'], e['body']])
        merge = sorted(set(re.findall(r'\{([a-z_0-9]+)\}', all_text)) - {'unsubscribe_url'})
        meta = dict(name=a['name'], email_no=n + 1, emails_in_auto=len(emails), step_no=si + 1, trigger=a.get('desc', ''), merge=['{%s}' % m for m in merge])
        base = '%s-%s' % (e['no'], e['slug'])
        h = doc(e, meta); t = text(e)
        for bad in re.findall(r'\{([a-z_0-9]+)\}', h + t):
            assert bad in ('first_name', 'class_time', 'visits_60', 'saving_line', 'unsubscribe_url'), bad
        open(os.path.join(OUT, base + '.html'), 'w').write(h)
        open(os.path.join(OUT, base + '.txt'), 'w').write(t)
        man.append(dict(file=base + '.html', text=base + '.txt', automation_id=e['aid'], automation=a['name'], automation_state=a['state'],
                        email_no=n + 1, cli_step_no=si + 1, step_label=a['steps'][si]['label'], type='service' if e['kind'] == 'S' else 'promotional',
                        subject=e['subject'], preview=e['pre'], current_subject=cur.get('subject', ''), current_version=cur.get('v'),
                        fill_count=len(re.findall(r'\[FILL', t)), html_bytes=len(h.encode()),
                        load='php cli.php design peak %s %d %s %s "10 Dec deep dive: new version (Matthew: make new versions for each email template)"' % (e['aid'], si + 1, base + '.html', base + '.txt')))
        # preview copy: stand-in photos and sample merge values
        pv = h
        def sub_img(m):
            desc = html.unescape(m.group(1))
            for k, v in IMG.items():
                if v[0] == desc: return 'src="%s"' % ('../../../website-mock/img/' + v[3] if v[3] else '')
            if 'Logo Fit White' in desc: return 'src="../../../website-mock/img/logo-fit-white.png"'
            return m.group(0)
        pv = re.sub(r'src="https://peakpickleball\.us/\[IMAGE: ([^\]]*)\]"', sub_img, pv)
        pv = pv.replace(LOGO_BLACK, '../../../website-mock/img/logo-fit-black.png')
        for k, v in {'first_name': 'Jordan', 'class_time': '6:00 pm', 'visits_60': '9', 'saving_line': 'Your court fees in the last 60 days came to $96. Peak Play would have cost $39 plus $7 an hour.', 'unsubscribe_url': '#'}.items():
            pv = pv.replace('{%s}' % k, v)
        open(os.path.join(OUT, 'previews', 'html', base + '.html'), 'w').write(pv)
    json.dump(dict(built='2026-12-10', note='DRAFT versions, nothing loaded. cli_step_no is the number Outbox\'s "php cli.php design" takes: it counts every step, texts included, so it differs from email_no in mixed text+email automations (patch-05, 07, 10, 12, 13). Run from Outbox\'s public folder with these files copied next to it.',
                   files=man), open(os.path.join(OUT, 'manifest.json'), 'w'), indent=1, ensure_ascii=False)
    print(len(man), 'emails;', sum(1 for m in man if m['type'] == 'service'), 'service;', sum(m['fill_count'] for m in man), 'FILL marks')

main()
