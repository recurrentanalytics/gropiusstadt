# Gebaeudedatensatz ganze Gropiusstadt: Pilot (Sichtpruefung) > Denkmal > Stereo (>=16 m) > Umweltatlas-Block
import json, numpy as np
from shapely.geometry import shape, mapping
from shapely.ops import transform
from pyproj import Transformer
from collections import Counter
SP = '/tmp/claude-0/s/927773031208/scratchpad/'; FW = SP + 'full/work/'; OUT = SP + 'full/out/'
T = Transformer.from_crs(25833, 4326, always_xy=True).transform
G = json.load(open(FW + 'groups.json'))
DT = json.load(open(FW + 'dating.json')); st = {int(k): v for k, v in DT['st'].items()}; dat = {int(k): v for k, v in DT['dat'].items()}
M = json.load(open(FW + 'meas_raw.json')); hr = {int(k): v for k, v in M['hroof'].items()}; hm = {int(k): v for k, v in M['hmax'].items()}
pilotB = {f['properties']['id']: f['properties'] for f in json.load(open('/home/user/gropiusstadt-prototyp/buildings.geojson'))['features']}
ga = [(shape(f['geometry']), f['properties']) for f in json.load(open(SP + 'full/dl/ga.json'))['features']]
dk = [(shape(f['geometry']), f['properties']) for f in json.load(open(SP + 'full/dl/dk.json'))['features'] if f['properties']['typ'] == 'Baudenkmal']
# neue Baudenkmale im erweiterten Gebiet (Datierung aus der Denkmaldatenbank, abgerufen 10.12.2026)
DKNEU = {'09090330': ('1902–1910', 1959, 'Krankenhaus (Entwurf 1902, Fertigstellung 1910)'), '09097864': ('1967–1969', 1969, 'U-Bahnhof Zwickauer Damm'),
         '09060059': ('1958–1959', 1959, 'Einkaufszentrum, Kino, Gaststätte'), '09040272': ('nach 1961', None, 'Grenzanlage')}
ew = json.load(open(SP + 'full/dl/ew.json'))['features']
ews = [shape(f['geometry']) for f in ew]  # WGS84
DEK = {'bis 1900': 1900, '1921-1930': 1959, '1931-1940': 1959, '1941-1950': 1959, '1951-1960': 1959, '1961-1970': 1974, '1971-1980': 1980, '1981-1990': 1990, '1991-2000': 2000, '2001-2010': 2010, '2011-2015': 2015}
feats = []; c = Counter()
for e in G:
    g = shape(e['geom']); rp = g.representative_point()
    blk = next((p for s, p in ga if s.contains(rp)), None); dek = blk['ueberw_dekade_woh_neu'] if blk else None
    p = dict(id=e['id'], aog=e['aog'], h=round(e['aog'] * 2.9 + .6, 1) if e['aog'] else 3.0, adr='; '.join(e['adresse']), fn='; '.join(e['funktion']),
             bd=dek or '', bt=(blk or {}).get('typklar') or '', dd='', dr='', hw='', n=len(e['members']))
    if e['id'] in hr: p['hr'] = round(hr[e['id']], 1)
    if e['id'] in hm: p['hx'] = round(hm[e['id']], 1)
    if e['pilot']:
        q = pilotB[e['pilot'][0]]
        for k in ('ab', 's', 'u', 'm', 'dd', 'dr', 'hw', 'st'):
            if k in q: p[k] = q[k]
        p['pg'] = 1; c['Pilot ' + q['s']] += 1
    else:
        d = next(((pp, DKNEU[pp['id']]) for s, pp in dk if pp['id'] in DKNEU and s.intersection(g).area > .5 * g.area), None)
        if d and d[1][1]:
            p.update(ab=d[1][1], s='belegt', u=0, m=f'Denkmaldatenbank Berlin, Datierung {d[1][0]}', dd=d[1][0], dr=d[0]['id']); c['Denkmal'] += 1
        elif hr.get(e['id'], 0) >= 16 and e['id'] in dat:
            x = dat[e['id']]; p.update(ab=x['ab'], s='rekonstruiert', u=1 if x['u'] else 0, m=x['how']); c['Stereo'] += 1
        elif DEK.get(dek):
            p.update(ab=DEK[dek], s='abgeleitet', u=1, m=f'Blockwert Umweltatlas Gebäudealter (überwiegende Dekade {dek})'); c['Block'] += 1
        else:
            p.update(ab=9999, s='unbekannt', u=1, m='nicht datiert (Block gemischt oder ohne Angabe)'); c['unbekannt'] += 1
        if hr.get(e['id'], 0) >= 16 and e['id'] in st and st[e['id']]:
            p['st'] = {y: [v['h'], v['z']] for y, v in st[e['id']].items()}
    gw = transform(T, g); rw = gw.representative_point()
    bi = next((i for i, s in enumerate(ews) if s.contains(rw)), None)
    if bi is not None: p['eb'] = bi
    def rnd(cc):
        if isinstance(cc[0], (int, float)): return [round(cc[0], 6), round(cc[1], 6)]
        return [rnd(x) for x in cc]
    gm = mapping(gw.simplify(0.0000025, preserve_topology=True))
    feats.append(dict(type='Feature', id=e['id'], geometry=dict(type=gm['type'], coordinates=rnd(gm['coordinates'])), properties=p))
json.dump(dict(type='FeatureCollection', features=feats), open(OUT + 'buildings.geojson', 'w'), separators=(',', ':'), ensure_ascii=False)
print(c, len(feats))
print('ab', sorted(Counter(f['properties']['ab'] for f in feats).items()))
# Einwohner
out = []
for i, f in enumerate(ew):
    p = f['properties']
    a65 = sum(p.get(k) or 0 for k in ['alter_65_u70', 'alter_70_u75', 'alter75_u80', 'alter_80plus']); u18 = sum(p.get(k) or 0 for k in ['alter_u6', 'alter_6_u10', 'alter_10_u18'])
    gm = mapping(shape(f['geometry']).simplify(0.000003, preserve_topology=True))
    def rnd(cc):
        if isinstance(cc[0], (int, float)): return [round(cc[0], 6), round(cc[1], 6)]
        return [rnd(x) for x in cc]
    out.append(dict(type='Feature', id=i, geometry=dict(type=gm['type'], coordinates=rnd(gm['coordinates'])),
                    properties=dict(i=i, ew=p['ew2025'] or 0, d=p['ew_ha_2025'] or 0, ha=round(p['ha'], 2), a65=a65, u18=u18, t=p['typklar'])))
json.dump(dict(type='FeatureCollection', features=out), open(OUT + 'ew2025.geojson', 'w'), separators=(',', ':'), ensure_ascii=False)
print('Einwohner-Bloecke', len(out), 'Summe', sum(o['properties']['ew'] for o in out))
