// @vitest-environment happy-dom
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { NEIVA } from '../../src/cities.ts';
import { makeCollection, makeNeighborhood, square } from './fixtures.ts';

// The map has its own tests; here only the calls it receives matter.
const mapApi = vi.hoisted(() => ({
  setCity: vi.fn(), setCountry: vi.fn(), setData: vi.fn(), setVisible: vi.fn(), fit: vi.fn(), zoomIn: vi.fn(), zoomOut: vi.fn(), retryTiles: vi.fn(),
}));
const mapCallbacks = vi.hoisted(() => ({} as { select: (id: string) => void; tileError: (failed: boolean) => void; city: (city: { slug: string }) => void }));
vi.mock('../../src/map.ts', () => ({
  createNeighborhoodMap: (_city: unknown, select: (id: string) => void, tileError: (failed: boolean) => void, city: (city: { slug: string }) => void) => {
    Object.assign(mapCallbacks, { select, tileError, city });
    return mapApi;
  },
}));

const markup = readFileSync('index.html', 'utf8').match(/<body>([\s\S]*)<\/body>/)![1].replace(/<script[\s\S]*?<\/script>/g, '');
const collection = makeCollection(
  makeNeighborhood({ id: 'timanco-2', name: 'Timanco II', commune: 6, sourceId: 2 }),
  makeNeighborhood({ id: 'altico', name: 'Áltico', commune: 1, sourceId: 1 }, square(-75.29)),
  makeNeighborhood({ id: 'victoria', name: 'La Victoria', commune: null, source: null, sourceId: 3 }, square(-75.28)),
);
const metadata = { featureCount: 3, retrievedAt: '2026-12-15T15:00:00Z', license: null };

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const search = () => $<HTMLInputElement>('search');
const names = () => [...document.querySelectorAll('#results strong')].map((node) => node.textContent);
const selectedInUrl = () => new URL(window.location.href).searchParams.get('barrio');
const button = (id: string) => document.querySelector<HTMLButtonElement>(`#results [data-id="${id}"]`)!;
const press = (target: EventTarget, key: string) =>
  target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));

/** Compares by identity: printing a DOM node in a failed assert.equal takes forever. */
function assertFocused(element: HTMLElement, message = `#${element?.id} should have the focus`) {
  assert.ok(document.activeElement === element, message);
}

function type(value: string) {
  search().value = value;
  search().dispatchEvent(new Event('input', { bubbles: true }));
}

function chooseCommune(value: string) {
  $<HTMLSelectElement>('commune').value = value;
  $('commune').dispatchEvent(new Event('change', { bubbles: true }));
}

