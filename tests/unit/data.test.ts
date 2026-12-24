import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'vitest';
import type { Polygon } from 'geojson';
import {
  BARRANQUILLA, BOGOTA, BUCARAMANGA, CALI, CARTAGENA, CITIES, cityByCode, cityFromUrl, IBAGUE, MANIZALES, MEDELLIN, NEIVA, PEREIRA,
} from '../../src/cities.ts';
import { areaHectares, communeLabel, communeShortLabel, formatRetrievedAt, geometryBounds, neighborhoodSlugs, readFilterState, normalize, searchNeighborhoods, selectedUrl, validateCollection } from '../../src/data.ts';
import type { Neighborhood, NeighborhoodCollection } from '../../src/data.ts';

const text = readFileSync(new URL('../../public/data/neiva.geojson', import.meta.url), 'utf8');
const collection = JSON.parse(text) as NeighborhoodCollection;
const metadata = JSON.parse(readFileSync(new URL('../../public/data/neiva.meta.json', import.meta.url), 'utf8'));

test('the versioned snapshot is complete, unchanged and contains usable Neiva polygons', () => {
  validateCollection(collection);
  assert.equal(collection.features.length, metadata.featureCount);
  assert.equal(collection.features.length, 266);
  assert.equal(createHash('sha256').update(text).digest('hex'), metadata.sha256);
  assert.equal(collection.features.filter((f) => f.properties.commune === null).length, metadata.unassignedCommuneCount);
  for (const feature of collection.features) {
    assert.ok(areaHectares(feature.geometry) > 0, feature.properties.name);
    const [[south, west], [north, east]] = geometryBounds(feature.geometry);
    assert.ok(south > 2.6 && north < 3.4 && west > -75.7 && east < -74.9);
  }
});

test('search ignores accents, case, punctuation and repeated spaces', () => {
  assert.equal(normalize('  CÁNDIDO   Leguízamo! '), 'candido leguizamo');
  const found = searchNeighborhoods(collection.features, 'cándido leguízamo');
  assert.equal(found.length, 1);
  assert.equal(found[0].properties.originalName, 'CANDIDO LEGUIZAMO');
});

test('search can find words in a different order and preserves distinct Timanco stages', () => {
  const timanco = searchNeighborhoods(collection.features, 'timanco');
  assert.ok(timanco.length > 1);
  const thirdStage = searchNeighborhoods(collection.features, 'iii timanco');
  assert.equal(thirdStage.length, 1);
  assert.equal(thirdStage[0].properties.name, 'Timanco III Etapa');
});

test('a commune filter intersects with the query and identifies unassigned records', () => {
  assert.equal(searchNeighborhoods(collection.features, 'timanco', 9).length, 0);
  const matches = searchNeighborhoods(collection.features, 'timanco', 6);
  assert.ok(matches.length > 0);
  assert.ok(matches.every((f) => f.properties.commune === 6));
  assert.equal(searchNeighborhoods(collection.features, '', 'unassigned').length, 3);
  assert.equal(communeLabel({ commune: null, municipalityCode: '41001' }), 'Comuna sin asignar');
  assert.equal(communeLabel({ commune: 6, municipalityCode: '41001' }), 'Comuna 6');
});

test('exact names precede prefix and substring matches', () => {
  const make = (name: string, id: string) => ({ ...collection.features[0], properties: { ...collection.features[0].properties, id, name } }) as Neighborhood;
  const items = [make('Nuevo San Jose', '1'), make('San Jose II', '2'), make('San Jose', '3')];
  assert.deepEqual(searchNeighborhoods(items, 'san josé').map((f) => f.properties.id), ['3', '2', '1']);
});

test('shared links preserve the deployment path and unrelated URL parameters', () => {
  const url = selectedUrl('https://example.org/barrios/?utm_source=test#mapa', NEIVA, '41001-25-barrio');
  assert.equal(url.pathname, '/barrios/');
  assert.equal(url.searchParams.get('utm_source'), 'test');
  assert.equal(url.searchParams.get('barrio'), '41001-25-barrio');
  assert.equal(url.hash, '#mapa');
  assert.equal(selectedUrl(url.href, NEIVA, null).searchParams.has('barrio'), false);
});

