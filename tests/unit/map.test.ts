// @vitest-environment happy-dom
import assert from 'node:assert/strict';
import L from 'leaflet';
import { beforeEach, expect, test, vi } from 'vitest';
import { BOGOTA, CITIES, NEIVA } from '../../src/cities.ts';
import type { City } from '../../src/cities.ts';
import { createNeighborhoodMap } from '../../src/map.ts';
import { makeCollection, makeNeighborhood, square } from './fixtures.ts';

const west = makeNeighborhood({ id: 'oeste', name: 'Oeste <b>' }, square(-75.3, 2.9));
const east = makeNeighborhood({ id: 'este', name: 'Este' }, square(-75.2, 3.0));

/** Builds the module on real Leaflet and keeps hold of the objects it creates. */
function setup({ reducedMotion = true, city = NEIVA as City | null } = {}) {
  vi.stubGlobal('matchMedia', () => ({ matches: reducedMotion }));
  const createMap = vi.spyOn(L, 'map');
  const createTiles = vi.spyOn(L, 'tileLayer');
  const createOutlines = vi.spyOn(L, 'geoJSON');
  const onSelect = vi.fn();
  const onTileError = vi.fn();
  const onCity = vi.fn();
  const api = createNeighborhoodMap(city, onSelect, onTileError, onCity);
  const map = createMap.mock.results[0].value as L.Map;
  const tiles = createTiles.mock.results[0].value as L.TileLayer;
  const outline = (id: string) => (createOutlines.mock.results.at(-1)!.value as L.GeoJSON).getLayers()
    .find((layer) => (layer as L.Polygon).feature!.properties.id === id) as L.Polygon;
  return { api, map, tiles, outline, onSelect, onTileError, onCity, createMap };
}

let resized: () => void;
beforeEach(() => {
  document.body.innerHTML = '<div id="map"></div>';
  const container = document.getElementById('map')!;
  Object.defineProperties(container, { clientWidth: { value: 800 }, clientHeight: { value: 600 } });
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback: () => void) { resized = callback; }
    observe() {}
  });
});

test('keeps the attribution of the base map and of the outlines visible', () => {
  setup();
  const text = document.querySelector('.leaflet-control-attribution')!.textContent!;
  assert.match(text, /OpenStreetMap/);
  assert.match(text, /ANSV \/ POT Neiva/);
});

test('changing the city moves the map and credits only its source', () => {
  const { api, map } = setup();
  api.setCity(BOGOTA);
  const text = document.querySelector('.leaflet-control-attribution')!.textContent!;
  assert.match(text, /OpenStreetMap/);
  assert.match(text, /UAECD.*CC BY 4\.0/);
  assert.doesNotMatch(text, /ANSV/);
  assert.ok(map.getBounds().contains(BOGOTA.map.center));
});

test('the country shows every city, and choosing one leaves only its map', () => {
  const { api, map, onCity } = setup({ city: null });
  const labels = () => [...document.querySelectorAll('.city-label')].map((node) => node.textContent);
  assert.deepEqual(labels(), CITIES.map(({ name }) => name));
  assert.ok(CITIES.every((city) => map.getBounds().contains(city.map.center)));
  assert.doesNotMatch(document.querySelector('.leaflet-control-attribution')!.textContent!, /Contornos/);
  map.eachLayer((layer) => {
    if (layer instanceof L.CircleMarker && layer.getLatLng().equals(BOGOTA.map.center)) layer.fire('click');
  });
  expect(onCity).toHaveBeenCalledExactlyOnceWith(BOGOTA);

  api.setCity(BOGOTA);
  assert.deepEqual(labels(), []);
  assert.ok(map.getZoom() === BOGOTA.map.zoom && map.getMinZoom() === 9);
  api.setCountry();
  map.setView(NEIVA.map.center, 12, { animate: false });
  api.fit();
  assert.equal(labels().length, CITIES.length);
  assert.ok(CITIES.every((city) => map.getBounds().contains(city.map.center)));
});

test('the country is framed once the container gets its size', () => {
  const container = document.getElementById('map')!;
  let height = 0;
  const sized = document.createElement('div');
  sized.id = 'map';
  Object.defineProperties(sized, { clientWidth: { value: 800 }, clientHeight: { get: () => height } });
  container.replaceWith(sized);
  const { map } = setup({ city: null });
  assert.equal(map.getZoom(), 6);
  height = 900;
  resized();
  assert.equal(map.getZoom(), 7);
  assert.ok(CITIES.every((city) => map.getBounds().contains(city.map.center)));
});

