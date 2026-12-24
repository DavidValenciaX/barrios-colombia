import { expect, test } from '@playwright/test';

// Browser tests never fetch, scan or pre-load public map tiles.
const tile = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Wl6cIAAAAAASUVORK5CYII=', 'base64');

test.beforeEach(async ({ page }) => {
  await page.route('https://tile.openstreetmap.org/**', (route) => route.fulfill({ contentType: 'image/png', body: tile }));
});

test('loads the local dataset, renders all contours, and keeps attribution visible', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?ciudad=neiva');
  await expect(page.getByRole('status').filter({ hasText: '266 áreas disponibles' })).toBeVisible();
  await expect(page.locator('#results > li')).toHaveCount(266);
  await expect(page.locator('.leaflet-overlay-pane .neighborhood-outline')).toHaveCount(266);
  await expect(page.locator('[data-neighborhood-id="41001-249-las-granjas"]')).toBeInViewport();
  await expect(page.locator('.leaflet-control-attribution')).toBeVisible();
  await expect(page.locator('.leaflet-control-attribution')).toContainText('OpenStreetMap');
  expect(errors).toEqual([]);
});

test('searches without accents, selects a contour, and restores it from its URL', async ({ page }) => {
  await page.goto('/?ciudad=neiva');
  const search = page.getByRole('searchbox');
  await expect(search).toBeEnabled();
  await search.fill('cándido leguízamo');
  await expect(page.locator('#result-count')).toHaveText('1 resultado');
  await page.getByRole('button', { name: /Candido Leguizamo, Comuna 1/ }).click();
  await expect(page.locator('#selection-name')).toHaveText('Candido Leguizamo');
  await expect(page.locator('.neighborhood-outline[data-selected="true"]')).toHaveCount(1);
  expect(new URL(page.url()).searchParams.get('barrio')).toContain('candido-leguizamo');
  await page.reload();
  await expect(page.locator('#selection-name')).toHaveText('Candido Leguizamo');
  await expect(page.locator('.neighborhood-outline[data-selected="true"]')).toHaveCount(1);
});

test('combines commune and name filters and recovers from an empty search', async ({ page }) => {
  await page.goto('/?ciudad=neiva');
  await expect(page.getByRole('searchbox')).toBeEnabled();
  await page.getByLabel('Comuna', { exact: true }).selectOption('9');
  await page.getByRole('searchbox').fill('timanco');
  await expect(page.getByRole('heading', { name: 'No encontramos ese barrio' })).toBeVisible();
  await expect(page.locator('.leaflet-overlay-pane .neighborhood-outline')).toHaveCount(0);
  await page.getByRole('button', { name: 'Ver todas las áreas' }).click();
  await expect(page.locator('#result-count')).toHaveText('266 áreas disponibles');
  await page.getByLabel('Comuna', { exact: true }).selectOption('unassigned');
  await expect(page.locator('#result-count')).toHaveText('3 resultados');
  await expect(page.locator('#results .result-button')).toHaveCount(3);
});

test('supports keyboard selection, return to results, and browser history', async ({ page }) => {
  await page.goto('/?ciudad=neiva');
  const search = page.getByRole('searchbox');
  await expect(search).toBeEnabled();
  await search.fill('timanco');
  await search.press('ArrowDown');
  await expect(page.locator('#results .result-button').first()).toBeFocused();
  const name = await page.locator('#results .result-button strong').first().textContent();
  await page.keyboard.press('Enter');
  await expect(page.locator('#selection-name')).toHaveText(name!);
  await expect(page.locator('#selection-name')).toBeFocused();
  await page.goBack();
  await expect(page.locator('#selection')).toBeHidden();
  await expect(search).toHaveValue('timanco');
  await expect(page.locator('#results .result-button strong').first()).toHaveText(name!);
});

test('a contour on the map opens its matching neighborhood', async ({ page }) => {
  await page.goto('/?ciudad=neiva');
  await expect(page.getByRole('searchbox')).toBeEnabled();
  await page.getByRole('searchbox').fill('las granjas');
  await page.locator('.leaflet-overlay-pane .neighborhood-outline').click();
  await expect(page.locator('#selection-name')).toHaveText('Las Granjas');
  await expect(page.locator('#selection-commune')).toHaveText('Comuna 2');
});