const square: Polygon = { type: 'Polygon', coordinates: [[[0, 0], [0.01, 0], [0.01, 0.01], [0, 0.01], [0, 0]]] };

test('area subtracts holes and adds multipolygon components', () => {
  const fullArea = areaHectares(square);
  assert.ok(fullArea > 123 && fullArea < 124);
  const hole = [[0.0025, 0.0025], [0.0075, 0.0025], [0.0075, 0.0075], [0.0025, 0.0075], [0.0025, 0.0025]];
  const withHole = areaHectares({ type: 'Polygon', coordinates: [...square.coordinates, hole] });
  assert.ok(Math.abs(withHole / fullArea - 0.75) < 0.001);
  assert.equal(areaHectares({ type: 'MultiPolygon', coordinates: [square.coordinates, square.coordinates] }), fullArea * 2);
});

test('bounds convert GeoJSON longitude/latitude to map latitude/longitude', () => {
  const shape: Polygon = { type: 'Polygon', coordinates: [[[-75.3, 2.9], [-75.2, 2.9], [-75.2, 3], [-75.3, 2.9]]] };
  assert.deepEqual(geometryBounds(shape), [[2.9, -75.3], [3, -75.2]]);
});

test('corrupt data never becomes an invented boundary', () => {
  assert.throws(() => validateCollection({ type: 'FeatureCollection', features: [] }));
  const duplicate = { ...collection, features: [collection.features[0], collection.features[0]] };
  assert.throws(() => validateCollection(duplicate), /repetido/);
  const invalid = structuredClone(collection.features[0]);
  invalid.geometry = { type: 'Polygon', coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] };
  assert.throws(() => validateCollection({ type: 'FeatureCollection', features: [invalid] }), /coordenadas/);
  invalid.geometry = { type: 'Polygon', coordinates: [[[-75.3, 2.9], [-75.2, 2.9], [-75.2, 3], [-75.29, 2.9]]] };
  assert.throws(() => validateCollection({ type: 'FeatureCollection', features: [invalid] }), /abierto/);
});

const feature = (properties: Partial<Neighborhood['properties']>, geometry: unknown = square) => ({
  type: 'Feature',
  properties: { ...collection.features[0].properties, ...properties },
  geometry,
});
const neivaSquare: Polygon = { type: 'Polygon', coordinates: [[[-75.3, 2.9], [-75.29, 2.9], [-75.29, 2.91], [-75.3, 2.91], [-75.3, 2.9]]] };
const validate = (...features: unknown[]) => () => validateCollection({ type: 'FeatureCollection', features });

test('validation rejects names and identifiers that would break search at runtime', () => {
  assert.doesNotThrow(validate(feature({ id: 'a', name: 'Altico' }, neivaSquare)));
  assert.throws(validate(feature({ id: 'a', name: 42 as unknown as string }, neivaSquare)), /sin nombre/);
  assert.throws(validate(feature({ id: 7 as unknown as string, name: 'Altico' }, neivaSquare)), /sin nombre/);
  assert.throws(validate(feature({ id: 'a', name: '   ' }, neivaSquare)), /sin nombre/);
  assert.throws(validate({ type: 'Feature', properties: null, geometry: neivaSquare }), /sin nombre/);
  assert.throws(validate(feature({ id: 'a', name: 'Altico' }, null)), /sin contorno/);
  assert.throws(validate(feature({ id: 'a', name: 'Altico' }, { type: 'Point', coordinates: [-75.3, 2.9] })), /sin contorno/);
  assert.throws(() => validateCollection(null), /formato/);
  assert.throws(() => validateCollection({ type: 'Feature' }), /formato/);
});

