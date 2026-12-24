import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { BOGOTA, MEDELLIN, NEIVA } from '../../src/cities.ts';
import { neighborhoodSlugs, slugify } from '../../src/data.ts';
import type { NeighborhoodCollection } from '../../src/data.ts';
import { buildSeoFiles } from '../../scripts/seo-pages.ts';
import { makeCollection, makeNeighborhood } from './fixtures.ts';

const collection = JSON.parse(readFileSync(new URL('../../public/data/neiva.geojson', import.meta.url), 'utf8')) as NeighborhoodCollection;
const metadata = JSON.parse(readFileSync(new URL('../../public/data/neiva.meta.json', import.meta.url), 'utf8'));
const files = buildSeoFiles([{ city: NEIVA, collection, metadata }], 'https://example.test/');
const byName = new Map(files.map((file) => [file.fileName, file.source]));

test('slugs drop accents and punctuation and stay unique', () => {
  assert.equal(slugify('  Peñón Redondo (II) '), 'penon-redondo-ii');
  const slugs = neighborhoodSlugs(collection.features);
  assert.equal(new Set(slugs.values()).size, collection.features.length);
  assert.equal(slugs.get('41001-174-el-penon'), 'el-penon');
  // Two areas named La Gaitana keep distinct addresses tied to their source ids.
  assert.equal(slugs.get('41001-157-la-gaitana'), 'la-gaitana-157');
  assert.equal(slugs.get('41001-212-la-gaitana'), 'la-gaitana-212');
});

test('every area gets a static page, plus the city list, the 404 page and the sitemap', () => {
  assert.equal(files.length, collection.features.length + 3);
  assert.ok(byName.has('neiva/index.html'));
  assert.ok(byName.has('404.html'));
  const sitemap = byName.get('sitemap.xml')!;
  assert.equal(sitemap.match(/<url>/g)?.length, collection.features.length + 2);
  assert.match(sitemap, /<loc>https:\/\/example\.test\/neiva\/el-penon\/<\/loc><lastmod>2026-12-16<\/lastmod>/);
});

