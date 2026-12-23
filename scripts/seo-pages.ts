/**
 * Static pages for search engines, generated at build time from the versioned data copy:
 * one page per area, a page listing every area of Neiva, the sitemap and a 404 page.
 * The interactive map stays the single-page app at the site root; these pages link to it.
 */
import { areaHectares, communeLabel, geometryBounds, neighborhoodPath, neighborhoodSlugs } from '../src/data.ts';
import type { Neighborhood, NeighborhoodCollection } from '../src/data.ts';

export const SITE_URL = 'https://barrios-colombia.pages.dev/';
export const STYLESHEET = 'neiva/barrios.css';
/** Shared preview picture for links, rendered by scripts/og-image.ts. */
export const OG_IMAGE = 'og-image.png';
const OG_IMAGE_ALT = 'Mapa con los contornos de los barrios y el texto: Encuentra tu barrio en el mapa';

export interface SeoMetadata {
  publisher?: string;
  layerName?: string;
  layerUrl?: string;
  retrievedAt?: string;
}

export interface SeoFile {
  fileName: string;
  source: string;
}

const numberFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

/** JSON for a script element: "<" is escaped so no value can close the element. */
function jsonLd(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function absolute(path: string, siteUrl: string): string {
  return new URL(path, siteUrl).href;
}

/** The outline drawn to scale (longitude shrunk by the cosine of the latitude) in a 320 × 240 box. */
export function outlineSvg(feature: Neighborhood): string {
  const [[south, west], [north, east]] = geometryBounds(feature.geometry);
  const xScale = Math.cos(((south + north) / 2) * Math.PI / 180);
  const width = Math.max((east - west) * xScale, 1e-6);
  const height = Math.max(north - south, 1e-6);
  const scale = Math.min(280 / width, 200 / height);
  const left = (320 - width * scale) / 2;
  const top = (240 - height * scale) / 2;
  const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
  const d = polygons.flatMap((polygon) => polygon.map((ring) => ring.map(([lng, lat], i) =>
    `${i ? 'L' : 'M'}${((lng - west) * xScale * scale + left).toFixed(1)},${((north - lat) * scale + top).toFixed(1)}`,
  ).join(' ') + 'Z')).join(' ');
  return `<svg class="outline" viewBox="0 0 320 240" role="img" aria-label="Contorno de ${escapeHtml(feature.properties.name)}"><path d="${d}" fill-rule="evenodd"/></svg>`;
}

function center(feature: Neighborhood): [number, number] {
  const [[south, west], [north, east]] = geometryBounds(feature.geometry);
  return [Number(((south + north) / 2).toFixed(6)), Number(((west + east) / 2).toFixed(6))];
}

function sortByName(features: readonly Neighborhood[]): Neighborhood[] {
  return [...features].sort((a, b) => collator.compare(a.properties.name, b.properties.name)
    || collator.compare(a.properties.id, b.properties.id));
}

interface PageOptions {
  title: string;
  description: string;
  path: string;
  siteUrl: string;
  body: string;
  structuredData?: unknown[];
  noindex?: boolean;
}

function page({ title, description, path, siteUrl, body, structuredData = [], noindex }: PageOptions): string {
  const url = absolute(path, siteUrl);
  const image = absolute(OG_IMAGE, siteUrl);
  const meta = noindex
    ? '<meta name="robots" content="noindex" />'
    : `<link rel="canonical" href="${escapeHtml(url)}" />
    <meta property="og:type" content="website" />
    <meta property="og:locale" content="es_CO" />
    <meta property="og:site_name" content="barrios-colombia" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(url)}" />
    <meta property="og:image" content="${escapeHtml(image)}" />
    <meta property="og:image:type" content="image/png" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:alt" content="${OG_IMAGE_ALT}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:image" content="${escapeHtml(image)}" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />`;
  const scripts = structuredData.map((data) => `\n    <script type="application/ld+json">${jsonLd(data)}</script>`).join('');
  return `<!doctype html>
<html lang="es">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#15364a" />
    <meta name="description" content="${escapeHtml(description)}" />
    ${meta}
    <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
    <link rel="stylesheet" href="/${STYLESHEET}" />
    <title>${escapeHtml(title)}</title>${scripts}
  </head>
  <body>
    <header class="site-header">
      <a class="brand" href="/" aria-label="barrios-colombia, mapa de barrios">
        <svg viewBox="0 0 42 42" fill="none" aria-hidden="true"><path d="m3 10 15-6 5 13-9 9-11-4Z" fill="#245b9c"/><path d="m23 4 16 6v14l-12-6Z" fill="#167c68"/><path d="m16 29 9-8 14 7-15 10-14-5Z" fill="#82b8cb"/></svg>
        <span>barrios-colombia<span class="dot">.</span></span>
      </a>
    </header>
    <main>
${body}
    </main>
    <footer class="site-footer">
      <p>Contornos de la capa pública <strong>Barrios_Neiva</strong> de la Agencia Nacional de Seguridad Vial (ANSV); la mayoría identifica su origen como POT Neiva. Los límites son una referencia y pueden diferir de la delimitación vigente.</p>
      <p><a href="/">Mapa interactivo</a> · <a href="/neiva/">Barrios de Neiva</a></p>
    </footer>
  </body>
</html>
`;
}

function breadcrumbs(items: { name: string; path: string }[], siteUrl: string) {
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items.map((item, index) => ({
      '@type': 'ListItem', position: index + 1, name: item.name, item: absolute(item.path, siteUrl),
    })),
  };
}