test('explains data provenance in a keyboard-dismissable dialog', async ({ page }) => {
  await page.goto('/?ciudad=neiva');
  await expect(page.getByRole('searchbox')).toBeEnabled();
  await page.locator('.source-trigger').click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.locator('#source-count')).toHaveText('266 áreas; 3 sin comuna asignada');
  await expect(page.locator('#source-license')).toContainText('No especificada');
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator('.source-trigger')).toBeFocused();
});

test('provides a copyable fallback when the clipboard is unavailable', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, 'clipboard', {
    value: { writeText: async () => { throw new Error('Clipboard unavailable'); } },
  }));
  await page.goto('/?ciudad=neiva');
  await expect(page.getByRole('searchbox')).toBeEnabled();
  await page.getByRole('searchbox').fill('santa ines');
  await page.getByRole('searchbox').press('Enter');
  await page.getByRole('button', { name: /Copiar enlace de Santa Ines/ }).click();
  await expect(page.getByRole('dialog', { name: 'Compartir este barrio' })).toBeVisible();
  await expect(page.locator('#share-url')).toHaveValue(page.url());
});

test('handles a missing neighborhood link without a blank screen', async ({ page }) => {
  await page.goto('/?barrio=no-existe');
  await expect(page.locator('#result-count')).toHaveText('266 áreas disponibles');
  await expect(page.locator('#toast')).toContainText('Ese barrio no está en esta versión');
  expect(new URL(page.url()).searchParams.has('barrio')).toBe(false);
});

test('retries a failed data load', async ({ page }) => {
  let fail = true;
  await page.route('**/data/neiva.geojson', (route) => fail
    ? route.fulfill({ status: 503, body: 'Unavailable' }) : route.continue());
  await page.goto('/?ciudad=neiva');
  await expect(page.getByRole('heading', { name: 'No pudimos cargar los barrios' })).toBeVisible();
  await expect(page.getByRole('searchbox')).toBeDisabled();
  fail = false;
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  await expect(page.locator('#result-count')).toHaveText('266 áreas disponibles');
  await expect(page.getByRole('searchbox')).toBeEnabled();
});

test('keeps contours usable when tiles fail, and allows retrying the base map', async ({ page }) => {
  let fail = true;
  await page.route('https://tile.openstreetmap.org/**', (route) => fail
    ? route.abort('failed') : route.fulfill({ contentType: 'image/png', body: tile }));
  await page.goto('/?ciudad=neiva');
  await expect(page.locator('#tile-error')).toBeVisible();
  await expect(page.locator('.leaflet-overlay-pane .neighborhood-outline')).toHaveCount(266);
  fail = false;
  await page.getByRole('button', { name: 'Reintentar mapa' }).click();
  await expect(page.locator('#tile-error')).toBeHidden();
});

test('fits the viewport and keeps map, search and selection usable on a small phone', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/?ciudad=neiva');
  await expect(page.getByRole('searchbox')).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const attribution = await page.locator('.leaflet-control-attribution').boundingBox();
  const sidebar = await page.locator('.sidebar').boundingBox();
  expect(attribution!.y + attribution!.height).toBeLessThanOrEqual(sidebar!.y + 1);
  await page.getByRole('searchbox').fill('timanco');
  await page.locator('#results .result-button').first().click();
  await expect(page.locator('#selection-name')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Volver a resultados' })).toBeVisible();
  await page.getByRole('button', { name: 'Volver a resultados' }).click();
  await expect(page.locator('#results')).toBeVisible();
});

test('reports corrupt data as a data problem, not a connection problem', async ({ page }) => {
  await page.route('**/data/neiva.geojson', (route) => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ type: 'FeatureCollection', features: [{ type: 'Feature', properties: { id: 'x', name: 7 }, geometry: null }] }),
  }));
  await page.goto('/?ciudad=neiva');
  await expect(page.locator('#loading-error-message')).toContainText('La copia de barrios no es válida');
  await expect(page.locator('#loading-error-message')).not.toContainText('conexión');
  await expect(page.getByRole('searchbox')).toBeDisabled();
});

