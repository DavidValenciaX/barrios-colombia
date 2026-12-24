# AGENTS.md

Guía para agentes de código. El uso del producto y los datos están en [README.md](README.md), [docs/data-sources.md](docs/data-sources.md) y [docs/design.md](docs/design.md).

## Qué es

Buscador de barrios sobre un mapa, con Neiva, Bogotá, Cali, Medellín, Barranquilla, Cartagena, Bucaramanga, Pereira, Ibagué y Manizales. Es un sitio estático (Vite, TypeScript y Leaflet, sin framework ni backend) publicado en Cloudflare Pages.

## Comandos

| Comando | Para qué |
| --- | --- |
| `npm run dev` | Desarrollo; también sirve `/neiva/…`, `/bogota/…`, etc. y `/sitemap.xml` |
| `npm run build` | `tsc --noEmit` y compilación en `dist/` |
| `npm test` | Unitarias de TypeScript (Vitest) |
| `npm test -- tests/unit/map.test.ts` | Un solo archivo |
| `npm run test:coverage` | Lo mismo con cobertura y mínimos |
| `npm run test:data` | Unitarias de los importadores en Python, sin red |
| `npm run test:data:coverage` | Con cobertura; requiere `pip install -r requirements-dev.txt` |
| `npm run test:e2e` | Playwright en escritorio y celular; levanta su propio servidor en el puerto 5173 |

Antes de dar un cambio por terminado: `npm run test:coverage`, `npm run build` y, si toca la interfaz, el mapa o las páginas estáticas, `npm run test:e2e`. Si toca el importador, `npm run test:data`. No hay CI: nadie más los ejecuta.

## Cómo funciona

```text
API de la ANSV → scripts/sync_neiva.py  → public/data/neiva.{geojson,meta.json}
API de IDECA   → scripts/sync_bogota.py → public/data/bogota.{geojson,meta.json}
Las demás     → scripts/sync_<ciudad>.py + publish.py → public/data/<ciudad>.…
                                            ├─ navegador: src/main.ts → lista, ficha y mapa
                                            └─ build: vite.config.ts → scripts/seo-pages.ts → HTML y sitemap
```

- `src/cities.ts`: lo que cambia entre ciudades (código, límites, comunas o localidades, textos y fuente). Sin DOM.
- `src/data.ts`: lógica pura, sin DOM (búsqueda, slugs, áreas, validación, URL). La usan el navegador, el build y los scripts.
- `src/main.ts`: estado e interfaz. Se ejecuta al importarse y busca por `id` los elementos de `index.html`.
- `src/map.ts`: único módulo que conoce Leaflet. Devuelve una API pequeña (`setCity`, `setCountry`, `setData`, `setVisible`, `fit`, …).
- `src/icons.ts`: iconos SVG y miniaturas de los contornos.
- `scripts/seo-pages.ts`: páginas estáticas por barrio, generadas en cada build. No se versionan.

El barrio seleccionado vive en la URL (`?barrio=<id>`) y la ciudad también (`?ciudad=bogota`; Neiva solo se omite junto a un `barrio`). Sin ninguno de los dos se ve el mapa de Colombia para elegir ciudad. El código DIVIPOLA con que empieza el `id` decide la ciudad aunque falte el parámetro. La última ciudad elegida en el selector se guarda en `localStorage` y solo se aplica al abrir la raíz sin parámetros en una visita nueva; sin ciudad guardada, la raíz muestra el mapa de Colombia. Un enlace a una ciudad concreta debe llevar `?ciudad=`, también el de Neiva. Cambiar de ciudad agrega una entrada al historial; la búsqueda y la comuna, en `history.state`. Elegir un barrio agrega una entrada al historial; escribir solo actualiza la actual, tras 400 ms. Atrás y Adelante dependen de esto: revisa `saveFilters`, `updateUrl` y `applyUrl` juntos.

## Reglas del proyecto

