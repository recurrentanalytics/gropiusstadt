set -x
B=394180,5808650,397140,5810890
W="https://gdi.berlin.de/services/wfs"
curl -s "$W/alkis_gebaeude?service=WFS&version=2.0.0&request=GetFeature&typeNames=alkis_gebaeude:gebaeude&outputFormat=application/json&srsName=EPSG:25833&sortBy=uuid&count=20000&bbox=$B,urn:ogc:def:crs:EPSG::25833" -o geb.json
curl -s "$W/ua_gebaeudealter?service=WFS&version=2.0.0&request=GetFeature&typeNames=ua_gebaeudealter:ua_gebaeudealter_baualter&outputFormat=application/json&srsName=EPSG:25833&bbox=$B,urn:ogc:def:crs:EPSG::25833" -o ga.json
curl -s "$W/denkmale?service=WFS&version=2.0.0&request=GetFeature&typeNames=denkmale:denkmale&outputFormat=application/json&srsName=EPSG:25833&bbox=$B,urn:ogc:def:crs:EPSG::25833" -o dk.json
for L in strassenbaeume anlagenbaeume; do curl -s "$W/baumbestand?service=WFS&version=2.0.0&request=GetFeature&typeNames=baumbestand:$L&srsName=EPSG:25833&outputFormat=application/json&bbox=$B,urn:ogc:def:crs:EPSG::25833&sortBy=gisid" -o $L.json; done
curl -s "$W/ua_einwohnerdichte_2025?service=WFS&version=2.0.0&request=GetFeature&typeNames=ua_einwohnerdichte_2025:ua_einwohnerdichte_2025&outputFormat=application/json&srsName=EPSG:4326&bbox=$B,urn:ogc:def:crs:EPSG::25833" -o ew.json
# Orthofoto 2025 in 4 Kacheln je 2960x2240 px (0,5 m)
for i in 0 1; do for j in 0 1; do x0=$((394180+i*1480)); y0=$((5808650+j*1120)); x1=$((x0+1480)); y1=$((y0+1120));
 curl -s "https://gdi.berlin.de/services/wms/truedop_2025_sommer?service=WMS&version=1.3.0&request=GetMap&layers=truedop_2025_sommer_rgb&styles=&crs=EPSG:25833&bbox=$x0,$y0,$x1,$y1&width=2960&height=2240&format=image/jpeg" -o o_${i}_${j}.jpg; done; done
ls -la
