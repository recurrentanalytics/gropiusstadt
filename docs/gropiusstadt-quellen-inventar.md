# Gropiusstadt 3D – Quellen-Inventar & Pilotausschnitt

*Arbeitsstand 10.12.2026, zweite Fassung · Recherche-Notizen, keine Spezifikation*

**Legende:** ✅ selbst geprüft · 🔶 aus Sekundärquelle, ungeprüft · ❓ Lücke / anzufragen

Begleitdateien:
- `luftbilder_gropiusstadt.csv` – 922 historische Luftbilder über dem Gelände, mit Datum, Bildmitte und Download-Link
- `luftbilder-1959-1964-1969-1974.png` – vier Beispielbilder nebeneinander
- `gropiusstadt-anfragen-entwuerfe.md` – Entwürfe für Anfragen an Archive (nicht verschickt)

---

## 0. Was die zweite Recherche-Runde verändert hat

1. **Der „max. 5 Geschosse“-Mythos ist widerlegt.** Laut Guicharrousse (2017), gestützt auf Bandel/Machule 1974, sah **Gropius' erster Plan (1. TAC-Plan, Mai 1960) 640 Wohngebäude mit bis zu 17 Geschossen** vor. Am häufigsten sollten viergeschossige Häuser sein, die Grundformen waren Kreis, Rechteck und Zeile. Die verbreitete Darstellung (Goethe-Institut u. a.) ist damit falsch oder stark vereinfacht. ✅ (Aufsatz gelesen; Primärquelle Bandel/Machule noch nicht)
2. **Es gibt mindestens vier dokumentierte Planstände.** Das ist das Material für eine „Geister“-Ebene in der Karte (Details in Abschnitt 6).
3. **Gropius/TAC haben am Ende nur drei Bauten entworfen:** die Gesamtschule (heute Walter-Gropius-Schule), das halbrunde Gropiushaus und das Ideal-Hochhaus. Alle drei liegen nahe beieinander, und zwar im vorgeschlagenen Pilotausschnitt. ✅/🔶
4. **Die Denkmaldatenbank bestätigt den Planwandel:** Der Entwurf sah **13 kreisförmige Gebäude** als Zentren von „Nachbarschaften“ vor, als Hommage an die Hufeisensiedlung. Gebaut wurde davon **ein einziger** hoher Rundbau. ✅
5. **Die Luftbilder sind besser als erwartet, aber Rohmaterial.** Es sind Einzelbilder (keine entzerrten Mosaike), mit 800 dpi frei herunterladbar, Lizenz DL-DE-Zero 2.0, **80 % Längsüberdeckung**. Damit ist grundsätzlich eine **fotogrammetrische Rekonstruktion historischer Gebäudehöhen** möglich (z. B. 1969, 1974). ✅
6. **Lücke 1962–1968:** Für die erste Bauphase liegen über dem Gelände nur 2 Randbilder von 1964 vor. Diese Phase muss über Fotos (Landesarchiv) und Pläne erschlossen werden. ✅
7. **Neue Primärquelle zu Gropius:** *The Walter Gropius Archive, Vol. 4* (Harkness 1991) enthält auf S. 250–351 Material zur TAC-Arbeit, also rund 100 Seiten. Die Denkmaldatenbank zitiert es für die Gropiusstadt. ✅ bibliografisch

---

## 1. Geodaten

### 1.1 Historische Luftbilder (Geoportal Berlin) – selbst ausgewertet ✅

Abfrage per WFS über einer **groben** Bounding Box des Geländes (ETRS89/UTM33: x 394.000–397.500, y 5.808.300–5.811.500). Gezählt sind Bilder, deren Bildfläche diese Box berührt. Die Box ist eine Näherung, nicht die Siedlungsgrenze.

