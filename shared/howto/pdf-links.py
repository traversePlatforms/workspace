#!/usr/bin/env python3
"""Where each internal link in a PDF lands (14 Dec 2026, for the how-to contents pages; used by kit.mjs).
   python3 pdf-links.py guide.pdf  ->  JSON {"pages": N, "links": [{"page": 1, "target": 5, "dest": "s-3"}, ...]}
   page and target count from 1. Chrome prints <a href="#id"> as a link whose /Dest names "id" (or holds the page itself).
   python3 pdf-links.py guide.pdf --outline file.json  also writes bookmarks: [{"title", "page", "kids": [...]}]."""
import json, sys
from pypdf import PdfReader, PdfWriter
from pypdf.generic import Fit

def resolve(reader, d, names):
    if d is None: return None
    d = d.get_object() if hasattr(d, 'get_object') else d
    if isinstance(d, (str, bytes)) or type(d).__name__ in ('NameObject', 'TextStringObject', 'ByteStringObject'):
        key = d.decode('latin-1') if isinstance(d, bytes) else str(d)
        return names.get(key) or names.get(key.lstrip('/'))
    if isinstance(d, dict) and '/D' in d: return resolve(reader, d['/D'], names)
    try: return reader.get_page_number(d[0].get_object()) + 1
    except Exception: return None

def links(path):
    r = PdfReader(path)
    names = {}
    for k, v in (r.named_destinations or {}).items():
        try: names[str(k)] = r.get_destination_page_number(v) + 1
        except Exception: pass
    out = []
    for i, p in enumerate(r.pages):
        for a in p.get('/Annots') or []:
            a = a.get_object()
            if a.get('/Subtype') != '/Link': continue
            dest, act = a.get('/Dest'), a.get('/A')
            name = None
            if dest is None and act is not None:
                act = act.get_object()
                if act.get('/S') == '/GoTo': dest = act.get('/D')
            if dest is not None:
                dd = dest.get_object() if hasattr(dest, 'get_object') else dest
                if not isinstance(dd, list): name = str(dd).lstrip('/')
                out.append({'page': i + 1, 'dest': name, 'target': resolve(r, dest, names), 'rect': [float(x) for x in a['/Rect']]})
    return {'pages': len(r.pages), 'links': out}

if __name__ == '__main__':
    path = sys.argv[1]
    if '--outline' in sys.argv:
        items = json.load(open(sys.argv[sys.argv.index('--outline') + 1]))
        w = PdfWriter(clone_from=path)
        def add(lst, parent=None):
            for it in lst:
                o = w.add_outline_item(it['title'], it['page'] - 1, parent=parent, fit=Fit.fit())
                add(it.get('kids') or [], o)
        add(items)
        w.write(path)
    print(json.dumps(links(path)))
