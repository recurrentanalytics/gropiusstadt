# Übergabe: Gropiusstadt – digitaler Zwilling

Stand: 13. Dezember 2026. Diese Notiz soll reichen, um ohne den bisherigen Chat weiterzuarbeiten.

**Kurz:** Der digitale Zwilling (`app/index.html`) ist seit dem 10. Dezember im Wesentlichen fertig und läuft auf GitHub Pages. Seit dem 12. Dezember ging fast alle Arbeit in den Spielmodus (`app/spiel.html`, Abschnitt 10). Er hat 16 Ausbaustufen, beide Spieltests laufen ohne Fehler (Stand 13. Dezember). Offene Punkte stehen gesammelt in Abschnitt 6.

## 1. Worum es geht

Ein 3D-Kartentool für die Berliner Großsiedlung Gropiusstadt. Man erkundet den Ort und blendet bei Bedarf Infoebenen, Texte und Quellen ein. Es ist inzwischen ein „digitaler Zwilling“ der ganzen Siedlung:

- Zeitschnitte 1959, 1969, 1974, 1979 und heute mit georeferenzierten Luftbildern
- Gebäude in 3D (amtliches LoD2), datiert nach Bauzeit, mit Angabe, wie sicher die Datierung ist
- Aussagen mit Quellen und eine geführte Zeitreise (18 Schritte)
- Sonne und Schatten für jeden Tag und jede Uhrzeit, Sonnenstunden am Boden, Tageslauf-Animation
- Einwohnerdichte 2025 und Bäume aus dem Baumkataster
- Live-Lage: Wetter, BVG-Fahrzeuge, U-Bahn-Abfahrten, Baustellen, Luftqualität
- Dazu ein Städtebau-Spiel auf dem Luftbild von 1959 (`app/spiel.html`, Abschnitt 10). Es ist ausdrücklich nicht historisch.

Öffentlich auf GitHub Pages: https://recurrentanalytics.github.io/gropiusstadt/ (Stand von `main`, siehe Abschnitt 8).

Außerdem als Claude-Artifact (privat, nur für die Besitzerin oder den Besitzer):
https://claude.ai/artifact/CQfxJqyNx6g2YChDTKCLFy
Slug `5c62a351-c98e-4b16-8db4-9dc41bbe2628`, letzte Version `1796898935-5860`.
Das Artifact zeigt den Stand vor dem 10. Dezember 2026 (alte Oberfläche mit Randspalte, Zeitreise mit 16 Schritten). `app/` ist seitdem weiter: neue Oberfläche, siehe Abschnitt 9. Der alte Stand steckt im ersten Commit `afb2d37`.

## 2. Regeln, die immer gelten

Diese Vorgaben stammen von den Nutzenden und sind nicht verhandelbar:

1. **Keine erfundene Geschichte.** Belegt, gedeutet und spekuliert bleiben getrennt. Was geschätzt oder schematisch ist, wird als solches gekennzeichnet.
2. **Keine Fake-Fassaden.** Keine erfundenen Fenster und Materialien. Fassaden nur aus echten Mesh-Daten.
3. **Farbcodes:**

   | Farbe | Bedeutung |
   |---|---|
   | Magenta | nur Spekulation |
   | Orange `--sel` | nur Auswahl |
   | Gelb `#e9cf3a` | gemessener Bauzustand |
   | Blau-Skala | Sicherheit: belegt `#1d2bd8`, rekonstruiert `#6077ff`, abgeleitet `#c3cbf3`, unbekannt `#9a9ca3` |
   | Dunkelrot `#b91c1c` | Baustellen und Sperrungen (live) |
   | Gelb `#f0d722` | Busse |
   | Blau `#1f5aa6` | U7 |

4. **Anfrage-E-Mails** an Archive (siehe `docs/gropiusstadt-anfragen-entwuerfe.md`) schickt nie Claude ab. Das machen die Nutzenden selbst.
5. **Keine persönlichen Daten** der Nutzenden in externen Anfragen (keine E-Mail im User-Agent und Ähnliches).
6. **Berlin 3D-Downloadportal** (Fassaden-Mesh): Für den Download muss man Lizenzbedingungen akzeptieren. Die Bedingungen den Nutzenden zeigen und fragen, bevor man zustimmt. Sperren nicht umgehen.
7. **Weggelassen, mit Absicht:**
   - Polizeimeldungen: keine Ortsangaben und Gefahr, die Siedlung zu stigmatisieren.
   - Straßenlaternen: kein offener Datensatz vorhanden.
8. **Texte:** Sprache auf der Seite ist Deutsch, nüchtern, ohne Werbesprache.

## 3. Aufbau des Repos

```
app/                 Die fertige Web-App, so wie sie auf GitHub Pages liegt
  index.html         UI, MapLibre-Karte, Zeitleiste, Suche, Steckbrief, Vergleich, Zeitreise, Live (alles inline)
  twin.js            three.js-Renderer als MapLibre-Custom-Layer (Gebäude, Bäume, Sonne, Schatten, Vergleich, Fahrzeuge, Regen)
  maplibre-gl.*      MapLibre GL 4.7.1, lokal (die Artifact-CSP verbietet CDNs)
  three.min.js       three.js r158 (UMD)
  buildings.geojson  4786 Gebäudegruppen mit Datierung
  lod2.json          8210 LoD2-Gebäude: Metadaten und Ursprung
  lod2geom.json      Dreiecke als base64-int16, Maßstab 0,05 m (262.938 Dreiecke)
  trees.json         9430 Bäume
  ew2025.geojson     257 Blöcke mit Einwohnerdichte
  claims.json        Aussagen und Quellen
  frame.json         Bildecken: corners (ganzes Gebiet), dsm und pilot (Kernausschnitt); dazu origin und ext für den Renderer
  lb_<jahr>.jpg      Luftbild-Mosaike, 2960×2240 px, 1 m
  hoehe_1969.png     Höhenkarte 1969, nur Kernausschnitt
  live.json          Momentaufnahme der Live-Daten
  live_update.py     erneuert live.json (nur Python-Standardbibliothek)
  mesh_import.py     Import für Fassaden-Mesh (OBJ → fassaden.json), getestet mit synthetischem Würfel
pipeline/scripts/    Datenpipeline (Python mit numpy und opencv; Playwright-Tests in JS)
pipeline/state/      Kleine Zwischenergebnisse: Homographien, Datierung, Messwerte, Downloadlisten
docs/                Quelleninventar, Entwürfe für Archivanfragen, Luftbild-Liste (CSV)
```

Lokal starten:

```
cd app && python3 -m http.server 8766
```

Dann http://localhost:8766 öffnen. `file://` funktioniert nicht, weil die Seite Dateien per `fetch` lädt.

## 4. Technische Eckdaten

### Gebiet und Raster

- Ausdehnung in EPSG:25833: X 394180–397140, Y 5808650–5810890 (2960 × 2240 m).
- Rohraster 0,5 m (5920×4480). Die App-Bilder haben 1 m.
- Der Pilotausschnitt (Ursprung 395100/5810350) liegt im vollen Raster um +1840/+1080 px verschoben.
- three.js-Ursprung: `lod2.json.origin`, die Mitte des Gebiets.
- Lokale Koordinaten in Metern über `tw.toL(lon, lat)`.

### Renderer (`twin.js`)

- **API:** `Twin.create(map, {origin, B, ext:[2960,2240]})`. Zeigt sofort Blöcke aus den Grundrissen. Danach `addLod2({pos: Float32Array, list})` für die Dachformen und `addTrees(trees)`.
- **Rückgabe:**
  - Nachladen: `addLod2`, `addTrees`, `hasLod2`
  - Vergleich: `setCompare({year, url, corners} | null)`, `setSplit(xInCssPixeln)`
  - Dunst und Helligkeit: `setFog(farbe, stärke)`, `setGroundBright(b)`
  - Jahr, Sonne und Schatten: `setYear`, `setSun(day, hour, shadows)`, `sunHours`
  - Darstellung und Auswahl: `setOpacity`, `setVisible`, `pick`
  - Fassaden: `setFacades`, `setFacadeOn`, `hasFacades`
  - Live: `setVehicles(list, animate)`, `setWeather({cloud 0..1, rain mm/h, wind km/h, windDir °})`, `setLive(on)`
  - Hilfen: `toL`, `stats`, `sunInfo`
- **Picking:** per GPU, die ID steckt im RG-Kanal. LoD2-IDs sind um **32768** versetzt (vorher 4096; bei über 8000 Gebäuden gab es Kollisionen).
- **Schatten:** Shadow-Map bis 8192 (4096 auf Mobilgeräten). Die Schatten-Kamera deckt ±(EW/2+250, EH/2+250) ab. Die Karte hängt nicht von der Kamera ab und wird nur neu gerechnet, wenn sich Sonne oder Szene ändern (`shadowMap.autoUpdate=false`, Merker `shDirty`). Wer etwas einbaut, das Schatten wirft und sich ändert, muss `dirty()` aufrufen.
- **Zustand je Gebäude:** steckt in Datentexturen mit zwei „Seiten“: Seite 0 für das gewählte Jahr, Seite 1 für das Vergleichsjahr. `useSide(k)` schaltet die Uniforms um.
- **Vergleich:** Die Szene wird zweimal mit Scissor gezeichnet, links Seite 0, rechts Seite 1 samt eigenem Baumsatz und einer Bodenfläche mit dem Luftbild des Vergleichsjahrs. Das kostet zwei Schattenkarten je Bild, nur solange der Vergleich an ist.
- **Dunst:** Im Fragment-Shader, Stärke nach `1/gl_FragCoord.w` geteilt durch den Abstand zur Bildmitte (`camD`). Reine Darstellungshilfe, steht so unter „Was die Karte nicht zeigt“.
- **Kantenglättung:** kommt von MapLibre (`antialias:true` beim Anlegen der Karte). Der Parameter von three.js wirkt nicht, weil der Kontext geteilt wird.
- **Sonnenstunden:**
  - Lichter und Schattenwerfer brauchen `layers.enable(1)`.
  - Während der Akkumulation steht `colorWrite=false`.
  - Ohne diese beiden Punkte wird die Heatmap gleichförmig.
- **Wetter:** Bewölkung dimmt das Licht (`1-.78·cv²`). Ab 97 % Bewölkung gibt es keine Schatten. Regen wird mit 4000 Linien gezeichnet, der Wind versetzt sie.

### Datierung (`buildings.geojson`, Felder `ab`, `s`, `m` …)

Vorrang der Quellen, von oben nach unten:

1. Sichtprüfung im Pilotausschnitt (`pg:1`)
2. Denkmaldatenbank (belegt)
3. Stereo-Höhenmessung, nur bei Dachhöhe ≥ 16 m (rekonstruiert). Bei niedrigeren Bauten war die Messung unzuverlässig, siehe unten.
4. Blockwert aus dem Umweltatlas, Jahrzehnt (abgeleitet)
5. unbekannt

Verteilung:

| Herkunft | Anzahl |
|---|---|
| Block | 3527 |
| unbekannt | 502 |
| Pilot abgeleitet | 415 |
| Pilot rekonstruiert | 205 |
| Stereo | 79 |
| Pilot unbekannt | 45 |
| Denkmal | 7 |
| Pilot belegt | 6 |

### Stereo-Messung