| Bildflug | Datum | Maßstab / Seitenlänge | Bilder über dem Gelände | Wert für die Karte |
|---|---|---|---|---|
| 1928 | um 1928 | 1:4.000 | 1 | Vorgeschichte |
| 1953 | 01.06.1953 | 1:22.000, ~6,8 km | 13 (große Bilder, viel Überlappung) | Felder vor der Planung |
| 1954 | 05.06.1954 | 1:8.000 | 23 | dto., detaillierter |
| 1959 | 07.10.1959 | 1:10.000 | 10 | **Zustand bei Planungsbeginn** |
| 1964 | April 1964 | 1:10.000, ~1,8 km | 2 (nur Rand) | ⚠ Lücke in der frühen Bauphase |
| 1969 | 01.05.1969 | 1:4.000, ~0,72 km | **119** | Hauptbauphase, sehr detailreich |
| 1969 | 05.–15.05.1969 | 1:10.000 | 62 | dto., Übersicht |
| 1974 | März/April 1974 | 1:4.000 | 69 | fast fertig |
| 1974 | 28.03.–09.04.1974 | 1:10.000 | 35 | dto. |
| 1979 | Mai 1979 | 1:4.000 / 1:10.000 | 79 / 40 | fertige Siedlung |
| 1984 | April 1984 | 1:4.000 / 1:9.700 | 24 / 29 | 80er |
| 1989 | April 1989 | 1:4.000 / 1:10.000 | 377 / 39 | letzter Mauer-Zustand |

Danach folgen digitale Orthofotos (entzerrt) ab etwa 2002 sowie TrueOrthofotos 2013–2025 ✅ (Katalog).

**Eigenschaften:**
- Download-Muster: `https://gdi.berlin.de/data/luftbild_<jahr>_<maßstab>/pictures/<schlüssel>.jpg` (Beispiel geprüft: 6525×5956 px, Graustufen, ~5 MB)
- Metadaten je Bild: Bildmitte, Datum, Flugstreifen, Kamera (z. B. Zeiss RMK 21/18), Überdeckung
- Lizenz: Datenlizenz Deutschland – Zero 2.0 (geprüft für 1954, 1956, 1959, 1964, 1969)
- **Nicht entzerrt:** Jedes Bild muss für die 3D-Karte georeferenziert bzw. orthorektifiziert werden. Das ist erheblicher, aber planbarer Aufwand.
- **Stereo-Potenzial:** 80 % Längs- und 40 % Querüberdeckung (1969, 1:4.000). Mit Fotogrammetrie lassen sich Höhenmodelle historischer Zustände ableiten. Das wäre eine eigenständige, belegbare 3D-Rekonstruktion statt einer „Nachmodellierung nach Augenmaß“.

**Was die Beispielbilder zeigen** (siehe PNG):
- 1959: Ackerflur mit Feldstreifen und Baumreihen
- 1964: Gelände nur am Rand erfasst
- 1969: großflächige Baustellen, erste Zeilen und Hochhäuser, U-Bahn-Trasse
- 1974: dichte Hochhausbebauung, das Halbrund erkennbar, Mauerstreifen am Rand

Die Bilder sind nicht genordet.

### 1.2 Weitere Geodaten

| Quelle | Leistung | Status |
|---|---|---|
| **3D-Gebäudemodell LoD2** (ganz Berlin, CityGML) | Basis „heute“; Grundrisse = Liegenschaftskataster, Dachformen generalisiert | ✅ Feed aktualisiert 26.03.2026, **DL-DE-Zero 2.0** |
| K5 Historie (WMS, SW + Farbe) | historische Grundkarten | ✅ Dienst, ❓ verfügbare Jahrgänge |
| Umweltatlas Gebäudealter (Stand 2015) | Baujahrzehnte blockweise, Plausibilitätscheck | ✅ |
| Umweltatlas Gebäudehöhen | Höhen heute | ✅ |
| Mauerverlauf 1989 (PDF, „vorläufig“) | Südrand | ✅, ungenau; die Luftbilder 1969–1989 zeigen den Grenzstreifen direkt |
| Geländemodell, Baumkataster, LOR | Gelände, Grün, Planungsräume | ❓ nicht geprüft |

Das alte FIS-Broker-System ist abgeschaltet. Die neuen Dienste unter `gdi.berlin.de/services/...` funktionieren (geprüft).

---

## 2. Denkmaldatenbank – Einträge im Ortsteil Gropiusstadt ✅

