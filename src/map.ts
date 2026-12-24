import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { CITIES } from './cities.ts';
import type { City } from './cities.ts';
import { geometryBounds } from './data.ts';
import type { Neighborhood, NeighborhoodCollection } from './data.ts';

const normalStyle: L.PathOptions = { color: '#245b9c', weight: 1, opacity: 0.7, fillColor: '#5489ae', fillOpacity: 0.1 };
const selectedStyle: L.PathOptions = { color: '#126b59', weight: 3, opacity: 1, fillColor: '#37a88b', fillOpacity: 0.3 };

const cityStyle: L.CircleMarkerOptions = { radius: 7, color: '#fff', weight: 2, opacity: 1, fillColor: '#167c68', fillOpacity: 1 };
const cityMinZoom = 9;
const countryMinZoom = 4;
const countryBounds = L.latLngBounds(CITIES.map(({ map }) => map.center));

/** Without an initial city, it opens on the map of the country. */
export function createNeighborhoodMap(
  initialCity: City | null, onSelect: (id: string) => void, onTileError: (failed: boolean) => void,
  onCity: (city: City) => void,
) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const animate = !reducedMotion.matches;
  const map = L.map('map', {
    zoomControl: false, minZoom: countryMinZoom, maxZoom: 19, zoomSnap: 0.5,
    zoomAnimation: animate, fadeAnimation: animate, markerZoomAnimation: animate,
  });
  map.attributionControl.setPrefix(false);
  // The view is set before adding the tiles, so none is requested for another place.
  if (initialCity) map.setView(initialCity.map.center, initialCity.map.zoom);
  else fitCountry(false);
  const tiles = L.tileLayer(import.meta.env.VITE_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: import.meta.env.VITE_TILE_ATTRIBUTION
      || '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    keepBuffer: 1,
    updateWhenIdle: true,
  }).addTo(map);
  // A failed tile shows the warning at once; it clears after a full view loads without failures.
  let tileFailed = false;
  tiles.on('loading', () => { tileFailed = false; });
  tiles.on('tileerror', () => { tileFailed = true; onTileError(true); });
  tiles.on('load', () => { if (!tileFailed) onTileError(false); });
  let outlineAttribution = '';

  const visible = L.featureGroup().addTo(map);
  const layers = new Map<string, L.Path>();
  let selectedId: string | null = null;
  let allBounds: L.LatLngBounds | null = null;

  let inCountry = false;
  const cityMarkers = L.layerGroup(CITIES.map((city) => {
    const label = document.createElement('span');
    label.textContent = city.name;
    const { label: direction } = city.map;
    const offset = { left: [-2, 0], right: [2, 0], top: [0, -2], bottom: [0, 2] }[direction] as L.PointTuple;
    return L.circleMarker(city.map.center, { ...cityStyle, className: 'city-marker' })
      .bindTooltip(label, { permanent: true, interactive: true, direction, offset, className: 'city-label' })
      .on('click', () => onCity(city));
  }));

  function fitCountry(animated: boolean) {
    const [x, y] = [90, 20];
    const size = map.getSize();
    if (size.x > 2 * x && size.y > 2 * y) map.fitBounds(countryBounds, { padding: [x, y], animate: animated, duration: 0.35 });
    // Without room, as before the first layout, Leaflet would zoom in to the maximum. A resize fits it later.
    else map.setView(countryBounds.getCenter(), 6, { animate: false });
  }

  /** Shows the available cities instead of the areas of one. */
  function setCountry() {
    inCountry = true;
    map.attributionControl.removeAttribution(outlineAttribution);
    visible.clearLayers();
    map.setMinZoom(countryMinZoom);
    fitCountry(false);
    cityMarkers.addTo(map);
  }

  /** Moves to a city and credits its source. Its outlines arrive later, with setData. */
  function setCity({ map: view, source }: City) {
    inCountry = false;
    cityMarkers.remove();
    allBounds = null;
    map.attributionControl.removeAttribution(outlineAttribution);
    outlineAttribution = `Contornos: <a href="${source.layerUrl}" target="_blank" rel="noopener noreferrer">${source.attribution}</a>`;
    map.attributionControl.addAttribution(outlineAttribution);
    map.setView(view.center, view.zoom, { animate: false });
    // After moving: raising the minimum first would zoom into the previous place.
    map.setMinZoom(cityMinZoom);
  }
  if (initialCity) setCity(initialCity);
  else setCountry();

  function setData(collection: NeighborhoodCollection) {
    visible.clearLayers();
    layers.clear();
    const group = L.geoJSON(collection, {
      style: { ...normalStyle, className: 'neighborhood-outline' },
      onEachFeature(feature, layer) {
        const neighborhood = feature as Neighborhood;
        const id = neighborhood.properties.id;
        const path = layer as L.Path;
        const tooltip = document.createElement('span');
        tooltip.textContent = neighborhood.properties.name;
        path.bindTooltip(tooltip, { sticky: true, className: 'neighborhood-tooltip', direction: 'top' });
        path.on('click', () => onSelect(id));
        path.on('mouseover', () => {
          if (id !== selectedId) path.setStyle({ weight: 2, fillOpacity: 0.22 });
        });
        path.on('mouseout', () => path.setStyle(id === selectedId ? selectedStyle : normalStyle));
        layers.set(id, path);
      },
    });
    // Mixed sectors can be far away: the whole city is framed by its neighborhoods, when it has any.
    const framed = collection.features.filter(({ properties }) => properties.sectorType !== 'mixto');
    allBounds = framed.length ? L.latLngBounds(framed.flatMap(({ geometry }) => geometryBounds(geometry))) : group.getBounds();
  }

  function setVisible(features: Neighborhood[], selection: string | null) {
    selectedId = selection;
    visible.clearLayers();
    for (const feature of features) {
      const layer = layers.get(feature.properties.id)!;
      layer.setStyle(feature.properties.id === selectedId ? selectedStyle : normalStyle);
      visible.addLayer(layer);
      const path = layer.getElement();
      if (path) {
        path.setAttribute('data-neighborhood-id', feature.properties.id);
        path.setAttribute('data-selected', String(feature.properties.id === selectedId));
        path.setAttribute('aria-hidden', 'true');
      }
    }
    if (selectedId) layers.get(selectedId)?.bringToFront();
  }

  function fit(feature?: Neighborhood) {
    if (inCountry) { fitCountry(animate); return; }
    const bounds = feature ? L.latLngBounds(geometryBounds(feature.geometry)) : allBounds;
    if (bounds?.isValid()) {
      // The first paint or a responsive layout can change the container after Leaflet initializes.
      map.invalidateSize({ pan: true, animate: false });
      map.fitBounds(bounds, { padding: [32, 48], maxZoom: feature ? 17 : 13.5, animate, duration: 0.35 });
    }
  }

  const resizeObserver = new ResizeObserver(() => {
    map.invalidateSize({ pan: true, animate: false });
    if (inCountry) fitCountry(false);
  });
  resizeObserver.observe(map.getContainer());

  return {
    setCity, setCountry, setData, setVisible, fit,
    zoomIn: () => map.zoomIn(),
    zoomOut: () => map.zoomOut(),
    retryTiles: () => { onTileError(false); tiles.redraw(); },
  };
}
