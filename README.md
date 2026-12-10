# Gropiusstadt – digitaler Zwilling

3D-Karte der Berliner Großsiedlung Gropiusstadt: Luftbilder 1959–1979, Gebäude nach Bauzeit, Aussagen mit Quellen, Sonne und Schatten, Einwohnerdichte, Live-Lage.

Zeitleiste mit fünf Zeitschnitten, Vergleich zweier Jahre mit einem Teiler quer durch die 3D-Szene, Adresssuche, Steckbrief je Gebäude mit Luftbild-Ausschnitten aus allen Jahren, geführte Zeitreise, teilbare Links.

Online: https://recurrentanalytics.github.io/gropiusstadt/ (Live-Lage wird laufend nachgeladen)

Lokal: `cd app && python3 -m http.server 8766`, dann http://localhost:8766

Übergabe und nächste Schritte: [UEBERGABE.md](UEBERGABE.md)

Daten: Geoportal Berlin (Luftbilder, Orthofoto, ALKIS, LoD2, Umweltatlas, Baumkataster), Lizenz DL-DE-Zero 2.0; Denkmaldatenbank Berlin; DWD über Bright Sky; BVG über transport.rest; VIZ Berlin; Umweltbundesamt. MapLibre GL (BSD-3) und three.js (MIT), Lizenzen in `app/`.
