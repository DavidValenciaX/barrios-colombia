import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import { neighborhoodSlugs, slugify } from '../../src/data.ts';
import type { NeighborhoodCollection } from '../../src/data.ts';
import { buildSeoFiles } from '../../scripts/seo-pages.ts';
import { makeCollection, makeNeighborhood } from './fixtures.ts';

const collection = JSON.parse(readFileSync(new URL('../../public/data/neiva.geojson', import.meta.url), 'utf8')) as NeighborhoodCollection;
const metadata = JSON.parse(readFileSync(new URL('../../public/data/neiva.meta.json', import.meta.url), 'utf8'));
const files = buildSeoFiles(collection, metadata, 'https://example.test/');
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
    const sitemap = buildSeoFiles(collection, meta).find(({ fileName }) => fileName === 'sitemap.xml')!.source;
    assert.match(sitemap, /<loc>https:\/\/barrios-colombia\.pages\.dev\/neiva\/el-penon\/<\/loc><\/url>/);
    assert.doesNotMatch(sitemap, /lastmod/);
  }
});

test('an area alone, without commune or source, states it and lists no neighbors', () => {
  const lone = makeNeighborhood({ id: 'x', name: 'A </script><b>', commune: null, source: null });
  const pages = new Map(buildSeoFiles(makeCollection(lone), null).map((file) => [file.fileName, file.source]));
  const html = pages.get('neiva/a-script-b/index.html')!;
  assert.match(html, /Sin asignar en la fuente/);
  assert.match(html, /<dd>Sin especificar<\/dd>/);
  assert.doesNotMatch(html, /Otros barrios/);
  // Neither the markup nor the structured data can be broken by a name.
  assert.doesNotMatch(html, /<b>/);
  assert.match(pages.get('neiva/index.html')!, /id="sin-comuna"[\s\S]*1 área</);
});
