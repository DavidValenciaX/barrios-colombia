# Fuentes de datos

## Neiva: capa principal

- Publicador: Agencia Nacional de Seguridad Vial (ANSV).
- Servicio: `MapaSiniestralidadNeiva`, capa 4, `Barrios_Neiva`.
- [Directorio REST de la capa](https://srvansvargweb.ansv.gov.co/server/rest/services/Hosted/MapaSiniestralidadNeiva/FeatureServer/4).
- [Metadatos del servicio](https://srvansvargweb.ansv.gov.co/portalansv/sharing/rest/content/items/54d967caae5f42cb8e5dbace63fbc769?f=pjson).
- Consulta: `where=1=1`, `outFields=*`, `outSR=4326`, `returnGeometry=true`, `f=geojson`.

La copia inicial se consultó el 15 de diciembre de 2026. El archivo `public/data/neiva.meta.json` contiene el instante de consulta, los enlaces exactos, los conteos y el SHA-256 del GeoJSON normalizado.

| Comprobación de la copia inicial | Resultado |
| --- | --- |
| Registros geográficos | 266 |
| Polígonos | 264 |
| Multipolígonos | 2 |
| Fuente declarada como POT Neiva | 263 |
| Fuente y comuna sin especificar | 3 |
| Sistema de coordenadas de la copia | WGS84, EPSG:4326 |
| Última edición informada por la capa | 12 de marzo de 2026 |
| Fecha de elaboración de la cartografía | No especificada |
| Licencia informada en los metadatos | No especificada |

Los tres registros sin comuna son La Victoria, Alvaro Uribe Velez y Quintas de San Luis. Se conservan con `commune: null`; la aplicación nunca les asigna una comuna por inferencia.

El importador conserva el nombre original, el identificador de la fuente y la referencia de aprobación cuando están presentes. La presentación adapta mayúsculas y espacios; no inventa acentos ni combina geometrías de etapas distintas. Los identificadores de enlaces incluyen el código DIVIPOLA de Neiva (41001), el identificador de la fuente y el nombre normalizado.

## Bogotá: capa principal

- Publicador: Unidad Administrativa Especial de Catastro Distrital (UAECD), a través de IDECA.
- [Ficha del conjunto Sector Catastral](https://datosabiertos.bogota.gov.co/dataset/sector-catastral), con licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [Directorio REST de la capa](https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services/catastro/sectorcatastral/MapServer/0).
- [Capa de localidades](https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services/ordenamientoterritorial/localidad/MapServer/0), de la Secretaría Distrital de Planeación.
- Consulta: `where=SCATIPO IN (0,2)`, `outFields=*`, `outSR=4326`, `maxAllowableOffset=0.00001`, `f=geojson`.

| Comprobación de la copia del 24 de diciembre de 2026 | Resultado |
| --- | --- |
| Sectores de la capa completa | 1230 |
| Urbanos y mixtos, importados | 1000 y 91 |
| Rurales, excluidos | 139 |
| Polígonos y multipolígonos | 1085 y 6 |
| Sin localidad asignada | 35 |
| Última actualización declarada del conjunto | 29 de noviembre de 2026 |
| Fecha de elaboración de la cartografía | No especificada |

La fuente define el sector catastral como la división que «comprende los barrios en el área urbana, las veredas en el área rural, y mixtos en las áreas rurales con características urbanas». Se importan los urbanos y los mixtos, distinguidos en `sectorType`. Algunos mixtos son caseríos de Sumapaz, a decenas de kilómetros: la vista de toda la ciudad se ajusta solo a los urbanos. Un sector catastral puede diferir del barrio que reconoce su comunidad.

Cambios respecto al original:

- **Contornos:** la API los simplifica con una tolerancia de 0,00001 grados, cerca de un metro. Reduce la copia de unos 3,4 MB de coordenadas a menos de 1 MB. Entre sectores vecinos pueden quedar diferencias de ese orden.
- **Localidad:** la capa no la incluye. Se mide qué parte de cada sector cae en cada localidad a lo largo de 60 paralelos y se asigna solo si una contiene al menos el 90 %. Los demás conservan `commune: null`.
- **Nombres:** se adaptan mayúsculas y espacios. No se agregan tildes, tampoco a las localidades. Hay nombres repetidos que corresponden a sectores distintos. Si un sector mixto se llama como un barrio, su página lleva el código catastral y la del barrio conserva su dirección.

Los identificadores usan el código DIVIPOLA (11001), el código catastral de seis dígitos y el nombre. No se usa `OBJECTID`, que no es un código propio de la fuente y puede cambiar.

## Validación y límites

Cada importador compara el número descargado con el conteo del servicio. Rechaza respuestas truncadas, geometrías vacías, anillos abiertos, coordenadas no finitas o fuera del entorno de la ciudad e identificadores repetidos. No certifica la topología de los polígonos ni la vigencia normativa.

Las hectáreas se calculan sobre las geometrías WGS84, restando los huecos y sumando los componentes de un multipolígono. Se presentan como aproximadas.

La copia permite desarrollar y revisar la aplicación publicada en el repositorio personal de DavidValenciaX. En Neiva, la licencia de reutilización, la fecha cartográfica y la cobertura siguen pendientes de aclaración con la entidad y Planeación Municipal; los límites se presentan como referencia.

## Neiva: fuentes para contraste

- [Cartografía municipal](https://www.alcaldianeiva.gov.co/POT/Paginas/Cartografia.aspx).
- [Mapa de barrios de la comuna 1](https://www.alcaldianeiva.gov.co/POT/CARTOGRAFIA/CAR_25_Barrios_Comuna_1.pdf), cuyo plano indica fecha 29 de diciembre de 2017.
- [Observatorio de Seguridad Vial de Neiva](https://alcaldianeiva.gov.co/NuestraAlcaldia/Dependencias/Paginas/Observatorio-de-Seguridad-Vial.aspx).

## Mapa base

OpenStreetMap aporta calles y contexto visual. Sus teselas son independientes de la capa de barrios. La atribución permanece visible y el proveedor se puede cambiar mediante `.env`. El prototipo no descarga mapas base para uso sin conexión.
