"""Sætter et versionsnummer på css/js/data i docs/index.html og docs/intern/index.html,
så browsere ikke bruger gamle filer fra cachen. Kør efter hver ændring: python3 build/stamp.py"""
import hashlib,pathlib,re
d=pathlib.Path(__file__).resolve().parent.parent/'docs'
h=hashlib.sha1()
for f in sorted(p for p in d.rglob('*') if p.is_file() and p.suffix in ('.css','.js','.json','.geojson') and 'vendor' not in p.parts):h.update(f.read_bytes())
v=h.hexdigest()[:8]
for p in (d/'index.html',d/'intern'/'index.html'):
    if not p.exists():continue
    s=p.read_text(encoding='utf-8')
    s=re.sub(r'((?:href|src)="(?:\.\./)?(?:style\.css|app\.js|intern\.css|intern\.js))(\?v=[^"]*)?"',rf'\1?v={v}"',s)
    s=re.sub(r'<meta name="version" content="[^"]*">',f'<meta name="version" content="{v}">',s)
    if '<meta name="version"' not in s:s=s.replace('<meta charset="utf-8">',f'<meta charset="utf-8"><meta name="version" content="{v}">',1)
    p.write_text(s,encoding='utf-8')
print('version',v)