test('animations follow the reduced motion preference', () => {
  const reduced = setup({ reducedMotion: true });
  assert.equal(reduced.map.options.zoomAnimation, false);
  reduced.map.remove();
  vi.restoreAllMocks();
  assert.equal(setup({ reducedMotion: false }).map.options.zoomAnimation, true);
});

test('shows only the filtered outlines and highlights the selected one', () => {
  const { api, map, outline } = setup();
  api.setData(makeCollection(west, east));
  assert.equal(map.hasLayer(outline('oeste')), false);

  api.setVisible([west, east], 'este');
  assert.ok(map.hasLayer(outline('oeste')) && map.hasLayer(outline('este')));
  assert.equal(outline('este').options.weight, 3);
  assert.equal(outline('oeste').options.weight, 1);
  const element = outline('este').getElement()!;
  assert.equal(element.getAttribute('data-neighborhood-id'), 'este');
  assert.equal(element.getAttribute('data-selected'), 'true');
  assert.equal(outline('oeste').getElement()!.getAttribute('data-selected'), 'false');

  api.setVisible([west], null);
  assert.equal(map.hasLayer(outline('este')), false);
});

test('an outline reports its id when clicked and names itself without injecting markup', () => {
  const { api, outline, onSelect } = setup();
  api.setData(makeCollection(west, east));
  outline('oeste').fire('click');
  expect(onSelect).toHaveBeenCalledExactlyOnceWith('oeste');
  const tooltip = outline('oeste').getTooltip()!.getContent() as HTMLElement;
  assert.equal(tooltip.textContent, 'Oeste <b>');
  assert.equal(tooltip.children.length, 0);
});

test('hovering emphasizes an outline without losing the selected style', () => {
  const { api, outline } = setup();
  api.setData(makeCollection(west, east));
  api.setVisible([west, east], 'este');
  outline('oeste').fire('mouseover');
  assert.equal(outline('oeste').options.weight, 2);
  outline('oeste').fire('mouseout');
  assert.equal(outline('oeste').options.weight, 1);
  outline('este').fire('mouseover');
  assert.equal(outline('este').options.weight, 3);
  outline('este').fire('mouseout');
  assert.equal(outline('este').options.weight, 3);
});

test('fits one neighborhood or the whole city, and does nothing without data', () => {
  const { api, map } = setup();
  const fitBounds = vi.spyOn(map, 'fitBounds');
  api.fit();
  expect(fitBounds).not.toHaveBeenCalled();

  api.setData(makeCollection(west, east));
  api.fit(west);
  assert.ok(map.getBounds().contains([2.905, -75.295]));
  assert.ok(!map.getBounds().contains([3.005, -75.195]));
  assert.equal(fitBounds.mock.lastCall![1]!.maxZoom, 17);
  api.fit();
  assert.ok(map.getBounds().contains([2.905, -75.295]) && map.getBounds().contains([3.005, -75.195]));
  assert.equal(fitBounds.mock.lastCall![1]!.maxZoom, 13.5);
});

test('the whole city is framed by its neighborhoods, without far mixed sectors', () => {
  const { api, map } = setup();
  const mixed = makeNeighborhood({ id: 'mixto', sectorType: 'mixto' }, square(-75.2, 3.0));
  api.setData(makeCollection(west, mixed));
  api.fit();
  assert.ok(map.getBounds().contains([2.905, -75.295]));
  assert.ok(!map.getBounds().contains([3.005, -75.195]));
  api.setData(makeCollection(mixed));
  api.fit();
  assert.ok(map.getBounds().contains([3.005, -75.195]));
});

test('the tile warning clears only after a full load without failures', () => {
  const { api, tiles, onTileError } = setup();
  onTileError.mockClear();
  tiles.fire('loading');
  tiles.fire('tileerror');
  expect(onTileError).toHaveBeenLastCalledWith(true);
  tiles.fire('load');
  expect(onTileError).toHaveBeenCalledTimes(1);
  tiles.fire('loading');
  tiles.fire('load');
  expect(onTileError).toHaveBeenLastCalledWith(false);

  const redraw = vi.spyOn(tiles, 'redraw').mockReturnThis();
  api.retryTiles();
  expect(redraw).toHaveBeenCalledOnce();
});

test('zoom buttons and container resizes reach the map', () => {
  const { api, map } = setup();
  const zoom = map.getZoom();
  api.zoomIn();
  assert.equal(map.getZoom(), zoom + 1);
  api.zoomOut();
  assert.equal(map.getZoom(), zoom);
  const invalidateSize = vi.spyOn(map, 'invalidateSize');
  resized();
  expect(invalidateSize).toHaveBeenCalledOnce();
});
