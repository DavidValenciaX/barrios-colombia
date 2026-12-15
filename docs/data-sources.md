# Fuentes de Neiva

## Capa principal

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

## Validación y límites

El importador compara el número descargado con el conteo del servicio. Rechaza respuestas truncadas, geometrías vacías, anillos abiertos, coordenadas no finitas o fuera del entorno de Neiva e identificadores repetidos. No certifica la topología de los polígonos ni la vigencia normativa.

Las hectáreas se calculan sobre las geometrías WGS84, restando los huecos y sumando los componentes de un multipolígono. Se presentan como aproximadas.

La copia permite desarrollar y revisar la aplicación publicada en el repositorio personal de DavidValenciaX. La licencia de reutilización, la fecha cartográfica y la cobertura siguen pendientes de aclaración con la entidad y Planeación Municipal; los límites se presentan como referencia.

## Fuentes para contraste

- [Cartografía municipal](https://www.alcaldianeiva.gov.co/POT/Paginas/Cartografia.aspx).
- [Mapa de barrios de la comuna 1](https://www.alcaldianeiva.gov.co/POT/CARTOGRAFIA/CAR_25_Barrios_Comuna_1.pdf), cuyo plano indica fecha 29 de diciembre de 2017.
- [Observatorio de Seguridad Vial de Neiva](https://alcaldianeiva.gov.co/NuestraAlcaldia/Dependencias/Paginas/Observatorio-de-Seguridad-Vial.aspx).

## Mapa base

OpenStreetMap aporta calles y contexto visual. Sus teselas son independientes de la capa de barrios. La atribución permanece visible y el proveedor se puede cambiar mediante `.env`. El prototipo no descarga mapas base para uso sin conexión.