test('validation accepts communes 1–10 or null and nothing else', () => {
  for (const commune of [1, 10, null]) assert.doesNotThrow(validate(feature({ id: 'a', commune }, neivaSquare)));
  for (const commune of [0, 11, 2.5, '3', undefined]) {
    assert.throws(validate(feature({ id: 'a', commune: commune as number }, neivaSquare)), /comuna/, String(commune));
  }
});

test('validation reports malformed rings and positions with a descriptive error', () => {
  const ring = neivaSquare.coordinates[0];
  const withRing = (r: unknown) => feature({ id: 'a' }, { type: 'Polygon', coordinates: [r] });
  assert.throws(validate(withRing([null, ...ring.slice(1)])), /coordenadas/);
  assert.throws(validate(withRing([...ring.slice(0, -1), [-75.3, Number.NaN]])), /coordenadas/);
  assert.throws(validate(withRing([...ring.slice(0, -1), [-75.3]])), /coordenadas/);
  assert.throws(validate(withRing(ring.slice(0, 3))), /abierto/);
  assert.throws(validate(feature({ id: 'a' }, { type: 'Polygon', coordinates: [] })), /vacío/);
  assert.throws(validate(feature({ id: 'a' }, { type: 'MultiPolygon', coordinates: [] })), /vacío/);
  assert.throws(validate(feature({ id: 'a' }, { type: 'MultiPolygon', coordinates: [[]] })), /vacío/);
  assert.doesNotThrow(validate(feature({ id: 'a' }, { type: 'MultiPolygon', coordinates: [neivaSquare.coordinates] })));
});

test('the snapshot date is shown in Colombian time and an invalid one is ignored', () => {
  // 02:00 UTC is still the previous evening in Bogotá (UTC−5).
  assert.equal(formatRetrievedAt('2026-12-15T02:00:00Z'), '14 de diciembre de 2026');
  assert.equal(formatRetrievedAt(metadata.retrievedAt), '15 de diciembre de 2026');
  for (const value of ['no es fecha', '', null, undefined, 1765000000000]) assert.equal(formatRetrievedAt(value), null);
});

test('an empty or punctuation-only query lists every area alphabetically without mutating the input', () => {
  const copy = [...collection.features];
  const all = searchNeighborhoods(copy, '');
  assert.equal(all.length, collection.features.length);
  assert.deepEqual(copy, collection.features);
  const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
  for (let i = 1; i < all.length; i++) assert.ok(collator.compare(all[i - 1].properties.name, all[i].properties.name) <= 0);
  assert.equal(searchNeighborhoods(copy, ' ¡¿?! ').length, collection.features.length);
  assert.equal(searchNeighborhoods(copy, 'zzzz no existe').length, 0);
});

test('numeric commune filters partition the snapshot exactly', () => {
  let total = searchNeighborhoods(collection.features, '', 'unassigned').length;
  for (let commune = 1; commune <= 10; commune++) {
    const matches = searchNeighborhoods(collection.features, '', commune);
    assert.ok(matches.every((f) => f.properties.commune === commune));
    total += matches.length;
  }
  assert.equal(total, collection.features.length);
});

test('identical names are ordered by identifier so the first result is stable', () => {
  const make = (name: string, id: string) => ({ ...collection.features[0], properties: { ...collection.features[0].properties, id, name } }) as Neighborhood;
  assert.deepEqual(searchNeighborhoods([make('Centro', 'b'), make('Centro', 'a')], 'centro').map((f) => f.properties.id), ['a', 'b']);
});

test('area does not depend on ring orientation and bounds cover every multipolygon part', () => {
  const reversed: Polygon = { type: 'Polygon', coordinates: [[...square.coordinates[0]].reverse()] };
  assert.ok(Math.abs(areaHectares(reversed) - areaHectares(square)) < 1e-9);
  const far: Polygon = { type: 'Polygon', coordinates: [[[-75.1, 3.1], [-75.0, 3.1], [-75.0, 3.2], [-75.1, 3.1]]] };
  assert.deepEqual(geometryBounds({ type: 'MultiPolygon', coordinates: [neivaSquare.coordinates, far.coordinates] }), [[2.9, -75.3], [3.2, -75.0]]);
});