| Nr. | Objekt | Adresse | Datierung | Entwurf | Für die Karte |
|---|---|---|---|---|---|
| 09096042 | Gesamtanlage Gropiushaus (Wohnhochhaus, Pavillon/Milchbar, Parkhaus) | Fritz-Erler-Allee 110–116, Lipschitzallee 41–49, Wildmeisterdamm | 1966–1974 (Bau laut Text 1972–74) | Gropius, TAC; Bauherr GEHAG | ausführlicher Begründungstext zum Planwandel |
| 09096041 | Gartendenkmal Gartenhof | dto. | 1973–1974 | Gropius, TAC; **Helmut Bournot** (Gartenarchitekt); GEHAG | Freiraum als eigene Ebene |
| 09050617 | Walter-Gropius-Schule mit Turnhalle | Fritz-Erler-Allee 86–94 | 1965–1969 | Gropius; Bauherr Land Berlin | Gropius-Bau, frühe Gesamtschule |
| 09020005 | Ev. Kirche, Gemeindehaus, Pfarrhaus | Lipschitzallee 7 / Rudower Str. 172, 176 | 1969–1971 | Reinhold Barwich | soziale Infrastruktur |
| 09020007 | Kath. Kirche, Kindergarten, Gemeindehaus | Lipschitzallee 74 | 1975–1977 | Hans Schädel, Hermann Jünemann | spätes Element |
| 09090331 | Windmühle | Baumläuferweg 57 / Goldammerstraße | 1892 (Umbau 1992–93) | – | **Relikt der Zeit vor der Siedlung** |

Das Ideal-Hochhaus erscheint nicht unter dem Ortsteil Gropiusstadt. Ob es unter einem anderen Ortsteil gelistet ist, ist noch offen ❓.

---

## 3. Archive

| Bestand | Relevanz | Status |
|---|---|---|
| **Bauhaus-Archiv Berlin** – Gropius-Nachlass | evtl. TAC-Pläne 1960/61, Korrespondenz | ❓ Anfrage (Entwurf liegt vor) |
| **Harvard Art Museums / Busch-Reisinger** – „Papers of Walter Gropius 1930–1972“ (BRM 4) und Gropius-Archiv, Grundlage der Harkness-Edition | TAC-Pläne, Briefe | ❓ Anfrage (Entwurf liegt vor) |
| **Landesarchiv Berlin, F Rep. 290** (Fotos), u. a. Grundsteinlegung 1962, Kita Zwickauer Damm 1968, Luftbild 1969 | füllt die Bildlücke 1962–68 | ✅ einzelne Objekte; ❓ Gesamtumfang |
| Landesarchiv: **F Rep. 270-03 Baupläne** (enthält GEHAG-Pläne, zumindest Zehlendorf) | möglicherweise auch Gropiusstadt | 🔶 |
| Landesarchiv: Senatsakten Bau- und Wohnungswesen | Entscheidungsprozess | ❓ |
| **Akademie der Künste, Walter-Rossow-Archiv** – enthält GEHAG-Projektakten der 1950er (Rossow war Landschaftsarchitekt; in der Gropiusstadt laut Literaturhinweis an Sanierung/Modernisierung beteiligt) | Freiraum, GEHAG-Arbeitsweise | 🔶 Bezug zur Gropiusstadt ungeprüft |
| **GEHAG-Unternehmensarchiv** – GEHAG ging in der Deutsche Wohnen auf (laut Guicharrousse), diese ist heute Teil von Vonovia | Planvarianten, Belegung | ❓ kein öffentliches Archiv gefunden → Anfrage |
| DEGEWO (Ostteil, eigener Bebauungsplan von Ebert) | Ostteil | ❓ |
| Bauaktenarchiv Bezirksamt Neukölln | Genehmigungen je Gebäude | ❓ |

---

## 4. Literatur (nach Priorität)

