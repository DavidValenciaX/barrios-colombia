import './style.css';
import { CITIES, cityFromUrl } from './cities.ts';
import type { City } from './cities.ts';
import { areaHectares, capitalize, communeLabel, communeShortLabel, DataError, formatRetrievedAt, neighborhoodPath, neighborhoodSlugs, readFilterState, searchNeighborhoods, selectedUrl, validateCollection } from './data.ts';
import type { CommuneFilter, DatasetMetadata, FilterState, Neighborhood, NeighborhoodCollection } from './data.ts';
import { hydrateIcons, icon, neighborhoodThumbnail } from './icons.ts';
import { createNeighborhoodMap } from './map.ts';

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing interface element: ${id}`);
  return node as T;
}

hydrateIcons();

const search = el<HTMLInputElement>('search');
const citySelect = el<HTMLSelectElement>('city');
const commune = el<HTMLSelectElement>('commune');
const results = el<HTMLUListElement>('results');
const selection = el('selection');
const clearSearch = el<HTMLButtonElement>('clear-search');
const sourcesDialog = el<HTMLDialogElement>('sources-dialog');
const shareDialog = el<HTMLDialogElement>('share-dialog');
const numberFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });

interface Dataset { collection: NeighborhoodCollection; metadata: DatasetMetadata | null }

const LAST_CITY_KEY = 'last-city';

// Storage can be blocked by the browser; the site then works as if no city had been chosen.
function rememberCity({ slug }: City) {
  try { window.localStorage.setItem(LAST_CITY_KEY, slug); } catch { /* Not remembered. */ }
}

function rememberedCity(): City | undefined {
  try {
    const saved = window.localStorage.getItem(LAST_CITY_KEY);
    return CITIES.find(({ slug }) => slug === saved);
  } catch { return undefined; }
}

/**
 * Points a new visit without a city in its address at the last one chosen. An entry with state was
 * already in use, so reloading it keeps the city it had.
 */
function restoreLastCity() {
  const { searchParams } = new URL(window.location.href);
  if (searchParams.has('ciudad') || searchParams.has('barrio') || window.history.state !== null) return;
  const last = rememberedCity();
  if (last) window.history.replaceState(null, '', selectedUrl(window.location.href, last, null));
}

restoreLastCity();
const initialCity = cityFromUrl(window.location.href);
/** The city on screen or, on the map of the country, the last one that was. */
let city = initialCity ?? CITIES[0];
/** Whether the map of the country is on screen, to choose a city. */
let choosingCity = initialCity === null;
/** Cities already downloaded in this visit. */
const datasets = new Map<City, Dataset>();
let features: Neighborhood[] = [];
let slugs = new Map<string, string>();
let filtered: Neighborhood[] = [];
let selected: Neighborhood | null = null;
let toastTimer: ReturnType<typeof setTimeout>;
let saveFiltersTimer: ReturnType<typeof setTimeout> | undefined;
let loading = false;
/** Identifies the latest load: an earlier one that finishes late is ignored. */
let loadId = 0;

const neighborhoodMap = createNeighborhoodMap(
  initialCity,
  (id) => selectNeighborhood(id, { focus: false }),
  (failed) => { el('tile-error').hidden = !failed; },
  (next) => changeCity(next),
);

function notify(message: string) {
  clearTimeout(toastTimer);
  const toast = el('toast');
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = setTimeout(() => { toast.hidden = true; }, 3400);
}

function filterState(): FilterState {
  return { query: search.value, commune: commune.value };
}

/** Stores the current filters in the current history entry so Back and Forward can restore them. */
function saveFilters() {
  clearTimeout(saveFiltersTimer);
  saveFiltersTimer = undefined;
  window.history.replaceState(filterState(), '', window.location.href);
}

// Typing is saved after a pause: some browsers throttle replaceState when it runs on every key.
function scheduleSaveFilters() {
  clearTimeout(saveFiltersTimer);
  saveFiltersTimer = setTimeout(saveFilters, 400);
}

/**
 * Points the URL at a selection. A new entry carries the current filters; the entry left behind
 * keeps the filters it already stored, so going back returns to it exactly as it was.
 */
function updateUrl(id: string | null, replace = false) {
  const url = selectedUrl(window.location.href, city, id);
  clearTimeout(saveFiltersTimer);
  saveFiltersTimer = undefined;
  if (replace || url.href === window.location.href) window.history.replaceState(filterState(), '', url);
  else window.history.pushState(filterState(), '', url);
}

function renderResults() {
  const fragment = document.createDocumentFragment();
  for (const feature of filtered) {
    const item = document.createElement('li');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'result-button';
    button.dataset.id = feature.properties.id;
    button.setAttribute('aria-label', `${feature.properties.name}, ${communeLabel(feature.properties)}. Mostrar contorno`);
    button.append(neighborhoodThumbnail(feature));
    const text = document.createElement('span');
    text.className = 'result-text';
    const name = document.createElement('strong');
    name.textContent = feature.properties.name;
    const subtitle = document.createElement('span');
    subtitle.textContent = communeLabel(feature.properties);
    text.append(name, subtitle);
    const arrow = document.createElement('span');
    arrow.className = 'result-arrow icon';
    arrow.innerHTML = icon('chevron');
    button.append(text, arrow);
    item.append(button);
    fragment.append(item);
  }
  results.replaceChildren(fragment);
}

function render() {
  filtered = searchNeighborhoods(features, search.value, commune.value === 'all' || commune.value === 'unassigned'
    ? commune.value as CommuneFilter : Number(commune.value));
  clearSearch.hidden = !search.value;
  document.querySelector<HTMLElement>('.search-shortcut')!.hidden = Boolean(search.value);
  const activeFilter = Boolean(search.value.trim()) || commune.value !== 'all';
  el('result-count').textContent = activeFilter
    ? `${filtered.length} ${filtered.length === 1 ? 'resultado' : 'resultados'}`
    : `${features.length} áreas disponibles`;
  el('empty-state').hidden = filtered.length > 0;
  el('results-section').hidden = selected !== null;
  selection.hidden = selected === null;
  el('map-tip').hidden = Boolean(selected) || activeFilter;
  renderResults();
  neighborhoodMap.setVisible(filtered, selected?.properties.id || null);
  document.title = selected ? `${selected.properties.name} | barrios-colombia` : `barrios-colombia — Encuentra tu lugar en ${city.name}`;
  if (selected) {
    const properties = selected.properties;
    el('selection-name').textContent = properties.name;
    el('selection-commune').textContent = communeLabel(properties);
    el('selection-area').textContent = `${numberFormat.format(areaHectares(selected.geometry))} ha`;
    el('selection-source').textContent = properties.source || 'Sin especificar';
    el('selection-quality').hidden = properties.commune !== null;
    el<HTMLButtonElement>('share').setAttribute('aria-label', `Copiar enlace de ${properties.name}`);
    const pageLink = el<HTMLAnchorElement>('selection-page');
    pageLink.href = `${import.meta.env.BASE_URL}${neighborhoodPath(city, slugs.get(properties.id)!)}`;
    pageLink.setAttribute('aria-label', `Ver la ficha de ${properties.name}`);
  }
}

function selectNeighborhood(id: string, options: { focus?: boolean; history?: boolean } = {}) {
  const feature = features.find(({ properties }) => properties.id === id);
  if (!feature) return;
  if (options.history !== false) {
    // The filters did not change with this selection: record them on the entry being left.
    saveFilters();
    updateUrl(id);
  }
  selected = feature;
  render();
  neighborhoodMap.fit(feature);
  if (options.focus !== false) el('selection-name').focus({ preventScroll: true });
}

function clearSelection() {
  selected = null;
  updateUrl(null);
}

function filtersChanged() {
  // Leaving a selection by typing adds an entry, so Back still returns to that neighborhood.
  if (selected) clearSelection();
  else scheduleSaveFilters();
  render();
}

function resetFilters() {
  search.value = '';
  commune.value = 'all';
  clearSelection();
  render();
  neighborhoodMap.fit();
}

function applyUrl() {
  const id = new URL(window.location.href).searchParams.get('barrio');
  clearTimeout(saveFiltersTimer);
  saveFiltersTimer = undefined;
  const saved = readFilterState(window.history.state, [...commune.options].map((option) => option.value));
  search.value = saved.query;
  commune.value = saved.commune;
  selected = null;
  if (id && features.some(({ properties }) => properties.id === id)) {
    selectNeighborhood(id, { history: false, focus: false });
  } else {
    if (id) { updateUrl(null, true); notify('Ese barrio no está en esta versión. Puedes buscarlo por su nombre.'); }
    render();
    neighborhoodMap.fit();
  }
}

async function fetchJson(path: string): Promise<unknown> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}${path}`, { signal: controller.signal });
    if (!response.ok) throw new Error(`No se pudo cargar ${path} (${response.status}).`);
    return await response.json();
  } finally {
    clearTimeout(timeout);
  }
}

