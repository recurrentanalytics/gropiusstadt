# Bauzustand und Datierung fuer alle Gruppen aus Stereo-Messung; Pilot-Ergebnisse haben Vorrang
import json, numpy as np
from collections import defaultdict, Counter
SP = '/tmp/claude-0/s/927773031208/scratchpad/'; FW = SP + 'full/work/'
M = json.load(open(FW + 'meas_raw.json')); hr = {int(k): v for k, v in M['hroof'].items()}; HM = {int(k): v for k, v in M['hmax'].items()}
G = json.load(open(FW + 'groups.json'))
def strip(m): return m['pair'].split('_')[1]
# Flughoehe je Jahr und Streifen (Modus der H_i ueber hohe Gebaeude, s. Kalibrierung)
D = defaultdict(list)
for i, ys in M['meas'].items():
    for y, m in ys.items():
        if hr[int(i)] < 12 or m['valid'] < .6 or m['dpx'] <= 0: continue
        dm = m['dpx'] * .5; v = hr[int(i)] * (m['B'] + dm) / dm; D[(y, strip(m))].append(v); D[(y, '*')].append(v)
def mode(a):
    l = np.log(a); g = np.linspace(np.log(1500), np.log(6000), 400)
    k = np.exp(-.5 * ((g[:, None] - l[None]) / .05) ** 2).sum(1); return float(np.exp(g[k.argmax()]))
HY = {k: mode(np.array(v)) for k, v in D.items() if len(v) >= 30 and k[0] != '1959'}
HY[('1959', '*')] = HY[('1969', '*')]  # 1959: keine hohen Gebaeude zur Kalibrierung; Bildflug gleicher Massstab 1:10.000 -> Naeherung
print({f'{k[0]}/{k[1]}': round(v) for k, v in HY.items()})
def Hfor(y, m): return HY.get((y, strip(m)), HY[(y, '*')])
Y = ['1959', '1969', '1974', '1979']
st = {}; cnt = Counter()
for i, ys in M['meas'].items():
    i = int(i); h_r = hr[i]; s = {}
    for y in Y:
        m = ys.get(y)
        if not m or m['valid'] < .45: continue
        dm = m['dpx'] * .5; h = Hfor(y, m) * dm / (m['B'] + dm)
        if m['valid'] < .6 and h < 2.5: continue
        ratio = h / h_r
        s[y] = dict(h=round(h, 1), z='fertig' if ratio >= .75 else ('Baugrube' if h < 2.5 else 'im Bau'), v=m['valid'], pair=m['pair'], shift=m['shift'])
    # Konsistenz: frueher fertig, spaeter niedrig -> Messfehler; niedrig ohne spaeteres 'fertig' -> 'niedriger als heute'
    done = False
    for y in Y:
        if y not in s: continue
        if done and s[y]['z'] != 'fertig': del s[y]; continue
        if s[y]['z'] == 'fertig': done = True
    for y in Y:
        if y in s and s[y]['z'] != 'fertig' and not any(z > y and z in s and s[z]['z'] == 'fertig' for z in Y): s[y]['z'] = 'niedriger als heute'
    st[i] = s
    for y, v in s.items(): cnt[(y, v['z'])] += 1
print(sorted(cnt.items()))
# Datierung: erstes Jahr mit 'fertig' oder 'im Bau'; 1959 fertig -> vor 1959
def date(s):
    seen = [y for y in Y if y in s and s[y]['z'] in ('fertig', 'im Bau')]
    if seen: return int(seen[0]), 'Stereo-Höhenmessung Luftbildpaare 1959/1969/1974/1979 (erstes Jahr mit messbarem Baukörper)', [y for y in Y if y in s]
    if '1979' in s and s['1979']['z'] in ('Baugrube', 'niedriger als heute'): return 1980, 'Stereo-Höhenmessung: 1979 noch nicht in heutiger Höhe', [y for y in Y if y in s]
    return None, None, []
dat = {}
for i, s in st.items():
    ab, how, yrs = date(s)
    # Luecke: erstes gemessenes Jahr schon fertig, aber frueheres Jahr ohne Messung -> nur "spaetestens"
    if ab and 1959 < ab < 1980:
        prev = Y[Y.index(str(ab)) - 1]
        if prev not in s: how += f'; {prev} ohne Messung, Baubeginn evtl. früher'; dat[i] = dict(ab=ab, how=how, u=True); continue
    if ab: dat[i] = dict(ab=ab, how=how, u=False)
json.dump(dict(H=[[k[0], k[1], round(v)] for k, v in HY.items()], st=st, dat=dat), open(FW + 'dating.json', 'w'))
# Pruefung gegen Pilot-Sichtpruefung
pil = {e['id']: e for e in json.load(open(SP + 'pilot/buildings_dated.json'))}
agree = Counter(); rows = []
for e in G:
    if not e['pilot']: continue
    p = pil[e['pilot'][0]]
    if p['sicherheit'] != 'rekonstruiert' or e['id'] not in dat: continue
    a, b = p['ab'], dat[e['id']]['ab']
    agree['gleich' if a == b else ('Stereo später' if b > a else 'Stereo früher')] += 1
    if a != b: rows.append((e['id'], (p['adresse'] or [''])[0], 'Sicht', a, 'Stereo', b, {y: (v['h'], v['z']) for y, v in st[e['id']].items()}, round(hr[e['id']], 1)))
print('Pilot-Vergleich', dict(agree))
for r in rows[:25]: print(r)
print('neu datiert (ohne Pilot):', sum(1 for e in G if not e['pilot'] and e['id'] in dat), Counter(dat[e['id']]['ab'] for e in G if not e['pilot'] and e['id'] in dat))