| Titel | Warum | Status |
|---|---|---|
| **Bandel, Hans / Machule, Dittmar: *Die Gropiusstadt. Der städtebauliche Planungs- und Entscheidungsvorgang*. Berlin: Kiepert 1974, 178 S.** | Hauptquelle aller späteren Darstellungen; enthält Planstände und Gropius-Briefe (u. a. S. 36, 78, 109, 112, 114) | ✅ bibliografisch, beschaffen |
| **Harkness, John C. (Hg.): *The Walter Gropius Archive, Vol. 4: 1945–1969. The Work of TAC*. New York/London: Garland 1991, S. 250–351** (ISBN 0-8240-3343-4) | publizierte TAC-Zeichnungen, Grundlage für eine Geister-Ebene | ✅ bibliografisch, ❓ Bibliotheksstandort |
| Guicharrousse, Hubert: „Gropiusstadt, Neukölln: un patronage prestigieux, une réputation sulfureuse“. *Revue d'Allemagne* 49-1 (2017), S. 85–98, doi:10.4000/allemagne.525 | beste kompakte Planungsgeschichte, frei online | ✅ gelesen |
| Enke, Roland: „TAC 5431. Wie Berlin zur Gropiusstadt kam“. In: Kolland, Dorothea (Hg.): *Der lange Weg …* (Titel unvollständig) | Gropius' Beauftragung, Kritik am 1. Plan | 🔶 |
| Fehl, Gerhard: „Die Legende vom Stadtbaukünstler – Stadtgestalt und Planungsprozess in der Gropiusstadt“. *Stadtbauwelt* 36 (1979), S. 276 ff. | früher Mythos-Abbau | 🔶 (aus Denkmaldatenbank) |
| Brinkkötter, Jan Hendrik: *Eine (halb-)runde Sache? Zum Denkmalwert der städtebaulichen Mitte von Gropius und TAC in der Berliner Gropiusstadt*. Berlin 2013 | Pilotausschnitt | 🔶 |
| Machule, Dittmar: „Liste der Mehrfamilienhäuser 1945–1972“. In: *Berlin und seine Bauten* IV B, 1974, S. 771–774 | **Gebäudeliste mit Daten**, Grundlage für die Datierung | 🔶 |
| *Die Gropiusstadt. Ein neuer Stadtteil Berlins in Kommentaren, Plänen und Bildern*. Berliner Forum 4/1972 | zeitgenössische Selbstdarstellung | 🔶 |
| „Demokratisches Wohnen?“ – Tagung Ev. Akademie Nov. 1961. *Bauwelt* 1/1962, S. 7–22 | zeitgenössische Debatte direkt nach dem Mauerbau | 🔶 |
| Martin, Volker / Pächter, Karl (Hg.): *25 Jahre Gropiusstadt*. Berlin 1987 | Zwischenbilanz | 🔶 |
| Baatz, Rainer (Hg.): *Nachbesserungen von Groß-Siedlungen in Berlin (West) – Gropiusstadt*. TU Berlin 1987 | Nachbesserungen der 80er | 🔶 |
| Bielka, Frank / Beck, Christoph (Hg.): *Heimat Großsiedlung. 50 Jahre Gropiusstadt*. Berlin 2012 | Gegenwart und Erinnerung | 🔶 |
| Bezirksamt Neukölln (Hg.): *Berlin-Neukölln. Seine Geschichte und Denkmale. Die Gropiusstadt*. Berlin 2012 | Denkmale | 🔶 |
| Federbusch 1997; Braun 2019; Fiorito 1999; Radecke 2022 | siehe erste Fassung | ✅ bibliografisch |

---

## 5. Gegenwart, Kultur, Erinnerung

Unverändert gegenüber der ersten Fassung: IHEK 2022, energetisches Quartierskonzept, Freiraumkonzept, Quartiersmanagement, Gebietsvorschlag „Nachhaltige Erneuerung“ 2024, *Wir Kinder vom Bahnhof Zoo*, Ausstellung 2012, bauhaus@gropiusstadt, Fotogruppe 1978.

Neu ist ein Zitat, das das Leitbild belegt. GEHAG-Direktor Karl-Heinz Peters sagte im *Tagesspiegel* vom 16.01.1962: „Die neue Siedlung soll das Musterbeispiel einer Schlafstadt werden. Ein ganz ruhiges Wohngebiet, in dem kein Platz ist für Gewerbetreibende irgendwelcher Art.“ (zit. nach Bandel/Machule S. 109, via Guicharrousse)

---

## 6. Chronologie der Planstände (Grundlage für die Zeit- und Geister-Ebene)

Nach Guicharrousse 2017 (gestützt auf Bandel/Machule 1974 und Enke). Bis zur Prüfung an der Primärquelle gilt alles als 🔶.

