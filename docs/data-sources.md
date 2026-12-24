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

## Cali: capa principal

- Publicador: Departamento Administrativo de Planeación de Santiago de Cali, a través de la IDESC.
- [Ficha del conjunto](https://datos.cali.gov.co/dataset/servicio-wms-barrios-de-cali), con licencia [CC BY](https://www.opendefinition.org/licenses/cc-by); la ficha no indica la versión.
- Servicio WFS `https://ws-idesc.cali.gov.co/geoserver/wfs`, capa `dapm:pdt_dpa_barrios_sectores`.

| Comprobación de la copia del 24 de diciembre de 2026 | Resultado |
| --- | --- |
| Registros, todos importados | 342 |
| Barrios y sectores | 324 y 18 |
| Comunas | 22, ningún registro sin asignar |
| Norma de la división | Acuerdo 0636 de 2026 |
| Última actualización declarada del conjunto | 24 de julio de 2026 |

Los nombres se conservan como los escribe la fuente. Los identificadores usan el código DIVIPOLA (76001), el código de cuatro dígitos del barrio y el nombre. Solo se redondean las coordenadas a seis decimales: el WFS no ofrece la simplificación que se usa en Bogotá y Medellín, por eso la copia pesa 1,5 MB.

## Medellín: capa principal

- Publicador: Departamento Administrativo de Planeación del Distrito de Medellín (GeoMedellín).
- [Página del conjunto](https://www.medellin.gov.co/geomedellin/datosAbiertos/234) y [ficha en el catálogo geográfico](https://www.medellin.gov.co/giscatalogacion/srv/api/records/61a04bc9-2991-4495-8491-7f18f40a2972), con licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es).
- [Directorio REST de la capa](https://www.medellin.gov.co/servidormapas/rest/services/ServiciosCiudad/CartografiaBase/MapServer/9).

| Comprobación de la copia del 24 de diciembre de 2026 | Resultado |
| --- | --- |
| Registros de la capa completa | 332 |
| Importados: barrios de las 16 comunas | 269, de ellos 20 institucionales |
| Excluidos: corregimientos y registros «Sin Nombre» | 63 |
| Fecha de elaboración de la cartografía | No especificada |

La capa no declara licencia. Se toma la de la ficha del catálogo, que describe el mismo conjunto y también cuenta 332 registros; el importador la vuelve a leer en cada consulta y no la supone si desaparece. La ficha pide citar al Distrito, a GeoMedellín y a la dependencia que proporciona el dato.

Los cinco corregimientos quedan fuera por el mismo criterio que las veredas de Bogotá. Eso excluye también zonas urbanas como las cabeceras de San Antonio de Prado y San Cristóbal. Las áreas institucionales (universidades, parques, la terminal) están en la fuente como barrios con código `Inst`; se distinguen con `sectorType: "institucional"`.

Los contornos se simplifican igual que en Bogotá, con 0,00001 grados: la descarga pasa de unos 12 MB a 1 MB. Los identificadores usan el código DIVIPOLA (05001), el código del barrio y el nombre.

## Barranquilla: capa principal

- Publicador: Alcaldía Distrital de Barranquilla, en datos.gov.co.
- [Barrios de Barranquilla según POT](https://www.datos.gov.co/d/qui6-qeux), con licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es).

| Comprobación de la copia del 24 de diciembre de 2026 | Resultado |
| --- | --- |
| Registros de la fuente | 189 |
| Omitidos por no tener nombre | 8 |
| Importados | 181 |
| Sin localidad asignada | 8 |
| Última actualización declarada de los datos | 30 de diciembre de 2021 |

- **Localidades:** se escriben como en la fuente, por ejemplo «Suroriental» y «Norte - Centro Historico». La fuente no las numera; el número de `commune` es interno. Cinco áreas figuran en dos localidades y tres en ninguna: conservan `commune: null`.
- **Identificadores:** la fuente no trae códigos, así que se forman con el código DIVIPOLA (08001) y el nombre, que no se repite. Si la fuente corrige un nombre, el enlace cambia; si repite uno, el importador se detiene.

Las copias de Medellín y Barranquilla son adaptaciones y se distribuyen con la licencia CC BY-SA 4.0 de sus originales.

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
