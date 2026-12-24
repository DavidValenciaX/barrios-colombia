import type { Polygon } from 'geojson';
import type { Neighborhood, NeighborhoodCollection, NeighborhoodProperties } from '../../src/data.ts';

/** A closed square inside the Neiva area whose lower left corner is at the given position. */
export function square(west = -75.3, south = 2.9, size = 0.01): Polygon {
  const [east, north] = [west + size, south + size];
  return { type: 'Polygon', coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]] };
}

export function makeNeighborhood(
  properties: Partial<NeighborhoodProperties> = {}, geometry: Neighborhood['geometry'] = square(),
): Neighborhood {
  const name = properties.name ?? 'Altico';
  return {
    type: 'Feature',
    properties: {
      id: 'altico', name, originalName: name.toUpperCase(), municipalityCode: '41001', city: 'Neiva',
      department: 'Huila', commune: 1, source: 'POT Neiva', approvalReference: null, sourceId: 1, ...properties,
    },
    geometry,
  };
}

export function makeCollection(...features: Neighborhood[]): NeighborhoodCollection {
  return { type: 'FeatureCollection', features };
}
