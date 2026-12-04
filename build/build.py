#!/usr/bin/env python3
"""Bygger de eksterne datafiler (afsnit 10.1). Kun jeres Excel-ark og GeoJSON bruges.
Brug: python3 build.py <excel.xlsx> <regioner_geo.json> <udmappe>"""
import sys, json, re, math, statistics as st, collections, datetime, os
import openpyxl

XLSX, GEO, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(OUT, exist_ok=True)

REG = {'Nordjylland':1081,'Midtjylland':1082,'Syddanmark':1083,'Hovedstaden':1084,'Sjælland':1085}
# Anlæg: Excel-bynavn -> (id, by, anlægsnavn, region)
PLANTS = {
 'Esbjerg':('a01','Esbjerg','Esbjerg Renseanlæg Vest','Syddanmark'),
 'Frederecia':('a02','Fredericia','Fredericia Spildevand','Syddanmark'),
 'Herning':('a03','Herning','Herning Renseanlæg','Midtjylland'),
 'Hillerød':('a04','Hillerød','Hillerød Renseanlæg','Hovedstaden'),
 'Hjørring':('a05','Hjørring','Hjørring Renseanlæg','Nordjylland'),
 'Hobro':('a06','Hobro / Himmerland','Mariagerfjord Renseanlæg','Nordjylland'),
 'Holbæk':('a07','Holbæk','Holbæk Renseanlæg','Sjælland'),
 'Horsens':('a08','Horsens','Horsens Centralrenseanlæg','Midtjylland'),
 'Kolding':('a09','Kolding','Kolding Renseanlæg','Syddanmark'),
 'København C, N':('a10','København N, C','Lynetten Nordre','Hovedstaden'),
 'København C':('a11','København C','Lynetten Søndre','Hovedstaden'),
 'København NV':('a12','København NV','Måløv Renseanlæg','Hovedstaden'),
 'København SV (Avedøre)':('a13','København SV','Avedøre Renseanlæg','Hovedstaden'),
 'Københavns SV (Mosede)':('a14','København SV','Mosede Renseanlæg','Hovedstaden'),
 'København V':('a15','København V','Damhusåen Renseanlæg','Hovedstaden'),
 'Køge ':('a16','Køge','Køge-Egnens Renseanlæg','Sjælland'),
 'Næstved':('a17','Næstved','Næstved Renseanlæg','Sjælland'),
 'Odense C, SV':('a18','Odense C, SV','Ejby Mølle Renseanlæg','Syddanmark'),
 'Odense NV':('a19','Odense NV','Nordvest Renseanlæg','Syddanmark'),
 'Ringsted':('a20','Ringsted','Ringsted Centralrenseanlæg','Sjælland'),
 'Silkeborg':('a21','Silkeborg','Søholt Renseanlæg','Midtjylland'),
 'Slagelse':('a22','Slagelse','Slagelse Renseanlæg','Sjælland'),
 'Vejle':('a23','Vejle','Vejle Centralrenseanlæg','Syddanmark'),
 'Aalborg V':('a24','Aalborg V','Aalborg Renseanlæg Vest','Nordjylland'),
 'Aalborg Ø':('a25','Aalborg Ø','Aalborg Renseanlæg Øst','Nordjylland'),
 'Århus C':('a26','Aarhus C','Marselisborg Renseanlæg','Midtjylland'),
 'Århus N':('a27','Aarhus N','Egå Renseanlæg','Midtjylland'),
 'Århus SV':('a28','Aarhus SV','Viby Renseanlæg','Midtjylland'),
 'Århus V':('a29','Aarhus V','Åby Renseanlæg','Midtjylland'),
}
# Visningsplacering (F1.5): Lynetten Nordre ved Trekroner-fortet (til godkendelse)
# Lynetten Nordre og Søndre har samme koordinat i Excel; Søndre vises ved Trekroner-fortet (kun visning)
DISPLAY = {'a11': (55.6919, 12.6264)}

# By -> region (til godkendelse); nøgler er normaliserede, små bogstaver
CITY_REGION = {}
def add(region, *names):
    for n in names: CITY_REGION[n.lower()] = region
add('Hovedstaden','københavn','københavn n','københavn nv','københavn sv','københavn s','københavn c','københavn ø','københavn v',
    'helsingør','hillerød','ishøj','bagsværd','gladsaxe','husum','brøndby','hørsholm','kvistgård','lyngby','glostrup',
    'købenahvn','københvan sv','københan v')
add('Sjælland','holbæk','køge','næstved','roskilde','kalundborg','ringsted','slagelse','nykøbing falster','sydsjælland',
    'sjællands odde','midt og vestsjælland','vordingborg','herfølge')
add('Syddanmark','odense','esbjerg','kolding','fredericia','vejle','nyborg','kerteminde','sønderborg','sønderjylland','sønderjyllan')
add('Midtjylland','århus','aarhus','århus v','randers','herning','ikast','horsens','silkeborg','skanderborg','viborg','løsning')
add('Nordjylland','aalborg','nørresundby','hjørring','hobro')

