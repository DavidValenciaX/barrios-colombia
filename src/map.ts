import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { City } from './cities.ts';
import { geometryBounds } from './data.ts';
import type { Neighborhood, NeighborhoodCollection } from './data.ts';

const normalStyle: L.PathOptions = { color: '#245b9c', weight: 1, opacity: 0.7, fillColor: '#5489ae', fillOpacity: 0.1 };
const selectedStyle: L.PathOptions = { color: '#126b59', weight: 3, opacity: 1, fillColor: '#37a88b', fillOpacity: 0.3 };

export function createNeighborhoodMap(
  initialCity: City, onSelect: (id: string) => void, onTileError: (failed: boolean) => void,
) {
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const animate = !reducedMotion.matches;
  const map = L.map('map', {
    zoomControl: false, minZoom: 9, maxZoom: 19, zoomSnap: 0.5,
    zoomAnimation: animate, fadeAnimation: animate, markerZoomAnimation: animate,
  });
  map.attributionControl.setPrefix(false);
  // The view is set before adding the tiles, so none is requested for another city.
  map.setView(initialCity.map.center, initialCity.map.zoom);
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

  /** Moves to a city and credits its source. Its outlines arrive later, with setData. */
  function setCity({ map: view, source }: City) {
    map.attributionControl.removeAttribution(outlineAttribution);
    outlineAttribution = `Contornos: <a href="${source.layerUrl}" target="_blank" rel="noopener noreferrer">${source.attribution}</a>`;
    map.attributionControl.addAttribution(outlineAttribution);
    map.setView(view.center, view.zoom, { animate: false });
  }
  setCity(initialCity);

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
    const bounds = feature ? L.latLngBounds(geometryBounds(feature.geometry)) : allBounds;
    if (bounds?.isValid()) {
      // The first paint or a responsive layout can change the container after Leaflet initializes.
      map.invalidateSize({ pan: true, animate: false });
      map.fitBounds(bounds, { padding: [32, 48], maxZoom: feature ? 17 : 13.5, animate, duration: 0.35 });
    }
  }

  const resizeObserver = new ResizeObserver(() => map.invalidateSize({ pan: true, animate: false }));
  resizeObserver.observe(map.getContainer());

  return {
    setCity, setData, setVisible, fit,
    zoomIn: () => map.zoomIn(),
    zoomOut: () => map.zoomOut(),
    retryTiles: () => { onTileError(false); tiles.redraw(); },
  };
}