| Zeit | Ereignis | Kartenstatus |
|---|---|---|
| 1955 | GEHAG-Chef Peters bemerkt die Felder neben Britz-Süd | belegt |
| 1958 | Planungsbeginn mit dem Senat; GEHAG erwirbt etwa die Hälfte der Fläche, ein Viertel ist städtisch | belegt |
| März 1959 | offizielle Anfrage der GEHAG an Gropius; Wils Ebert wird Kontaktarchitekt | belegt |
| 1959 | Vorgabe: ca. 16.000 Wohnungen für 50.000 Menschen, reine Wohnstadt | belegt |
| **Mai 1960** | **1. TAC-Plan:** zentraler Grünzug südlich der U-Bahn, 640 Wohngebäude, max. 17 Geschosse, überwiegend 4-geschossig, Formen Kreis/Rechteck/Zeile. Abgelehnt (passt nicht zum Erschließungsplan des Senats, zu viele Rundformen) | **Geister-Ebene A** |
| **April 1961** | **2. TAC-Plan:** zwei Tangentialstraßen, Grünzug nördlich der U-Bahn, dichter, nur noch 3 Rundbauten, mehr Parkplätze | **Geister-Ebene B** |
| 13.08.1961 | Mauerbau | Ereignis |
| ca. Sept. 1961 | Ebert ändert den Plan erneut nach Verdichtungswünschen des Senats | **Geister-Ebene C** (falls Plan auffindbar) |
| März 1962 | Senat beteiligt 6 weitere Wohnungsbaugesellschaften (u. a. DEGEWO), eine private Investmentgesellschaft und 7 private Bauherren. GEHAG lädt 14 Berliner Architekten ein, Gropius wird Gutachter. DEGEWO lässt Ebert einen eigenen Plan für den Ostteil machen | Parzellierung als Ebene |
| 07.11.1962 | Grundsteinlegung mit Gropius und Willy Brandt | belegt |
| 1965–1969 | Walter-Gropius-Schule | belegt (Denkmal) |
| 02.01.1970 | U7 Britz-Süd–Zwickauer Damm in Betrieb; Rudow folgt am 01.07.1972 | belegt |
| 1966 | Gropius' Briefe: „mit den vielen am Brei beteiligten Köchen“ und „das enttäuschendste [Unternehmen], mit dem ich je zu tun hatte“ | Zitate an Ort/Zeit |
| 1969 | Tod von Gropius | Ereignis |
| Sept. 1972 | offizielle Benennung „Gropiusstadt“ | belegt |
| 1972–1974 | Bau des Gropiushauses, Gartenhof 1973–74 | belegt (Denkmal) |
| 1975 | letztes Gebäude | belegt |
| 2019 | Gropiushaus-Ensemble und Gartenhof unter Denkmalschutz | belegt |

Die These der Autoren, Gropius habe sich gegen eine Erhöhung gestemmt, die ihm aufgedrängt wurde, steht in Spannung zu seiner eigenen früheren Hochhaus-Theorie. Guicharrousse benennt dieses Paradox ausdrücklich. Die Karte kann es zeigen, statt es aufzulösen.

---

## 7. Widerspruchs-Register (aktualisiert)

| Aussage | Varianten | Stand |
|---|---|---|
| Geschosszahl im Gropius-Entwurf | „max. 5“ (Goethe-Institut) vs. **„max. 17, meist 4“ (1. TAC-Plan, Guicharrousse/Bandel–Machule)** | weitgehend geklärt zugunsten der zweiten Angabe, Primärprüfung offen |
| Wohnungszahl | 8–9.000 (frühe GEHAG-Idee) · ~16.000/16.400 (Vorgabe 1959) · 17.000 (Guicharrousse, heute) · 18.500 · 19.000 | teilweise erklärt: verschiedene Zeitpunkte und Bezugsgrößen |
| Einwohner | 50.000 (Planziel) vs. ~35.000 (Guicharrousse, Stand ~2017) | erklärt: Plan vs. Bestand |
| Ideal-Hochhaus | 30 Etagen / 89 m (Goethe) vs. 31 Etagen / 91 m (Guicharrousse) | offen (Zählweise? Antenne?) |
| Bauzeit Gropiushaus | 1966–1974 (Denkmal-Datierung, wohl inkl. Planung) vs. 1972–74 (Denkmal-Text) | weitgehend geklärt: Bau 1972–74; mit Luftbildern 1969/1974 prüfbar |
| Ursache der Verdichtung | Mauerbau vs. Senatsvorgaben schon vor 1961 (Kritik am 1. Plan 1960) vs. Fördermittel/Parzellierung | **bleibt offen und interpretativ**, gutes Thema für die Karte |

