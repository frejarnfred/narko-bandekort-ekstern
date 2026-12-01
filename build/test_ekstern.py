#!/usr/bin/env python3
"""Accepttest (10.6). Brug: python3 test_ekstern.py <site/data>"""
import sys,json,os,re
D=sys.argv[1]; L=lambda f:json.load(open(os.path.join(D,f),encoding='utf-8'))
ALLOW={'anlaeg.json':{'anlaeg_id','navn','by','region_id','lat','lon','visning_lat','visning_lon'},
 'maalinger.json':{'anlaeg_id','stof','vaerdi','enhed'},
 'regionstal.json':{'region_id','stof','median','min','max','antal_anlaeg','min_anlaeg_id','max_anlaeg_id'},
 'anlaegsplacering.json':{'anlaeg_id','stof','rang','antal_i_region','top3_stoffer'},
 'tekster.json':{'noegle','tekst'},'version.json':{'datadato','kodningsversion'}}
fejl=[]
for f,ok in ALLOW.items():
    d=L(f); rows=d if isinstance(d,list) else [d]
    for r in rows:
        extra=set(r)-ok
        if extra: fejl.append(f'{f}: felter uden for allowlist {extra}')
g=L('regioner.geojson')
for ft in g['features']:
    extra=set(ft['properties'])-{'region_id','navn','antal_grupperinger','trin'}
    if extra: fejl.append(f'regioner.geojson: {extra}')
FORBUDT=re.compile(r'citat|url|titel|kilde_id|gruppe_id|gruppenavn|narkorelateret|narkorelevans|LTF|Hells|Bandidos|Comanches',re.I)
for f in os.listdir(D):
    t=open(os.path.join(D,f),encoding='utf-8').read()
    m=FORBUDT.search(t)
    if m and f!='tekster.json': fejl.append(f'{f}: forbudt ord {m.group()!r}')
    if f=='tekster.json' and re.search(r'LTF|Hells|Bandidos|Comanches|narkorelevans',t,re.I): fejl.append('tekster.json: forbudt ord')
if len(L('anlaeg.json'))!=29: fejl.append('ikke 29 anlæg')
if len(L('maalinger.json'))!=319: fejl.append(f"ikke 319 målinger: {len(L('maalinger.json'))}")
if len(g['features'])!=5: fejl.append('ikke 5 regioner')
if any(a['region_id'] not in {1081,1082,1083,1084,1085} for a in L('anlaeg.json')): fejl.append('anlæg uden region')
# ingen eksterne kald i siden
site=os.path.dirname(D.rstrip('/'))
for f in ('index.html','app.js','style.css'):
    t=open(os.path.join(site,f),encoding='utf-8').read()
    if re.search(r'https?://(?!www\.w3\.org)',t): fejl.append(f'{f}: ekstern adresse')
print('FEJL:' if fejl else 'OK: alle tests bestået'); [print(' -',x) for x in fejl]; sys.exit(1 if fejl else 0)
