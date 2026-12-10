# Übergabe: Gropiusstadt – digitaler Zwilling

Stand: 10. Dezember 2026. Diese Notiz soll reichen, um ohne den bisherigen Chat weiterzuarbeiten.

## 1. Worum es geht

Ein 3D-Kartentool für die Berliner Großsiedlung Gropiusstadt. Man erkundet den Ort und blendet bei Bedarf Infoebenen, Texte und Quellen ein. Es ist inzwischen ein „digitaler Zwilling“ der ganzen Siedlung:

- Zeitschnitte 1959, 1969, 1974, 1979 und heute mit georeferenzierten Luftbildern
- Gebäude in 3D (amtliches LoD2), datiert nach Bauzeit, mit Angabe, wie sicher die Datierung ist
- Aussagen mit Quellen und eine geführte Zeitreise (18 Schritte)
- Sonne und Schatten für jeden Tag und jede Uhrzeit, Sonnenstunden am Boden, Tageslauf-Animation
- Einwohnerdichte 2025 und Bäume aus dem Baumkataster
- Live-Lage: Wetter, BVG-Fahrzeuge, U-Bahn-Abfahrten, Baustellen, Luftqualität

Veröffentlicht als Claude-Artifact (privat, nur für die Besitzerin oder den Besitzer):
https://claude.ai/artifact/CQfxJqyNx6g2YChDTKCLFy
Slug `5c62a351-c98e-4b16-8db4-9dc41bbe2628`, letzte Version `1796898935-5860`.
Den Inhalt dieser Version gibt `app/` genau wieder.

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
app/                 Die fertige Web-App, so wie sie im Artifact liegt
  index.html         UI, MapLibre-Karte, Zeitreise, Live-Panel (alles inline)
  twin.js            three.js-Renderer als MapLibre-Custom-Layer (Gebäude, Bäume, Sonne, Schatten, Fahrzeuge, Regen)
  maplibre-gl.*      MapLibre GL 4.7.1, lokal (die Artifact-CSP verbietet CDNs)
  three.min.js       three.js r158 (UMD)
  buildings.geojson  4786 Gebäudegruppen mit Datierung
  lod2.json          8210 LoD2-Gebäude: Metadaten und Ursprung
  lod2geom.json      Dreiecke als base64-int16, Maßstab 0,05 m (262.938 Dreiecke)
  trees.json         9430 Bäume
  ew2025.geojson     257 Blöcke mit Einwohnerdichte
  claims.json        Aussagen und Quellen
  frame.json         Bildecken: corners (ganzes Gebiet), dsm und pilot (Kernausschnitt)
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

- **API:** `Twin.create(map, {origin, B, lod2:{pos: Float32Array, list}, trees, ext:[2960,2240]})`.
- **Rückgabe:**
  - Jahr, Sonne und Schatten: `setYear`, `setSun(day, hour, shadows)`, `sunHours`
  - Darstellung und Auswahl: `setOpacity`, `setVisible`, `pick`
  - Fassaden: `setFacades`, `setFacadeOn`, `hasFacades`
  - Live: `setVehicles(list, animate)`, `setWeather({cloud 0..1, rain mm/h, wind km/h, windDir °})`, `setLive(on)`
  - Hilfen: `toL`, `stats`, `sunInfo`
- **Picking:** per GPU, die ID steckt im RG-Kanal. LoD2-IDs sind um **32768** versetzt (vorher 4096; bei über 8000 Gebäuden gab es Kollisionen).
- **Schatten:** Shadow-Map bis 8192 (4096 auf Mobilgeräten). Die Schatten-Kamera deckt ±(EW/2+250, EH/2+250) ab.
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
| 1969 | Median 3 m, bis 9 m im Südosten (Bilder 36_48/49 nicht verfeinert) |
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

**Tests:** `shot10.js` und `shot11.js` (Playwright, Chromium mit SwiftShader, Server auf Port 8766). Die Seite braucht dort etwa 20–25 s zum Laden.

## 6. Nächste Schritte (Vorschlag, nach Nutzen sortiert)

