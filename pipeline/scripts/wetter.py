# Echtes Wetter fürs Spiel: DWD-Tageswerte (Klima, Station 433 Berlin-Tempelhof, etwa 5 km von der Gropiusstadt),
# opendata.dwd.de/climate_environment/CDC/observations_germany/climate/daily/kl/historical/tageswerte_KL_00433_..._hist.zip, CC BY 4.0, Datenbasis: Deutscher Wetterdienst.
# Schreibt app/wetter.json: ab 1960-01-01 ein Eintrag je Kalendertag; je Größe eine Liste, fehlende Werte = null.
import sys,json,zipfile,io,datetime as dt
z=zipfile.ZipFile(sys.argv[1]);n=[x for x in z.namelist() if x.startswith('produkt_klima_tag')][0]
rows=z.read(n).decode('latin-1').splitlines();H=[h.strip() for h in rows[0].split(';')];I={h:i for i,h in enumerate(H)}
d0=dt.date(1960,1,1);d1=dt.date(1999,12,31);N=(d1-d0).days+1
out={k:[None]*N for k in['schnee_cm','nied_mm10','form','wolken8','sonne_h10','tmit10','tmax10','tmin10','wind10']}
src={'schnee_cm':('SHK_TAG',1),'nied_mm10':('RSK',10),'form':('RSKF',1),'wolken8':('NM',1),'sonne_h10':('SDK',10),'tmit10':('TMK',10),'tmax10':('TXK',10),'tmin10':('TNK',10),'wind10':('FM',10)}
for r in rows[1:]:
    c=[x.strip() for x in r.split(';')]
    if len(c)<len(H)-1:continue
    d=dt.date(int(c[1][:4]),int(c[1][4:6]),int(c[1][6:8]))
    if not d0<=d<=d1:continue
    k=(d-d0).days
    for key,(col,f) in src.items():
        v=float(c[I[col]])
        if v!=-999:out[key][k]=round(v*f) if key!='wolken8' else round(v,1)
miss={k:sum(v is None for v in a) for k,a in out.items()}
json.dump({'quelle':'Deutscher Wetterdienst (DWD), Climate Data Center, Tageswerte Station 433 Berlin-Tempelhof, CC BY 4.0','start':'1960-01-01','tage':N,
 'felder':{'schnee_cm':'Schneehöhe cm','nied_mm10':'Niederschlag 0,1 mm','form':'Niederschlagsform DWD (0 keiner, 1 Regen, 4 unbekannt, 6 Regen, 7 Schnee, 8 Regen und Schnee)','wolken8':'Bedeckung Achtel','sonne_h10':'Sonnenscheindauer 0,1 h','tmit10':'Tagesmittel 0,1 °C','tmax10':'Maximum 0,1 °C','tmin10':'Minimum 0,1 °C','wind10':'Windgeschwindigkeit Tagesmittel 0,1 m/s'},**out},open('/home/user/gropiusstadt/app/wetter.json','w'),separators=(',',':'),ensure_ascii=False)
print(N,'Tage, fehlend:',miss)
