import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import type { Polygon } from 'geojson';
import { areaHectares, communeLabel, geometryBounds, normalize, searchNeighborhoods, selectedUrl, validateCollection } from '../../src/data.ts';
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
  assert.equal(communeLabel(null), 'Comuna sin asignar');
});

test('exact names precede prefix and substring matches', () => {
  const make = (name: string, id: string) => ({ ...collection.features[0], properties: { ...collection.features[0].properties, id, name } }) as Neighborhood;
  const items = [make('Nuevo San Jose', '1'), make('San Jose II', '2'), make('San Jose', '3')];
  assert.deepEqual(searchNeighborhoods(items, 'san josé').map((f) => f.properties.id), ['3', '2', '1']);
});

test('shared links preserve the deployment path and unrelated URL parameters', () => {
  const url = selectedUrl('https://example.org/barrios/?utm_source=test#mapa', '41001-25-barrio');
  assert.equal(url.pathname, '/barrios/');
  assert.equal(url.searchParams.get('utm_source'), 'test');
  assert.equal(url.searchParams.get('barrio'), '41001-25-barrio');
  assert.equal(url.hash, '#mapa');
  assert.equal(selectedUrl(url.href, null).searchParams.has('barrio'), false);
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