/** Answers both data files; null makes that request fail with a 500. */
function serve(geojson: unknown, meta: unknown) {
  const fetchMock = vi.fn(async (url: string) => {
    const body = url.endsWith('neiva.geojson') ? geojson : meta;
    return { ok: body !== null, status: body === null ? 500 : 200, json: async () => structuredClone(body) };
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

/** Runs main.ts from scratch, as a page load would, and waits for the data to settle. */
async function start({ url = '/?ciudad=neiva', state = null as unknown, geojson = collection as unknown, meta = metadata as unknown } = {}) {
  window.history.replaceState(state, '', url);
  const fetchMock = serve(geojson, meta);
  await import('../../src/main.ts');
  await settled();
  return fetchMock;
}
const settled = () => vi.waitFor(() => assert.equal($('results').hasAttribute('aria-busy'), false));

let removeListeners: (() => void)[] = [];
beforeEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
  window.localStorage.clear();
  document.body.innerHTML = markup;
  // happy-dom has no Option constructor.
  vi.stubGlobal('Option', function (text: string, value: string) {
    return Object.assign(document.createElement('option'), { text, value });
  });
  // main.ts listens on the document and window for the whole visit; undo it between tests.
  for (const target of [document, window]) {
    const add = target.addEventListener.bind(target) as typeof document.addEventListener;
    vi.spyOn(target as Document, 'addEventListener').mockImplementation((name: string, listener: EventListenerOrEventListenerObject) => {
      add(name, listener);
      removeListeners.push(() => target.removeEventListener(name, listener));
    });
  }
});
afterEach(() => {
  for (const remove of removeListeners) remove();
  removeListeners = [];
  vi.useRealTimers();
});

test('lists every area, builds the commune filter from the data and shows its provenance', async () => {
  await start();
  assert.deepEqual(names(), ['Áltico', 'La Victoria', 'Timanco II']);
  assert.equal($('result-count').textContent, '3 áreas disponibles');
  assert.deepEqual([...$<HTMLSelectElement>('commune').options].map((o) => o.text),
    ['Todas las comunas', 'Comuna 1 (1)', 'Comuna 6 (1)', 'Sin comuna asignada (1)']);
  assert.equal(search().disabled, false);
  assert.equal($('source-count').textContent, '3 áreas; 1 sin comuna asignada');
  assert.equal($('source-date').textContent, '15 de diciembre de 2026');
  assert.equal($('source-license').textContent, 'No especificada en los metadatos');
  expect(mapApi.fit).toHaveBeenCalledWith();
});

test('search and commune narrow the list and the map, and an empty result can be reset', async () => {
  await start();
  type('altico');
  assert.deepEqual(names(), ['Áltico']);
  assert.equal($('result-count').textContent, '1 resultado');
  assert.equal($('clear-search').hidden, false);
  assert.deepEqual(mapApi.setVisible.mock.lastCall![0].map((f: { properties: { id: string } }) => f.properties.id), ['altico']);
  chooseCommune('6');
  assert.deepEqual(names(), []);
  assert.equal($('result-count').textContent, '0 resultados');
  assert.equal($('empty-state').hidden, false);
  $('reset-filters').click();
  assert.equal(names().length, 3);
  assert.equal($('empty-state').hidden, true);
  assertFocused(search());
  chooseCommune('unassigned');
  assert.deepEqual(names(), ['La Victoria']);
});

test('clicking a result opens its card, moves the map and updates the address', async () => {
  await start();
  button('altico').click();
  assert.equal($('selection').hidden, false);
  assert.equal($('results-section').hidden, true);
  assert.equal($('selection-name').textContent, 'Áltico');
  assert.equal($('selection-commune').textContent, 'Comuna 1');
  assert.match($('selection-area').textContent!, /^[\d,.]+ ha$/);
  assert.equal($('selection-quality').hidden, true);
  assert.equal($<HTMLAnchorElement>('selection-page').getAttribute('href'), '/neiva/altico/');
  assert.equal(document.title, 'Áltico | barrios-colombia');
  assertFocused($('selection-name'));
  assert.equal(selectedInUrl(), 'altico');
  assert.equal(mapApi.fit.mock.lastCall![0].properties.id, 'altico');

  $('close-selection').click();
  assert.equal($('selection').hidden, true);
  assert.equal(selectedInUrl(), null);
  assertFocused(button('altico'));
});

test('an area without commune or source says so', async () => {
  await start();
  button('victoria').click();
  assert.equal($('selection-commune').textContent, 'Comuna sin asignar');
  assert.equal($('selection-source').textContent, 'Sin especificar');
  assert.equal($('selection-quality').hidden, false);
});

test('a contour selected on the map does not take the focus, and an unknown id is ignored', async () => {
  await start();
  search().focus();
  mapCallbacks.select('no-existe');
  assert.equal($('selection').hidden, true);
  mapCallbacks.select('altico');
  assert.equal($('selection-name').textContent, 'Áltico');
  assertFocused(search());
});

test('submitting the search opens the first result and does nothing without results', async () => {
  await start();
  const submit = () => $('search-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  type('zzz');
  submit();
  assert.equal($('selection').hidden, true);
  type('timanco');
  submit();
  assert.equal(selectedInUrl(), 'timanco-2');
});

test('typing after a selection closes it', async () => {
  await start();
  button('altico').click();
  type('tim');
  assert.equal($('selection').hidden, true);
  assert.equal(selectedInUrl(), null);
  assert.deepEqual(names(), ['Timanco II']);
});

test('a link restores its selection and the filters saved in history', async () => {
  await start({ url: '/?barrio=altico', state: { query: 'alt', commune: '1' } });
  assert.equal($('selection-name').textContent, 'Áltico');
  assert.equal(search().value, 'alt');
  assert.equal($<HTMLSelectElement>('commune').value, '1');

  // What the browser does on Back: it changes the address and state, then fires popstate.
  window.history.replaceState({ query: 'tim', commune: 'all' }, '', '/?ciudad=neiva');
  window.dispatchEvent(new Event('popstate'));
  assert.equal($('selection').hidden, true);
  assert.deepEqual(names(), ['Timanco II']);
});

test('a link to a missing area is cleaned and explained in a message that goes away', async () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  window.history.replaceState(null, '', '/?barrio=no-existe&utm_source=test');
  serve(collection, metadata);
  await import('../../src/main.ts');
  await vi.advanceTimersByTimeAsync(0);
  assert.equal(selectedInUrl(), null);
  assert.equal(new URL(window.location.href).searchParams.get('utm_source'), 'test');
  assert.equal($('toast').hidden, false);
  assert.match($('toast').textContent!, /no está en esta versión/);
  await vi.advanceTimersByTimeAsync(3400);
  assert.equal($('toast').hidden, true);
});

test('typed filters are saved in history once, after a pause', async () => {
  await start();
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const replaceState = vi.spyOn(window.history, 'replaceState');
  type('t');
  type('ti');
  vi.advanceTimersByTime(399);
  expect(replaceState).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(replaceState).toHaveBeenCalledOnce();
  assert.deepEqual(replaceState.mock.lastCall![0], { query: 'ti', commune: 'all' });
});

test('arrow, Home and End keys move through the results and wrap around', async () => {
  await start();
  press(search(), 'ArrowDown');
  assertFocused(button('altico'));
  for (const [key, id] of [['ArrowUp', 'timanco-2'], ['ArrowDown', 'altico'], ['ArrowDown', 'victoria'], ['End', 'timanco-2'], ['Home', 'altico'], ['a', 'altico']]) {
    press(document.activeElement!, key);
    assertFocused(button(id), key);
  }
});

test('slash focuses the search and Escape clears it before closing the selection', async () => {
  await start();
  press(document.body, '/');
  assertFocused(search());
  button('altico').click();
  search().value = 'alt';
  press(document.body, 'Escape');
  assert.equal(search().value, '');
  button('altico').click();
  press(document.body, 'Escape');
  assert.equal($('selection').hidden, true);
  assert.equal(selectedInUrl(), null);
  type('tim');
  $('clear-search').click();
  assert.equal(names().length, 3);
});

test('shortcuts are off while a dialog is open, and dialogs close from their button or backdrop', async () => {
  await start();
  const dialog = $<HTMLDialogElement>('sources-dialog');
  const open = () => document.querySelector<HTMLElement>('[data-open-sources]')!.click();
  type('tim');
  open();
  assert.equal(dialog.open, true);
  press(document.body, 'Escape');
  assert.equal(search().value, 'tim');
  dialog.querySelector<HTMLElement>('[data-close-dialog]')!.click();
  assert.equal(dialog.open, false);

  open();
  vi.spyOn(dialog, 'getBoundingClientRect').mockReturnValue({ left: 100, right: 200, top: 100, bottom: 200 } as DOMRect);
  const clickAt = (target: Element, clientX: number) =>
    target.dispatchEvent(new MouseEvent('click', { clientX, clientY: 150, bubbles: true }));
  clickAt(dialog.querySelector('p')!, 10);
  clickAt(dialog, 150);
  assert.equal(dialog.open, true);
  clickAt(dialog, 10);
  assert.equal(dialog.open, false);
});

test('sharing copies the link, or shows it when the clipboard is unavailable', async () => {
  await start();
  const writeText = vi.fn().mockResolvedValue(undefined);
  vi.stubGlobal('navigator', { clipboard: { writeText } });
  $('share').click();
  expect(writeText).not.toHaveBeenCalled();

  button('altico').click();
  $('share').click();
  await vi.waitFor(() => assert.match($('toast').textContent!, /Enlace copiado/));
  expect(writeText).toHaveBeenCalledExactlyOnceWith('http://localhost/?barrio=altico');

  writeText.mockRejectedValue(new Error('denied'));
  $('share').click();
  await vi.waitFor(() => assert.equal($<HTMLDialogElement>('share-dialog').open, true));
  assert.equal($<HTMLInputElement>('share-url').value, 'http://localhost/?barrio=altico');
});

test('map buttons and the tile warning are connected', async () => {
  await start();
  for (const [id, call] of [['zoom-in', mapApi.zoomIn], ['zoom-out', mapApi.zoomOut], ['retry-tiles', mapApi.retryTiles]] as const) {
    $(id).click();
    expect(call).toHaveBeenCalledOnce();
  }
  mapCallbacks.tileError(true);
  assert.equal($('tile-error').hidden, false);
  mapCallbacks.tileError(false);
  assert.equal($('tile-error').hidden, true);
  button('altico').click();
  $('reset-map').click();
  assert.equal($('selection').hidden, true);
  assert.equal(mapApi.fit.mock.lastCall!.length, 0);
});

test('a failed download blames the connection, and retrying recovers', async () => {
  await start({ geojson: null });
  assert.equal($('loading-error').hidden, false);
  assert.match($('loading-error-message').textContent!, /Revisa tu conexión/);
  assert.equal(search().disabled, true);
  // Back or Forward with no data must not hide the error.
  window.dispatchEvent(new Event('popstate'));
  assert.equal($('loading-error').hidden, false);

  const fetchMock = serve(collection, metadata);
  $('retry-data').click();
  $('retry-data').click();
  await settled();
  expect(fetchMock).toHaveBeenCalledTimes(2);
  assert.equal($('loading-error').hidden, true);
  assert.equal(names().length, 3);
});

test('invalid data or provenance from another version is reported as a data problem', async () => {
  await start({ meta: { ...metadata, featureCount: 4 } });
  assert.match($('loading-error-message').textContent!, /no es válida: .*misma versión/);
  assert.deepEqual(names(), []);
  serve({ type: 'FeatureCollection', features: [] }, metadata);
  $('retry-data').click();
  await settled();
  assert.match($('loading-error-message').textContent!, /no es válida: .*vacío/);
});

test('missing metadata does not block the map', async () => {
  await start({ meta: null });
  assert.equal(names().length, 3);
  assert.equal($('source-date').textContent, 'Sin fecha disponible');
});

test('missing markup fails with the name of the element', async () => {
  $('toast').remove();
  $('search').remove();
  await assert.rejects(import('../../src/main.ts'), /Missing interface element: search/);
});

const suba = makeNeighborhood({ id: '11001-1-rincon', name: 'Rincon', commune: 11, communeName: 'Suba', municipalityCode: '11001' }, square(-74.1, 4.7));
const bosa = makeNeighborhood({ id: '11001-2-piamonte', name: 'Piamonte', commune: 7, communeName: 'Bosa', municipalityCode: '11001' }, square(-74.2, 4.6));
const bogotaMetadata = { featureCount: 2, retrievedAt: '2026-12-24T15:00:00Z', datasetUpdatedAt: '2026-11-29', license: 'CC BY 4.0' };

/** Serves both cities; the returned function lets the pending Bogotá download finish. */
function serveCities({ holdBogota = false } = {}) {
  let release = () => {};
  const held = holdBogota ? new Promise<void>((resolve) => { release = resolve; }) : Promise.resolve();
  const fetchMock = vi.fn(async (url: string) => {
    const isBogota = url.includes('bogota');
    if (isBogota) await held;
    const body = url.endsWith('.geojson') ? (isBogota ? makeCollection(suba, bosa) : collection) : (isBogota ? bogotaMetadata : metadata);
    return { ok: true, status: 200, json: async () => structuredClone(body) };
  });
  vi.stubGlobal('fetch', fetchMock);
  return { fetchMock, release };
}

function chooseCity(slug: string) {
  $<HTMLSelectElement>('city').value = slug;
  $('city').dispatchEvent(new Event('change', { bubbles: true }));
}

test('choosing another city replaces the areas, the filters and every text about the source', async () => {
  await start();
  type('altico');
  const { fetchMock } = serveCities();
  chooseCity('bogota');
  assert.deepEqual(names(), []);
  await settled();
  assert.deepEqual(names(), ['Piamonte', 'Rincon']);
  assert.equal(search().value, '');
  assert.equal(window.location.search, '?ciudad=bogota');
  assert.deepEqual([...$<HTMLSelectElement>('commune').options].map((o) => o.text), ['Todas las localidades', 'Bosa (1)', 'Suba (1)']);
  assert.equal(document.title, 'barrios-colombia — Encuentra tu lugar en Bogotá');
  assert.equal($('source-count').textContent, '2 áreas; 0 sin localidad asignada');
  assert.equal($('source-cartography').textContent, 'No especificada por la fuente; conjunto actualizado el 29 de noviembre de 2026');
  assert.equal($('source-license-link').hidden, false);
  assert.match($('sources-dialog').textContent!, /Sector catastral/);
  assert.doesNotMatch($('sources-dialog').textContent!, /ANSV|Neiva/);
  assert.equal($('reset-map').getAttribute('aria-label'), 'Ver todo Bogotá');
  assert.equal(mapApi.setCity.mock.lastCall![0].slug, 'bogota');

  button('11001-1-rincon').click();
  assert.equal($('selection-commune').textContent, 'Localidad de Suba');
  assert.equal($('selection-page').getAttribute('href'), '/bogota/rincon/');
  assert.equal(window.location.search, '?ciudad=bogota&barrio=11001-1-rincon');

  // Returning does not download Neiva again.
  chooseCity('neiva');
  await settled();
  assert.equal(names().length, 3);
  assert.equal(window.location.search, '?ciudad=neiva');
  assert.equal($('source-license-link').hidden, true);
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test('a link to an area opens its city, and Back to another city restores its filters', async () => {
  window.history.replaceState(null, '', '/?barrio=11001-2-piamonte');
  serveCities();
  await import('../../src/main.ts');
  await settled();
  assert.equal($('selection-name').textContent, 'Piamonte');
  assert.equal($<HTMLSelectElement>('city').value, 'bogota');

  window.history.replaceState({ query: 'tim', commune: '6' }, '', '/?ciudad=neiva');
  window.dispatchEvent(new Event('popstate'));
  await settled();
  assert.equal($<HTMLSelectElement>('city').value, 'neiva');
  assert.deepEqual(names(), ['Timanco II']);
  assert.equal($<HTMLSelectElement>('commune').value, '6');
});

test('a download that finishes after changing the city again is ignored', async () => {
  await start();
  const { release } = serveCities({ holdBogota: true });
  chooseCity('bogota');
  chooseCity('neiva');
  await settled();
  assert.equal(names().length, 3);
  release();
  await new Promise((resolve) => { setTimeout(resolve, 0); });
  assert.equal(names().length, 3);
  assert.equal($('loading-error').hidden, true);
  assert.equal(search().disabled, false);
});

const cityInUrl = () => new URL(window.location.href).searchParams.get('ciudad');

test('choosing a city remembers it for the next visit to the root', async () => {
  await start();
  $<HTMLSelectElement>('city').value = 'bogota';
  $('city').dispatchEvent(new Event('change', { bubbles: true }));
  await settled();
  assert.equal(window.localStorage.getItem('last-city'), 'bogota');
  vi.resetModules();
  await start({ url: '/' });
  assert.equal($<HTMLSelectElement>('city').value, 'bogota');
  assert.equal(cityInUrl(), 'bogota');
});

test.each([
  ['an address with a city', '/?ciudad=cali', null, 'cali'],
  ['an address with an area', '/?barrio=41001-1-altico', null, 'neiva'],
])('the remembered city does not replace %s', async (_name, url, state, expected) => {
  window.localStorage.setItem('last-city', 'bogota');
  await start({ url, state });
  assert.equal($<HTMLSelectElement>('city').value, expected);
  assert.equal(window.localStorage.getItem('last-city'), 'bogota');
});

const picking = () => !$('city-picker').hidden && $('search-form').hidden && $('results-section').hidden;

test('a first visit lists the cities by name, without downloading any', async () => {
  const fetchMock = await start({ url: '/' });
  assert.ok(picking());
  expect(fetchMock).not.toHaveBeenCalled();
  const listed = [...document.querySelectorAll('#city-list strong')].map((node) => node.textContent);
  assert.deepEqual(listed.slice(0, 3), ['Barranquilla', 'Bogotá', 'Bucaramanga']);
  assert.equal(listed.length, 10);
  press(document.body, '/');
  assert.ok(document.activeElement !== search());
  $('reset-map').click();
  expect(mapApi.fit).toHaveBeenCalledOnce();
  assert.equal(window.location.search, '');
});

test('a city opens from the list or the map, and Back returns to the country', async () => {
  await start({ url: '/' });
  document.querySelector<HTMLElement>('#city-list [data-city="neiva"]')!.click();
  await settled();
  assert.equal(picking(), false);
  assert.equal(names().length, 3);
  assert.equal(cityInUrl(), 'neiva');
  assert.equal(window.localStorage.getItem('last-city'), 'neiva');
  assertFocused($('city'));

  const back = () => {
    window.history.replaceState({ query: '', commune: 'all' }, '', '/');
    window.dispatchEvent(new Event('popstate'));
  };
  back();
  back();
  assert.ok(picking());
  assert.deepEqual(names(), []);
  expect(mapApi.setCountry).toHaveBeenCalledOnce();
  mapCallbacks.city(NEIVA);
  await settled();
  assert.equal(names().length, 3);
});

test('a download that finishes after returning to the country is ignored', async () => {
  await start();
  const { release } = serveCities({ holdBogota: true });
  chooseCity('bogota');
  window.history.replaceState(null, '', '/');
  window.dispatchEvent(new Event('popstate'));
  release();
  await new Promise((resolve) => { setTimeout(resolve, 20); });
  assert.ok(picking());
  assert.deepEqual(names(), []);
});

test('a history entry of the country stays there although a city is remembered', async () => {
  window.localStorage.setItem('last-city', 'bogota');
  window.history.replaceState({ query: '', commune: 'all' }, '', '/');
  serve(collection, metadata);
  await import('../../src/main.ts');
  assert.ok(picking());
});

test('an unknown remembered city opens the country', async () => {
  window.localStorage.setItem('last-city', 'atlantis');
  await start({ url: '/' });
  assert.ok(picking());
});

test('blocked storage opens the country and still allows choosing a city', async () => {
  vi.stubGlobal('localStorage', {
    getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, clear() {},
  });
  try {
    await start({ url: '/' });
    assert.ok(picking());
    chooseCity('bogota');
    await settled();
    assert.equal(cityInUrl(), 'bogota');
  } finally { vi.unstubAllGlobals(); }
});
