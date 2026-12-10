import json
from shapely.geometry import shape
# Sichtprüfung: erstes Luftbildjahr, in dem Bau (inkl. Rohbau) erkennbar ist. 0 = nach 1979, None = keine Bildabdeckung
V={0:74,1:74,2:74,3:74,4:74,5:74,6:74,7:69,8:69,9:None,10:69,11:69,12:69,13:69,14:69,15:69,16:69,17:69,18:69,19:69,20:69,21:None,22:69,23:69,
24:69,25:69,26:69,27:69,28:69,29:69,30:69,33:69,34:69,36:69,40:59,45:74,47:74,48:74,49:79,50:74,51:74,52:74,53:69,55:69,58:69,59:69,60:69,63:69,
64:69,65:69,66:69,68:69,69:69,70:69,73:69,74:69,76:69,77:69,79:69,82:69,83:69,84:69,85:79,88:None,89:79,93:69,95:74,96:74,97:74,98:74,99:69,100:69,
102:69,103:69,104:69,107:69,108:69,109:69,110:69,111:79,136:74,138:74,142:69,143:74,144:74,145:74,146:74,147:74,148:69,149:74,150:69,151:69,158:74,159:79,165:79,173:79,
189:69,192:79,197:69,200:69,201:69,202:69,204:69,205:69,206:74,207:74,208:69,209:74,221:74,247:74,261:69,268:69,269:69,270:69,272:74,273:74,274:74,275:74,284:74,288:79,
289:74,310:59,311:59,312:74,313:74,314:69,315:69,316:69,317:69,319:74,322:74,323:74,324:74,325:74,326:69,327:69,330:59,333:74,339:69,355:None,356:None,357:0,358:69,359:69,
360:69,362:69,363:69,364:0,372:0,374:79,377:69,383:69,389:69,390:69,395:69,396:69,397:69,398:69,399:69,401:69,402:69,403:69,404:69,405:69,406:69,411:0,420:69,422:69,
429:69,434:69,436:69,439:69,440:69,441:59,442:69,446:None,447:74,448:69,449:69,450:69,452:0,453:69,454:69,455:69,456:0,457:74,458:74,459:74,460:74,462:74,463:74,464:79,
466:79,468:79,471:74,472:69,474:69,475:79,477:69,481:None,482:69,483:69,484:69,485:69,488:69,498:59,503:59,541:69,542:69,543:69,586:79,587:79,612:69,613:69,614:69,632:74,646:79,653:74}
LOW={40,50,136,138,149,159,165,173,189,192,221,247,261,284,288,310,311,333,441,457,468,477,503,632,653,85,111,586,587,357,364,411,452,456}
# Bauten, deren Grundriss heute nicht dem Bestand im Luftbild entspricht (Vorgänger/Ersatzbau möglich)
CHANGED={40,173,441,646,498}
DENKMAL={109:('1965–1969','09050617'),273:('1972–1974','09096042'),319:('1972–1974','09096042'),471:('1969–1971','09020005'),330:('1892','09090331'),89:('1975–1977','09020007')}
d=json.load(open('pilot/buildings_scores.json'))
ga=json.load(open('dl/ga.json'))['features']; gs=[(shape(f['geometry']),f['properties']) for f in ga]
out=[]
for r in d:
    g=shape(r['geom']); c=g.representative_point()
    blk=next((p for s,p in gs if s.contains(c)),None)
    dek=blk['ueberw_dekade_woh_neu'] if blk else None
    e=dict(id=r['id'],aog=r['aog'],area=r['area'],adresse=r['adresse'],funktion=r['funktion'],members=r['members'],block_dekade=dek,block_typ=blk['typklar'] if blk else None)
    if r['id'] in V:
        v=V[r['id']]
        e['ab']= None if v is None else (1980 if v==0 else 1900+v)
        e['methode']='Sichtprüfung Luftbild 1959/1969/1974/1979 (erstes Jahr mit erkennbarem Bau oder Rohbau)' if v is not None else 'keine Luftbildabdeckung im Pilotausschnitt'
        e['sicherheit']='rekonstruiert' if v is not None else 'unbekannt'
        e['unsicher']=r['id'] in LOW
        if r['id'] in CHANGED: e['hinweis']='heutiger Grundriss weicht vom historischen Bestand ab; Vorgängerbau möglich'
    else:
        m={'bis 1900':1900,'1921-1930':1959,'1931-1940':1959,'1941-1950':1959,'1951-1960':1959,'1961-1970':1974,'1971-1980':1980,'1981-1990':1990,'1991-2000':2000,'2001-2010':2010,'2011-2015':2015}
        e['ab']=m.get(dek); e['methode']=f'Blockwert Umweltatlas Gebäudealter (überwiegende Dekade {dek})' if e['ab'] else 'nicht datiert (Block gemischt oder ohne Angabe)'
        e['sicherheit']='abgeleitet' if e['ab'] else 'unbekannt'; e['unsicher']=True
    if r['id'] in DENKMAL: e['denkmal_datierung']=DENKMAL[r['id']][0]; e['denkmal_ref']=DENKMAL[r['id']][1]
    e['geom']=r['geom']; out.append(e)
json.dump(out,open('pilot/buildings_dated.json','w'),ensure_ascii=False)
from collections import Counter
print(Counter((e['sicherheit'],e['ab']) for e in out))