function neighborhoodPage(feature: Neighborhood, slugs: Map<string, string>, neighbors: Neighborhood[], siteUrl: string): SeoFile {
  const { properties } = feature;
  const path = neighborhoodPath(slugs.get(properties.id)!);
  const commune = communeLabel(properties.commune);
  const area = `${numberFormat.format(areaHectares(feature.geometry))} ha`;
  const [latitude, longitude] = center(feature);
  const name = escapeHtml(properties.name);
  const title = `${properties.name}, barrio de Neiva (Huila) — ${commune} | barrios-colombia`;
  const description = properties.commune === null
    ? `${properties.name} es un área de Neiva, Huila, de unas ${area}, sin comuna asignada en la fuente. Consulta su contorno en el mapa.`
    : `${properties.name} es un área de la ${commune} de Neiva, Huila, de unas ${area}. Consulta su contorno en el mapa y los barrios vecinos de la comuna.`;
  const others = neighbors.filter((other) => other.properties.id !== properties.id);
  const list = others.map((other) =>
    `          <li><a href="/${neighborhoodPath(slugs.get(other.properties.id)!)}">${escapeHtml(other.properties.name)}</a></li>`).join('\n');
  const body = `      <nav class="breadcrumbs" aria-label="Ruta de navegación"><a href="/">Inicio</a> <span aria-hidden="true">›</span> <a href="/neiva/">Neiva</a> <span aria-hidden="true">›</span> <span aria-current="page">${name}</span></nav>
      <article class="card">
        <p class="eyebrow">Neiva, Huila · Colombia</p>
        <h1>${name}</h1>
        <p class="badge">${escapeHtml(commune)}</p>
        <div class="layout">
          ${outlineSvg(feature)}
          <dl class="facts">
            <div><dt>Ciudad</dt><dd>Neiva, Huila</dd></div>
            <div><dt>Comuna</dt><dd>${properties.commune === null ? 'Sin asignar en la fuente' : `Comuna ${properties.commune}`}</dd></div>
            <div><dt>Área aproximada</dt><dd>${area}</dd></div>
            <div><dt>Centro aproximado</dt><dd>${latitude}, ${longitude}</dd></div>
            <div><dt>Fuente del contorno</dt><dd>${escapeHtml(properties.source || 'Sin especificar')}</dd></div>
          </dl>
        </div>
        <a class="button" href="/?barrio=${encodeURIComponent(properties.id)}">Ver ${name} en el mapa interactivo</a>
      </article>
${others.length ? `      <section class="card">
        <h2>Otros barrios de la ${properties.commune === null ? 'lista sin comuna asignada' : escapeHtml(commune)}</h2>
        <ul class="links">
${list}
        </ul>
      </section>` : ''}`;
  const structuredData = [
    {
      '@context': 'https://schema.org',
      '@type': 'Place',
      name: properties.name,
      description,
      url: absolute(path, siteUrl),
      geo: { '@type': 'GeoCoordinates', latitude, longitude },
      containedInPlace: {
        '@type': 'City', name: 'Neiva',
        containedInPlace: { '@type': 'AdministrativeArea', name: 'Huila', containedInPlace: { '@type': 'Country', name: 'Colombia' } },
      },
    },
    breadcrumbs([{ name: 'Inicio', path: '' }, { name: 'Neiva', path: 'neiva/' }, { name: properties.name, path }], siteUrl),
  ];
  return { fileName: `${path}index.html`, source: page({ title, description, path, siteUrl, body, structuredData }) };
}