/** Switches between the list of cities and the search inside one. */
function showView() {
  el('app').toggleAttribute('data-country', choosingCity);
  for (const id of ['city-picker', 'country-place']) el(id).hidden = !choosingCity;
  for (const id of ['search-form', 'results-section', 'city-indicator', 'sources-trigger', 'city-page', 'city-place', 'map-legend']) {
    el(id).hidden = choosingCity;
  }
  const skipLink = el<HTMLAnchorElement>('skip-link');
  skipLink.href = choosingCity ? '#city-picker' : '#search';
  skipLink.textContent = choosingCity ? 'Ir a la lista de ciudades' : 'Ir al buscador de barrios';
  el('map').setAttribute('aria-label', `Mapa interactivo. También puedes ${choosingCity ? 'elegir una ciudad en la lista' : 'seleccionar un barrio con el buscador'}.`);
}

function showCountry() {
  showView();
  el('map-tip').hidden = true;
  el('map-section').setAttribute('aria-label', 'Mapa de Colombia con las ciudades disponibles');
  for (const attribute of ['aria-label', 'title']) el('reset-map').setAttribute(attribute, 'Ver todas las ciudades');
  document.title = 'barrios-colombia — Encuentra tu barrio en el mapa';
}

/** Writes the texts that depend on the city, marked in the page with data-city-text. */
function showCity() {
  showView();
  const { division, source } = city;
  const texts: Record<string, string> = {
    name: city.name,
    place: city.place,
    region: city.region,
    search: `Buscar un barrio de ${city.name}`,
    division: capitalize(division.singular),
    list: `Lista de barrios de ${city.name}`,
    unassigned: city.unassignedNote,
    empty: `Prueba con una parte del nombre o cambia la ${division.singular}. La fuente puede no incluir todos los sectores.`,
    layer: source.layerName,
    source: source.description,
    note: source.note,
  };
  for (const node of document.querySelectorAll<HTMLElement>('[data-city-text]')) {
    node.textContent = texts[node.dataset.cityText!];
  }
  citySelect.value = city.slug;
  search.placeholder = city.searchExample;
  el('map-section').setAttribute('aria-label', `Mapa de los barrios de ${city.name}`);
  for (const attribute of ['aria-label', 'title']) el('reset-map').setAttribute(attribute, `Ver todo ${city.name}`);
  el<HTMLAnchorElement>('city-page').href = `${import.meta.env.BASE_URL}${city.slug}/`;
  el<HTMLAnchorElement>('source-link').href = source.layerUrl;
  const licenseLink = el<HTMLAnchorElement>('source-license-link');
  licenseLink.hidden = !source.licenseUrl;
  if (source.licenseUrl) licenseLink.href = source.licenseUrl;
}