test('rejects data whose provenance file belongs to another version', async ({ page }) => {
  await page.route('**/data/neiva.meta.json', async (route) => {
    const response = await route.fetch();
    route.fulfill({ response, json: { ...await response.json(), featureCount: 1 } });
  });
  await page.goto('/?ciudad=neiva');
  await expect(page.locator('#loading-error-message')).toContainText('no corresponden a la misma versión');
  await expect(page.getByRole('searchbox')).toBeDisabled();
  await expect(page.locator('#results > li')).toHaveCount(0);
  await expect(page.locator('.leaflet-overlay-pane .neighborhood-outline')).toHaveCount(0);
});

test('still loads when the provenance date is malformed or the metadata is missing', async ({ page }) => {
  await page.route('**/data/neiva.meta.json', async (route) => {
    const response = await route.fetch();
    route.fulfill({ response, json: { ...await response.json(), retrievedAt: 'no es una fecha' } });
  });
  await page.goto('/?ciudad=neiva');
  await expect(page.locator('#result-count')).toHaveText('266 áreas disponibles');
  await expect(page.locator('#loading-error')).toBeHidden();
  await page.locator('.source-trigger').click();
  await expect(page.locator('#source-date')).toHaveText('Sin fecha disponible');
  await page.keyboard.press('Escape');

  await page.unroute('**/data/neiva.meta.json');
  await page.route('**/data/neiva.meta.json', (route) => route.fulfill({ status: 404, body: '' }));
  await page.reload();
  await expect(page.locator('#result-count')).toHaveText('266 áreas disponibles');
});

test('Escape clears the search first and then closes the selection', async ({ page }) => {
  await page.goto('/?barrio=41001-249-las-granjas');
  const search = page.getByRole('searchbox');
  await expect(page.locator('#selection-name')).toHaveText('Las Granjas');
  await expect(page).toHaveTitle('Las Granjas | barrios-colombia');
  await page.keyboard.press('Escape');
  await expect(page.locator('#selection')).toBeHidden();
  await expect(search).toBeFocused();
  expect(new URL(page.url()).searchParams.has('barrio')).toBe(false);
  await search.fill('timanco');
  await page.keyboard.press('Escape');
  await expect(search).toHaveValue('');
  await expect(page.locator('#result-count')).toHaveText('266 áreas disponibles');
});

test('the slash shortcut focuses the search unless the user is typing in a field', async ({ page }) => {
  await page.goto('/?ciudad=neiva');
  await expect(page.getByRole('searchbox')).toBeEnabled();
  await page.locator('#map').focus();
  await page.keyboard.press('/');
  await expect(page.getByRole('searchbox')).toBeFocused();
  await expect(page.getByRole('searchbox')).toHaveValue('');
  await page.keyboard.type('a/b');
  await expect(page.getByRole('searchbox')).toHaveValue('a/b');
});

test('arrow, Home and End keys move through results and wrap around', async ({ page }) => {
  await page.goto('/?ciudad=neiva');
  const search = page.getByRole('searchbox');
  await expect(search).toBeEnabled();
  await search.fill('timanco');
  const buttons = page.locator('#results .result-button');
  const count = await buttons.count();
  expect(count).toBeGreaterThan(2);
  await search.press('ArrowDown');
  await page.keyboard.press('ArrowUp');
  await expect(buttons.nth(count - 1)).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(buttons.first()).toBeFocused();
  await page.keyboard.press('End');
  await expect(buttons.nth(count - 1)).toBeFocused();
  await page.keyboard.press('Home');
  await expect(buttons.first()).toBeFocused();
});

test('browser forward restores a selection and Ver todo Neiva resets filters', async ({ page }) => {
  await page.goto('/?ciudad=neiva');
  await expect(page.getByRole('searchbox')).toBeEnabled();
  await page.getByRole('searchbox').fill('santa ines');
  await page.getByRole('searchbox').press('Enter');
  await expect(page.locator('#selection-name')).toHaveText('Santa Ines');
  await page.goBack();
  await expect(page.locator('#selection')).toBeHidden();
  await page.goForward();
  await expect(page.locator('#selection-name')).toHaveText('Santa Ines');
  await expect(page.locator('.neighborhood-outline[data-selected="true"]')).toHaveCount(1);

  await page.getByLabel('Comuna', { exact: true }).selectOption('unassigned');
  await expect(page.locator('#selection')).toBeHidden();
  await page.getByRole('button', { name: 'Ver todo Neiva' }).click();
  await expect(page.getByLabel('Comuna', { exact: true })).toHaveValue('all');
  await expect(page.locator('#result-count')).toHaveText('266 áreas disponibles');
});