- Verfahren: SGBM_3WAY in Bändern zu 1000 Zeilen.
- Formel: `h = H·dm/(B+dm)`. Bei Höhe / LoD2-Dachhöhe ≥ 0,75 gilt ein Bau als fertig.
- Je Gebäude eine Verschiebungssuche von ±4 m.
- Flughöhe H (Modus der Kerndichte über hohe Bauten): 1969 ≈ 2340 m, 1974 ≈ 2324 m, 1979 ≈ 3155 m. Für 1959 ist der Wert genähert.

Unzuverlässig bei Bauten unter 12 m Dachhöhe. Ergebnis 1979:

| Dachhöhe | fertig | niedriger gemessen |
|---|---|---|
| unter 8 m | 137 | 673 |
| 8–12 m | 158 | 468 |

Abgleich mit der Sichtprüfung im Pilotausschnitt: 101 gleich, 37 Stereo später, 8 Stereo früher.

### Lagegenauigkeit der Mosaike (gegen 2025)

| Jahr | Abweichung |
|---|---|
| 1974 | Median 1,1 m |
| 1979 | Median 1,1 m (p90 3,1 m) |
| 1969 | Median 1,8 m (p90 3,3 m, max 3,4 m); seit 12. Dezember 2026 auch 36_43/47/48/49 verfeinert |
| 1959 | 10–30 m |

Zu 1959:
- Das Mosaik deckt nur etwa 56 % des Gebiets ab.
- Die Südbilder 580, 581 und 584 wurden verworfen, weil zu wenige Verknüpfungspunkte gefunden wurden.

### Live-Daten (`live_update.py` → `live.json`)

| Bereich | Quelle |
|---|---|
| Wetter, Vorhersage, Warnungen, Radar | Bright Sky (DWD), `api.brightsky.dev`. Radar braucht gzip. |
| Fahrzeuge | `v6.bvg.transport.rest/radar` im Rechteck W,S,E,N = 13.4440, 52.4150, 13.4890, 52.4375. Inoffizielle Schnittstelle. |
| Abfahrten | `/stops/{id}/departures` für U Lipschitzallee (900082201), Wutzkyallee (900083102), Zwickauer Damm (900083101) |
| Baustellen | VIZ Berlin, `api.viz.berlin.de/daten/baustellen_sperrungen.json`. Enthält GeometryCollections. |
| Luft | UBA luftdaten v4, Station 145 = DEBE034 Neukölln. v3 ist abgekündigt. |

Hinweise:
- **Momentaufnahme:** Die Artifact-CSP verbietet `fetch` zu fremden Hosts. Deshalb zeigt die Seite eine Momentaufnahme mit „Stand“-Zeit. Eine Live-Abfrage direkt im Browser wäre nur außerhalb von claude.ai möglich, etwa auf eigenem Hosting.
- **Baustellen:** Alle 11 VIZ-Meldungen im Gebiet hatten ein abgelaufenes Enddatum. Die Seite sagt das offen.
- **Netzwerkfreigaben:** In der Claude-Cloud-Umgebung wurden diese Hosts freigegeben: api.brightsky.dev, v6.bvg.transport.rest, api.viz.berlin.de, www.umweltbundesamt.de, luftdaten.umweltbundesamt.de, www.berlin.de, www.businesslocationcenter.de. Für gdi.berlin.de und denkmaldatenbank.berlin.de war keine Freigabe nötig.

## 5. Daten neu erzeugen

Rohdaten sind nicht im Repo, weil sie groß sind (etwa 1,5 GB). Sie lassen sich neu laden:

- **Grunddaten:** `pipeline/state/get.sh`. Liefert WFS-Daten (Gebäude, Gebäudealter, Denkmale, Bäume, Einwohner) und Orthofoto-Kacheln 2025.
- **Luftbild-Einzelbilder:** URLs in `pipeline/state/frames.txt` (gdi.berlin.de/data/luftbild_<jahr>/pictures/…).
- **LoD2-Kacheln:** siehe `pipeline/scripts/full_lod2.py`.

**Pfade:** Die Skripte haben den alten Arbeitsordner fest eingetragen (`/tmp/claude-0/s/927773031208/scratchpad/`). Vor dem Neulauf ersetzen, zum Beispiel:

```
grep -rl /tmp/claude-0/s/927773031208/scratchpad/ pipeline/scripts | xargs sed -i 's#/tmp/claude-0/s/927773031208/scratchpad/#/pfad/zu/arbeit/#g'
```

**Reihenfolge für das ganze Gebiet:**

1. `full_base.py` (Gruppen, Ortho)
2. `chain.py` (Bilder verketten)
3. `refine2.py` (Feinausrichtung)
4. `mosaic.py`
5. `fullstereo.py`
6. `full_heights.py`
7. `full_dating.py`
8. `full_buildings.py`
9. `full_trees.py`
10. `full_lod2.py`
11. `full_images.py`

Danach die Ausgaben aus `full/out/` nach `app/` kopieren:
- `lod2geom.json` als int16 schreiben.
- `frame.json` mit `corners`, `dsm` und `pilot` anlegen.
- Die Pilot-`hoehe_1969.png` behalten.

`pipeline/state/idmap.json` ordnet alte Pilot-IDs den neuen Gruppen-IDs zu. Danach wurden die IDs in claims.json und die Kamera-IDs der Zeitreise umgestellt.

**Tests:** `pipeline/scripts/shot12.js` ist der Rauchtest für die Oberfläche ab Dezember 2026 (Playwright, Server auf Port 8766, Aufruf steht im Kopf der Datei). Er prüft Start, Zeitleiste, Suche, Steckbrief, Vergleich, Zeitreise, Live, Sonnenstunden, Link-Zustand und Handy und endet mit Fehlercode, wenn etwas fehlt. Mit Grafikkarte ist die Karte nach unter 1 s bereit; mit SwiftShader (`SWIFT=1`) dauert es deutlich länger. `shot.js` bis `shot11.js` gehören zur alten Oberfläche und laufen nicht mehr.

## 6. Nächste Schritte (Vorschlag, nach Nutzen sortiert)

1. ~~**Live-Daten automatisch erneuern.**~~ Erledigt, siehe Abschnitt 8. Offen: Das Artifact bleibt eine Momentaufnahme; es wird nicht automatisch neu veröffentlicht.
2. **Fassaden-Mesh.**
   - Das Berliner 3D-Downloadportal war viermal wegen Wartung nicht erreichbar, zuletzt am 12. Dezember 2026.
   - In OpenCode auf dem Rechner der Nutzenden läuft seit dem 10. Dezember 2026 eine tägliche Prüfung (9 Uhr, Automation „Berlin 3D-Downloadportal prüfen“). Sie meldet sich, sobald die Wartungsmeldung verschwunden ist, und beendet sich dann. Sie akzeptiert nichts.
   - Lizenz den Nutzenden zeigen und fragen (Regel 6).
   - Dann mit `mesh_import.py` nach `fassaden.json` umwandeln. Der Haken „Fassaden-Mesh 2025“ erscheint automatisch, sobald die Datei existiert.
3. **Zeitreise erweitern.** Am 10. Dezember 2026 umgesetzt, jetzt 18 Schritte:
   - Neue Aussagen in `claims.json`: `krankenhaus` (dk30), `marktplatz-britz` (dk59, gui) und `u7-zwickauer` (dk64). Sie liegen auf den Gebäuden, denen die Denkmaldatenbank schon in `buildings.geojson` zugeordnet ist (`dr`).
   - Die Aussage `u7` hat jetzt zusätzlich die Quelle dk64. Das Datum 2. Januar 1970 steht im Titel der dort genannten Senatsschrift. Die Schrift selbst ist nicht eingesehen; das sagt der Hinweis. Das Datum 1972 für Rudow bleibt eine Angabe aus der Sekundärquelle.
   - In der Tour stehen Krankenhaus und Zwickauer Damm im Abschnitt 1969, weil das Luftbild 1959 den Nordrand nicht abdeckt.
   - Den Marktplatz Britz-Süd zeigt die Tour nicht, weil er fast ganz außerhalb des modellierten Gebiets liegt. Seine Aussage erscheint als Punkt auf der Karte.
   - Grenzanlage 09040272 bewusst weggelassen: Das Denkmal betrifft Abschnitte in Treptow-Köpenick. Keine Ecke seines Polygons liegt im Gebiet, nur die äußere Umrandung überschneidet sich. Zur Mauer gibt es weiter `plan-1961-mauer`.
   - Hinweis: `pipeline/scripts/claims.py` stammt aus der Pilotphase und nutzt alte IDs. Maßgeblich ist `app/claims.json`; diese Datei direkt bearbeiten.
   - WFS Denkmale braucht `sortBy=gisid`, sonst kommt eine Fehlermeldung.
4. **Genauigkeit verbessern.**
   - ~~1969 Südosten~~: Am 12. Dezember 2026 mit `refine3.py` erledigt (weiterer Suchradius 40 m am Anfang, Mindestzahl 60 statt 80 Inlier; gespeichert nur, wenn die Phasenkorrelation gegen 1974 besser wird). Vorher bis 13 m im Südosten, jetzt höchstens 3,4 m. Die Stereo-Datierung wurde nicht neu gerechnet; sie nutzt Bildpaare, deren Lage sich nicht oder nur um etwa 1 m geändert hat.
   - 1959: Südbilder mit mehr Passpunkten (`pipeline/state/gcp`) neu versuchen.
5. **Archivanfragen** (TAC-Pläne 1960/61, Bauakten): Entwürfe in `docs/`. Abschicken nur durch die Nutzenden.
6. ~~**Leistung.**~~ Am 10. Dezember 2026 umgesetzt: Die Seite lädt nach Detailstufe. Karte und Luftbild stehen sofort, dann Blöcke aus `buildings.geojson`, dann ersetzen die LoD2-Dachformen die Blöcke, dann kommen Bäume, Einwohnerblöcke und Live-Daten. `lod2geom.json` ist unverändert 6,3 MB groß (über GitHub Pages gzip-komprimiert etwa 1,5 MB), blockiert aber den Start nicht mehr. Offen: Die fünf Luftbilder sind zusammen etwa 8 MB; sie werden nach dem Start nachgeladen.
7. **Spielmodus** (Stand 13. Dezember, Einzelheiten in Abschnitt 10):
   - Durchspielen von Hand, vor allem die Aufgaben „Wohnungsnot“ und „Wie es kam“ bis zum Endbildschirm. Die Tests bauen nur per Testschnittstelle und rechnen vor, sie prüfen nicht, ob die Aufgaben schaffbar und ausgewogen sind.
   - Leistung bei großen Städten (über 30.000 Einwohner) mit allen Neuerungen vom 13. Dezember (Fußgänger, Ampeln, Wetterteilchen) messen. Gemessen wurde zuletzt am 12. Dezember, vor diesen Neuerungen.
   - Straßenblick bei Nacht: Bäume in Kameranähe erscheinen als große schwarze Flächen (Bildschirmfoto `s2_strasse.png` aus `spiel2.js`). Nicht weiter untersucht.
8. **Ideen für später**, nicht begonnen:
   - Gelände (DGM1 Berlin) statt ebener Fläche im Zwilling, dann stimmen auch Schatten an Hängen. Im Spiel gibt es das DGM seit dem 13. Dezember nur als Ansicht „Gelände (heute)“, siehe Abschnitt 10.
   - `three.min.js` r158 meldet sich als veraltet; ein Umstieg auf ES-Module wäre fällig, sobald das Artifact keine Rolle mehr spielt.

