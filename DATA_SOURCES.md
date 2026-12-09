# Cartografía de Ubicasure

Consulta y descarga: 9 de octubre de 2026. Las capas se incluyen en `src/data/`; el navegador no consulta servicios externos. Son geometrías para visualización y no cartografía catastral ni una clasificación de seguridad.

## Departamentos y municipios

GeoVisit Guatemala, servicio `MunicipiosINE`, capa `Municipios`:

https://www.geovisitguatemala.gt/arcgis/rest/services/MunicipiosINE/MapServer/0

Consulta `/query` con `where=1=1`, `outFields=ID_NIVEL2,N_NIVEL2,ID_NIVEL3,N_NIVEL3`, `returnGeometry=true`, `outSR=4326`, `maxAllowableOffset=0.00007` y `f=geojson`.

- Municipios: se filtra el departamento `01` (Guatemala), que contiene 17 municipios.
- Departamentos: se agrupan y disuelven las geometrías municipales por `ID_NIVEL2`, obteniendo 22 polígonos departamentales. Se cierran pequeñas separaciones generadas por la simplificación con una tolerancia aproximada de 13 m; el contorno nacional se simplifica aproximadamente a 55 m.
- La capital tiene el identificador `0101`.

## Zonas del municipio de Guatemala

Capa pública `Zonas_municipios_Guatemala`, alojada en ArcGIS:

https://services7.arcgis.com/O7XLMxjrpq2z0nQl/ArcGIS/rest/services/Zonas_municipios_Guatemala/FeatureServer/0

Consulta `/query` con `where=1=1`, `outFields=COD_MUN,MUNICIPIO,ZONA`, `returnGeometry=true`, `outSR=4326`, `maxAllowableOffset=0.00003` y `f=geojson`.

Se conservan las geometrías cuyo `COD_MUN` es `101`: zonas 1–19, 21, 24 y 25, 22 en total. El servicio público no especifica licencia o atribución en su campo `Copyright Text`; se conserva aquí el enlace a la fuente. La capa no se presenta como cartografía municipal oficial.

## Representación

Los archivos conservan coordenadas WGS84 (longitud/latitud). `src/lib/geography.mjs` proyecta a Web Mercator y ajusta cada capa a su propio encuadre SVG. Las etiquetas se ubican dentro de los polígonos con `polylabel` de Shapely.

El mapa departamental y la capa de zonas provienen de conjuntos cartográficos distintos, por lo que pueden existir pequeñas diferencias en los límites. Las tres vistas se encuadran por separado.

`prepare-geodata.py` permite repetir la normalización con los archivos de origen descargados como `all-municipalities.json` y `zones.json`. Requiere Python y Shapely; no interviene en `npm install`, `npm run dev` ni `npm run build`.
