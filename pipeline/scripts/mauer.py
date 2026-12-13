# Mauer fürs Spiel: Verlauf der Berliner Mauer 1989 (Geoportal Berlin, WFS gdi.berlin.de/services/wfs/berlinermauer, DL-DE-Zero 2.0),
# Ebenen a_grenzmauer (Vorderlandmauer), b_hinterlandmauer, d_grenzstreifen, Ausschnitt in pipeline/raw/mauer_*.json (EPSG:25833).
# Schreibt app/mauer.json in Spielmetern (x = Ost - 394180, y = Nord - 5808650; wie Luftbild und Raster).
import json
X0,Y0=394180,5808650
def tr(c):return [round(c[0]-X0,1),round(c[1]-Y0,1)]
out={'quelle':'Verlauf der Berliner Mauer 1989, Geoportal Berlin (DL-DE-Zero 2.0)','vorder':[],'hinter':[],'streifen':[]}
for key,L in[('vorder','a_grenzmauer'),('hinter','b_hinterlandmauer'),('streifen','d_grenzstreifen')]:
    for f in json.load(open(f'/home/user/gropiusstadt/pipeline/raw/mauer_{L}.json'))['features']:
        g=f['geometry'];t=g['type'];C=g['coordinates']
        parts=[C] if t=='LineString' else C if t in('MultiLineString','Polygon') else [r for p in C for r in p]
        for part in parts:out[key].append([v for c in part for v in tr(c)])
json.dump(out,open('/home/user/gropiusstadt/app/mauer.json','w'),separators=(',',':'),ensure_ascii=False)
for k in['vorder','hinter','streifen']:
    xs=[v for p in out[k] for v in p[0::2]];ys=[v for p in out[k] for v in p[1::2]];print(k,len(out[k]),'Punkte',sum(len(p)//2 for p in out[k]),'x',min(xs),max(xs),'y',min(ys),max(ys))