/** Leaves no area usable while there is no data for the current city. */
function clearData() {
  features = [];
  filtered = [];
  selected = null;
  neighborhoodMap.setVisible([], null);
  el('results-section').hidden = false;
  selection.hidden = true;
  results.replaceChildren();
}

/** Replaces the city on screen with the one the address already points to. */
function openCity(next: City) {
  city = next;
  choosingCity = false;
  loading = false;
  clearData();
  showCity();
  neighborhoodMap.setCity(city);
  void loadData();
}

/** Returns to the map of the country, which the address already points to. */
function openCountry() {
  choosingCity = true;
  // A download still pending must not write over this view.
  loadId++;
  loading = false;
  clearData();
  showCountry();
  neighborhoodMap.setCountry();
}

function changeCity(next: City) {
  rememberCity(next);
  // The entry left behind keeps its city and filters, so Back returns to it.
  saveFilters();
  search.value = '';
  commune.value = 'all';
  window.history.pushState(filterState(), '', selectedUrl(window.location.href, next, null));
  openCity(next);
}

async function fetchDataset({ slug }: City): Promise<{ collection: unknown; metadata: DatasetMetadata | null }> {
  const [collection, metadata] = await Promise.all([
    fetchJson(`data/${slug}.geojson`), fetchJson(`data/${slug}.meta.json`).catch(() => null),
  ]);
  return { collection, metadata: metadata as DatasetMetadata | null };
}