## 7. Bekannte Eigenheiten

- Schriften (Inter, Jost; SIL OFL, Lizenzen in `app/fonts/`) liegen seit 12. Dezember 2026 im Repo. Die Seite lädt nichts mehr von Google. Fremde Server fragt sie nur bei eingeschalteter Live-Lage an; so steht es unter „Was die Karte nicht zeigt“.

- `fassaden.json` fehlt absichtlich. Der 404-Fehler beim Laden ist erwartet und harmlos.
- Im Süden ist das Orthofoto 2025 weiß, weil es an der Landesgrenze endet.
- Der gesamte Zustand von index.html steht oben im Skript (`let tw, map, year, liveOn …`). `setYear` läuft schon vor dem Laden einmal; Variablen, die es liest, müssen deshalb dort oben stehen.
- Persistenter Kartenrand: `map.setPadding(padO())` hält die Bildmitte in der freien Fläche zwischen den Tafeln. Kameraaufrufe geben deshalb kein eigenes `padding` für die Tafeln mit.
- Artifact-Hosting liefert keine `.bin`-Dateien aus. Binärdaten deshalb immer als base64 in JSON.
- Beim Veröffentlichen: `publish_files` mit `base_version` der Live-Version. Nur geänderte Dateien senden; die übrigen bleiben erhalten.
- `pipeline/scripts/claims.py` stammt aus der Pilotphase und nutzt alte IDs. Maßgeblich ist `app/claims.json`.
- Den Zustand der GitHub Actions kann eine Claude-Sitzung nur mit API-Zugriff auf das Repo sehen. Am 13.12. war er nicht prüfbar. Ob die Live-Daten laufen, unter Actions nachsehen.

## 8. GitHub Pages und laufende Live-Daten (seit 10. Dezember 2026)

- Adresse: https://recurrentanalytics.github.io/gropiusstadt/
- Workflow `.github/workflows/pages.yml` (Bausteine am 10. Dezember 2026 auf die aktuellen Hauptversionen gehoben): bei jedem Push auf `main`, alle 30 Minuten (Minute 7 und 37) und von Hand. Er führt `app/live_update.py` aus und veröffentlicht `app/` ohne die `.py`-Dateien. `live.json` wird dabei **nicht** committet; die Datei im Repo ist nur Rückfall für lokale Tests und das Artifact.
- GitHub schaltet geplante Workflows ab, wenn im Repo 60 Tage lang nichts passiert. Dann unter Actions wieder aktivieren.
- Im Browser (`index.html`, Block „Laufende Verbindung“): Ist die Live-Lage eingeschaltet, fragt die Seite direkt ab. Fahrzeuge alle 30 s (BVG-Radar), U-Bahn-Abfahrten jede Minute, aktuelles Wetter alle 10 Minuten (Bright Sky). Beide erlauben CORS. Bei verborgenem Tab ruht die Abfrage.
- Scheitert die erste Abfrage ganz (wie im Artifact durch die CSP), bleibt `DIRECT=false` und die Seite zeigt wie bisher die Momentaufnahme.
- Vorhersage, Warnungen, Regenradar, Luft und Baustellen kommen nur aus `live.json`. Gründe: UBA sendet keinen CORS-Header. Die VIZ-Datei ist 1,8 MB groß und wurde laut `Last-Modified` zuletzt am 2. Juli 2025 geändert; daher die abgelaufenen Enddaten.
- Fahrzeuge gleiten linear von der zuletzt gezeigten zur neuen gemeldeten Position und hinken so bis zu 30 s nach. Die Seite sagt das. Die Radar-`frames` enthalten nur Haltestellenpaare, keine Zwischenpositionen. Während der Bewegung zeichnet `twin.js` nur etwa 8 Bilder pro Sekunde (`setVehicles(list, animate, ms)`; ab 5 s Dauer linear und gedrosselt).
- Mitbehoben: `verspaetung` kommt in Sekunden, wurde aber als Minuten angezeigt. `fehler` ist ein Objekt und wurde als Liste behandelt, deshalb erschien „Nicht erreichbar“ nie.

## 9. Neue Oberfläche und Renderer (10. Dezember 2026)

Auftrag der Nutzenden: „die komplette Seite auf ein neues Niveau heben“. Umgesetzt innerhalb der Regeln aus Abschnitt 2: nichts erfunden, keine Fassaden, Farbcodes unverändert, Texte nüchtern.

**Aufbau der Seite**
- Die Karte füllt das Fenster. Darüber schweben: Kopf mit Suche (links oben), Steckbrief (links), Tafel mit fünf Reitern (rechts: Karte, Sonne, Jetzt, Aussagen, Quellen), Zeitleiste (unten).
- Handy (bis 760 px): Zeitleiste und Reiter unten, die Tafel fährt als Blatt von unten hoch. Unter 1180 px Breite startet die Tafel eingeklappt.
- Ladebild mit Fortschritt, danach schwebt die Kamera von oben in die Schrägansicht. Bei „Bewegung reduzieren“ entfällt die Fahrt.

**Neue Funktionen**
- **Zeitleiste:** Jeder Zeitschnitt zeigt einen gestapelten Balken: Gebäude, die das Modell in diesem Jahr zeigt, nach Sicherheit der Datierung (`countsFor`). Es ist ausdrücklich keine Statistik fertiger Bauten; so steht es unter „Was die Karte nicht zeigt“.
- **Vergleich:** Knopf „Vergleich“ teilt das Bild mit einem verschiebbaren Teiler. Links das gewählte Jahr, rechts ein zweites (Auswahl am Griff): Luftbild, Gebäude, Bäume und Schatten je Seite. Schließt sich mit Live-Lage und Zeitreise gegenseitig aus.
- **Suche:** Adressen aus `buildings.geojson` (Feld `adr`, je Hausnummer ein Eintrag) und die Texte der Aussagen. Taste `/` setzt den Fokus.
- **Steckbrief:** Zu jedem Gebäude fünf Luftbild-Ausschnitte desselben Orts (1959 bis heute) mit dem heutigen Grundriss in der Auswahlfarbe. Ein Klick auf einen Ausschnitt wechselt das Jahr. Einfarbige Ausschnitte tragen „kein Bild“.
- **Teilbarer Link:** Der Hash hält Jahr (`j`), Kamera (`k`), Gebäude (`g`) oder Aussage (`a`) und Vergleichsjahr (`v`). Beispiel: `#j=1974&k=13.46540,52.42817,15.4,58,-28&g=1636&v=1959`.
- **Umkreisen:** langsame Drehung um die Bildmitte (Reiter Karte, Ansicht). Stoppt bei jeder Eingabe.
- **Sonne „Jetzt“:** setzt Datum und Uhrzeit auf den Augenblick.
- **Tasten:** Pfeile wechseln das Jahr, Leertaste hält die Zeitreise an, Escape beendet Zeitreise, Vergleich oder Steckbrief.

**Darstellung**
- Kantenglättung, Dunst in der Tiefe, Wände zum Boden hin dunkler (nur Beleuchtung). Alles in `twin.js`, Erklärung in Abschnitt 4.
- Der Knopf „Zeitreise“ bleibt orange wie vorher, trägt aber dunkle Schrift (Kontrast 7:1 statt 2,9:1).

**Messwerte** (Lighthouse im Desktop-Browser, lokal): Barrierefreiheit 91 vor zwei Korrekturen (Reiter-Rollen, Kontrast des Zeitreise-Knopfs), Best Practices 100, SEO 100.

**Geprüft:** `shot12.js` läuft durch (Laptop 1440×900, Link-Zustand, Handy 390×780), dazu Sichtprüfung der Bildschirmfotos in hellem und dunklem Schema.

## 10. Spielmodus `app/spiel.html` (12. Dezember 2026)

Ein Städtebau-Spiel auf dem Luftbild von 1959, erreichbar über den magentafarbenen Link im Reiter „Karte“. Die Mechanik folgt dem Genre, Regeln und Gestaltung sind eigene. **Alles darin ist Spiel, nichts historisch**, außer: Luftbild 1959, Lage der 1959 schon stehenden Häuser (sie sperren Felder), Landesgrenze (aus dem weißen Rand von `lb_2025.jpg`, nur vom Kartenrand her zusammenhängend) und der Hinweis zum Mauerbau am 13.8.1961. Der Abschnitt „Was echt ist und was nicht“ im Spiel sagt das ebenfalls.