test('filters saved in browser history are restored only when they are still valid', () => {
  const communes = ['all', '1', '6', 'unassigned'];
  assert.deepEqual(readFilterState({ query: 'timanco', commune: '6' }, communes), { query: 'timanco', commune: '6' });
  assert.deepEqual(readFilterState({ query: '', commune: 'unassigned' }, communes), { query: '', commune: 'unassigned' });
  // A commune removed in a newer dataset, wrong types, or entries without state fall back to no filter.
  assert.deepEqual(readFilterState({ query: 7, commune: '9' }, communes), { query: '', commune: 'all' });
  for (const state of [null, undefined, {}, 'timanco', []]) {
    assert.deepEqual(readFilterState(state, communes), { query: '', commune: 'all' });
  }
});

const bogota = JSON.parse(readFileSync(new URL('../../public/data/bogota.geojson', import.meta.url), 'utf8')) as NeighborhoodCollection;
const bogotaMetadata = JSON.parse(readFileSync(new URL('../../public/data/bogota.meta.json', import.meta.url), 'utf8'));

test('the Bogotá snapshot is complete, unchanged and only takes ids of its own city', () => {
  validateCollection(bogota, BOGOTA);
  assert.equal(bogota.features.length, 1091);
  assert.equal(bogotaMetadata.featureCount, 1091);
  const bytes = readFileSync(new URL('../../public/data/bogota.geojson', import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'), bogotaMetadata.sha256);
  assert.equal(searchNeighborhoods(bogota.features, '', 'unassigned').length, bogotaMetadata.unassignedCommuneCount);
  const names = new Map<number, string>();
  for (const { properties, geometry } of bogota.features) {
    assert.ok(properties.id.startsWith('11001-'));
    assert.ok(areaHectares(geometry) > 0, properties.name);
    // A division has one name, and an area without division has none.
    assert.equal(properties.commune === null, properties.communeName === null);
    if (properties.commune !== null) {
      assert.equal(names.get(properties.commune) ?? properties.communeName, properties.communeName);
      names.set(properties.commune, properties.communeName!);
    }
  }
  assert.equal(names.size, BOGOTA.division.count);
});

test.each([
  { city: CALI, areas: 342, unassigned: 0 },
  { city: MEDELLIN, areas: 269, unassigned: 0 },
  { city: BARRANQUILLA, areas: 181, unassigned: 8 },
  { city: CARTAGENA, areas: 181, unassigned: 0 },
  { city: BUCARAMANGA, areas: 218, unassigned: 3 },
  { city: PEREIRA, areas: 472, unassigned: 13 },
  { city: IBAGUE, areas: 468, unassigned: 18 },
  { city: MANIZALES, areas: 114, unassigned: 0 },
])('the $city.name snapshot is complete, unchanged and only takes ids of its own city', ({ city, areas, unassigned }) => {
  const bytes = readFileSync(new URL(`../../public/data/${city.slug}.geojson`, import.meta.url));
  const metadata = JSON.parse(readFileSync(new URL(`../../public/data/${city.slug}.meta.json`, import.meta.url), 'utf8'));
  const snapshot = JSON.parse(bytes.toString('utf8')) as NeighborhoodCollection;
  validateCollection(snapshot, city);
  assert.equal(snapshot.features.length, areas);
  assert.equal(metadata.featureCount, areas);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), metadata.sha256);
  assert.equal(searchNeighborhoods(snapshot.features, '', 'unassigned').length, unassigned);
  assert.equal(metadata.unassignedCommuneCount, unassigned);
  const names = new Map<number, string | null | undefined>();
  for (const { properties, geometry } of snapshot.features) {
    assert.ok(properties.id.startsWith(`${city.code}-`));
    assert.ok(areaHectares(geometry) > 0, properties.name);
    if (properties.commune === null) continue;
    if (names.has(properties.commune)) assert.equal(names.get(properties.commune), properties.communeName);
    names.set(properties.commune, properties.communeName);
  }
  assert.equal(names.size, city.division.count);
  assert.equal(new Set(neighborhoodSlugs(snapshot.features).values()).size, areas);
});