test('an area page carries its own title, canonical address, facts and link to the map', () => {
  const html = byName.get('neiva/el-penon/index.html')!;
  assert.match(html, /<title>El Peñon, barrio de Neiva \(Huila\) — Comuna 8 \| barrios-colombia<\/title>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/example\.test\/neiva\/el-penon\/" \/>/);
  assert.match(html, /<h1>El Peñon<\/h1>/);
  assert.match(html, /href="\/\?barrio=41001-174-el-penon"/);
  assert.match(html, /<path d="M[\d.]+,[\d.]+ /);
  assert.match(html, /href="\/neiva\/penon-redondo\/"/);
  const structured = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map((match) => JSON.parse(match[1]));
  assert.equal(structured[0]['@type'], 'Place');
  assert.equal(structured[1]['@type'], 'BreadcrumbList');
});

test('names are escaped in markup and the 404 page is not indexed', () => {
  const html = byName.get('neiva/la-gaitana-212/index.html')!;
  assert.match(html, /<h1>La Gaitana \(&#39;&#39;&#39;\)<\/h1>/);
  assert.match(byName.get('404.html')!, /<meta name="robots" content="noindex" \/>/);
  assert.doesNotMatch(byName.get('404.html')!, /rel="canonical"/);
});

test('the sitemap leaves out the date when the metadata has no valid one', () => {
  for (const meta of [null, {}, { retrievedAt: 'no es fecha' }]) {
    const sitemap = buildSeoFiles([{ city: NEIVA, collection, metadata: meta }]).find(({ fileName }) => fileName === 'sitemap.xml')!.source;
    assert.match(sitemap, /<loc>https:\/\/barrios-colombia\.pages\.dev\/neiva\/el-penon\/<\/loc><\/url>/);
    assert.doesNotMatch(sitemap, /lastmod/);
  }
});

test('an area alone, without commune or source, states it and lists no neighbors', () => {
  const lone = makeNeighborhood({ id: 'x', name: 'A </script><b>', commune: null, source: null });
  const pages = new Map(buildSeoFiles([{ city: NEIVA, collection: makeCollection(lone), metadata: null }]).map((file) => [file.fileName, file.source]));
  const html = pages.get('neiva/a-script-b/index.html')!;
  assert.match(html, /Sin asignar\. La fuente no asigna una comuna/);
  assert.match(html, /<dd>Sin especificar<\/dd>/);
  assert.doesNotMatch(html, /Otros barrios/);
  // Neither the markup nor the structured data can be broken by a name.
  assert.doesNotMatch(html, /<b>/);
  assert.match(pages.get('neiva/index.html')!, /id="sin-comuna"[\s\S]*1 área</);
});

test('each city has its own pages, source and words, and the home page takes the latest date', () => {
  const area = (id: string, name: string, commune: number | null) => makeNeighborhood({
    id, name, commune, communeName: commune === null ? null : 'Suba', municipalityCode: '11001', sourceId: id,
  });
  const pages = new Map(buildSeoFiles([
    { city: NEIVA, collection: makeCollection(makeNeighborhood()), metadata: { retrievedAt: '2026-01-02T00:00:00Z' } },
    { city: BOGOTA, collection: makeCollection(area('1', 'Altico', 11), area('2', 'Rincon', 11), area('3', 'Sena', null)), metadata: { retrievedAt: '2026-03-04T00:00:00Z' } },
  ], 'https://example.test/').map((file) => [file.fileName, file.source]));
  const html = pages.get('bogota/altico/index.html')!;
  assert.match(html, /<title>Altico, barrio de Bogotá — Localidad de Suba \|/);
  assert.match(html, /área de la localidad de Suba de Bogotá, D\. C\./);
  assert.match(html, /<dt>Localidad<\/dt><dd>Suba<\/dd>/);
  assert.match(html, /Otros barrios de la localidad de Suba[\s\S]*href="\/bogota\/rincon\/"/);
  assert.match(html, /creativecommons\.org\/licenses\/by\/4\.0/);
  assert.doesNotMatch(html, /Huila|ANSV|[Cc]omuna/);
  const place = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)![1]);
  assert.equal(place.containedInPlace.containedInPlace.name, 'Colombia');
  assert.match(pages.get('bogota/index.html')!, /href="\/\?ciudad=bogota"[\s\S]*id="localidad-11"[\s\S]*id="sin-localidad"/);
  assert.ok(pages.has('neiva/altico/index.html'));
  const sitemap = pages.get('sitemap.xml')!;
  assert.match(sitemap, /<loc>https:\/\/example\.test\/<\/loc><lastmod>2026-03-04</);
  assert.match(sitemap, /\/neiva\/altico\/<\/loc><lastmod>2026-01-02</);
});

test('a mixed sector is not presented as a neighborhood', () => {
  const mixed = makeNeighborhood({ name: 'Nazareth Urbano', municipalityCode: '11001', sectorType: 'mixto' });
  const html = buildSeoFiles([{ city: BOGOTA, collection: makeCollection(mixed), metadata: null }])
    .find(({ fileName }) => fileName === 'bogota/nazareth-urbano/index.html')!.source;
  assert.match(html, /<title>Nazareth Urbano, sector mixto de Bogotá/);
  assert.match(html, /<dt>Tipo de sector<\/dt><dd>Mixto/);
});

test('Medellín shows number and name of the commune, its changes and its institutional areas', () => {
  const base = { municipalityCode: '05001', commune: 7, communeName: 'Robledo' };
  const pages = new Map(buildSeoFiles([{ city: MEDELLIN, collection: makeCollection(
    makeNeighborhood({ ...base, id: 'a', name: 'Altamira' }),
    makeNeighborhood({ ...base, id: 'b', name: 'Universidad Nacional', sectorType: 'institucional' }),
  ), metadata: null }]).map((file) => [file.fileName, file.source]));
  const html = pages.get('medellin/altamira/index.html')!;
  assert.match(html, /<title>Altamira, barrio de Medellín \(Antioquia\) — Comuna 7 – Robledo \|/);
  assert.match(html, /<dt>Comuna<\/dt><dd>Comuna 7 – Robledo<\/dd>/);
  assert.match(html, /se simplificaron los contornos\. Esta adaptación se distribuye con la misma licencia\./);
  const institution = pages.get('medellin/universidad-nacional/index.html')!;
  assert.match(institution, /<title>Universidad Nacional, área institucional de Medellín/);
  assert.match(institution, /<dt>Tipo de sector<\/dt><dd>Área institucional/);
});
