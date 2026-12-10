import json
G='Guicharrousse 2017'
Q={
 'gui':dict(titel='Guicharrousse, H.: Gropiusstadt, Neukölln: un patronage prestigieux, une réputation sulfureuse. Revue d\'Allemagne 49-1 (2017), S. 85–98',url='https://journals.openedition.org/allemagne/525',art='Sekundärquelle'),
 'bm':dict(titel='Bandel, H. / Machule, D.: Die Gropiusstadt. Der städtebauliche Planungs- und Entscheidungsvorgang. Berlin 1974',url=None,art='Primär-/Hauptquelle, noch nicht eingesehen'),
 'dk42':dict(titel='Denkmaldatenbank Berlin, Obj. 09096042 (Gesamtanlage Gropiushaus)',url='https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09096042',art='amtliche Datenbank'),
 'dk41':dict(titel='Denkmaldatenbank Berlin, Obj. 09096041 (Gartenhof)',url='https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09096041',art='amtliche Datenbank'),
 'dk17':dict(titel='Denkmaldatenbank Berlin, Obj. 09050617 (Walter-Gropius-Schule)',url='https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09050617',art='amtliche Datenbank'),
 'dk05':dict(titel='Denkmaldatenbank Berlin, Obj. 09020005 (Ev. Kirche Lipschitzallee)',url='https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09020005',art='amtliche Datenbank'),
 'dk07':dict(titel='Denkmaldatenbank Berlin, Obj. 09020007 (Kath. Kirche Lipschitzallee)',url='https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09020007',art='amtliche Datenbank'),
 'dk31':dict(titel='Denkmaldatenbank Berlin, Obj. 09090331 (Windmühle)',url='https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09090331',art='amtliche Datenbank'),
 'lb':dict(titel='Geoportal Berlin, Historische Luftbilder 1959/1969/1974/1979 (DL-DE-Zero 2.0), eigene Georeferenzierung',url='https://gdi.berlin.de/services/wfs/luftbild_1969_04',art='Bildquelle, eigene Auswertung'),
 'alkis':dict(titel='Geoportal Berlin, ALKIS Gebäude (Stand 2026)',url='https://gdi.berlin.de/services/wfs/alkis_gebaeude',art='amtliche Geodaten'),
 'goe':dict(titel='Goethe-Institut, Artikel zur Gropiusstadt (siehe Inventar, erste Fassung)',url=None,art='Sekundärquelle, populär'),
}
B='belegt'; I='Interpretation'; R='rekonstruiert'; S='Spekulation'
C=[]
def c(id,text,kat,zeit,ort,quellen,stelle=None,widerspruch=None,hinweis=None):
    C.append(dict(id=id,text=text,kategorie=kat,zeit=zeit,ort=ort,quellen=quellen,stelle=stelle,widerspruch=widerspruch,hinweis=hinweis))