/** Lists the divisions that have areas: by number, or by name when the city names them. */
function fillCommunes() {
  const { singular, plural } = city.division;
  const counts = new Map<number, { label: string; count: number }>();
  let unassigned = 0;
  for (const { properties } of features) {
    if (properties.commune === null) { unassigned++; continue; }
    const entry = counts.get(properties.commune) ?? { label: communeShortLabel(properties), count: 0 };
    entry.count++;
    counts.set(properties.commune, entry);
  }
  commune.replaceChildren(new Option(`Todas las ${plural}`, 'all'));
  const collator = new Intl.Collator('es', { numeric: true });
  for (const [number, { label, count }] of [...counts].sort(([, a], [, b]) => collator.compare(a.label, b.label))) {
    commune.add(new Option(`${label} (${count})`, String(number)));
  }
  if (unassigned) commune.add(new Option(`Sin ${singular} asignada (${unassigned})`, 'unassigned'));
}

function showMetadata(metadata: DatasetMetadata | null) {
  el('source-count').textContent = `${features.length} áreas; ${features.filter((f) => f.properties.commune === null).length} sin ${city.division.singular} asignada`;
  el('source-date').textContent = formatRetrievedAt(metadata?.retrievedAt) ?? 'Sin fecha disponible';
  // A date without time is read at noon, so the time zone cannot move it to the day before.
  const updatedAt = formatRetrievedAt(metadata?.datasetUpdatedAt && `${metadata.datasetUpdatedAt}T12:00:00Z`);
  el('source-cartography').textContent = `No especificada por la fuente${updatedAt ? `; conjunto actualizado el ${updatedAt}` : ''}`;
  el('source-license').textContent = metadata?.license || 'No especificada en los metadatos';
}

async function loadData() {
  if (loading) return;
  loading = true;
  const id = ++loadId;
  const target = city;
  search.disabled = true;
  commune.disabled = true;
  el('loading-error').hidden = true;
  el('empty-state').hidden = true;
  el('result-count').textContent = 'Cargando barrios…';
  results.setAttribute('aria-busy', 'true');
  try {
    const { collection, metadata } = datasets.get(target) ?? await fetchDataset(target);
    if (id !== loadId) return;
    validateCollection(collection, target);
    if (metadata && metadata.featureCount !== collection.features.length) {
      throw new DataError('Los datos y su ficha de procedencia no corresponden a la misma versión.');
    }
    datasets.set(target, { collection, metadata });
    features = collection.features;
    slugs = neighborhoodSlugs(features);
    fillCommunes();
    neighborhoodMap.setData(collection);
    showMetadata(metadata);
    applyUrl();
  } catch (error) {
    if (id !== loadId) return;
    // Never leave half-loaded data usable next to the error message.
    clearData();
    el('loading-error').hidden = false;
    el('result-count').textContent = 'Datos no disponibles';
    el('loading-error-message').textContent = error instanceof DataError
      ? `La copia de barrios no es válida: ${error.message}`
      : `No pudimos leer la copia de barrios de ${target.name}. Revisa tu conexión y vuelve a intentarlo.`;
  } finally {
    if (id === loadId) {
      loading = false;
      search.disabled = features.length === 0;
      commune.disabled = features.length === 0;
      results.removeAttribute('aria-busy');
    }
  }
}