1. ~~**Live-Daten automatisch erneuern.**~~ Erledigt, siehe Abschnitt 8. Offen: Das Artifact bleibt eine Momentaufnahme; es wird nicht automatisch neu veröffentlicht.
2. **Fassaden-Mesh.**
   - Das Berliner 3D-Downloadportal war dreimal wegen Wartung nicht erreichbar, zuletzt am 10. Dezember 2026. Wieder prüfen.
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
   - 1969 Südosten: Bilder 36_48/49 mit `refine2.py` gegen 1974 nachführen.
   - 1959: Südbilder mit mehr Passpunkten (`pipeline/state/gcp`) neu versuchen.
5. **Archivanfragen** (TAC-Pläne 1960/61, Bauakten): Entwürfe in `docs/`. Abschicken nur durch die Nutzenden.
6. **Leistung.**
   - `lod2geom.json` ist 6,3 MB groß und lädt auf Mobilgeräten langsam.
   - Möglich: in Kacheln aufteilen oder nach Detailstufe laden.

## 7. Bekannte Eigenheiten

- `fassaden.json` fehlt absichtlich. Der 404-Fehler beim Laden ist erwartet und harmlos.
- Im Süden ist das Orthofoto 2025 weiß, weil es an der Landesgrenze endet.
- `liveOn`, `LV` und `vMk` sind in index.html mit `var` deklariert, weil `setYear` beim Start vor ihrer Definition läuft (TDZ-Fehler mit `let`).
- Artifact-Hosting liefert keine `.bin`-Dateien aus. Binärdaten deshalb immer als base64 in JSON.
- Beim Veröffentlichen: `publish_files` mit `base_version` der Live-Version. Nur geänderte Dateien senden; die übrigen bleiben erhalten.

## 8. GitHub Pages und laufende Live-Daten (seit 10. Dezember 2026)

- Adresse: https://recurrentanalytics.github.io/gropiusstadt/
- Workflow `.github/workflows/pages.yml`: bei jedem Push auf `main`, alle 30 Minuten (Minute 7 und 37) und von Hand. Er führt `app/live_update.py` aus und veröffentlicht `app/` ohne die `.py`-Dateien. `live.json` wird dabei **nicht** committet; die Datei im Repo ist nur Rückfall für lokale Tests und das Artifact.
- GitHub schaltet geplante Workflows ab, wenn im Repo 60 Tage lang nichts passiert. Dann unter Actions wieder aktivieren.
- Im Browser (`index.html`, Block „Laufende Verbindung“): Ist die Live-Lage eingeschaltet, fragt die Seite direkt ab. Fahrzeuge alle 30 s (BVG-Radar), U-Bahn-Abfahrten jede Minute, aktuelles Wetter alle 10 Minuten (Bright Sky). Beide erlauben CORS. Bei verborgenem Tab ruht die Abfrage.
- Scheitert die erste Abfrage ganz (wie im Artifact durch die CSP), bleibt `DIRECT=false` und die Seite zeigt wie bisher die Momentaufnahme.
- Vorhersage, Warnungen, Regenradar, Luft und Baustellen kommen nur aus `live.json`. Gründe: UBA sendet keinen CORS-Header. Die VIZ-Datei ist 1,8 MB groß und wurde laut `Last-Modified` zuletzt am 2. Juli 2025 geändert; daher die abgelaufenen Enddaten.
- Fahrzeuge gleiten linear von der zuletzt gezeigten zur neuen gemeldeten Position und hinken so bis zu 30 s nach. Die Seite sagt das. Die Radar-`frames` enthalten nur Haltestellenpaare, keine Zwischenpositionen. Während der Bewegung zeichnet `twin.js` nur etwa 8 Bilder pro Sekunde (`setVehicles(list, animate, ms)`; ab 5 s Dauer linear und gedrosselt).
- Mitbehoben: `verspaetung` kommt in Sekunden, wurde aber als Minuten angezeigt. `fehler` ist ein Objekt und wurde als Liste behandelt, deshalb erschien „Nicht erreichbar“ nie.
