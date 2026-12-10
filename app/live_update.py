#!/usr/bin/env python3
"""Live-Lage Gropiusstadt -> live.json (Momentaufnahme fuer den Viewer).

Quellen (alle offen, ohne Schluessel):
  Wetter, Vorhersage, Warnungen, Regenradar: Bright Sky (Daten: Deutscher Wetterdienst)
  Fahrzeuge und Abfahrten: v6.bvg.transport.rest (Daten: BVG/VBB, HAFAS)
  Baustellen und Sperrungen: Verkehrsinformationszentrale Berlin (api.viz.berlin.de)
  Luftqualitaet: Umweltbundesamt, Station Berlin-Neukoelln (DEBE034)

Aufruf: python3 live_update.py   (schreibt live.json neben dieses Skript)
Nur Standardbibliothek. Faellt eine Quelle aus, bleibt ihr Feld leer und
der Fehler steht in live.json unter "fehler".
"""
import json, os, gzip, math, time, urllib.request, urllib.parse
from datetime import datetime, timezone, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
UA = {'User-Agent': 'gropiusstadt-twin/0.1 (open data prototype)', 'Accept-Encoding': 'gzip'}
# Ausschnitt (WGS84) = Ortsteil Gropiusstadt mit Rand
W, S, E, N = 13.4440, 52.4150, 13.4890, 52.4375
LAT, LON = (S + N) / 2, (W + E) / 2
UBAHN = {'900082201': 'U Lipschitzallee', '900083102': 'U Wutzkyallee', '900083101': 'U Zwickauer Damm'}
err = {}

def get(url, tries=2):
    for k in range(tries):
        try:
            r = urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=25)
            b = r.read()
            if r.headers.get('Content-Encoding') == 'gzip': b = gzip.decompress(b)
            return json.loads(b)
        except Exception as e:
            last = e; time.sleep(1.5)
    raise last

def safe(name, fn):
    try: return fn()
    except Exception as e: err[name] = str(e)[:200]; return None

def wetter():
    c = get(f'https://api.brightsky.dev/current_weather?lat={LAT}&lon={LON}')['weather']
    keep = ['timestamp', 'temperature', 'cloud_cover', 'condition', 'icon', 'precipitation_60', 'relative_humidity',
            'wind_speed_10', 'wind_direction_10', 'wind_gust_speed_10', 'visibility', 'sunshine_60', 'pressure_msl', 'dew_point']
    return {k: c.get(k) for k in keep}

def vorhersage():
    now = datetime.now(timezone.utc)
    q = urllib.parse.urlencode(dict(lat=LAT, lon=LON, date=now.strftime('%Y-%m-%dT%H:00Z'), last_date=(now + timedelta(hours=24)).strftime('%Y-%m-%dT%H:00Z')))
    w = get('https://api.brightsky.dev/weather?' + q)['weather']
    return [dict(t=x['timestamp'], temp=x['temperature'], regen=x['precipitation'], wolken=x['cloud_cover'], icon=x['icon'],
                 wind=x['wind_speed'], sonne=x['sunshine'], wahrsch=x.get('precipitation_probability')) for x in w]

def warnungen():
    a = get(f'https://api.brightsky.dev/alerts?lat={LAT}&lon={LON}')
    return [dict(titel=x.get('headline_de') or x.get('event_de'), stufe=x.get('severity'), ab=x.get('onset'), bis=x.get('expires'),
                 text=(x.get('description_de') or '')[:600], hinweis=(x.get('instruction_de') or '')[:300]) for x in a.get('alerts', [])]

def regen():
    r = get(f'https://api.brightsky.dev/radar?lat={LAT}&lon={LON}&distance=4000&format=plain')
    px = r['latlon_position']; out = []
    for f in r['radar']:
        g = f['precipitation_5']  # 0,01 mm je 5 Minuten, 1-km-Raster, Zeilen von Nord nach Sued
        y, x = min(len(g) - 1, max(0, round(px['y']))), min(len(g[0]) - 1, max(0, round(px['x'])))
        win = [g[j][i] for j in range(max(0, y - 2), min(len(g), y + 3)) for i in range(max(0, x - 2), min(len(g[0]), x + 3))]
        out.append(dict(t=f['timestamp'], mm_h=round(max(win) * 0.01 * 12, 2), mittel=round(sum(win) / len(win) * 0.01 * 12, 2)))
    return out