function cityPage(groups: [number | null, Neighborhood[]][], slugs: Map<string, string>, total: number, siteUrl: string): SeoFile {
  const sections = groups.map(([commune, features]) => `      <section class="card" id="${commune === null ? 'sin-comuna' : `comuna-${commune}`}">
        <h2>${escapeHtml(communeLabel(commune))} <span class="count">${features.length} ${features.length === 1 ? 'área' : 'áreas'}</span></h2>
        <ul class="links">
${features.map((feature) => `          <li><a href="/${neighborhoodPath(slugs.get(feature.properties.id)!)}">${escapeHtml(feature.properties.name)}</a></li>`).join('\n')}
        </ul>
      </section>`).join('\n');
  const body = `      <nav class="breadcrumbs" aria-label="Ruta de navegación"><a href="/">Inicio</a> <span aria-hidden="true">›</span> <span aria-current="page">Neiva</span></nav>
      <div class="intro">
        <p class="eyebrow">Huila · Colombia</p>
        <h1>Barrios de Neiva por comuna</h1>
        <p>${total} áreas con su contorno de referencia. Algunas corresponden a etapas o urbanizaciones de un mismo barrio.</p>
        <a class="button" href="/">Buscar en el mapa interactivo</a>
      </div>
${sections}`;
  const title = 'Barrios de Neiva, Huila, por comuna | barrios-colombia';
  const description = `Lista de los ${total} barrios y sectores de Neiva, Huila, organizados por comuna, con el contorno de cada uno en el mapa.`;
  const structuredData = [breadcrumbs([{ name: 'Inicio', path: '' }, { name: 'Neiva', path: 'neiva/' }], siteUrl)];
  return { fileName: 'neiva/index.html', source: page({ title, description, path: 'neiva/', siteUrl, body, structuredData }) };
}

function notFoundPage(siteUrl: string): SeoFile {
  const body = `      <div class="intro">
        <h1>No encontramos esta página</h1>
        <p>Puede que la dirección esté mal escrita o que ese barrio no esté en esta versión.</p>
        <a class="button" href="/">Buscar en el mapa</a> <a class="button secondary" href="/neiva/">Ver todos los barrios</a>
      </div>`;
  return { fileName: '404.html', source: page({ title: 'Página no encontrada | barrios-colombia', description: 'Esta página no existe.', path: '404', siteUrl, body, noindex: true }) };
}

function sitemap(paths: string[], lastmod: string | null, siteUrl: string): SeoFile {
  const entries = paths.map((path) => `  <url><loc>${escapeHtml(absolute(path, siteUrl))}</loc>${lastmod ? `<lastmod>${lastmod}</lastmod>` : ''}</url>`);
  return {
    fileName: 'sitemap.xml',
    source: `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`,
  };
}

/** Every generated file, keyed by its path in the build output. */
export function buildSeoFiles(collection: NeighborhoodCollection, metadata: SeoMetadata | null, siteUrl = SITE_URL): SeoFile[] {
  const features = collection.features;
  const slugs = neighborhoodSlugs(features);
  const byCommune = new Map<number | null, Neighborhood[]>();
  for (const feature of sortByName(features)) {
    const key = feature.properties.commune;
    byCommune.set(key, [...(byCommune.get(key) ?? []), feature]);
  }
  const groups = [...byCommune].sort(([a], [b]) => (a ?? 99) - (b ?? 99));
  const pages = features.map((feature) => neighborhoodPage(feature, slugs, byCommune.get(feature.properties.commune)!, siteUrl));
  const date = metadata?.retrievedAt && !Number.isNaN(new Date(metadata.retrievedAt).getTime())
    ? new Date(metadata.retrievedAt).toISOString().slice(0, 10) : null;
  const paths = ['', 'neiva/', ...sortByName(features).map((feature) => neighborhoodPath(slugs.get(feature.properties.id)!))];
  return [cityPage(groups, slugs, features.length, siteUrl), ...pages, notFoundPage(siteUrl), sitemap(paths, date, siteUrl)];
}