- **No inventar datos.** Ni límites, ni comunas, ni tildes. Un registro sin comuna conserva `commune: null` y la interfaz lo dice. Habla de «áreas», no de barrios oficiales certificados.
- **No editar a mano `public/data/`.** Se regenera con `npm run data:sync` (Neiva) y `npm run data:sync:<ciudad>` (las demás), que consultan la API real; el SHA-256 de los metadatos debe coincidir con el GeoJSON.
- **Direcciones estables.** Los `id` y los slugs forman enlaces ya compartidos e indexados.
- **Texto ajeno al DOM con `textContent`**, o con `escapeHtml`/`jsonLd` en las páginas estáticas.
- **Teselas de OpenStreetMap:** atribución siempre visible, sin precarga ni descarga masiva. Las pruebas nunca las piden.
- **Localidades de Bogotá:** la fuente no las trae; se calculan por superposición y quedan en `null` si ninguna contiene el 90 % del área. No bajes ese umbral para llenar vacíos.
- **Comunas de Bucaramanga e Ibagué:** también se calculan, con la misma función y el mismo umbral.
- **Nombres repetidos sin código** (Bucaramanga, Ibagué y Pereira): se numeran de occidente a oriente en el `id`. Si cambia un grupo al actualizar, revisa los enlaces.
- **Sin licencia declarada** (Neiva, Cartagena, Bucaramanga, Pereira, Ibagué y Manizales): `license` queda en `null` y la interfaz lo dice. No la supongas.
- **Barranquilla:** la fuente no trae códigos ni numera las localidades. No cambies el orden de `LOCALITIES`, y revisa los enlaces si cambia un nombre.
- **Licencias CC BY-SA** (Medellín y Barranquilla): conserva la atribución, los cambios declarados en `source.changes` y la misma licencia.
- Los importadores solo usan la biblioteca estándar de Python.
- Accesibilidad: teclado, foco visible, movimiento reducido y pantallas desde 320 px.

## Convenciones

- Interfaz, mensajes al usuario y documentación en español; código, comentarios y nombres de pruebas en inglés.
- Importaciones relativas con extensión `.ts`, y `import type` para los tipos.
- Evita sintaxis de TypeScript que genere código (`enum`, propiedades en el constructor): `og:image` corre con `--experimental-strip-types`.
- Commits con prefijo convencional en inglés (`feat:`, `fix:`, `docs:`).

## Pruebas

- `tests/unit/`: Vitest con `node:assert/strict`; `expect` solo para los simulacros. Un archivo que necesite DOM empieza con `// @vitest-environment happy-dom`.
- `tests/unit/fixtures.ts` crea barrios pequeños. Usa la copia real solo para comprobar la propia copia.
- `main.test.ts` simula `map.ts` y `fetch`, y vuelve a importar `main.ts` en cada prueba. `map.test.ts` usa Leaflet real.
- No compares nodos del DOM con `assert.equal`: si falla, Node intenta imprimir el árbol completo y la prueba parece colgada. Usa `assert.ok(a === b)`.
- Ejecuta Vitest con los scripts de npm, no con `npx vitest`: en Windows, desde una carpeta `c:\` en minúscula no encuentra las pruebas. `tests/vitest.mjs` lo corrige.
- happy-dom no calcula el diseño ni el historial real: eso se prueba en `tests/e2e/`.
- Si la cobertura baja del mínimo, agrega pruebas; no bajes el mínimo.

## Cambios que tocan varios sitios

- **Actualizar los datos:** revisa los conteos y fechas fijos en `tests/unit/`, `tests/e2e/` y `docs/data-sources.md`, y regenera la imagen social con `npm run og:image`.
- **Cambiar el dominio:** `SITE_URL` en `scripts/seo-pages.ts`, `public/robots.txt` y las etiquetas de `index.html`.
- **Agregar una ciudad:** una entrada en `src/cities.ts`, un importador propio en `scripts/` (como `sync_cali.py`, que usa `publish.py`) con sus pruebas y su comando en `package.json`, y los textos de `index.html`, `scripts/og-image.ts` y la documentación. La primera de `CITIES` es la que abren los enlaces a barrios sin ciudad: no la cambies. En `map.label` va el lado del nombre en el mapa de Colombia; revisa que no tape a las vecinas.