def fahrzeuge():
    q = urllib.parse.urlencode(dict(north=N, west=W, south=S, east=E, results=120, frames=4, duration=30, polylines='false'))
    m = get('https://v6.bvg.transport.rest/radar?' + q)
    m = m['movements'] if isinstance(m, dict) else m
    out = []
    for v in m:
        nx = next((s for s in v.get('nextStopovers', []) if s.get('stop')), None)
        nxt = [s for s in v.get('nextStopovers', []) if (s.get('arrival') or s.get('departure'))]
        ziel = None
        for s in nxt:
            t = s.get('arrival') or s.get('departure')
            if t and datetime.fromisoformat(t) > datetime.now(timezone.utc):
                ziel = s; break
        out.append(dict(linie=v['line']['name'], art=v['line']['product'], richtung=v.get('direction'), id=v.get('tripId'),
                        lat=v['location']['latitude'], lon=v['location']['longitude'],
                        naechster=(ziel or {}).get('stop', {}).get('name'),
                        nlat=(ziel or {}).get('stop', {}).get('location', {}).get('latitude'),
                        nlon=(ziel or {}).get('stop', {}).get('location', {}).get('longitude'),
                        verspaetung=(ziel or {}).get('arrivalDelay')))
    return out

def abfahrten():
    res = {}
    for sid, name in UBAHN.items():
        d = get(f'https://v6.bvg.transport.rest/stops/{sid}/departures?duration=30&results=12&remarks=false')
        d = d['departures'] if isinstance(d, dict) else d
        res[name] = [dict(linie=x['line']['name'], richtung=x.get('direction'), zeit=x.get('when') or x.get('plannedWhen'),
                          plan=x.get('plannedWhen'), verspaetung=x.get('delay'), ausfall=bool(x.get('cancelled'))) for x in d]
    return res

def verkehr():
    d = get('https://api.viz.berlin.de/daten/baustellen_sperrungen.json')
    out = []
    def inside(c): return W - .01 <= c[0] <= E + .01 and S - .007 <= c[1] <= N + .007
    for f in d['features']:
        g = f.get('geometry')
        if not g: continue
        pts = []
        def walk(c):
            if isinstance(c[0], (int, float)): pts.append(c)
            else:
                for x in c: walk(x)
        for gg in (g.get('geometries') or [g]): walk(gg['coordinates'])
        if not any(inside(p) for p in pts): continue
        p = f['properties']
        out.append(dict(art=p.get('subtype'), schwere=p.get('severity'), strasse=p.get('street'), abschnitt=p.get('section'),
                        text=(p.get('content') or '')[:400], ab=(p.get('validity') or {}).get('from'), bis=(p.get('validity') or {}).get('to'),
                        richtung=p.get('direction'), geom=g))
    return out

def luft():
    now = datetime.now(timezone(timedelta(hours=1)))
    d0 = (now - timedelta(days=1)).strftime('%Y-%m-%d'); d1 = now.strftime('%Y-%m-%d')
    r = get(f'https://luftdaten.umweltbundesamt.de/api/air-data/v4/airquality/json?date_from={d0}&time_from=1&date_to={d1}&time_to=24&station=145')
    rows = r['data'].get('145', {})
    if not rows: return None
    k = sorted(rows)[-1]; v = rows[k]
    names = {1: 'PM10', 3: 'O3', 5: 'NO2', 9: 'PM2.5'}
    comps = {names.get(c[0], str(c[0])): dict(wert=c[1], index=c[2]) for c in v[3:] if isinstance(c, list)}
    return dict(station='Berlin-Neukölln (DEBE034, städtischer Hintergrund)', zeit=k, index=v[1], komponenten=comps)

out = dict(stand=datetime.now(timezone.utc).isoformat(timespec='seconds'), ausschnitt=[W, S, E, N],
           wetter=safe('wetter', wetter), vorhersage=safe('vorhersage', vorhersage), warnungen=safe('warnungen', warnungen),
           regen=safe('regen', regen), fahrzeuge=safe('fahrzeuge', fahrzeuge), abfahrten=safe('abfahrten', abfahrten),
           verkehr=safe('verkehr', verkehr), luft=safe('luft', luft), fehler=err)
json.dump(out, open(os.path.join(HERE, 'live.json'), 'w'), ensure_ascii=False, separators=(',', ':'))
print('live.json:', {k: (len(v) if isinstance(v, (list, dict)) else v) for k, v in out.items() if k not in ('stand', 'ausschnitt')}, 'Fehler:', err)