def clean(s):
    s = re.sub(r'\(.*?\)', ' ', s.replace('\xa0',' '))
    return [p.strip().lower() for p in re.split(r'[;/\n]', s) if p.strip()]

wb = openpyxl.load_workbook(XLSX, read_only=True, data_only=True)
log = []

# --- Aliaser
alias = {}
for r in list(wb['NR Aliaser'].iter_rows(values_only=True))[1:]:
    if not r[0]: continue
    std = r[0].strip()
    alias[std.lower()] = std
    for raw in re.split(r'[;,]', r[1] or ''):
        raw = raw.strip()
        if raw: alias.setdefault(raw.lower(), std)

# --- Grupperinger pr. region: kolonne E ("Gruppering") i arket grupperinger (besluttet af Frej 4/12-2026).
# Hver by (også byer uden renseanlæg) placeres i en region; navnene normaliseres med arket NR Aliaser.
# Rettelser af stavemåder, der ikke står i NR Aliaser, ligger i KOL_E_RETTELSER og logges.
KOL_E_RETTELSER = {'comanhes': 'Comanches', 'ha': 'Hells Angels', 'ukendt bande': 'Ukendt/ikke navngivet',
                   'immortals mc': 'Immortals MC', 'black army': 'Black Army', 'mv': 'MV'}
KOL_E_UDELADT = {'støtte gruppe til ha'}   # ikke navngivet gruppering (Hørsholm); tælles ikke
BY_REGION_EKSTRA = {'nykøbing falster': 'Sjælland', 'hørsholm': 'Hovedstaden', 'roskilde': 'Sjælland'}
regs_groups = {r: set() for r in REG}
kol_e = []
for r in list(wb['grupperinger'].iter_rows(values_only=True))[1:]:
    by, celle = r[0], r[4]
    if not by or not celle: continue
    byer = [c for c in clean(str(by).replace(',', ';'))]
    reg = None
    for c in byer:
        reg = CITY_REGION.get(c) or CITY_REGION.get(re.sub(r'\s+[a-zæøå]{1,2}$', '', c)) or BY_REGION_EKSTRA.get(c)
        if reg: break
    if not reg: log.append(f'grupperinger kol. E: by uden region: {by!r}'); continue
    for g in re.split(r'[;,/\n]', re.sub(r'\(.*?\)', ' ', str(celle))):
        g = g.strip()
        if not g: continue
        if g.lower() in KOL_E_UDELADT: log.append(f'grupperinger kol. E: udeladt {g!r} ({by})'); continue
        gstd = alias.get(g.lower()) or KOL_E_RETTELSER.get(g.lower())
        if not gstd: log.append(f'grupperinger kol. E: ukendt gruppering {g!r} ({by})'); continue
        if gstd.lower() != g.lower() and g.lower() not in alias: log.append(f'grupperinger kol. E: {g!r} -> {gstd}')
        regs_groups[reg].add(gstd); kol_e.append((str(by).strip(), reg, gstd))
EXCL = set(os.environ.get('EXCL','').split('|')) - {''}
counts = {r: len(s - EXCL) for r, s in regs_groups.items()}

# --- Trin (10.3)
N_TRIN = 5
mn = 1; mx = max(counts.values())
bredde = math.ceil((mx - mn + 1) / N_TRIN)
def trin(n):
    return 0 if n == 0 else min(N_TRIN, (n - mn) // bredde + 1)
intervaller = [[mn + i*bredde, min(mx, mn + (i+1)*bredde - 1) if i < N_TRIN-1 else max(mx, mn + (i+1)*bredde - 1)] for i in range(N_TRIN)]

# --- Målinger
meas = collections.defaultdict(dict); coord = {}
for stof, by, tal, x, y in list(wb['stoffer'].iter_rows(values_only=True))[1:]:
    if by not in PLANTS: log.append(f'ukendt anlægsby: {by!r}'); continue
    pid = PLANTS[by][0]
    if tal is None: log.append(f'mangler værdi: {stof} {by}'); continue
    meas[stof][pid] = float(tal)
    if x is not None and y is not None: coord[pid] = (float(x), float(y))
for r in list(wb['grupperinger'].iter_rows(values_only=True))[1:]:
    for by, (pid, pby, navn, reg) in PLANTS.items():
        if pid not in coord and r[1] and r[1].strip().lower() == navn.lower() and r[2] is not None:
            coord[pid] = (float(r[2]), float(r[3])); log.append(f'koordinat for {navn} hentet fra arket grupperinger')
for pid in [v[0] for v in PLANTS.values()]:
    if pid not in coord: sys.exit(f'Mangler koordinater for {pid}')
# Rettelser til arket stoffer (build/rettelser_stoffer.csv): værdier kontrolleret mod SST. Rettelsen bruges kun,
# hvis Excel stadig har den gamle værdi; er arket allerede rettet, bruges arket.
import csv as _csv
_rf = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'rettelser_stoffer.csv')
if os.path.exists(_rf):
    for r in _csv.DictReader(open(_rf, encoding='utf-8'), delimiter=';'):
        pid = PLANTS[r['excel_by']][0]; nu = meas[r['stof']].get(pid)
        if nu is not None and abs(nu - float(r['excel_vaerdi'])) < 1e-9:
            meas[r['stof']][pid] = float(r['rettet_vaerdi']); log.append(f"rettet {r['stof']} {r['excel_by'].strip()}: {nu} -> {r['rettet_vaerdi']}")
        elif nu is not None and abs(nu - float(r['rettet_vaerdi'])) > 1e-9:
            log.append(f"ADVARSEL rettelse ikke brugt for {r['stof']} {r['excel_by'].strip()}: arket har {nu}")