GEB='gebiet'
c('plan-1955','GEHAG-Direktor Karl-Heinz Peters wird auf die Felder neben der Siedlung Britz-Süd aufmerksam.',B,[1955,1955],{'typ':GEB},['gui'],hinweis='nach Sekundärquelle; Primärprüfung offen')
c('plan-1959-auftrag','März 1959: offizielle Anfrage der GEHAG an Walter Gropius; Wils Ebert wird Kontaktarchitekt in Berlin.',B,[1959,1959],{'typ':GEB},['gui','bm'])
c('plan-1959-vorgabe','Vorgabe 1959: rund 16.000 Wohnungen für 50.000 Menschen, als reine Wohnstadt.',B,[1959,1959],{'typ':GEB},['gui','bm'],widerspruch='wohnungszahl')
c('plan-tac1','Mai 1960, 1. TAC-Plan: 640 Wohngebäude, bis zu 17 Geschosse, überwiegend viergeschossig; Formen Kreis, Rechteck, Zeile; zentraler Grünzug südlich der U-Bahn. Vom Senat abgelehnt.',B,[1960,1960],{'typ':GEB},['gui','bm'],stelle='Guicharrousse nach Bandel/Machule',widerspruch='geschosse',hinweis='Der Plan selbst liegt nicht vor; deshalb zeigt die Karte keine Geister-Ebene.')
c('plan-tac2','April 1961, 2. TAC-Plan: zwei Tangentialstraßen, Grünzug nördlich der U-Bahn, dichter, nur noch drei Rundbauten.',B,[1961,1961],{'typ':GEB},['gui','bm'])
c('plan-rund13','Der Entwurf sah 13 kreisförmige Gebäude als Zentren von „Nachbarschaften“ vor, als Hommage an die Hufeisensiedlung; gebaut wurde ein einziger hoher Rundbau.',B,[1960,1974],{'typ':'gebaeude','ids':[273,319]},['dk42'])
c('plan-1961-mauer','13. August 1961: Mauerbau. Danach überarbeitet Ebert den Plan nach Verdichtungswünschen des Senats (ca. September 1961).',B,[1961,1961],{'typ':GEB},['gui'])
c('deutung-verdichtung','Ob der Mauerbau die Verdichtung verursacht hat, ist umstritten: Die Kritik des Senats am 1. Plan stammt schon von 1960; Fördermittel und Parzellierung spielten mit.',I,[1960,1962],{'typ':GEB},['gui'],widerspruch='verdichtung')
c('plan-1962-parz','März 1962: Der Senat beteiligt sechs weitere Wohnungsbaugesellschaften (u. a. DEGEWO), eine private Investmentgesellschaft und sieben private Bauherren; 14 Berliner Architekten werden eingeladen, Gropius wird Gutachter.',B,[1962,1962],{'typ':GEB},['gui'])
c('zitat-peters','„Die neue Siedlung soll das Musterbeispiel einer Schlafstadt werden. Ein ganz ruhiges Wohngebiet, in dem kein Platz ist für Gewerbetreibende irgendwelcher Art.“ – Karl-Heinz Peters, Tagesspiegel 16.01.1962',B,[1962,1962],{'typ':GEB},['gui','bm'],stelle='Bandel/Machule S. 109, zit. nach Guicharrousse')
c('grundstein','7. November 1962: Grundsteinlegung mit Walter Gropius und Willy Brandt.',B,[1962,1962],{'typ':GEB},['gui'],hinweis='Ort der Grundsteinlegung nicht im Pilotausschnitt verortet')
c('zitat-gropius-1966','Gropius 1966 über das Projekt: „mit den vielen am Brei beteiligten Köchen“ und „das enttäuschendste [Unternehmen], mit dem ich je zu tun hatte“.',B,[1966,1966],{'typ':GEB},['gui','bm'],stelle='Briefe, zit. nach Bandel/Machule')
c('deutung-paradox','Paradox: Gropius wehrte sich gegen die Erhöhung, hatte aber selbst früher Hochhäuser theoretisch befürwortet. Die Karte stellt beide Seiten nebeneinander, ohne sie aufzulösen.',I,[1960,1969],{'typ':GEB},['gui'])
c('schule','Walter-Gropius-Schule mit Turnhalle, Fritz-Erler-Allee 86–94, 1965–1969, Entwurf Gropius; frühe Gesamtschule.',B,[1965,1969],{'typ':'gebaeude','ids':[109]},['dk17'])
c('schule-lb','Im Luftbild Mai 1969 ist der Schulkomplex mit seinen sternförmigen Bauteilen weitgehend errichtet.',R,[1969,1969],{'typ':'gebaeude','ids':[109]},['lb'])
c('ideal-lb','Das Ideal-Hochhaus (Fritz-Erler-Allee 120) ist im Luftbild Mai 1969 bereits als Hochhaus mit langem Schatten erkennbar; 1959 ist dort Acker.',R,[1959,1969],{'typ':'gebaeude','ids':[317]},['lb'])
c('ideal-hoehe','Ideal-Hochhaus: 30 Etagen / 89 m (Goethe-Institut) gegenüber 31 Etagen / 91 m (Guicharrousse). ALKIS führt 30 oberirdische Geschosse.',B,[1969,2026],{'typ':'gebaeude','ids':[317]},['goe','gui','alkis'],widerspruch='ideal')
c('gropiushaus','Gesamtanlage Gropiushaus (Wohnhochhaus, Pavillon/Milchbar, Parkhaus), Entwurf Gropius/TAC, Bauherr GEHAG; Bau 1972–74, Datierung der Anlage 1966–1974.',B,[1966,1974],{'typ':'gebaeude','ids':[273,319]},['dk42'],widerspruch='gropiushaus')
c('gropiushaus-lb','Luftbild 1969: das Grundstück des halbrunden Gropiushauses ist unbebaut. Luftbild März/April 1974: der Halbrund-Bau steht im Rohbau bzw. kurz vor Fertigstellung.',R,[1969,1974],{'typ':'gebaeude','ids':[273,319]},['lb'],hinweis='stützt die Bauzeit 1972–74')
c('gartenhof','Gartenhof des Gropiushauses, 1973–1974, Gartenarchitekt Helmut Bournot; Gartendenkmal.',B,[1973,1974],{'typ':'punkt','xy':[395836,5809540]},['dk41'])
c('denkmal-2019','2019: Gropiushaus-Ensemble und Gartenhof werden unter Denkmalschutz gestellt.',B,[2019,2019],{'typ':'gebaeude','ids':[273,319]},['dk42','gui'])
c('ev-kirche','Evangelische Kirche mit Gemeindehaus und Pfarrhaus, Lipschitzallee 7, 1969–1971, Architekt Reinhold Barwich.',B,[1969,1971],{'typ':'gebaeude','ids':[471]},['dk05'])
c('kath-kirche','Katholische Kirche mit Kindergarten und Gemeindehaus, Lipschitzallee 74, 1975–1977, Architekten Hans Schädel und Hermann Jünemann.',B,[1975,1977],{'typ':'gebaeude','ids':[89]},['dk07'])
c('kath-kirche-lb','Im Luftbild 1974 ist das Grundstück der katholischen Kirche noch Baustelle bzw. Freifläche; 1979 steht der Bau.',R,[1974,1979],{'typ':'gebaeude','ids':[89]},['lb'])
c('muehle','Windmühle Baumläuferweg 57, 1892 errichtet, 1992–93 umgebaut: ein Relikt aus der Zeit vor der Siedlung, im Luftbild 1959 sichtbar.',B,[1892,1993],{'typ':'gebaeude','ids':[330]},['dk31','lb'])
c('u7','2. Januar 1970: Die U7 wird zwischen Britz-Süd und Zwickauer Damm eröffnet, mit dem Bahnhof Lipschitzallee; bis Rudow am 1. Juli 1972.',B,[1970,1972],{'typ':'gebaeude','ids':[93]},['gui'],hinweis='Daten aus Sekundärquellen, siehe Inventar')
c('u7-lb','Im Luftbild 1959 liegt die spätere U-Bahn-Trasse noch im Acker; 1969 ist die Trasse als Schneise mit Bauwerken erkennbar.',R,[1959,1969],{'typ':'gebaeude','ids':[93]},['lb'])
c('acker-1959','Oktober 1959, zum Planungsbeginn: Der Pilotausschnitt ist überwiegend Ackerflur mit Feldstreifen, einem Baumstreifen in Nord-Süd-Richtung und Kleinsiedlungen am Nordrand.',R,[1959,1959],{'typ':GEB},['lb'])
c('bau-1969','Mai 1969: Im Westteil des Ausschnitts stehen die Zeilen am Löwensteinring und die Atriumhäuser fertig; im Osten wird an den gestaffelten Bauten an der Goldammerstraße gebaut.',R,[1969,1969],{'typ':GEB},['lb'],hinweis='eigene Sichtprüfung, Gebäude einzeln datiert')
c('bau-1974','März/April 1974: Das Zentrum um Gropiushaus, Bat-Yam-Platz und Lipschitzallee ist weitgehend gebaut; einzelne Grundstücke sind noch Baustelle.',R,[1974,1974],{'typ':GEB},['lb'])
c('benennung','September 1972: offizielle Benennung „Gropiusstadt“.',B,[1972,1972],{'typ':GEB},['gui'])
c('tod-gropius','5. Juli 1969: Walter Gropius stirbt in Boston.',B,[1969,1969],{'typ':GEB},['gui'],hinweis='Tagesdatum nach allgemeiner Biografie; in Guicharrousse nur das Jahr geprüft')
c('frage-rund','Spekulation: Hätte der 1. TAC-Plan mit 13 Rundbauten und überwiegend vier Geschossen hier im Ausschnitt einen Rundbau als Nachbarschaftszentrum vorgesehen? Ohne den Plan (Harkness 1991, Bandel/Machule 1974) ist die Lage nicht bestimmbar.',S,[1960,1960],{'typ':GEB},['gui','dk42'],hinweis='bewusst nicht als Geometrie dargestellt')
W={'wohnungszahl':'Wohnungszahl: 16.000 (Vorgabe 1959) · 17.000 · 18.500 · 19.000, je nach Zeitpunkt und Bezugsgröße.',
 'geschosse':'Geschosszahl im ersten Entwurf: „max. 5“ (Goethe-Institut) gegenüber „max. 17, meist 4“ (Bandel/Machule via Guicharrousse).',
 'ideal':'Ideal-Hochhaus: 30 Etagen/89 m oder 31 Etagen/91 m.',
 'gropiushaus':'Gropiushaus: Datierung 1966–1974 (inkl. Planung) gegenüber Bau 1972–74; die Luftbilder 1969/1974 stützen 1972–74.',
 'verdichtung':'Ursache der Verdichtung: Mauerbau, frühere Senatsvorgaben oder Fördermittel/Parzellierung – offen.'}
json.dump(dict(stand='2026-12-10',kategorien={'belegt':'durch Quelle gedeckt (Fundstelle genannt)','rekonstruiert':'eigene Auswertung von Quellen, z. B. Luftbild-Sichtprüfung','Interpretation':'begründete Deutung','Spekulation':'kontrafaktisch oder offen; nie als Geometrie'},quellen=Q,widersprueche=W,aussagen=C),open('proto/claims.json','w'),ensure_ascii=False,indent=1)
print(len(C))
