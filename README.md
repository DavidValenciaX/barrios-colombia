# barrios-colombia

Encuentra un barrio de Colombia y consulta su contorno en el mapa. Disponible para **Bogotá**, **Medellín**, **Cali**, **Barranquilla**, **Cartagena**, **Bucaramanga**, **Pereira**, **Ibagué**, **Manizales** y **Neiva**.

Sitio publicado: [barrios-colombia.pages.dev](https://barrios-colombia.pages.dev/).

Repositorio público: [DavidValenciaX/barrios-colombia](https://github.com/DavidValenciaX/barrios-colombia).

## Primera versión

- 266 áreas de Neiva, 1091 sectores catastrales de Bogotá, 342 áreas de Cali, 269 de Medellín, 181 de Barranquilla, 181 de Cartagena, 218 de Bucaramanga, 472 de Pereira, 468 de Ibagué y 114 de Manizales, con sus contornos y miniaturas de cada geometría.
- Búsqueda sin distinción de tildes, mayúsculas ni orden de las palabras.
- Mapa de Colombia para elegir ciudad en la primera visita; el navegador recuerda la última elegida.
- Cambio de ciudad, y filtro por comuna o localidad, incluidos los registros sin asignar.
- Selección desde la lista o el mapa, zoom al contorno y área aproximada en hectáreas.
- Enlaces compartibles que restauran la selección al abrirse; historial del navegador.
- Ficha de procedencia y fechas, estados de error y reintentos.
- Interfaz para escritorio y celular; navegación por teclado y movimiento reducido.

Escribe un nombre y selecciona un resultado, o pulsa Intro para abrir el primero. La flecha abajo mueve el foco a la lista. En escritorio, `/` lleva al buscador. Usa **Ver todo Neiva** (o **Bogotá**) para recuperar la vista inicial.

## Desarrollo

Requisitos: Node.js 22.20 o posterior y Python 3.10 o posterior para actualizar los datos.

```sh
npm ci
npm run dev
```

Abre la dirección que indica Vite. Los datos geográficos se sirven desde una copia local versionada; la navegación del mapa base necesita conexión.

## Datos públicos

### Neiva

Fuente: [Barrios_Neiva, ANSV](https://srvansvargweb.ansv.gov.co/server/rest/services/Hosted/MapaSiniestralidadNeiva/FeatureServer/4). La API permite consultar las geometrías en GeoJSON con coordenadas WGS84. La mayoría de registros identifica su fuente como POT Neiva.

Los registros son áreas de referencia de la capa publicada: no representan un conteo certificado de barrios oficiales vigentes. La fecha de modificación del servicio no equivale a la fecha de la cartografía. Los metadatos consultados no especifican una licencia de reutilización; debe aclararse con la entidad antes de una publicación pública del conjunto de datos.

### Bogotá

Fuente: [Sector Catastral](https://datosabiertos.bogota.gov.co/dataset/sector-catastral), de la Unidad Administrativa Especial de Catastro Distrital (UAECD), publicado por IDECA con licencia [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Se importan los 1000 sectores urbanos, que la fuente describe como barrios, y los 91 mixtos, que son rurales con características urbanas; las veredas quedan fuera. La localidad se calcula con la capa oficial de localidades: 35 sectores repartidos entre varias quedan sin asignar.

### Cali

Fuente: [Barrios de Santiago de Cali](https://datos.cali.gov.co/dataset/servicio-wms-barrios-de-cali), del Departamento Administrativo de Planeación (IDESC), con licencia [CC BY](https://www.opendefinition.org/licenses/cc-by). Es la división del suelo urbano adoptada por el Acuerdo 0636 de 2026: 324 barrios y 18 sectores en 22 comunas.

### Medellín

Fuente: [Barrios y Veredas (Mapa de Referencia)](https://www.medellin.gov.co/geomedellin/datosAbiertos/234), del Departamento Administrativo de Planeación (GeoMedellín), con licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es). Se importan las 269 áreas de las 16 comunas, 20 de ellas institucionales. Los cinco corregimientos quedan fuera, incluidas sus cabeceras urbanas.

### Barranquilla

Fuente: [Barrios de Barranquilla según POT](https://www.datos.gov.co/d/qui6-qeux), de la Alcaldía Distrital, con licencia [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/deed.es). De 189 áreas se omiten 8 sin nombre. Otras 8 quedan sin localidad, porque la fuente les asigna varias o ninguna.

Las copias de Medellín y Barranquilla en `public/data/` son adaptaciones y se distribuyen con la misma licencia de su original.

### Cartagena, Bucaramanga, Pereira, Ibagué y Manizales

| Ciudad | Fuente | Áreas | Sin asignar |
| --- | --- | --- | --- |
| Cartagena | [F_DP_Barrios](https://services5.arcgis.com/NH8goQnevWdS65Vx/arcgis/rest/services/F_DP_Barrios/FeatureServer/0), Secretaría de Planeación Distrital | 181 en 3 localidades | 0 |
| Bucaramanga | [POT_Barrios](https://services6.arcgis.com/KmKGWMjOsgTLFBpe/arcgis/rest/services/POT_Barrios/FeatureServer/0), Secretaría de Planeación | 218 en 17 comunas | 3 |
| Pereira | [Barrios del municipio de Pereira](https://services3.arcgis.com/Zdpg0E6lri7EggIc/arcgis/rest/services/Barrios_del_municipio_de_Pereira/FeatureServer/0), Alcaldía (SIGPER) | 472 en 19 comunas | 13 |
| Ibagué | [Barrios_Ibague](https://sia.cortolima.gov.co/arcgis/rest/services/Hosted/Barrios_de_Ibague/FeatureServer/0), Cortolima | 468 en 13 comunas | 18 |
| Manizales | [Límite de barrios](https://sig.manizales.gov.co/wadmzl/rest/services/20_WEB/2021_consulta_catas_urbano_web/FeatureServer/1), Alcaldía | 114 en 12 comunas | 0 |

Son capas públicas, pero **ninguna de las cinco declara una licencia de reutilización**: debe aclararse con cada entidad, igual que en Neiva. En Bucaramanga e Ibagué la comuna se calcula por superposición, con el mismo criterio que en Bogotá.

### Actualizar

```sh
npm run data:sync                # Neiva
npm run data:sync:bogota         # Bogotá
npm run data:sync:cali           # Cali
npm run data:sync:medellin       # Medellín
npm run data:sync:barranquilla   # Barranquilla
npm run data:sync:cartagena      # Cartagena
npm run data:sync:bucaramanga    # Bucaramanga
npm run data:sync:pereira        # Pereira
npm run data:sync:ibague         # Ibagué
npm run data:sync:manizales      # Manizales
```

Cada importador comprueba el conteo de la API y las coordenadas, conserva la procedencia y genera la copia normalizada y sus metadatos. Nunca inventa límites ni reemplaza un polígono faltante con un punto o un círculo.

## Verificación

```sh
npm test                 # unitarias de TypeScript (Vitest)
npm run test:data        # unitarias del importador (unittest)
npm run build            # tipos y compilación
npx playwright install chromium --only-shell
npm run test:e2e
```

Las pruebas de navegador simulan las teselas: no envían tráfico automático a OpenStreetMap. Comprueban búsqueda, filtros, selección, enlaces, teclado, fallos de datos y de teselas, y la distribución en pantallas de hasta 320 px. Las pruebas de geometría comprueban también el hash de la copia de datos y las áreas de polígonos con huecos.

### Cobertura

```sh
npm run test:coverage                          # TypeScript: resumen y coverage/index.html
python -m pip install -r requirements-dev.txt  # solo la primera vez
npm run test:data:coverage                     # Python
```

Ambos comandos fallan si la cobertura baja de los mínimos definidos en [vitest.config.ts](vitest.config.ts) y [.coveragerc](.coveragerc). Solo miden las pruebas unitarias; `scripts/og-image.ts` queda fuera porque necesita un navegador real.

## Páginas para buscadores

El mapa es una aplicación de una sola página. Para que los buscadores puedan indexar cada barrio, `npm run build` genera además páginas HTML estáticas a partir de la copia de datos ([scripts/seo-pages.ts](scripts/seo-pages.ts)):

- `/neiva/`, `/bogota/`, `/cali/` y las demás ciudades: todos los barrios agrupados por comuna o localidad.
- `/<ciudad>/<barrio>/`: una ficha por área con título, descripción, contorno, datos estructurados (schema.org) y enlace al mapa.
- `/sitemap.xml` con todas esas direcciones, `/404.html` y [public/robots.txt](public/robots.txt).

Todas las páginas comparten la imagen de previsualización para redes sociales [public/og-image.png](public/og-image.png) (1200 × 630), dibujada con los contornos reales. Se regenera con `npm run og:image` (necesita el Chromium de Playwright) cuando cambien los datos o las ciudades disponibles.

En desarrollo, `npm run dev` también sirve esas páginas. El dominio está en `SITE_URL`, dentro de `scripts/seo-pages.ts`, y en `public/robots.txt`. Si cambia, hay que actualizarlo en ambos archivos y en las etiquetas de `index.html`.

## Arquitectura

Vite, TypeScript y Leaflet, sin backend para esta primera versión. La búsqueda se resuelve localmente sobre la ciudad elegida; cada una se descarga solo al abrirla. No se requieren claves de mapas. El proveedor del mapa base se configura con las variables de `.env.example`.

El mapa base usa OpenStreetMap con atribución visible. Respeta la [política de uso de sus teselas](https://operations.osmfoundation.org/policies/tiles/): no incluye descarga masiva, precarga de ciudades ni mapas base sin conexión. Antes de escalar el tráfico, configura un proveedor adecuado.

## Siguiente alcance

Validar vigencia, cobertura y reutilización con las entidades que no declaran licencia; incorporar otras ciudades mediante importadores propios; identificar alias y distinguir barrios, urbanizaciones y sectores cuando las fuentes lo permitan.

Más detalles en [las fuentes de datos](docs/data-sources.md) y [el historial de versiones](CHANGELOG.md).