stoffer = sorted(meas)
plants = []
for by, (pid, pby, navn, reg) in PLANTS.items():
    lat, lon = coord[pid]
    vl, vo = DISPLAY.get(pid, (lat, lon))
    plants.append(dict(anlaeg_id=pid, navn=navn, by=pby, region_id=REG[reg], lat=lat, lon=lon, visning_lat=vl, visning_lon=vo))
plants.sort(key=lambda p: p['anlaeg_id'])
pr = {p['anlaeg_id']: p['region_id'] for p in plants}

maalinger = [dict(anlaeg_id=pid, stof=s, vaerdi=v, enhed='mg/1.000 pers./døgn') for s in stoffer for pid, v in sorted(meas[s].items())]

regionstal, placering = [], []
for rname, rid in REG.items():
    pids = [p for p in pr if pr[p] == rid]
    med = {}
    for s in stoffer:
        vals = {p: meas[s][p] for p in pids}
        lo = min(vals, key=vals.get); hi = max(vals, key=vals.get)
        med[s] = st.median(vals.values())
        regionstal.append(dict(region_id=rid, stof=s, median=round(med[s], 2), min=vals[lo], max=vals[hi],
                               antal_anlaeg=len(pids), min_anlaeg_id=lo, max_anlaeg_id=hi))
        ordered = sorted(pids, key=lambda p: -vals[p])
        for p in pids:
            placering.append(dict(anlaeg_id=p, stof=s, rang=ordered.index(p)+1, antal_i_region=len(pids)))
    for p in pids:  # top 3: højest i forhold til regionens median (til godkendelse)
        ratio = {s: meas[s][p] / med[s] for s in stoffer if med[s] > 0}
        top3 = sorted(ratio, key=ratio.get, reverse=True)[:3]
        for row in placering:
            if row['anlaeg_id'] == p: row['top3_stoffer'] = top3

# --- GeoJSON med antal og trin
geo = json.load(open(GEO, encoding='utf-8'))
for f in geo['features']:
    nm = f['properties']['navn'].replace('Region ', '').strip()
    kode = int(f['properties']['kode'])
    name = next(k for k, v in REG.items() if v == kode)
    f['properties'] = dict(region_id=kode, navn=name, antal_grupperinger=counts[name], trin=trin(counts[name]))
geo['intervaller'] = intervaller

# Bornholm udelades fra kortet (aftalt med Frej 1/12-2026): ingen målinger og ingen omtalte grupperinger derfra,
# og øen trækker fokus fra resten af landet. Polygondele med centrum øst for 14,5° fjernes; tallene ændres ikke.
BORNHOLM_LON = 14.5
for f in geo['features']:
    g = f['geometry']
    dele = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
    behold = [d for d in dele if sum(p[0] for p in d[0]) / len(d[0]) < BORNHOLM_LON]
    if len(behold) != len(dele):
        f['geometry'] = {'type': 'MultiPolygon', 'coordinates': behold}

def dump(name, obj):
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as fh:
        json.dump(obj, fh, ensure_ascii=False, separators=(',', ':'))
dump('regioner.geojson', geo)
dump('anlaeg.json', plants)
dump('maalinger.json', maalinger)
dump('regionstal.json', regionstal)
dump('anlaegsplacering.json', placering)
dump('version.json', dict(datadato=datetime.date.today().isoformat(), kodningsversion='Opdateret Excel (NR kildegrundlag, 459 rækker)'))
# tekster.json skrives manuelt af jer (godkendte tekster); udkast ligger i docs/data/tekster.json
print('antal grupperinger pr. region:', counts, '| trin:', intervaller)
print('log (interne, ikke i udgivelsen):'); [print(' ', l) for l in sorted(set(log))]
open(os.path.join(os.path.dirname(OUT.rstrip('/')) or '.', 'build_log.txt'), 'w').write('\n'.join(sorted(set(log))))
