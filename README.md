# Barrios

Encuentra un barrio de Colombia y consulta su contorno en el mapa. La primera ciudad es **Neiva, Huila**.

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
npm run build
npx playwright install chromium
npm run test:e2e
```

## Arquitectura

Vite, TypeScript y Leaflet, sin backend para esta primera versión. La búsqueda se resuelve localmente sobre el conjunto de Neiva. No se requieren claves de mapas. El proveedor del mapa base se configura con las variables de `.env.example`.

El mapa base usa OpenStreetMap con atribución visible. Respeta la [política de uso de sus teselas](https://operations.osmfoundation.org/policies/tiles/): no incluye descarga masiva, precarga de ciudades ni mapas base sin conexión. Antes de escalar el tráfico, configura un proveedor adecuado.

## Siguiente alcance

Validar vigencia, cobertura y reutilización con Planeación de Neiva; incorporar otras ciudades mediante importadores propios; identificar alias y distinguir barrios, urbanizaciones y sectores cuando las fuentes lo permitan.