- **Dateien:** `spiel.html` (Oberfläche), `spiel.js` (Simulation und three.js-Ebene in MapLibre, gleiches Muster wie `twin.js`). Spielstand in `localStorage` unter `gs-spiel-v2`.
- **Raster:** 10-m-Felder, 296 × 224, deckungsgleich mit den Luftbildern (`frame.json`, Ursprung Südwest-Ecke). Funktionen `G2L`/`L2G` rechnen Raster ↔ lokale Meter.
- **Werkzeuge:** Straße, Hauptstraße (gezogen, gerade oder als Ecke), vier Zonen (Häuser, Großsiedlung, Läden, Büros; nur bis 40 m neben Straßen), Dienste (Schule, Kita, Park, Heizwerk, Feuerwache, U-Bahnhof; rasten bis 3 Felder an Straßen an, R dreht), U-Bahn-Tunnel (Anschluss nur am Nordrand), Abriss.
- **Simulation:** tageweise Wachstum auf Zonen bei positiver Nachfrage, monatlich Belegung, Zufriedenheit (Dienste in Reichweite, Läden, Lärm von Hauptstraßen, Verschattung über 22°-Winkel nach Süden, Fernwärme für Großsiedlung, Steuern), Stufenaufstieg, Leerstand, Haushalt mit Steuersatz und Krediten bis −20 Mio. DM. Straßen zählen nur, wenn sie mit dem Kartenrand verbunden sind (rot getönt sonst).
- **Verkehr:** bis 500 Autos mit Breitensuche über Straßenfelder (Wohnung → Arbeit oder Rand), Zählwerte je Feld für die Ansicht „Verkehr“ und Stau-Abzug bei Gewerbe.
- **Seit 12.12. (zweiter Stand):** Straßen sind Linienzüge (`S.segs`, Feldeinheiten, Punktabstand 0,5 Feld), gerade in jedem Winkel oder als quadratische Kurve (Werkzeug „geschwungen“: ziehen, loslassen, biegen, klicken). Das Raster `S.road` wird mit `rebuildRoad()` daraus gerastert (4-zusammenhängend), `cellTan` hält die Richtung je Feld; Gebäude drehen sich danach (`b.ang`) und werden aufs Grundstück eingepasst. Darstellung als Bänder statt Kacheln, Autos auf geglätteter Bahn. Abriss teilt Linienzüge. Dazu Aufgaben beim Spielstart (Wohnungsnot bis 1972, Licht und Luft bis 1975, Stadt der kurzen Wege bis 1978, Freies Bauen) mit Hauptzielen, Sternen und Endbildschirm; Stufen mit Freischaltungen und Zuschuss bei 1.500/5.000/10.000/20.000 Einwohnern; zufällige Ereignisse (Winter, Baukosten, Zuzug, Heizwerk-Störung, Konjunktur); Baustellen mit Kran. Spielstand jetzt `gs-spiel-v3` (alte v2-Stände werden als freies Spiel übernommen).
- **Seit 12.12. (dritter Stand, Optik und Bäume):** Fassaden kommen aus einem Shader (`facadeMat()`, `onBeforeCompile` auf Lambert): Attribut `aStyle` (Stil, Zufallswert) je Instanz, Fensterraster prozedural je Typ (Haus, Zeile/Scheibe mit Loggien, Punkthochhaus, Laden, Büro, Dienst, Baustelle, Industrie). Das sind schematische Typen, keine echten Fassaden. Häuser bekommen Satteldächer (`mRoof`), Hochhäuser Dachaufbauten, das Heizwerk einen Schornstein. Bäume als Instanzen (`mCrown`, `mTrunk`, max. 24.000): gepflanzt (`S.trees`, Werkzeug „Baum“ unter „Grün“, 1.500 DM), Allee an Hauptstraßen, Garten- und Rasenbäume je Grundstück, Parkbäume. Bäume heben die Zufriedenheit (Faktor „Bäume“) und dämpfen Lärm; Ansicht „Bäume“. Straßen, Dienste und Abriss entfernen Bäume. Grundstücke sind je Art eingefärbt (Garten, Rasen, Pflaster, Park, Hof). `S.trees` wird in `gs-spiel-v3` mitgespeichert.
- **Seit 12.12. (vierter Stand, Haushalte):** Wohnhäuser haben Wohnungen (`unitsOf`) und Haushaltsgruppen `b.hh=[[Art, Anzahl, Monate in der Phase],…]`, Arten allein/Paar/Familie/Ältere (`HT`). Lebenslauf monatlich in `hhMonth()`: Paare werden Familien, Kinder kommen im 1. und 4. Familienjahr (`KID`), sind 1–6 im Kita-, 6–16 im Schulalter und ziehen mit 21 bzw. 24 Familienjahren aus (Pool `S.out`, sucht zuerst in der Siedlung), Familien werden zu Paaren, Paare nach 40 Jahren zu Älteren. Jede Art gewichtet die Standortfaktoren anders (`HW`, `fitFor`); passt der Ort nicht, ziehen Haushalte weg. Bewertet wird der Ort, nicht die Menschen. Kita- und Schulfaktor zählen nur so weit, wie Plätze da sind (`stat.kitaR`, `stat.seatR`). Seitenleiste „Haushalte“ (Anteile, Kinder nach Alter als Verlauf mit Hover), Ansicht „Haushalte“, Auswahl zeigt je Art, wie gut der Ort passt. Spielstand speichert `b.hh` und `S.out`; ältere Stände bekommen Familien geschätzt aus der Belegung. `GS.ff(tage)` rechnet für Tests ohne Zeichnen vor. Alles Spielregeln, keine historischen Angaben.
- **Seit 12.12. (fünfter Stand, Spielstände):** Jedes Spiel ist ein eigener Stand im localStorage: Verzeichnis `gs-spiel-staende` (Name, Aufgabe, Datum, Einwohner, Kasse, Zeitstempel, Vorschaubild 148×112 aus dem Raster), Daten je Stand unter `gs-spiel-stand-<id>`, zuletzt gespielter unter `gs-spiel-zuletzt`. Höchstens 12 Stände. Automatisch gespeichert wird jeden Spielmonat in den laufenden Stand; „Neues Spiel“ legt einen neuen an. Dialog „Spielstände“ (Seitenleiste): Laden, Umbenennen, Kopie, Datei (JSON-Export `{app:'gropiusstadt-spiel',name,meta,data}`), Löschen mit Rückfrage, Datei laden, Speicherbelegung. Der alte Einzelstand `gs-spiel-v3`/`v2` wird einmalig als „Mein Spiel“ übernommen. Gespeichert wird auch `stat`, damit beim Laden nicht ein Monat weitergerechnet werden muss. Test: `GS.slots()`, `GS.useSlot(id)`, `GS.saveDialog()`.
- **Seit 12.12. (sechster Stand, Vergleich mit der echten Bebauung):** `prepReal()` liest beim Start `buildings.geojson` (ALKIS-Grundrisse, heutiger Stand) und gibt jedem Haus nach 1959 einen Bauzeitraum `[von, bis]` (`realSpan`): Denkmaldatenbank (`dd`), Luftbild-Sichtprüfung/Stereo (zwischen vorigem Bildjahr 1959/1969/1974/1979 und `ab`), sonst überwiegendes Jahrzehnt des Blocks aus dem Umweltatlas (`bd`); undatierte Häuser zählen nur unter „Heute“ als möglich. Die Grundrisse werden auf das 10-m-Raster gelegt (`realCell`, ohne Bestand 1959). Ansicht „Echte Bebauung“: MapLibre-Ebenen `echt-*` über dem Spiel, durchgezogen = Baujahr aus Luftbild oder Denkmalliste und gebaut, gestrichelt = nur abgeleitet oder Bauzeitraum schließt das Jahr ein; eigene Häuser grün, wenn sie überwiegend auf echten Grundrissen stehen; Hover zeigt Nutzung, Geschosse, Bauzeitraum, Quelle, erste Adresse. Seitenleiste „Echte Bebauung“ mit Umschalter Spieljahr/Heute: neue Gebäude, Grund- und Geschossfläche (Fläche × Geschosse), höchstes Haus, echt gegen Spiel, dazu Deckung in beide Richtungen. Test: `GS.compare()`, `GS.setView('echt')`.
- **Seit 12.12. (siebter Stand, Worker):** Simulationskern in `app/spiel-sim.js` (globales `SIM`: Regeln, Bauformen, Haushalte, `coverage`, `factors`, `hhMonth`, `simMonth` …), ohne DOM. Der Kern liest den Zustand über `SIM.use(env)`: im Hauptthread mit Gettern auf `S` und `stat`, im Worker als Kopie. `app/spiel-worker.js` bekommt einen Schnappschuss (Gebäude ohne Grafikfelder, Straßenraster, Bäume, Verkehr, Netze), rechnet Reichweiten und Monatsschritt und schickt Reichweiten-Raster (übertragen, nicht kopiert) und Gebäudewerte zurück. Der Hauptthread übernimmt sie in `onWorker()` nach Gebäude-ID (abgerissene fallen weg, neue behalten ihren Stand) und rechnet in `finishMonth()` Kasse, Meldungen, Stufen, Ereignisse und Ziele. Es ist immer nur ein Auftrag unterwegs, weitere werden nachgeholt; `newEpoch()` verwirft Ergebnisse nach Spielwechsel. Ohne Worker (file://, Fehler) rechnet `month()` mit demselben Kern im Hauptthread, ebenso `GS.ff()`. Gespeichert wird in Leerlaufzeit. Gemessen bei ~29.000 Einwohnern: längster Hauptthread-Takt 133 → 32 ms. `GS.worker` zeigt Anzahl und Dauer der Aufträge. Achtung: `spiel-sim.js` muss vor `spiel.js` geladen werden.
- **Seit 12.12. (achter Stand, Teilen per Link):** Knopf „Link teilen“ unter dem Ziel-Bereich. Der Link `spiel.html#s=…` trägt den Stadtplan selbst, es gibt keinen Server. Paket `packShare()`: `{v:1, n, sc, day, money, tax, ms, flags, segs:[[art, Punkte×10…]], zone/metro als RLE, B:[[Zone 1–4 oder 10+Index in SERV, i, j, w, h, ax, lvl, Winkel×1000, Bauzeit, side.di, side.dj, occ, age]], T:{k: sortierte Abstände auf einem 1-m-Raster, m: Pflanzmonat}}`, als JSON → `CompressionStream('deflate-raw')` → base64url (Präfix `z`; ohne CompressionStream ungepackt mit `j`). Beim Öffnen (Start oder `hashchange`) prüft `readShare()` streng: Feldsummen der RLE = N, Gebäude ganzzahlig im Raster, Arten bekannt, Name höchstens 40 Zeichen und beim Anzeigen maskiert. Danach fragt der Dialog „Geteilte Stadt öffnen?“. `shareToData()` macht daraus einen gewöhnlichen v3-Stand als neuen Spielstand „Geteilt: …“; die Haushalte werden nach `MIX`/`START_M` neu ausgewürfelt, bis die mitgeschickte Belegung erreicht ist, die Statistik wird neu gerechnet. Der Hash wird danach entfernt. Größe: kleine Siedlung etwa 1.300 Zeichen, 315 Häuser mit 2.700 Bäumen etwa 24.000. Ab 30.000 Zeichen rät der Dialog zur Datei. Nebenbei behoben: `save()` legt keinen leeren Stand mehr an, solange noch kein Spiel gewählt ist. Test: `g/share.js` im Scratchpad (Original und geöffnete Stadt: Straßen, Straßenraster, Zonen, Gebäude, Bäume gleich; kaputter Link und Gebäude außerhalb werden abgewiesen; Abbrechen im laufenden Spiel).
- **Seit 12.12. (neunter Stand, Bus und Straßenbahn):** Kategorie „Bus und Tram“, Buslinie ab Stufe 1 (1.500 Einwohner), Straßenbahn ab Stufe 2 (5.000). Haltestellen werden nacheinander geklickt (an die nächste passende Straße bis 2 Felder weit gerastet); abschließen mit erneutem Klick auf die letzte oder Enter, Esc verwirft. Weg zwischen den Haltestellen per Breitensuche über Straßenfelder (`legPath`), die Straßenbahn nur über Hauptstraßen; ihr Gleis (`S.tram`, Raster) wird mitgebaut und bleibt beim Einstellen liegen, Abriss der Straße entfernt es. Linie `S.lines[]={id,t,no,takt,col,stops}`; `relines()` (am Ende von `connectivity()` und monatlich) berechnet Weg, `ok`, Anschluss (`edge`: Weg berührt den Rand; `ub`: Haltestelle höchstens 3 Felder neben einem U-Bahnhof am Netz), Fahrzeuge (Umlaufzeit hin und zurück bei 18/20 km/h plus 1 Min. je Halt, geteilt durch den Takt 20/10/5 Min.) und die Haltestellenliste `S.stops=[[i,j,Reichweite,Stärke,Linie]]`. Stärke = Takt (0,55/0,8/1) × Anschluss (1 oder 0,5) × Straßenbahn 1,15 × überfüllt 0,75. `spiel-sim.js` stempelt daraus `cov.bus` (Bus 300 m, Straßenbahn 400 m) und rechnet den Faktor „Bus und Tram“ (Wohnen: Anteil über der U-Bahn-Abdeckung ×6/×8; Gewerbe ×5; Gewichte je Haushaltsart in `HW`). Fahrgäste (`riders()`, Hauptthread, monatlich): je Gebäude die beste Haltestelle, Anteil 30 % (Wohnen) bzw. 15 % (Arbeit) × Stärke × (1 − 0,6 × U-Bahn-Abdeckung), je Linie begrenzt auf Fahrzeuge × 250 (Bus) bzw. 650 (Bahn); `b._oev` senkt die Autofahrten. Haushalt: „Fahrgeld“ 22 DM je Fahrgast und Monat, „Bus und Tram“ 9.000/14.000 DM je Fahrzeug plus 250 DM je Gleisfeld; Bau 20.000/50.000 DM je Haltestelle, 150.000 DM je Gleisfeld. Alles Spielwerte. Ansicht „Bus und Tram“ zeigt Reichweite, Linienverlauf und Haltestellen; Masten an den Haltestellen und fahrende Busse/Bahnen (`drawVeh`, pendeln auf dem Weg) sind immer sichtbar. Klick auf eine Haltestelle öffnet das Linienfeld mit Takt, Fahrgästen, Kosten, Anschluss und „Linie einstellen“. Gespeichert in v3 (`tram` als RLE, `lines`) und im geteilten Link (`tram`, `L`, beide optional, streng geprüft). Chronik: „2. Oktober 1967: In West-Berlin fährt die letzte Straßenbahn (historisch)“, belegt u. a. in der Chronik des Bezirks Charlottenburg-Wilmersdorf auf berlin.de (letzte Fahrt der Linie 55); im Spiel bleibt die Straßenbahn trotzdem baubar. Test: `g/bus.js` im Scratchpad.
- **Seit 12.12. (zehnter Stand, Straßenbau, Bestand 1959, Oberfläche):**
  - *Straßenbau* (`snapRoad`, `roadPlan`, `buildRoad`, `bindPointer` in `spiel.js`): Zeiger-Ereignisse hängen fensterweit, eine Geste läuft also auch über den Leisten weiter. Ziehen oder Klick-Klick; nach dem zweiten Klick geht es mit dem nächsten Abschnitt weiter, Esc oder Rechtsklick beendet. Ein einzelner Klick baut nichts. Eingerastet wird an Straßenenden und -linien, am Feldrand (weiße Linie, Layer `feld`) und an 15°-Winkeln bzw. rechtwinklig oder parallel zur angeschlossenen Straße; mit Umschalt geht es frei. Geschwungen per Taste C oder Schalter „Gerade/Geschwungen“ (`#toolOpts`); die alten Werkzeuge `curve1/curve2` sind ausgeblendet, bleiben aber für `GS.apply`. Die Vorschau ist ein Band (grün = baubar, rot = blockiert) mit weißen Ringen an Einrastpunkten; der Hinweis zeigt Länge, Kosten und den Grund einer Ablehnung. Eine Straße, die irgendwo blockiert ist, wird ganz abgelehnt (früher wurde sie still zerteilt).
  - *Bestand 1959* (`app/bestand1959.json`, erzeugt von `pipeline/scripts/bestand1959.py`): Häuser, die 1959 standen, als 3D-Klötze aus ALKIS-Grundriss × Geschosszahl, ohne Fassaden (ein Mesh, `buildBestMesh`; abgerissene werden über ihren Vertex-Bereich ausgeblendet). `d` = 492 Häuser mit belegtem Baujahr ≤ 1959; `b` = 3.537 aus dem Luftbild geschätzt: unsicher datiert (`s` abgeleitet/unbekannt), Bildtextur (Gradientenstärke, Mittel im 20-px-Kasten) ≥ 18 und kleiner als 300 m² oder höchstens 2 Geschosse. Das ist eine Schätzung, visuell an Überlagerungen geprüft, keine Datierung. Sicher nach 1959 datierte Häuser zählen nie. Die Häuser sperren das Bauen (`blocked=1`). Abriss mit dem Werkzeug „Abreißen“ kostet `30.000 + Grundfläche × Geschosse × 120 DM` (Spielwert); `S.gone` (Liste der ids) wird in v3 und im geteilten Link (`G`) gespeichert. Abgerissene Flächen sind bräunlich getönt. In der Ansicht „Echte Bebauung“ zählen Bestandshäuser nicht als Vergleich.
  - *Oberfläche*: Kopfleiste mit Symbolen, Tempo als Symbolknöpfe, Nachfrage als beschriftete waagerechte Balken (nach rechts: wird gebaut, nach links: Leerstand). Seitenleiste mit Reitern Stadt / Bewohner / Vergleich / Meldungen (Punkt bei neuen Meldungen) / Hilfe und fester Fußzeile (Spielstände, Link teilen, Neues Spiel). Die Ansichten sind in einem eigenen aufklappbaren Feld unten links (`#viewBox`). Werkzeugleiste mit Symbolen je Gruppe und Werkzeugkarten mit Farbfeld oder Symbol. Die Höhe der Kopfleiste steht in `--topH` (ResizeObserver). Dunkelmodus und Handy-Ansicht wurden geprüft. Tests: `g/road2.js` (Straßen und Abriss), `g/ui1.js` (Bildschirmfotos).
- **Seit 12.12. (elfter Stand, Aussehen, Kamera, Beschriftung, aufgeräumte Leisten):**
  - *Straßen* in Schichten (Gehweg, Fahrbahn, Markierung; Hauptstraße mit doppelter Mittellinie), runde Platten an den Enden als Kreuzung, Markierungen setzen dort aus. Straßen ohne Anschluss bekommen nur einen gestrichelten roten Rand. Beim Laden wurden Straßen gezeichnet, bevor `connectivity()` lief, und galten deshalb als unverbunden: behoben (`dirty.roads=1` nach dem ersten `connectivity()`).
  - *Bestand 1959* mit Putz- und Dachtönen (Farbe je Haus aus der id, Wände nach unten dunkler), ausdrücklich ohne Fenster oder Dachformen, weil die nicht belegt sind.
  - *Licht*: ACES-Tonwertkurve, wärmere Sonne, kräftigere Schatten, leichte Vignette (`#vign`).
  - *Luftbild* nicht mehr als MapLibre-Canvas-Quelle, sondern als Bodenplatte im three.js-Renderer (`photoPlane`, Mipmaps, anisotrope Filterung, leicht nachgeschärft in `sharpen`, warm eingefärbt über die Materialfarbe). Grund: Die Canvas-Quelle flimmerte in Bewegung und verschmierte schräg.
  - *Kamera*: gehaltene Tasten bewegen gleichmäßig (`navStep` im Bildtakt; WASD/Pfeile, Q/E drehen, T/G kippen, Umschalt schneller), mittlere Maustaste verschiebt auch mit Werkzeug, schnelleres Mausrad, kurzes Nachgleiten. Kameraleiste unten rechts: Blickwinkel Plan/Vogel/Iso/Nah (`PRESET`, Iso mit Sichtfeld 6° über `map.transform.fov`, auf die Diagonale gedreht), drehen, gerade ausrichten (am Spielfeld, `fieldB()`, nicht nach Norden), Hilfe „?“ (öffnet sich beim ersten Besuch und schließt sich nach 12 s). Start gerade am Feld ausgerichtet.
  - *Beschriftung* (`app/labels.json`, erzeugt von `pipeline/scripts/labels.py` aus `pipeline/raw/detailnetz_strassenabschnitte.json` und `pipeline/raw/alkis_ortsteile.json`, WFS gdi.berlin.de: `detailnetz:c_strassenabschnitte`, `alkis_ortsteile:ortsteile`): Straßenname nur, wenn mindestens 2 Häuser mit belegtem Baujahr bis 1959 (Liste `d`) die Straße in der Adresse haben; heutige Namen. 28 Straßen, Ortsteile Britz, Buckow, Rudow (Gropiusstadt absichtlich nicht). Als flache MapLibre-Marker, drehen mit, gestuft nach Zoom (Hauptstraßen ab 14,9, Wohnwege ab 16,3, Ortsnamen bis 17,3). Ein/aus im Feld „Ansicht“.
  - *Aufgeräumt*: Kopfleiste nur Datum, Tempo, Einwohner, Kasse (Bilanz klein daneben), Nachfrage, Ziel, Knopf „Stadt“. Die Seitenleiste ist standardmäßig zu (`body.pc` = offen), das Ansichtsfeld eingeklappt, Legende nur bei Sonderansichten, Hinweistext nur mit Werkzeug. `GS.panels(true)` öffnet beides für Tests.
- **Seit 12.12. (zwölfter Stand, Leisten bündig, Einfärbung):**
  - *Untere Leisten*: Ansicht (links), Werkzeuge (Mitte) und Kamera (rechts) haben dieselbe Höhe (`--barH:62px`) und denselben Abstand zum Rand (12 px). Die MapLibre-Quellenzeile, die die Leisten verschoben hat, ist entfernt; die Quellen stehen jetzt in der Steuerungshilfe (`#navHelp .src`) und unter „Hilfe“.
  - *Einfärbung (Deutung)*: `tintLand()` färbt eine Kopie des Luftbilds nach Helligkeit und Struktur (glatt und hell = Acker/Brache beige bis braun, kleinteilig = Gärten hellgrün, dunkel und kleinteilig = Gehölz dunkelgrün; Stärke 0,5). Das ist eine Schätzung aus dem Bild, keine historische Nutzungskarte. Schalter „Einfärbung (Deutung)“ im Ansichtsfeld (`data-tint`, `setTint`), standardmäßig an; „Namen“ (`data-lbl`) blendet die Beschriftung aus.
- **Seit 13.12. (dreizehnter Stand, „nächstes Level“):**
  - *Bäume 1959* (`app/baeume1959.json`, erzeugt von `pipeline/scripts/baeume1959.py` aus `lb_1959_rand.jpg`): Blob-Suche nach dunklen runden Flecken (Kronenradius 3 bis 6 m, Rundheit aus der Hesse-Matrix, deutlich dunkler als die Umgebung), Häuser von 1959 ausgespart; geschlossene Gehölze (dunkel und körnig, mind. ~25 m breit) auf einem gestörten 8-m-Raster ergänzt. 15.578 Kronen, flach gespeichert `[x, y, Radius in dm]`. Höhe im Spiel 2,5 × Radius (5 bis 20 m). Deutung, nicht gezählt. Im Spiel (`prepT59`, `drawOld`): verschwinden unter Straßen und Gebäuden (Parks ausgenommen), die Planierraupe räumt sie ab (`S.cut`, Feldnummern; gespeichert und im Teilen-Link `C`). Schalter „Bäume 1959 (Deutung)“.
  - *Leben*: Autos mit Kabine, nachts Scheinwerfer und Rücklichter (`mHead`); Fußgänger auf den Gehwegen in der Nähe bewohnter Häuser (`stepPeds`/`drawPeds`, etwa ein Fußgänger auf 28 Einwohner, höchstens 700, nachts weniger); Wartende an Haltestellen nach Fahrgästen je Haltestelle. Spielwerte.
  - *Baustellen*: Grube mit Aushub (erstes Fünftel der Bauzeit), dann Rohbau, Baustoffe und Bauwagen; Kran bei Diensten und allen Häusern ab Zone 2 (Mast, Ausleger, Gegengewicht, Haken). Kranfarbe rotbraun (Gelb ist für gemessene Bauzustände reserviert).
  - *Tageszeit*: vom Spieltag entkoppelt (`todT`, `applyLight`): Tag, Abend, Nacht oder Ablauf (ein Tag in drei Minuten). Sonnenstand, Lichtfarben, abgedunkeltes Luftbild, Fensterlicht im Fassaden-Shader (`uNight`), Scheinwerfer.
  - *Jahreszeit*: Januar und Februar Schnee (helle Schicht über dem Luftbild, Schnee auf Dächern über `uSnow` und `snowy()`), Bäume von November bis März fahler. Schalter „Jahreszeiten“. Spielbild, kein Wetter.
  - *Geräusche* (`sndStep`, alles WebAudio, keine Aufnahmen): Wind, Verkehrsrauschen nach Autos und Kameranähe, Vögel nach Baumbestand (nicht nachts, nicht im Winter), Baustellenschläge, Klick beim Bauen. Standard aus; Taste M oder Lautsprecher-Knopf in der Kameraleiste.
  - *Szenario „Wie es kam“*: Ziel ist die Hälfte der Geschossfläche (Grundfläche × ALKIS-Geschosse) aller heutigen Gebäude im Feld, die nach unseren Daten bis Ende 1975 sicher standen (`realG(1975)`, etwa 2,5 Mio. m²); die volle Menge gibt einen Stern. Am Ende Vergleich (`wieesBox`): Geschossfläche, Anteil deiner Häuser auf echten Bauflächen und umgekehrt, höchstes Haus, Knopf zur Ansicht „Echte Bebauung“.
  - *Gelände (heute)*: ATKIS DGM1 2025 (Atom-Feed `gdi.berlin.de/data/dgm1/atom`, DL-DE-Zero 2.0, vier 2-km-Kacheln, nicht im Repo) → `pipeline/scripts/dgm.py` → `app/gelaende.png` (Höhenschichten, Höhenlinien 1 m / 5 m) und `app/gelaende.json`. Im Feld 34,8 bis 45,7 m über NHN (1. bis 99. Perzentil). Nur als Ansicht „Gelände (heute)“: das DGM zeigt im Detail die heutige Gropiusstadt (Rampen, Böschungen), als Relief unter dem Luftbild von 1959 wäre es falsch; echte Höhen in 3D wären bei 11 m auf 3 km ohne Überhöhung kaum sichtbar.
- **Seit 13.12. (vierzehnter Stand, Wetter, Mauer, Planung, Kamera):**
  - *Wetter echt*: `pipeline/scripts/wetter.py` liest die DWD-Tageswerte Klima der Station 433 Berlin-Tempelhof (opendata.dwd.de, CC BY 4.0, Zip nicht im Repo) → `app/wetter.json` (1960–1999, je Tag Schneehöhe, Niederschlag und -form, Bedeckung, Sonne, Temperaturen, Wind). Im Spiel (`wxDay`): Spieltag → Kalendertag (30-Tage-Monat, der 31. fällt aus); Schnee nach Schneehöhe, Regen/Schnee als Teilchen über der Karte (`wxDraw`, Canvas `#wxc`) an Tagen mit mindestens 0,3 mm, Bedeckung dämpft Sonne und Schatten, Tageswert in der Kopfleiste (`#wx`). Nach 1999 wieder die Monatsregel. Schalter „Wetter (echt)“. Für den Abruf wurde die Umgebung „gropiusstadt“ (mit opendata.dwd.de) angelegt.
  - *Mauer und DDR*: `pipeline/scripts/mauer.py` aus dem WFS `gdi.berlin.de/services/wfs/berlinermauer` (Verlauf 1989, DL-DE-Zero; Rohdaten `pipeline/raw/mauer_*.json`) → `app/mauer.json` (Spielmeter). `wallsUpd`: bis 12.8.1961 nur flache Grenzlinie, ab 13.8.1961 Vorderlandmauer 3,6 m, Hinterlandmauer 2,9 m (vereinfacht) und Grenzstreifen als Sandfläche, Stand 1989. DDR-Fläche (`blocked===2`) im Shader schraffiert, Beschriftung „DDR · nicht bebaubar“.
  - *Planung*: Ansicht „Planung“ (schaltet auf Draufsicht): frei an Straße (sofort bebaubar), frei ohne Straße, Häuser 1959, Straßen, mit Hektar in der Legende (`PLAN`). Raster-Shader (`gridMesh`, 10 m und 100 m, Linienbreite nach Bildschirm) in der Planung und abgeschwächt bei gewähltem Bauwerkzeug.
  - *Kamera*: eigenes Mausrad-Zoomen (`ZM`, `zoomStep`): Ziel-Zoom gedämpft im Bildtakt, Schritt je Ereignis begrenzt; zur Maus hin nur, wenn der Punkt unter der Maus höchstens 1,6 Bildschirmhöhen entfernt ist, sonst um die Bildmitte (vorher sprang die Kamera bei schräger Sicht zum Horizont). Kamera auf Spielfeld + 1,5 km begrenzt (`setMaxBounds`), Schwung beim Ziehen gedrosselt, Tastatur weich anlaufend und bei Schrägsicht langsamer.
  - *Himmelsrichtungen*: N, O, S, W groß am Bildrand (`cmp4`), drehen mit der Kamera.
- **Seit 13.12. (fünfzehnter Stand, Planer und Ausbau):**
  - *Kalender*: `dateOf` rechnet jetzt echte Kalendertage ab 1.1.1960 (vorher 30-Tage-Monate); Monatsschritt beim Monatswechsel (`monKey`). Kopfleiste zeigt das Datum mit Tag, bei den Tempostufen 1 und 2 auch die Uhrzeit. Alte Spielstände laufen weiter, das Datum verschiebt sich dabei leicht.
  - *Tempo*: sechs Stufen (`DAY_MS`): 1 Tag in 40 s, 8 s, 1,5 s, dann wie bisher normal, schnell, sehr schnell; Tasten 1–6. Bei 1 und 2 folgt die Tageszeit der Spieluhr (Tag und Nacht mit dem echten Tageswetter).
  - *Frost aus DWD-Daten*: an Tagen mit höchstens −3 °C oder 15 cm Schnee ruhen Baustellen und Wachstum (`frostDay`); Meldung ab drei Tagen und beim Tauwetter. Zufälliger „Harter Winter“ nur noch ohne Wetterdaten. Neu in `chron`: 7.11.1962 Grundsteinlegung (belegt, `app/claims.json`).
  - *Planer* (Knopf „Planer“ in der Kopfleiste, Taste P, Gruppe „Planen“ unten): Bauland in Hektar, Kartenwahl, Werkzeuge, Hinweise „Was fehlt“, Vorlage (echte Gropiusstadt 1969/1975/heute als Umriss), Bezirke, Rückblick. Raster immer an. Werkzeuge: *Fläche prüfen* (Größe, frei, Bestand; Wohnungen, Menschen, Schulen und Kitas je Bauform nach den Spielregeln; Abstand nach Norden nach der 22°-Regel), *Messen* (Strecke, Fläche), *Bezirke*.
  - *Neue Karten*: Bodenwert, Lärm, Zu Fuß, Versorgungslücken, Bezirke (`derive`, `DV`; Spielwerte).
  - *Bezirke* (`S.dist`, `S.D`): malen oder aufziehen; Regeln Keine Hochhäuser, Mehr Grün, Tempo 30, Gewerbe fördern; Wirkung in `spiel-sim.js` (`polOf`) und beim Wachsen/Fahren.
  - *Verkehr*: Werkzeug Aufwerten/Abstufen (ganze Abschnitte), Ampel (`S.sig`, Phasen, Autos halten bei Rot; Kreuzungen ohne Ampel stauen bei viel Verkehr), Engstellen als Marken in der Ansicht Verkehr.
  - *Ausstattung der Dienste* (`S.bud`, 50–150 %): Reichweite, Plätze, Kosten.
  - *Rückgängig/Wiederholen* (Strg+Z/Y, Knöpfe in der Kameraleiste, 40 Schritte; Zeit, Meldungen, Steuern bleiben), *Pinsel* 10–90 m für Zonen, Abriss, Bäume, Bezirke.
  - *Rückblick*: Zeitraffer nach Baudatum (`b.d0`, `seg.d`), wahlweise mit echter Bebauung des jeweiligen Jahres als Umriss. Abriss von Häusern von 1959 hat kein Datum und zeigt sich gleich.
  - *Kamera*: Straße (Augenhöhe, `maxPitch` 85) und Rundflug.
  - *Stufen und Erfolge* im Reiter Stadt (`ACH`).
- **Seit 13.12. (sechzehnter Stand, Tests und Kopfleiste):**
  - *Tests*: Bei `spiel1.js` fand die Spaltensuche seit dem Bestand 1959 (zehnter Stand) keine freie Spalte mehr (`col: -1`). Der Test baute deshalb fast nichts und meldete trotzdem „keine Fehler“. Neu sucht er zwischen Spalte 45 und 216 die Spalte mit dem freiesten Baufeld; das ist derzeit Spalte 80. Er rechnet 18 Monate mit `GS.ff(540)` vor und lässt dann 20 s laufen. Er schlägt fehl bei weniger als 4 Bauten oder weniger als 1.000 Einwohnern.
  - Neuer Test `pipeline/scripts/spiel2.js` für die Stände 13 bis 15: Rückgängig/Wiederholen, Aufwerten, Ampel, Bezirk, Fläche prüfen, Planer, Kalenderdatum, Tageswetter, Tempo 1 mit Uhrzeit, alle 21 Ansichten, Link teilen und wieder lesen (auch kaputter Link), Spielstand, Rückblick, Rundflug, Straßenblick und Blickwinkel. Bildschirmfotos `s2_*.png`.
  - *Behoben*: `GS.apply('sig', …)` buchte 60.000 DM ab und setzte keine Ampel, weil `apply()` keinen Zweig für Ampeln hatte und `planFor()` sie nicht kennt. Jetzt geht `apply()` für Ampeln direkt zu `sigClick()`, wie ein Klick. Nur die Testschnittstelle war betroffen.
  - *Kopfleiste*: Sie brach bei 1280 und 1366 px immer um und bei 1440 px mit Uhrzeit (Tempo 1 und 2); der Knopf „Stadt“ rutschte in eine zweite Zeile. Ab 1200 px ist sie jetzt einzeilig (`flex-wrap:nowrap`): statt umzubrechen schrumpft die Wetterangabe mit „…“, dann das Ziel. Datum und Tempo schrumpfen nicht. Der volle Wettertext steht im `title`. Der Titel „Gropiusstadt planen“ erscheint erst ab 1761 px (vorher 1561). Unter 1200 px darf sie weiter zweizeilig sein. Geprüft bei 1200, 1280, 1366, 1440, 1536, 1600, 1680, 1760, 1800 und 1920 px.
- **Seit 13.12. (siebzehnter Stand, Handy):** Geprüft mit iPhone 13, Pixel 7, 360 × 720, Tablet 820 × 1180 und iPhone quer. Behoben, alles nur unter 900 px Breite (eigener Block am Ende der Formate in `spiel.html`):
  - *Ansichtsfeld*: `#viewBox` war oben (118 px) und durch eine spätere Regel auch unten (`bottom:12px!important`) verankert. Es wurde zu einer etwa 530 px hohen, leeren Glastafel über der linken Kartenhälfte, und sein Knopf lag hinter der Kopfleiste. Die Ansichten waren auf dem Handy nicht erreichbar. Jetzt hängt es unter der Kopfleiste (`--topH`) und hat eine Höchsthöhe.
  - *Werkzeugleiste*: `#dock` zentrierte die Zeile mit Rückgängig und Kategorien. Sie lief deshalb auf beiden Seiten über, und Rückgängig/Wiederholen lagen links außerhalb des Bildschirms, auch durch Wischen nicht erreichbar. Jetzt ist sie linksbündig, und die Kategorien lassen sich bis „Abriss“ wischen.
  - *Kameraleiste*: lief links über, jetzt höchstens Bildschirmbreite und wischbar.
  - *Kopfleiste*: Das Datum schrumpfte ins Wetter, oder das Wetter wurde zu „4…“, und mit Uhrzeit ragte das Tempo rechts heraus. Jetzt hat das Datum keine Mindestbreite, das Wetter mindestens 58 px, und das Tempo bricht in eine eigene Zeile um. Die Kopfleiste ist dadurch auf Handys etwa 25 px höher.
  - Test: `pipeline/scripts/spiel_handy.js`. Nicht behoben: Im Querformat (342 px hoch) bleibt nur ein schmaler Kartenstreifen; Meldungen (Toasts) können den Kopf des Planers verdecken.
- **Testschnittstelle:** `window.GS` (`apply(werkzeug, [i,j], [i,j])`, `setSpeed`, `select`, `cellLL`, `map`, `S`, `stat`, `ff(tage)`, `undo(zurück)`, `planer(an)`, `replay(echt)`, `fly()`, `cam(name)`, `setView(name)`, `shareLink(name)`, `readShare(hash)`, `save()`, `slots()`, `dateTxt()`).
- **Tests** (Server in `app/` auf 8766, mit `SWIFT=1` für Software-Grafik):
  - `pipeline/scripts/spiel1.js [Ausgabeordner]`: baut eine kleine Siedlung, rechnet 18 Monate vor, lässt 20 s laufen, zieht eine Straße mit der Maus, klickt ein Gebäude an. Am 13.12. bestanden: etwa 140 Gebäude, etwa 3.750 Einwohner, U-Bahn angeschlossen, keine Fehler.
  - `pipeline/scripts/spiel2.js [Ausgabeordner]`: Neuerungen vom 13.12., siehe sechzehnter Stand. Am 13.12. bestanden, alle 21 Prüfungen, keine Fehler.
  - Achtung bei Software-Grafik: Je Bild rechnet das Spiel höchstens 6 Tage (`frame`). Tempo 6 schafft deshalb im Test nur etwa 3 Spieltage pro Sekunde statt 28. Für lange Läufe `GS.ff()` nehmen. Bei Tempo 1 und 2 springt der Spieltag erst nach 40 bzw. 8 s; dort die Uhrzeit in `GS.dateTxt()` prüfen.
- **Ideen für später:** Bezirke, Szenarien und Vergleich mit der echten Bebauung sind umgesetzt (Stände 6, 13 und 15). Offenes steht in Abschnitt 6, Punkt 7.

**Passpunkt-Seite `app/werkzeug/passpunkte.html`** (nicht verlinkt, `noindex`): links das Luftbild 1953_22_7_9 (Ausschnitt ab Rohzeile 4300, halbe Auflösung, `werkzeug/lb1953_7_9.jpg`), rechts Orthofoto 2025 / Luftbild 1959 / 1969. Paare per Klick, ab 4 Paaren Homographie mit Vorhersage des Partnerpunkts, Kreuzprobe je Paar, Umriss des Spielfelds im 1953er-Bild. Ausgabe JSON `[[spalte_roh, zeile_roh, ost, nord], …]` zum Einfügen in den Chat. Seit 12.12. (zweite Fassung): Modell ist ein Polynom statt einer Homographie (affin → + c², c·r ab 7 Paaren → dritte Ordnung ab 12), weil 1953_22_7_9 ein Panoramabild ist. Kreuzprobe je Paar; rot nur, wenn das Paar ohne sich schlecht vorhergesagt wird und auch im Gesamtmodell absteht. Rechts schraffiert: Lücken von `lb_1959.jpg`, Zähler für Paare im Norden und Süden. Erste Einsendung (7 Paare, alle im mittleren Band an der Baumreihe) war widersprüchlich: Kreuzprobe 60–590 m, paarweise Maßstäbe 0,28–0,76 m/px; geführte Kachelsuche ab diesen Paaren lief auseinander. Nicht verwendet. Damit wird das Bild 1953 entzerrt und füllt die Lücken von `lb_1959.jpg` (gekennzeichnet).

**Luftbild 1959 lückenhaft:** Im Nordband (etwa Y > 5810270) gibt der Katalog des Geoportals für 1959 keine Bilder her. Im Süden wurden die Bilder 1959_580/581/584 sowie 1953/1954 automatisch eingepasst (`pipeline/scripts/reg_global.py`, SIFT gegen `mos_1969` bzw. ein Mischmosaik): zu wenige verlässliche Treffer (5–21 Inlier), 584 lag sichtbar falsch und wurde verworfen. `lb_1959.jpg` ist unverändert. Automatische Versuche mit dem Gesamtbild 1953_22_7_9 (SIFT, Kachel-Korrelation, Rastersuche über Drehung/Maßstab) scheiterten am 12.12. ebenfalls, weil die Felder anders bestellt waren. Deshalb die Passpunkt-Seite. Zwei Einsendungen (7 und 9 Paare) blieben widersprüchlich. **Entscheidung des Nutzers am 12.12.: Ränder im Spiel aus dem Luftbild 1969 füllen.** `pipeline/scripts/rand1969.py` erzeugt `app/lb_1959_rand.jpg` (1959, Lücken aus 1969, Tonwerte angeglichen, 30 px weiche Naht), `app/rand1969.png` (Maske im Spielraster) und `app/rand1969.geojson` (Naht). Das Spiel zeigt die Naht gestrichelt, der Hover sagt „Luftbild hier von 1969, nicht 1959“, Quellenzeile und Hilfe nennen es. Achtung: Im Süden zeigt 1969 schon Bauten der Gropiusstadt; gesperrt sind weiter nur Häuser von 1959. `app/lb_1959.jpg` und die Karte bleiben unverändert. Die Passpunkt-Seite bleibt für einen späteren Versuch mit 1953.

## 11. 3D-Druck (14. Dezember 2026)

Wunsch der Nutzenden: ein Druck der Gropiusstadt für einen Bambu Lab A1 mini (Bett 180 × 180 mm), in Weiß.

- **Skript:** `pipeline/scripts/druck.py AUSGABEORDNER [--kacheln 3x3] [--massstab 5600] [--steck 410 --steck-teil 1/3]`, weitere Schalter siehe `--help`. Braucht numpy, shapely, pyproj, manifold3d, matplotlib, fonttools, brotli. Läuft je nach Größe 15 s bis etwa eine Minute.
- **Gebäude:** LoD2 aus `app/lod2geom.json`, heutiger Stand, mit Dachformen. Jedes Dachdreieck wird als Prisma in die Grundplatte gezogen, alles wird mit manifold3d vereinigt. Ergebnis: ein geschlossener Körper ohne Überhänge. Höhen maßstäblich; `--hoehe` überhöht und ist dann keine maßstäbliche Darstellung mehr.
- **Koordinaten:** `lod2geom.json` liegt in lokalen Mercator-Metern um die Feldmitte (siehe `full_lod2.py`). `druck.py` rechnet zurück nach EPSG:25833 und schneidet auf das Feld 2960 × 2240 m.
- **Straßen:** Detailnetz (`pipeline/raw/detailnetz_strassenabschnitte.json`) als 0,4 mm tiefe Rille. Die Breite ist schematisch nach Straßenklasse gesetzt (22/16/12/10/7 m), nicht gemessen, und wird auf mindestens 0,54 mm im Druck verbreitert. Fußwege und Grünanlagen fehlen.
- **Gelände:** eben (11 m Höhenunterschied auf 3 km wären im Druck unter 1 mm). Im Südosten ist die Platte leer: dort liegt Brandenburg, dafür gibt es keine Berliner Daten.
- **Zwei Varianten erzeugt:**
  - Eine Platte, ganzes Feld: 176 × 133 mm, Maßstab 1:16.818, höchstes Haus 5,4 mm. 3.651 Gebäude unter 57 m² fallen weg, weil sie im Druck schmaler als 0,45 mm wären.
  - Vier Kacheln (2 × 2), zusammen 352 × 266 mm, Maßstab 1:8.409, höchstes Haus 10,7 mm. 1.164 Gebäude unter 14 m² fallen weg.
- **Geprüft:** Jede Datei ist geschlossen, ein einziger Körper, passt auf das Bett; Splitter ohne Volumen werden entfernt. Sichtprüfung an gerenderten Bildern. **Nicht geprüft:** Im Slicer wurde nichts geladen und nichts gedruckt. Druckzeit und Verbrauch sind deshalb nur geschätzt.
- Die STL-Dateien liegen nicht im Repo (zusammen etwa 30 MB); sie lassen sich mit dem Skript neu erzeugen.

### Zweite Fassung: neun Platten mit Steckhaus (14. Dezember 2026)

Wunsch der Nutzenden: Das Modell soll deutlich mehr hermachen, und Severingstraße 39 soll ein einzeln steckbares Haus sein, das sich in einer anderen Farbe drucken lässt.

- **Aufruf:** `python3 pipeline/scripts/druck.py AUS --kacheln 3x3 --massstab 5600 --steck 410 --steck-teil 1/3`
- **Größe:** 9 Platten je 176,2 × 133,3 mm, zusammen 529 × 400 mm, Maßstab 1:5.600. Platte 2,6 mm dick, höchstes Haus 16,1 mm über der Platte. 7.729 Gebäude; 442 unter 6 m² fallen weg.
- **Plattennamen:** Spalten A bis C von West nach Ost, Reihen 1 bis 3 von Nord nach Süd. Name und Nordpfeil stehen vertieft auf der Unterseite.
- **Steckhaus:** Gebäude 410 in `buildings.geojson` ist die Zeile „Severingstraße 35, 37, 39“ (56,9 m lang, drei Geschosse). Die Adressdaten sagen nicht, welcher Aufgang die 39 ist. Angenommen ist das südliche Drittel: Die Hausnummern der Straße steigen nach Süden, und die Nutzenden haben „südliches Ende“ bestätigt. Das ist eine Annahme, kein Beleg. Das Drittel ist gleichmäßig geteilt (19,0 m), nicht nach der echten Hausgrenze.
  - Im Druck ist das Haus 3,4 × 2,2 mm groß und 1,9 mm hoch, dazu ein 2,6 mm langer Zapfen. Das Loch geht durch Platte A2, man kann das Haus von unten herausdrücken.
  - `steckhaus_6x_1zu5600.stl` enthält sechs Stück mit steigendem Spiel je Seite: 0,06 / 0,10 / 0,14 / 0,18 / 0,22 / 0,26 mm, von links nach rechts. Welches passt, zeigt erst der Druck.
- **Brandenburg:** Die Fläche außerhalb Berlins (27 ha im Süden, vor allem Platte B3) ist um 0,4 mm abgesenkt. Darin stehen erhaben der Titel, der Maßstab, eine Maßstabsleiste von 500 m und ein Nordpfeil (Gitternord UTM 33). Schrift: Jost aus `app/fonts`.
- **Verbinder:** Auf der Unterseite liegen an jeder Naht zwei Taschen (zusammen 24) für Schwalbenschwanz-Verbinder, 16 × 9 × 1,2 mm. `verbinder_28x.stl` enthält 28 Stück. Die Verbinder sind freiwillig; Aufkleben auf eine Platte geht auch.
- **Überhöhung (Wunsch der Nutzenden, 14.12.):** `--hoehe 1.5` oder `--hoehe 2` streckt alle Gebäudehöhen, damit das Relief deutlicher wird. Das ist nicht maßstäblich. Deshalb steht der Faktor dann im Titel auf dem Modell („Höhen 1,5-fach“) und im Dateinamen (`…_hoehe1,5x.stl`). Erzeugt wurden beide Varianten: höchstes Haus 24,1 mm (1,5-fach) und 32,2 mm (2-fach) über der Platte, Steckhaus 2,8 und 3,7 mm hoch. Grundrisse, Loch und Zapfen bleiben gleich.
- **Empfohlene Fassung (14.12.):** `--kacheln 3x3 --massstab 5600 --steck 410 --steck-teil 1/3 --hoehe 1.5 --schicht 0.16`. Gedacht für mattes Elfenbeinweiß, Steckhaus in Orange.
- **Schichtraster (`--schicht`, Vorgabe 0,16 mm):** Plattendicke, Rillenboden, Titel, Verbinder-Taschen und das Etikett der Unterseite liegen auf Schichtgrenzen (erste Schicht 0,2 mm). Vorher lag der Rillenboden bei 0,16 mm Schichthöhe genau in der Mitte einer Schicht; der Slicer hätte dann auf- oder abgerundet. Rille und Titel sind deshalb jetzt 0,48 mm statt 0,4 mm, Taschen 1,48 mm tief, Verbinder 1,28 mm dick. Wer mit anderer Schichthöhe druckt, erzeugt die Dateien mit dem passenden `--schicht` neu.
- **Ortsteilgrenze (`--grenze Gropiusstadt`, Wunsch der Nutzenden, 14.12.):** Die amtliche Grenze aus `pipeline/raw/alkis_ortsteile.json` (9,8 km) läuft als gestrichelte Rille um den Ortsteil: 366 Striche, 0,9 mm breit, 3,2 mm lang, 1,12 mm tief. Die Breite ist eine Signatur und nicht maßstäblich (0,9 mm wären 5 m). Häuser bleiben stehen, die Rille läuft nur im Gelände. Über den Verbinder-Taschen sind 14 Striche nur 0,48 mm tief, damit genug Material bleibt. Wo die Grenze dicht neben einer Straßenrille läuft, sind 79 Stege unter 0,5 mm Breite auf Straßentiefe abgesenkt. Im Titel steht eine Legende („Ortsteilgrenze“ mit drei Strichen). Die empfohlene Fassung wird jetzt mit diesem Schalter erzeugt; damit gerechnet: 30,8 h, 660 g.
- **Bereinigung (14.12., Vorgabe; abschaltbar mit `--roh`):** Der Slicer druckt Teile unter etwa 0,34 mm Breite gar nicht oder breiter als im Modell. Das gibt Fäden, Pickel, wackelige Nadeln und an den Plattennähten Überstände. `druck.py` schneidet deshalb je Druckschicht und je Platte alles weg, was im Schnitt schmaler als 0,36 mm ist, von dieser Schicht an aufwärts (zwei Gänge). Das geht, weil die Häuser ein Höhenfeld sind: Über einem schmalen Teil liegt nie etwas Breiteres.
  - Gemessen an der empfohlenen Fassung: Vorher steckten in den neun Platten 509 mm³ Material unter 0,34 mm Breite, danach 3,9 mm³. Weggefallen sind 645 mm³, das sind 0,5 % des Gebäudevolumens. Der Rest sind Ecken und Spitzen von im Mittel 0,04 mm.
  - Sichtbare Folge: Dachfirste und Dachspitzen enden eine bis zwei Schichten früher, mit der Breite einer Druckbahn statt mit einer Schneide.
  - Geländestege unter 0,36 mm zwischen zwei Straßenrillen werden ebenfalls abgesenkt.
  - Jede Platte bekommt in `info.json` den Wert `schmal_mm3`; damit lässt sich die Bereinigung nachprüfen.
  - Stand vor dem Aufweiten der Lücken: alle 9 Platten geschlossen und je ein Körper; mit PrusaSlicer ohne Fehler geschnitten, 30,5 h und 659 g.
- **Enge Lücken aufgeweitet (`--luecke 0.4`, Vorgabe; `--luecke 0` schaltet es ab; 14.12.):** Die Nutzenden wollen, dass einzelne Häuser einzeln erkennbar bleiben. Spalten unter etwa 0,3 mm hält eine 0,4-mm-Düse nach Einschätzung nicht offen (geschätzt, nicht am Druck gemessen); Nachbarn würden zu einem Block verschmelzen. Meist sind das Garagen oder Schuppen neben einem Haus.
  - Gezählt nach der Bereinigung: 4.967 getrennte Baukörper, davon 758 Paare enger als 0,38 mm (661 unter 0,3 mm, 516 unter 0,2 mm). Eine frühere Angabe „393“ zählte Verschmelzungen unter 0,3 mm, nicht Paare.
  - Verfahren: Wo zwei getrennte Baukörper enger als 0,4 mm stehen, weicht die Wand des größeren senkrecht zurück, bis die Lücke 0,4 mm hat (2,2 m in Wirklichkeit). Der kleinere bleibt, wie er ist. Kein Baukörper gibt mehr als die Hälfte seiner Fläche ab; wo das nicht reicht, bleibt die Lücke eng. Danach wird nur an den aufgeweiteten Stellen noch einmal bereinigt (sonst nagt jeder weitere Gang an den Dächern im ganzen Modell).
  - Ergebnis: 701 Baukörper zurückgesetzt, 289 mm² Grundfläche und 867 mm³ entfernt. Verlust an Grundfläche im Mittel (Median) 6 %, bei 40 Baukörpern über 30 %. Danach stehen 4.964 Baukörper (3 sind weggefallen), und es bleiben 7 enge Paare kleiner Nebengebäude (9 bis 41 m²), die im Druck je ein Block werden.
  - **Nicht maßstäblich:** An diesen Stellen sind die Grundrisse um bis zu 0,4 mm (2,2 m) verändert, die Lücken breiter als in Wirklichkeit. Häuser, die Wand an Wand stehen (Reihen- und Doppelhäuser), bleiben ein Körper; das Verfahren trennt nichts, was in den Daten zusammenhängt.
- **Titelschrift gesperrt (14.12.):** In den zwei kleinen Zeilen standen einzelne Buchstaben nur 0,05 bis 0,2 mm auseinander. Die Unterzeile ist jetzt um 0,15 mm je Zeichen gesperrt (Versalhöhe 3,0 statt 3,2 mm, kleinster Abstand 0,28 mm), „Ortsteilgrenze“ um 0,3 mm (kleinster Abstand 0,35 mm). `text(..., sperr=…)` setzt dafür die Zeichen einzeln, ohne Unterschneidung.
- **Aktueller Druckstand (14.12.):** Satz mit Ortsteilgrenze, Bereinigung, aufgeweiteten Lücken und gesperrter Titelschrift. Alle 9 Platten laut manifold3d geschlossen und je ein Körper, größte Platte 176,2 × 133,3 × 26,7 mm. Mit PrusaSlicer (nachgebautes Profil, siehe unten) ohne Fehler geschnitten: zusammen 30,5 h und 658 g, je Platte 2,9 bis 4,5 h. In Bambu Studio geladen oder gedruckt ist weiterhin nichts.
- **Düse (Frage der Nutzenden, 14.12.):** Mit 0,2-mm-Düse rechnet PrusaSlicer für Platte A2 11 h 09 min (Schicht 0,10) bzw. 10 h 17 min (0,12) statt 3 h 15 min, für C1 10 h 21 min bzw. 9 h 32 min statt 3 h 03 min; hochgerechnet rund 100 h für neun Platten. Annahme dabei: Durchfluss höchstens 2 mm³/s, der echte Wert von Bambu ist nicht geprüft. Empfehlung: Platten mit 0,4 mm drucken, die feine Düse höchstens für die Steckhäuser. Für 0,2 mm müsste der Satz neu erzeugt werden (Schichtraster, Bereinigungsgrenze).
- **Probestück:** Mit `--steck` entsteht zusätzlich `probe_steckhaus_….stl`, 50 × 50 mm um das Steckhaus, mit Loch, Hochhäusern, kleinen Häusern und Straßenrillen. Damit lassen sich Passung, Farbe und Höhen vor dem großen Druck prüfen.
- **Druckzeit, gerechnet mit PrusaSlicer 2.7.2** und einem nachgebauten Profil für den A1 mini (Geschwindigkeiten und Beschleunigungen aus dem Gedächtnis, nicht aus Bambu Studio; ohne Startprogramm des Druckers): 1,5-fach bei 0,16 mm zusammen 29,9 h (2,7 bis 4,4 h je Platte, 656 g); bei 0,12 mm 37,4 h; bei 0,20 mm 26,0 h. Maßstäblich bei 0,16 mm 24,7 h, 2-fach 35,1 h. Probestück 25 min und 8 g, Steckhäuser 4 min, Verbinder 19 min. PrusaSlicer hat alle Dateien ohne Fehler verarbeitet; es meldet bei einigen Platten lange Brücken (Decken der Verbinder-Taschen) und bei den Steckhäusern geringe Standfestigkeit (Rand einschalten).
- **Geprüft:** Alle 9 Platten sind laut manifold3d geschlossen und je ein Körper, jede Datei passt auf das Bett. Loch und Zapfen sind an den STL-Dateien nachgemessen (Loch 2,20 × 3,42 mm, Zapfen 2,08 × 3,30 mm bis 1,67 × 2,89 mm). Sichtprüfung an gerenderten Bildern: Gesamtansicht, Titel, Steckhaus, Unterseite.
- **Netzfehler behoben (14.12.):** Bambu Studio meldete beim Probestück „1 non-manifold edge“ und „reversed faces“. Ursache: Stellen, an denen sich zwei Baukörper genau an einer senkrechten Kante berühren (in den neun Platten zusammen 316 Kanten mit vier statt zwei Flächen), dazu wenige hauchdünne Häute, deren zwei Seiten beim Runden auf float32 zusammenfallen. manifold3d hält beides für geschlossen, ein Slicer nicht. `repariere()` in `druck.py` setzt an jede solche Berührung eine 0,12 mm dicke Säule (aus der Linie wird eine echte Verbindung) und schneidet Häute mit 0,02 mm Abstand weg, bis keine Kante mehr eine falsche Flächenzahl hat; winzige eingeschlossene Blasen, die dabei entstehen können, werden gefüllt. Geprüft wird mit den gerundeten Ecken, wie sie in der STL stehen. `info.json` führt je Platte `netz_repariert` und `kanten_falsch`. Unabhängige Gegenprobe: `prusa-slicer --info DATEI.stl` muss `manifold = yes` melden; am alten Probestück meldet es `manifold = no, open_edges = 4, facets_reversed = 14`.
  - Stand danach: Alle 12 Dateien des Satzes (9 Platten, Probestück, Steckhäuser, Verbinder) melden `manifold = yes`, die Platten und das Probestück je ein Teil; in `info.json` steht bei allen Platten `kanten_falsch: 0`. Repariert wurden je Platte 26 bis 65 Berührungskanten; in B3 und C3 wurde je eine Blase gefüllt. Maße und Volumen sind unverändert (643,3 cm³). Probestück und Platte A2 neu geschnitten: 26 min und 3 h 15 min, wie zuvor. Die Nutzenden haben das alte Probestück in Bambu Studio geladen (daher die Meldung); ob Bambu Studio den reparierten Satz ohne Meldung lädt, ist von hier aus nicht geprüft.
- **Nicht geprüft:** Im Slicer wurde nichts geladen und nichts gedruckt. Ob ein so kleines Steckhaus sauber druckt und hält, ist offen. Wenn nicht: `--steck-teil 1/1` macht die ganze Zeile steckbar (10,2 × 2,2 mm).
