# barrios-colombia

Encuentra un barrio de Colombia y consulta su contorno en el mapa. La primera ciudad es **Neiva, Huila**.

Sitio publicado: [barrios-colombia.pages.dev](https://barrios-colombia.pages.dev/).

Repositorio público: [DavidValenciaX/barrios-colombia](https://github.com/DavidValenciaX/barrios-colombia).

## Primera versión

- 266 áreas de la capa pública, con sus contornos reales y miniaturas de cada geometría.
- Búsqueda sin distinción de tildes, mayúsculas ni orden de las palabras.
- Filtro por comuna, incluidos los tres registros sin comuna asignada.
- Selección desde la lista o el mapa, zoom al contorno y área aproximada en hectáreas.
- Enlaces compartibles que restauran la selección al abrirse; historial del navegador.
- Ficha de procedencia y fechas, estados de error y reintentos.
- Interfaz para escritorio y celular; navegación por teclado y movimiento reducido.

Escribe un nombre y selecciona un resultado, o pulsa Intro para abrir el primero. La flecha abajo mueve el foco a la lista. En escritorio, `/` lleva al buscador. Usa **Ver todo Neiva** para recuperar la vista inicial.

## Desarrollo

Requisitos: Node.js 22.20 o posterior y Python 3.10 o posterior para actualizar los datos.

```sh
npm ci
npm run dev
```

Abre la dirección que indica Vite. Los datos geográficos se sirven desde una copia local versionada; la navegación del mapa base necesita conexión.

## Datos públicos

Fuente inicial: [Barrios_Neiva, ANSV](https://srvansvargweb.ansv.gov.co/server/rest/services/Hosted/MapaSiniestralidadNeiva/FeatureServer/4). La API permite consultar las geometrías en GeoJSON con coordenadas WGS84. La mayoría de registros identifica su fuente como POT Neiva.

Los registros son áreas de referencia de la capa publicada: no representan un conteo certificado de barrios oficiales vigentes. La fecha de modificación del servicio no equivale a la fecha de la cartografía. Los metadatos consultados no especifican una licencia de reutilización; debe aclararse con la entidad antes de una publicación pública del conjunto de datos.

```sh
npm run data:sync
```

El importador comprueba el conteo de la API y las coordenadas, conserva la procedencia y genera la copia normalizada y sus metadatos. Nunca inventa límites ni reemplaza un polígono faltante con un punto o un círculo.

## Verificación

```sh
npm test
npm run test:data
npm run build
npx playwright install chromium --only-shell
npm run test:e2e
```

Las pruebas de navegador simulan las teselas: no envían tráfico automático a OpenStreetMap. Comprueban búsqueda, filtros, selección, enlaces, teclado, fallos de datos y de teselas, y la distribución en pantallas de hasta 320 px. Las pruebas de geometría comprueban también el hash de la copia de datos y las áreas de polígonos con huecos.

## Arquitectura

Vite, TypeScript y Leaflet, sin backend para esta primera versión. La búsqueda se resuelve localmente sobre el conjunto de Neiva. No se requieren claves de mapas. El proveedor del mapa base se configura con las variables de `.env.example`.

El mapa base usa OpenStreetMap con atribución visible. Respeta la [política de uso de sus teselas](https://operations.osmfoundation.org/policies/tiles/): no incluye descarga masiva, precarga de ciudades ni mapas base sin conexión. Antes de escalar el tráfico, configura un proveedor adecuado.

## Siguiente alcance

Validar vigencia, cobertura y reutilización con Planeación de Neiva; incorporar otras ciudades mediante importadores propios; identificar alias y distinguir barrios, urbanizaciones y sectores cuando las fuentes lo permitan.

Más detalles en [las fuentes de datos](docs/data-sources.md) y [el historial de versiones](CHANGELOG.md).
