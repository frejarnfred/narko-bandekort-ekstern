#!/usr/bin/env python3
"""Bygger datafilen til den interne udgave (docs/intern/data/intern.json).
Genbruger build.py (aliaser, by->region, anlæg, målinger) og tilføjer grupperinger, narkorelevans og kilder.
Kun jeres Excel-ark bruges. Brug: python3 build_intern.py <excel.xlsx> <regioner_geo.json> <docs/intern/data>"""
import sys, os, json, runpy, tempfile, collections, datetime, re

XLSX, GEO, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(OUT, exist_ok=True)
tmp = tempfile.mkdtemp()
sys.argv = ['build.py', XLSX, GEO, os.path.join(tmp, 'data')]
B = runpy.run_path(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'build.py'))
wb, alias, REG = B['wb'], B['alias'], B['REG']
RID2NAVN = {v: k for k, v in REG.items()}

def regioner_for(sted):
    """By/sted -> sæt af regionsnavne (samme regler som det eksterne heatmap)."""
    ud, ukendte = set(), []
    for c in B['clean'](sted or ''):
        reg = B['CITY_REGION'].get(c) or B['CITY_REGION'].get(re.sub(r'\s+[a-zæøå]{1,2}$', '', c))
        (ud.add(reg) if reg else ukendte.append(c))
    return ud, ukendte

def ren(t):
    """Fjerner usynlige kontroltegn fra Excel (fx U+0080–U+009F), men beholder linjeskift."""
    return re.sub(r'[\x00-\x09\x0b-\x1f\x7f-\x9f]', '', str(t or '')).strip()

def dato(v):
    if isinstance(v, datetime.datetime): return v.date().isoformat()
    if isinstance(v, datetime.date): return v.isoformat()
    return None

# --- Kilder (arket kilder; række = Excel-rækkenummer, som NR kildegrundlag henviser til)
kilder = {}
for i, r in enumerate(wb['kilder'].iter_rows(min_row=2, values_only=True), start=2):
    sted, bande, tekst, set_, publ, titel, kilde = (list(r) + [None]*7)[:7]
    if not any(r): continue
    url = kilde.strip() if isinstance(kilde, str) and kilde.strip().startswith('http') else None
    medie = None
    if url: medie = re.sub(r'^https?://(www\.)?', '', url).split('/')[0]
    elif kilde: medie = str(kilde).strip()
    regs, ukendte = regioner_for(sted)
    flag = []
    if not sted or str(sted).strip().lower() in ('ukendt', ''): flag.append('ukendt sted')
    elif ukendte: flag.append('sted uden region: ' + ', '.join(sorted(set(ukendte))))
    if not dato(publ): flag.append('manglende publiceringsdato')
    if not (titel or '').strip(): flag.append('mangler titel')
    kilder[i] = dict(id=i, sted=(sted or '').strip(), bande_raa=(bande or '').strip(), citat=ren(tekst),
                     set=dato(set_), publiceret=dato(publ), titel=ren(titel), medie=medie, url=url,
                     regioner=sorted(regs), grupper=[], narko=False, flag=flag)

# --- NR kildegrundlag: kobling kilde -> gruppering og narkorelateret
for r in list(wb['NR kildegrundlag'].iter_rows(values_only=True))[1:]:
    g, rk, sted, titel, kilde, narko, omr = (list(r) + [None]*7)[:7]
    if not g or rk is None: continue
    gstd = alias.get(str(g).strip().lower())
    k = kilder.get(int(rk))
    if not gstd or not k: continue
    if gstd not in k['grupper']: k['grupper'].append(gstd)
    if str(narko).strip().lower() == 'ja': k['narko'] = True

# --- Narkorelevans-arket (nationale tal, som I har beregnet dem)
grupper = []
for r in list(wb['Narkorelevans (NR)'].iter_rows(values_only=True))[1:]:
    if not r[0]: continue
    navn = r[0].strip()
    ks = [k for k in kilder.values() if navn in k['grupper']]
    pr_region = collections.Counter(reg for k in ks for reg in k['regioner'])
    ds = str(r[6] or '')
    grupper.append(dict(navn=navn, omtaler=int(r[1] or 0), narko=int(r[2] or 0),
                        narkorelevans=round(float(r[3] or 0) * 100, 1),
                        datastyrke='Høj' if ds.startswith('Høj') else 'Mellem' if ds.startswith('Mellem') else 'Lav',
                        hyppigste_omraader=(r[5] or '').strip(), bemaerkning=(r[7] or '') or None,
                        regioner=dict(sorted(pr_region.items(), key=lambda x: -x[1]))))
grupper.sort(key=lambda g: -g['omtaler'])

# --- Infofelt pr. by (arket grupperinger)
noter = []
for r in list(wb['grupperinger'].iter_rows(values_only=True))[1:]:
    if r[0] and r[5]:
        regs, _ = regioner_for(r[0])
        noter.append(dict(by=r[0].strip(), anlaeg=(r[1] or '').strip(), tekst=str(r[5]).strip(), regioner=sorted(regs)))

# --- Regionens top 3 stoffer (højeste regionale median)
top3 = {}
for rt in B['regionstal']:
    top3.setdefault(RID2NAVN[rt['region_id']], []).append((rt['median'], rt['stof']))
top3 = {k: [s for _, s in sorted(v, reverse=True)[:3]] for k, v in top3.items()}

metode = [dict(emne=r[0], tekst=r[1]) for r in list(wb['NR metode'].iter_rows(values_only=True))[1:] if r[0]]

# --- Relationer (build/relationer.csv): alliancer, konflikter, støtte og overlap, kodet ud fra citaterne
import csv
relationer, navne = [], {g['navn'] for g in grupper}
rel_fil = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'relationer.csv')
for r in csv.DictReader(open(rel_fil, encoding='utf-8'), delimiter=';'):
    a, b = r['gruppe_a'].strip(), r['gruppe_b'].strip()
    for n in (a, b):
        if n not in navne: sys.exit(f'relationer.csv: ukendt gruppering {n!r}')
    ids = [int(x) for x in r['kilderaekker'].split(',') if x.strip()]
    for i in ids:
        k = kilder.get(i)
        if not k: sys.exit(f'relationer.csv: kilderække {i} findes ikke')
        if not (a in k['grupper'] and b in k['grupper']):
            print(f'ADVARSEL relationer.csv: kilde {i} er ikke kodet med både {a} og {b} ({k["grupper"]})')
    relationer.append(dict(a=a, b=b, type=r['type'].strip(), kilder=ids, note=r['note'].strip()))

ud = dict(relationer=relationer, grupper=grupper, kilder=list(kilder.values()), region_top3=top3, metode=metode,
          region_grupper={k: sorted(v, key=str.lower) for k, v in B['regs_groups'].items()})
with open(os.path.join(OUT, 'intern.json'), 'w', encoding='utf-8') as fh:
    json.dump(ud, fh, ensure_ascii=False, separators=(',', ':'))
print(f"intern: {len(grupper)} grupperinger, {len(kilder)} kilder, {sum(1 for k in kilder.values() if k['flag'])} med flag, "
      f"{sum(1 for k in kilder.values() if not k['grupper'])} uden kodet gruppering")