test('the tile warning clears by itself once the base map loads again', async ({ page }) => {
  let fail = true;
  await page.route('https://tile.openstreetmap.org/**', (route) => fail
    ? route.abort('failed') : route.fulfill({ contentType: 'image/png', body: tile }));
  await page.goto('/?ciudad=neiva');
  await expect(page.locator('#tile-error')).toBeVisible();
  fail = false;
  await page.getByRole('button', { name: 'Acercar mapa' }).click();
  await expect(page.locator('#tile-error')).toBeHidden();
});

test('Back returns to the search and commune that led to a selection, Forward reopens it', async ({ page }) => {
  await page.goto('/?ciudad=neiva');
  const search = page.getByRole('searchbox');
  const communeSelect = page.getByLabel('Comuna', { exact: true });
  await expect(search).toBeEnabled();
  await communeSelect.selectOption('6');
  await search.fill('timanco');
  const count = await page.locator('#result-count').textContent();
  await page.locator('#results .result-button').nth(1).click();
  const name = await page.locator('#selection-name').textContent();
  await page.goBack();
  await expect(page.locator('#selection')).toBeHidden();
  await expect(search).toHaveValue('timanco');
  await expect(communeSelect).toHaveValue('6');
  await expect(page.locator('#result-count')).toHaveText(count!);
  await page.goForward();
  await expect(page.locator('#selection-name')).toHaveText(name!);
  await expect(search).toHaveValue('timanco');
  await expect(communeSelect).toHaveValue('6');
});

test('typing after a selection keeps that neighborhood one step back in history', async ({ page }) => {
  await page.goto('/?ciudad=neiva');
  const search = page.getByRole('searchbox');
  await expect(search).toBeEnabled();
  await search.fill('las granjas');
  await search.press('Enter');
  await expect(page.locator('#selection-name')).toHaveText('Las Granjas');
  await search.fill('santa');
  await expect(page.locator('#selection')).toBeHidden();
  expect(new URL(page.url()).searchParams.has('barrio')).toBe(false);
  await page.goBack();
  await expect(page.locator('#selection-name')).toHaveText('Las Granjas');
  await expect(search).toHaveValue('las granjas');
  await page.goForward();
  await expect(page.locator('#selection')).toBeHidden();
  await expect(search).toHaveValue('santa');
  await page.goBack();
  await page.goBack();
  await expect(search).toHaveValue('las granjas');
  await expect(page.locator('#selection')).toBeHidden();
});

test('a reload keeps the filters and ignores stale history state', async ({ page }) => {
  await page.goto('/?ciudad=neiva');
  const search = page.getByRole('searchbox');
  await expect(search).toBeEnabled();
  await page.getByLabel('Comuna', { exact: true }).selectOption('unassigned');
  await search.fill('a');
  // Typing is stored in history after a short pause.
  await expect.poll(() => page.evaluate(() => window.history.state?.query)).toBe('a');
  await page.reload();
  await expect(search).toHaveValue('a');
  await expect(page.getByLabel('Comuna', { exact: true })).toHaveValue('unassigned');

  await page.evaluate(() => window.history.replaceState({ query: 42, commune: 'comuna-que-no-existe' }, '', window.location.href));
  await page.reload();
  await expect(search).toHaveValue('');
  await expect(page.getByLabel('Comuna', { exact: true })).toHaveValue('all');
  await expect(page.locator('#result-count')).toHaveText('266 áreas disponibles');
});

test('a selection links to its static page, which links back to the same contour on the map', async ({ page }) => {
  await page.goto('/?barrio=41001-174-el-penon');
  const pageLink = page.getByRole('link', { name: 'Ver la ficha de El Peñon' });
  await expect(pageLink).toHaveAttribute('href', '/neiva/el-penon/');
  await pageLink.click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('El Peñon');
  await expect(page.locator('svg.outline path')).toHaveCount(1);
  await page.getByRole('link', { name: 'Ver El Peñon en el mapa interactivo' }).click();
  await expect(page.locator('#selection-name')).toHaveText('El Peñon');
});