test('mixed sectors never change the address of a neighborhood already published', () => {
  const urban = bogota.features.filter(({ properties }) => properties.sectorType === 'urbano');
  assert.equal(urban.length, 1000);
  const [before, after] = [neighborhoodSlugs(urban), neighborhoodSlugs(bogota.features)];
  for (const [id, slug] of before) assert.equal(after.get(id), slug);
  assert.equal(new Set(after.values()).size, bogota.features.length);
  const slugOf = (type: string, name: string) => bogota.features
    .filter(({ properties }) => properties.sectorType === type && properties.name === name).map(({ properties }) => after.get(properties.id)!);
  assert.deepEqual(slugOf('urbano', 'San Isidro'), ['san-isidro']);
  assert.match(slugOf('mixto', 'San Isidro')[0], /^san-isidro-\d{6}$/);
  // Two mixed sectors that share a name are told apart too.
  assert.ok(slugOf('mixto', 'Centro Usme').every((slug) => /^centro-usme-\d{6}$/.test(slug)));
});

test('each city validates its own coordinates and divisions', () => {
  assert.throws(() => validateCollection(bogota), /fuera del área de Neiva|comuna/);
  assert.throws(() => validateCollection(collection, BOGOTA), /fuera del área de Bogotá/);
  const item = structuredClone(bogota.features[0]);
  item.properties.commune = 21;
  assert.throws(() => validateCollection({ type: 'FeatureCollection', features: [item] }, BOGOTA), /localidad/);
});

test('divisions are named in the terms of each city', () => {
  assert.equal(communeLabel({ commune: 11, communeName: 'Suba', municipalityCode: '11001' }), 'Localidad de Suba');
  assert.equal(communeLabel({ commune: null, communeName: null, municipalityCode: '11001' }), 'Localidad sin asignar');
  const aranjuez = { commune: 4, communeName: 'Aranjuez', municipalityCode: '05001' };
  assert.equal(communeLabel(aranjuez), 'Comuna 4 – Aranjuez');
  assert.equal(communeShortLabel(aranjuez), 'Comuna 4 – Aranjuez');
  const riomar = { commune: 3, communeName: 'Riomar', municipalityCode: '08001' };
  assert.equal(communeLabel(riomar), 'Localidad Riomar');
  assert.equal(communeShortLabel(riomar), 'Riomar');
  assert.equal(communeShortLabel({ commune: 2, municipalityCode: '76001' }), 'Comuna 2');
  const cuba = { commune: 9, communeName: 'Cuba', municipalityCode: '66001' };
  assert.equal(communeLabel(cuba), 'Comuna Cuba');
  assert.equal(communeShortLabel(cuba), 'Cuba');
  assert.throws(() => cityByCode('99999'), /Unknown/);
});

test('a link opens the city of its area, then the one it names, then the country', () => {
  const cityOf = (query: string) => cityFromUrl(`https://example.org/${query}`)?.slug;
  assert.equal(cityOf(''), undefined);
  assert.equal(cityOf('?ciudad=bogota'), 'bogota');
  assert.equal(cityOf('?ciudad=atlantida'), undefined);
  assert.equal(cityOf('?barrio=no-existe'), 'neiva');
  assert.equal(cityOf('?barrio=08001-el-prado'), 'barranquilla');
  assert.equal(cityOf('?barrio=11001-001101-x'), 'bogota');
  assert.equal(cityOf('?barrio=73001-1-la-gaitana'), 'ibague');
  assert.equal(cityOf('?ciudad=bogota&barrio=41001-25-x'), 'neiva');
  assert.equal(selectedUrl('https://example.org/', BOGOTA, null).search, '?ciudad=bogota');
  assert.equal(selectedUrl('https://example.org/?ciudad=bogota', NEIVA, null).search, '?ciudad=neiva');
  assert.equal(new Set(CITIES.map(({ slug }) => slug)).size, CITIES.length);
});