search.addEventListener('input', filtersChanged);
commune.addEventListener('change', filtersChanged);
citySelect.addEventListener('change', () => changeCity(CITIES.find(({ slug }) => slug === citySelect.value)!));
el('search-form').addEventListener('submit', (event) => {
  event.preventDefault();
  if (filtered[0]) selectNeighborhood(filtered[0].properties.id);
});
clearSearch.addEventListener('click', () => { search.value = ''; filtersChanged(); search.focus(); });
search.addEventListener('keydown', (event) => {
  if (event.key === 'ArrowDown') { event.preventDefault(); results.querySelector<HTMLButtonElement>('button')?.focus(); }
});
results.addEventListener('click', (event) => {
  const button = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-id]');
  if (button?.dataset.id) selectNeighborhood(button.dataset.id);
});
results.addEventListener('keydown', (event) => {
  if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
  const buttons = [...results.querySelectorAll<HTMLButtonElement>('button')];
  const current = buttons.indexOf(document.activeElement as HTMLButtonElement);
  if (current < 0) return;
  event.preventDefault();
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
    : (current + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
  buttons[next]?.focus();
});
el('close-selection').addEventListener('click', () => {
  const previousId = selected?.properties.id;
  clearSelection();
  render();
  neighborhoodMap.fit();
  results.querySelector<HTMLButtonElement>(`[data-id="${previousId}"]`)?.focus({ preventScroll: true });
});
el('reset-filters').addEventListener('click', () => { resetFilters(); search.focus(); });
el('reset-map').addEventListener('click', () => {
  if (choosingCity) neighborhoodMap.fit();
  else resetFilters();
});
el('zoom-in').addEventListener('click', neighborhoodMap.zoomIn);
el('zoom-out').addEventListener('click', neighborhoodMap.zoomOut);
el('retry-tiles').addEventListener('click', neighborhoodMap.retryTiles);
el('retry-data').addEventListener('click', () => { void loadData(); });
el('share').addEventListener('click', async () => {
  if (!selected) return;
  const url = selectedUrl(window.location.href, city, selected.properties.id).href;
  try {
    await navigator.clipboard.writeText(url);
    notify('Enlace copiado. Listo para compartir.');
  } catch {
    el<HTMLInputElement>('share-url').value = url;
    shareDialog.showModal();
    el<HTMLInputElement>('share-url').select();
  }
});
for (const trigger of document.querySelectorAll<HTMLButtonElement>('[data-open-sources]')) {
  trigger.addEventListener('click', () => sourcesDialog.showModal());
}
for (const dialog of [sourcesDialog, shareDialog]) {
  dialog.querySelector('[data-close-dialog]')!.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
document.addEventListener('keydown', (event) => {
  if (choosingCity || sourcesDialog.open || shareDialog.open) return;
  const target = event.target as HTMLElement;
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) && !target.isContentEditable) {
    event.preventDefault(); search.focus();
  }
  if (event.key === 'Escape') {
    if (search.value) { search.value = ''; filtersChanged(); search.focus(); }
    else if (selected) { clearSelection(); render(); neighborhoodMap.fit(); search.focus(); }
  }
});
window.addEventListener('popstate', () => {
  const next = cityFromUrl(window.location.href);
  if (!next) {
    clearTimeout(saveFiltersTimer);
    // The skip link also gets here, with the country already on screen.
    if (!choosingCity) openCountry();
  } else if (next !== city || choosingCity) {
    clearTimeout(saveFiltersTimer);
    openCity(next);
  } else if (features.length) applyUrl();
});

const citiesByName = [...CITIES].sort((a, b) => a.name.localeCompare(b.name, 'es'));
citySelect.replaceChildren(...citiesByName.map(({ slug, name }) => new Option(name, slug)));
el('city-list').replaceChildren(...citiesByName.map((option) => {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'result-button';
  button.dataset.city = option.slug;
  const pin = document.createElement('span');
  pin.className = 'place-pin icon';
  pin.innerHTML = icon('pin');
  const text = document.createElement('span');
  text.className = 'result-text';
  const name = document.createElement('strong');
  name.textContent = option.name;
  const region = document.createElement('span');
  region.textContent = option.region;
  text.append(name, region);
  const arrow = document.createElement('span');
  arrow.className = 'result-arrow icon';
  arrow.innerHTML = icon('chevron');
  button.append(pin, text, arrow);
  button.addEventListener('click', () => {
    changeCity(option);
    // The list is gone, and the search is not ready until the data arrives.
    citySelect.focus();
  });
  item.append(button);
  return item;
}));

if (choosingCity) showCountry();
else {
  showCity();
  void loadData();
}