test('changing to Bogotá loads its areas, and Back returns to Neiva with its search', async ({ page }) => {
  await page.goto('/?ciudad=neiva');
  const search = page.getByRole('searchbox');
  await expect(search).toBeEnabled();
  await search.fill('timanco');
  await page.getByLabel('Ciudad', { exact: true }).selectOption('bogota');
  await expect(page.locator('#result-count')).toHaveText('1091 áreas disponibles');
  await expect(page.locator('.leaflet-overlay-pane .neighborhood-outline')).toHaveCount(1091);
  await expect(page.locator('.leaflet-control-attribution')).toContainText('CC BY 4.0');
  await expect(page.locator('.leaflet-control-attribution')).not.toContainText('ANSV');
  await page.getByLabel('Localidad', { exact: true }).selectOption({ label: 'Suba (115)' });
  await search.fill('rincon');
  await page.locator('#results .result-button').first().click();
  await expect(page.locator('#selection-commune')).toHaveText('Localidad de Suba');
  await expect(page.locator('.neighborhood-outline[data-selected="true"]')).toBeInViewport();
  const name = await page.locator('#selection-name').textContent();
  await page.reload();
  await expect(page.locator('#selection-name')).toHaveText(name!);
  await page.goBack();
  await expect(search).toHaveValue('rincon');
  await page.goBack();
  await expect(page.getByLabel('Ciudad', { exact: true })).toHaveValue('neiva');
  await expect(search).toHaveValue('timanco');
});

test('an area of Bogotá has a static page that links back to its contour', async ({ page }) => {
  await page.goto('/bogota/');
  await page.getByRole('link', { name: 'La Carolina', exact: true }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('La Carolina');
  await page.getByRole('link', { name: 'Ver La Carolina en el mapa interactivo' }).click();
  await expect(page.locator('#selection-name')).toHaveText('La Carolina');
  await page.getByRole('button', { name: 'Volver a resultados' }).click();
  expect(new URL(page.url()).search).toBe('?ciudad=bogota');
});

test('both cities fit a 320 px wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.goto('/?ciudad=bogota');
  await expect(page.locator('#result-count')).toHaveText('1091 áreas disponibles');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const attribution = await page.locator('.leaflet-control-attribution').boundingBox();
  const sidebar = await page.locator('.sidebar').boundingBox();
  expect(attribution!.y + attribution!.height).toBeLessThanOrEqual(sidebar!.y + 1);
});

test('a far mixed sector can be found, and the whole city view returns to the neighborhoods', async ({ page }) => {
  await page.goto('/?ciudad=bogota');
  const search = page.getByRole('searchbox');
  await expect(search).toBeEnabled();
  const quiroga = page.locator('[data-neighborhood-id$="-quiroga-i"]');
  await expect(quiroga).toBeInViewport();
  await search.fill('nazareth');
  await search.press('Enter');
  await expect(page.locator('#selection-commune')).toHaveText('Localidad de Sumapaz');
  await expect(page.locator('.neighborhood-outline[data-selected="true"]')).toBeInViewport();
  await page.getByRole('button', { name: 'Ver todo Bogotá' }).click();
  await expect(quiroga).toBeInViewport();
});

