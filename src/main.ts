import './style.css';
import { areaHectares, communeLabel, DataError, formatRetrievedAt, neighborhoodPath, neighborhoodSlugs, readFilterState, searchNeighborhoods, selectedUrl, validateCollection } from './data.ts';
import type { CommuneFilter, DatasetMetadata, FilterState, Neighborhood } from './data.ts';
import { hydrateIcons, icon, neighborhoodThumbnail } from './icons.ts';
import { createNeighborhoodMap } from './map.ts';

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`Missing interface element: ${id}`);
  return node as T;
}

hydrateIcons();

const search = el<HTMLInputElement>('search');
const commune = el<HTMLSelectElement>('commune');
const results = el<HTMLUListElement>('results');
const selection = el('selection');
const clearSearch = el<HTMLButtonElement>('clear-search');
const sourcesDialog = el<HTMLDialogElement>('sources-dialog');
const shareDialog = el<HTMLDialogElement>('share-dialog');
const numberFormat = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 });

let features: Neighborhood[] = [];
let slugs = new Map<string, string>();
let filtered: Neighborhood[] = [];
let selected: Neighborhood | null = null;
let toastTimer: ReturnType<typeof setTimeout>;
let saveFiltersTimer: ReturnType<typeof setTimeout> | undefined;
let loading = false;

const neighborhoodMap = createNeighborhoodMap(
  (id) => selectNeighborhood(id, { focus: false }),
  (failed) => { el('tile-error').hidden = !failed; },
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
  const url = selectedUrl(window.location.href, id);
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
    button.setAttribute('aria-label', `${feature.properties.name}, ${communeLabel(feature.properties.commune)}. Mostrar contorno`);
    button.append(neighborhoodThumbnail(feature));
    const text = document.createElement('span');
    text.className = 'result-text';
    const name = document.createElement('strong');
    name.textContent = feature.properties.name;
    const subtitle = document.createElement('span');
    subtitle.textContent = communeLabel(feature.properties.commune);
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
  document.title = selected ? `${selected.properties.name} | barrios-colombia` : 'barrios-colombia — Encuentra tu lugar en Neiva';
  if (selected) {
    const properties = selected.properties;
    el('selection-name').textContent = properties.name;
    el('selection-commune').textContent = communeLabel(properties.commune);
    el('selection-area').textContent = `${numberFormat.format(areaHectares(selected.geometry))} ha`;
    el('selection-source').textContent = properties.source || 'Sin especificar';
    el('selection-quality').hidden = properties.commune !== null;
    el<HTMLButtonElement>('share').setAttribute('aria-label', `Copiar enlace de ${properties.name}`);
    const pageLink = el<HTMLAnchorElement>('selection-page');
    pageLink.href = `${import.meta.env.BASE_URL}${neighborhoodPath(slugs.get(properties.id)!)}`;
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

function showMetadata(metadata: DatasetMetadata | null) {
  el('source-count').textContent = `${features.length} áreas; ${features.filter((f) => f.properties.commune === null).length} sin comuna asignada`;
  const retrievedAt = formatRetrievedAt(metadata?.retrievedAt);
  if (retrievedAt) el('source-date').textContent = retrievedAt;
  el('source-license').textContent = metadata?.license || 'No especificada en los metadatos';
}

async function loadData() {
  if (loading) return;
  loading = true;
  search.disabled = true;
  commune.disabled = true;
  el('loading-error').hidden = true;
  el('empty-state').hidden = true;
  el('result-count').textContent = 'Cargando barrios…';
  results.setAttribute('aria-busy', 'true');
  try {
    const [collection, rawMetadata] = await Promise.all([
      fetchJson('data/neiva.geojson'), fetchJson('data/neiva.meta.json').catch(() => null),
    ]);
    validateCollection(collection);
    const metadata = rawMetadata as DatasetMetadata | null;
    if (metadata && metadata.featureCount !== collection.features.length) {
      throw new DataError('Los datos y su ficha de procedencia no corresponden a la misma versión.');
    }
    features = collection.features;
    slugs = neighborhoodSlugs(features);
    commune.replaceChildren(new Option('Todas las comunas', 'all'));
    for (let i = 1; i <= 10; i++) {
      const count = features.filter(({ properties }) => properties.commune === i).length;
      if (count) commune.add(new Option(`Comuna ${i} (${count})`, String(i)));
    }
    const unassigned = features.filter(({ properties }) => properties.commune === null).length;
    if (unassigned) commune.add(new Option(`Sin comuna asignada (${unassigned})`, 'unassigned'));
    neighborhoodMap.setData(collection);
    showMetadata(metadata);
    applyUrl();
  } catch (error) {
    // Never leave half-loaded data usable next to the error message.
    features = [];
    filtered = [];
    selected = null;
    neighborhoodMap.setVisible([], null);
    el('results-section').hidden = false;
    selection.hidden = true;
    results.replaceChildren();
    el('loading-error').hidden = false;
    el('result-count').textContent = 'Datos no disponibles';
    el('loading-error-message').textContent = error instanceof DataError
      ? `La copia de barrios no es válida: ${error.message}`
      : 'No pudimos leer la copia de barrios de Neiva. Revisa tu conexión y vuelve a intentarlo.';
  } finally {
    loading = false;
    search.disabled = features.length === 0;
    commune.disabled = features.length === 0;
    results.removeAttribute('aria-busy');
  }
}

search.addEventListener('input', filtersChanged);
commune.addEventListener('change', filtersChanged);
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
el('reset-map').addEventListener('click', () => { resetFilters(); });
el('zoom-in').addEventListener('click', neighborhoodMap.zoomIn);
el('zoom-out').addEventListener('click', neighborhoodMap.zoomOut);
el('retry-tiles').addEventListener('click', neighborhoodMap.retryTiles);
el('retry-data').addEventListener('click', () => { void loadData(); });
el('share').addEventListener('click', async () => {
  if (!selected) return;
  const url = selectedUrl(window.location.href, selected.properties.id).href;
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
  if (sourcesDialog.open || shareDialog.open) return;
  const target = event.target as HTMLElement;
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) && !target.isContentEditable) {
    event.preventDefault(); search.focus();
  }
  if (event.key === 'Escape') {
    if (search.value) { search.value = ''; filtersChanged(); search.focus(); }
    else if (selected) { clearSelection(); render(); neighborhoodMap.fit(); search.focus(); }
  }
});
window.addEventListener('popstate', () => { if (features.length) applyUrl(); });

void loadData();