---

## 8. Pilotausschnitt – präzisiert

**Umfeld U-Bahnhof Lipschitzallee / Fritz-Erler-Allee.** Hier liegen nach den Quellen **alle drei Gropius/TAC-Bauten** nahe beieinander:
- Walter-Gropius-Schule (Fritz-Erler-Allee 86–94)
- Gropiushaus mit Gartenhof, Parkhaus und Milchpavillon (Fritz-Erler-Allee 110–116 / Lipschitzallee 41–49)
- Ideal-Hochhaus („à proximité“; genaue Lage noch prüfen)

Dazu kommen die ev. Kirche an der Lipschitzallee 7 (1969–71) und der U-Bahnhof (1970).

**Datengrundlage im Pilot:**
- heute: LoD2 und TrueOrthofotos
- historisch: Luftbilder 1959 / 1969 (1:4.000, viele Stereo-Paare) / 1974 / 1979 / 1989
- geplant: 1. und 2. TAC-Plan aus Harkness 1991 bzw. Bandel/Machule 1974, georeferenziert als „Geister“
- Texte: Denkmalbegründung, Gropius-Briefe 1966, Peters-Zitat 1962

**Was der Pilot zusätzlich testen kann:** Lässt sich aus den Stereo-Bildern 1969/1974 ein historisches Höhenmodell ableiten? Wenn ja, ist das ein starkes Alleinstellungsmerkmal: die 3D-Vergangenheit aus Messdaten statt aus Annahmen.

---

## 9. Nächste Schritte

1. Bandel/Machule 1974 und Harkness Vol. 4 in Bibliotheken lokalisieren (z. B. TU Berlin, Staatsbibliothek, Bauhaus-Archiv-Bibliothek; Fernleihe).
2. Anfragen verschicken (Entwürfe in `gropiusstadt-anfragen-entwuerfe.md`).
3. Landesarchiv-Findmittel (F Rep. 290, F Rep. 270-03) gezielt durchsuchen, am besten vor Ort oder über den Online-Katalog.
4. Ein Luftbildpaar 1969 (1:4.000) über dem Pilotausschnitt probeweise georeferenzieren bzw. fotogrammetrisch auswerten (Machbarkeitstest, Technik offen).
5. Lage und Daten des Ideal-Hochhauses klären.

---

## Quellen dieser Fassung

- Guicharrousse 2017: https://journals.openedition.org/allemagne/525 (doi:10.4000/allemagne.525)
- Denkmaldatenbank Berlin: https://denkmaldatenbank.berlin.de/daobj.php?obj_dok_nr=09096042 · …=09096041 · …=09050617 · …=09020005 · …=09020007 · …=09090331
- Geoportal Berlin, Geodatenkatalog (CSW): https://gdi.berlin.de/geonetwork/srv/ger/csw
- Luftbild-Dienste, z. B. https://gdi.berlin.de/services/wfs/luftbild_1969_04 · Datenformatbeschreibung: https://gdi.berlin.de/data/luftbild_1964_04/docs/Datenformatbeschreibungen_Luftbilder.pdf
- LoD2-Feed: https://gdi.berlin.de/data/a_lod2/atom
- Harkness 1991 (Bibliografie): https://test.blackwells.co.uk/bookshop/product/The-Walter-Gropius-Archive-Vol-4-1945-1969-by-Busch-Reisinger-Museum-John-C-Harkness/9780824033439 · https://www.cca.qc.ca/en/search/details/library/publication/21294328
- DDB, Walter-Rossow-Archiv/GEHAG: https://www.deutsche-digitale-bibliothek.de/item/5D3DOEEXILKQCTFFLCAZLD6A4MB5D2GX · https://www.deutsche-digitale-bibliothek.de/item/7HW6GXEZOJZDPJIYZAS5ICHNUJZTDYUZ?lang=en
- DDB, Landesarchiv F Rep. 270-03: https://www.deutsche-digitale-bibliothek.de/item/TAC4IOUGYSAVRXTRJ4SXUNYS7XOCENIJ?lang=en
- Weitere Quellen siehe erste Fassung (Goethe-Institut, Bezirksamt Neukölln, U7, IHEK u. a.)