for (const { city, name, areas, filter, area, division, credit = 'CC BY' } of [
  { city: 'cali', name: 'Cali', areas: 342, filter: 'Comuna 3 (15)', area: 'San Antonio', division: 'Comuna 3' },
  { city: 'medellin', name: 'Medellín', areas: 269, filter: 'Comuna 4 – Aranjuez (17)', area: 'Moravia', division: 'Comuna 4 – Aranjuez' },
  { city: 'barranquilla', name: 'Barranquilla', areas: 181, filter: 'Riomar (22)', area: 'Las Flores', division: 'Localidad Riomar' },
  { city: 'cartagena', name: 'Cartagena', areas: 181, filter: 'Localidad 1 – Historica y del Caribe Norte (75)', area: 'Getsemani', division: 'Localidad 1 – Historica y del Caribe Norte', credit: 'Planeación de Cartagena' },
  { city: 'bucaramanga', name: 'Bucaramanga', areas: 218, filter: 'Comuna 12 – Cabecera del Llano (14)', area: 'Cabecera del Llano', division: 'Comuna 12 – Cabecera del Llano', credit: 'Planeación de Bucaramanga' },
  { city: 'pereira', name: 'Pereira', areas: 472, filter: 'Cuba (9)', area: 'Cuba', division: 'Comuna Cuba', credit: 'SIGPER' },
  { city: 'ibague', name: 'Ibagué', areas: 468, filter: 'Comuna 1 (10)', area: 'La Pola', division: 'Comuna 1', credit: 'Cortolima' },
  { city: 'manizales', name: 'Manizales', areas: 114, filter: 'Comuna 1 – Atardeceres (10)', area: 'Chipre', division: 'Comuna 1 – Atardeceres', credit: 'Alcaldía de Manizales' },
]) {
  test(`${name} can be filtered, searched and opened from its static page, also at 320 px`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 740 });
    await page.goto(`/?ciudad=${city}`);
    await expect(page.locator('#result-count')).toHaveText(`${areas} áreas disponibles`);
    await expect(page.locator('.leaflet-overlay-pane .neighborhood-outline')).toHaveCount(areas);
    await expect(page.locator('.leaflet-control-attribution')).toContainText(credit);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const attribution = await page.locator('.leaflet-control-attribution').boundingBox();
    const sidebar = await page.locator('.sidebar').boundingBox();
    expect(attribution!.y + attribution!.height).toBeLessThanOrEqual(sidebar!.y + 1);
    await page.locator('#commune').selectOption({ label: filter });
    await page.getByRole('searchbox').fill(area);
    await page.locator('#results .result-button').first().click();
    await expect(page.locator('#selection-name')).toHaveText(area);
    await expect(page.locator('#selection-commune')).toHaveText(division);
    await expect(page.locator('.neighborhood-outline[data-selected="true"]')).toBeInViewport();
    await page.goto(`/${city}/`);
    await page.getByRole('link', { name: area, exact: true }).click();
    await page.getByRole('link', { name: `Ver ${area} en el mapa interactivo` }).click();
    await expect(page.locator('#selection-name')).toHaveText(area);
  });
}

test('a first visit chooses a city on the map of Colombia or from the list', async ({ page }) => {
  const downloads: string[] = [];
  page.on('request', (request) => { if (request.url().endsWith('.geojson')) downloads.push(request.url()); });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Elige tu ciudad' })).toBeVisible();
  await expect(page.locator('#city-list button')).toHaveCount(10);
  await expect(page.locator('.city-label')).toHaveCount(10);
  for (const label of await page.locator('.city-label').all()) await expect(label).toBeInViewport({ ratio: 1 });
  // The names must stay readable: no label covers another.
  const boxes = await Promise.all((await page.locator('.city-label').all()).map(async (label) => (await label.boundingBox())!));
  boxes.forEach((a, i) => boxes.slice(i + 1).forEach((b) => expect(
    a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true)));
  await expect(page.locator('.leaflet-control-attribution')).toContainText('OpenStreetMap');
  await expect(page.getByRole('searchbox')).toBeHidden();
  expect(downloads).toEqual([]);

  await page.locator('.city-label', { hasText: 'Cali' }).click();
  await expect(page).toHaveURL(/\?ciudad=cali$/);
  await expect(page.locator('#result-count')).toHaveText('342 áreas disponibles');
  await expect(page.locator('.city-label')).toHaveCount(0);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Elige tu ciudad' })).toBeVisible();
  await expect(page.locator('.neighborhood-outline')).toHaveCount(0);
  await page.locator('#city-list button', { hasText: 'Neiva' }).press('Enter');
  await expect(page).toHaveURL(/\?ciudad=neiva$/);
  await expect(page.locator('#city')).toBeFocused();
  await expect(page.locator('#results > li')).toHaveCount(266);
});

test('the list of cities fits a 320 px wide screen', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto('/');
  await expect(page.locator('#city-list button').first()).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
});

test('the root reopens the last chosen city, but Back and reload keep the map of Colombia', async ({ page }) => {
  await page.goto('/');
  await page.locator('#city-list button', { hasText: 'Cali' }).click();
  await expect(page).toHaveURL(/ciudad=cali/);
  await page.goBack();
  await expect(page.locator('#city-picker')).toBeVisible();
  await page.reload();
  await expect(page.locator('#city-picker')).toBeVisible();
  await page.goto('/neiva/');
  await page.goto('/');
  await expect(page.locator('#city')).toHaveValue('cali');
  await expect(page).toHaveURL(/ciudad=cali/);
  await page.goto('/neiva/');
  await page.getByRole('link', { name: 'Buscar en el mapa interactivo' }).click();
  await expect(page.locator('#city')).toHaveValue('neiva');
});
