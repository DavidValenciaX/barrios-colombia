import type { Feature, FeatureCollection, MultiPolygon, Polygon, Position } from 'geojson';
import { CITIES, cityByCode, NEIVA } from './cities.ts';
import type { City } from './cities.ts';

export interface NeighborhoodProperties {
  id: string;
  name: string;
  originalName: string;
  municipalityCode: string;
  city: string;
  department: string;
  /** Number of the commune or "localidad". Barranquilla's are not numbered by the source: theirs is only internal. */
  commune: number | null;
  /** Only for cities whose divisions are known by name. */
  communeName?: string | null;
  source: string | null;
  approvalReference: string | null;
  sourceId: number | string;
  /** "mixto" is rural land with urban features (Bogotá); "institucional", a university, a park… (Medellín). */
  sectorType?: 'urbano' | 'mixto' | 'institucional';
}

export type Neighborhood = Feature<Polygon | MultiPolygon, NeighborhoodProperties>;
export type NeighborhoodCollection = FeatureCollection<Polygon | MultiPolygon, NeighborhoodProperties>;
export type CommuneFilter = 'all' | 'unassigned' | number;

export interface DatasetMetadata {
  publisher: string;
  layerName: string;
  layerUrl: string;
  retrievedAt: string;
  cartographyDate: string | null;
  /** Last update of the dataset its publisher declares; not the date of the cartography. */
  datasetUpdatedAt?: string | null;
  license: string | null;
  featureCount: number;
  unassignedCommuneCount: number;
  sha256: string;
}

/** A problem with the dataset itself: retrying the download will not fix it. */
export class DataError extends Error {
  override name = 'DataError';
}

const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

export function normalize(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ').trim();
}

export function searchNeighborhoods(
  features: Neighborhood[], query: string, commune: CommuneFilter = 'all',
): Neighborhood[] {
  const normalized = normalize(query);
  const tokens = normalized.split(' ').filter(Boolean);
  const score = (name: string): number => name === normalized ? 0 : name.startsWith(normalized) ? 1 : 2;
  return features.filter(({ properties }) => {
    if (commune === 'unassigned' && properties.commune !== null) return false;
    if (typeof commune === 'number' && properties.commune !== commune) return false;
    const name = normalize(properties.name);
    return tokens.every((token) => name.includes(token));
  }).sort((a, b) => {
    const rank = normalized ? score(normalize(a.properties.name)) - score(normalize(b.properties.name)) : 0;
    return rank || collator.compare(a.properties.name, b.properties.name) || collator.compare(a.properties.id, b.properties.id);
  });
}

export function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

type Division = Pick<NeighborhoodProperties, 'commune' | 'communeName' | 'municipalityCode'>;

/** "Comuna 6", "Comuna 4 – Aranjuez", "Localidad de Suba" or "Comuna sin asignar", in the terms of the area's city. */
export function communeLabel({ commune, communeName, municipalityCode }: Division): string {
  const { singular, named } = cityByCode(municipalityCode).division;
  if (commune === null) return `${capitalize(singular)} sin asignar`;
  return named && communeName
    ? named.replace('{number}', String(commune)).replace('{name}', () => communeName)
    : `${capitalize(singular)} ${commune}`;
}

/** The division where the context already says what it is: only its name, unless people also use its number. */
export function communeShortLabel(properties: Division): string {
  const { named } = cityByCode(properties.municipalityCode).division;
  return properties.communeName && !named?.includes('{number}') ? properties.communeName : communeLabel(properties);
}

/** A URL path segment for a name: lower case, without accents, words joined by hyphens. */
export function slugify(value: string): string {
  return normalize(value).replace(/ /g, '-');
}

/**
 * The slug of each area's static page, keyed by id. Names that would share a slug keep it
 * with their source id appended, so every page keeps the same address between builds.
 * A mixed sector never affects the slug of a neighborhood: those were published first.
 */
export function neighborhoodSlugs(features: readonly Neighborhood[]): Map<string, string> {
  const counts = new Map<string, number>();
  const mixed = new Map<string, number>();
  for (const { properties } of features) {
    const slug = slugify(properties.name);
    const group = properties.sectorType === 'mixto' ? mixed : counts;
    group.set(slug, (group.get(slug) ?? 0) + 1);
  }
  return new Map(features.map(({ properties }) => {
    const slug = slugify(properties.name) || String(properties.sourceId);
    const shared = properties.sectorType === 'mixto' ? counts.has(slug) || mixed.get(slug)! > 1 : counts.get(slug)! > 1;
    return [properties.id, shared ? `${slug}-${properties.sourceId}` : slug];
  }));
}

/** The path of an area's static page, relative to the site root. */
export function neighborhoodPath(city: City, slug: string): string {
  return `${city.slug}/${slug}/`;
}

/** Links to areas of the default city leave it out, so they stay as they were before there were others. */
export function selectedUrl(currentUrl: string, city: City, id: string | null): URL {
  const url = new URL(currentUrl);
  if (id && city === CITIES[0]) url.searchParams.delete('ciudad');
  else url.searchParams.set('ciudad', city.slug);
  if (id) url.searchParams.set('barrio', id);
  else url.searchParams.delete('barrio');
  return url;
}

/** The search and commune a browser history entry restores. The URL only carries the selected area. */
export interface FilterState {
  query: string;
  commune: string;
}

/** Reads filters saved in history.state; anything missing or unknown falls back to no filter. */
export function readFilterState(state: unknown, communes: readonly string[]): FilterState {
  const saved = (state && typeof state === 'object' ? state : {}) as Record<string, unknown>;
  return {
    query: typeof saved.query === 'string' ? saved.query : '',
    commune: typeof saved.commune === 'string' && communes.includes(saved.commune) ? saved.commune : 'all',
  };
}

/** Formats the snapshot date for Colombia, or returns null when the metadata value is not a valid date. */
export function formatRetrievedAt(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat('es-CO', { dateStyle: 'long', timeZone: 'America/Bogota' }).format(date);
}

function ringArea(ring: Position[]): number {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [longitude, latitude] = ring[i];
    const [nextLongitude, nextLatitude] = ring[i + 1];
    sum += (nextLongitude - longitude) * Math.PI / 180
      * (2 + Math.sin(latitude * Math.PI / 180) + Math.sin(nextLatitude * Math.PI / 180));
  }
  return Math.abs(sum * 6371008.8 ** 2 / 2);
}

export function areaHectares(geometry: Polygon | MultiPolygon): number {
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  return polygons.reduce((total, rings) => {
    const [outer, ...holes] = rings;
    return total + Math.max(0, ringArea(outer) - holes.reduce((area, hole) => area + ringArea(hole), 0));
  }, 0) / 10000;
}

export function geometryBounds(geometry: Polygon | MultiPolygon): [[number, number], [number, number]] {
  let south = Infinity, west = Infinity, north = -Infinity, east = -Infinity;
  const polygons = geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  for (const polygon of polygons) for (const ring of polygon) for (const [lng, lat] of ring) {
    south = Math.min(south, lat);
    west = Math.min(west, lng);
    north = Math.max(north, lat);
    east = Math.max(east, lng);
  }
  return [[south, west], [north, east]];
}

export function validateCollection(value: unknown, city: City = NEIVA): asserts value is NeighborhoodCollection {
  const data = value as NeighborhoodCollection | null;
  const [west, south, east, north] = city.bounds;
  if (!data || data.type !== 'FeatureCollection' || !Array.isArray(data.features) || !data.features.length) {
    throw new DataError('El archivo de barrios está vacío o tiene un formato inválido.');
  }
  const ids = new Set<string>();
  for (const feature of data.features) {
    const properties = feature?.properties;
    if (feature?.type !== 'Feature' || !properties
      || typeof properties.id !== 'string' || !properties.id.trim()
      || typeof properties.name !== 'string' || !properties.name.trim()
      || ids.has(properties.id) || !['Polygon', 'MultiPolygon'].includes(feature.geometry?.type)) {
      throw new DataError('Hay un barrio sin nombre, con identificador repetido o sin contorno.');
    }
    if (properties.commune !== null && (!Number.isInteger(properties.commune)
      || properties.commune < 1 || properties.commune > city.division.count)) {
      throw new DataError(`La ${city.division.singular} de un barrio no es válida.`);
    }
    const polygons = feature.geometry.type === 'Polygon' ? [feature.geometry.coordinates] : feature.geometry.coordinates;
    if (!Array.isArray(polygons) || !polygons.length) throw new DataError('Hay un contorno vacío.');
    for (const polygon of polygons) {
      if (!Array.isArray(polygon) || !polygon.length) throw new DataError('Hay un contorno vacío.');
      for (const ring of polygon) {
        if (!Array.isArray(ring) || ring.length < 4) throw new DataError('Hay un contorno abierto o incompleto.');
        // Positions are checked first so a malformed one is reported, not dereferenced.
        for (const position of ring) {
          if (!Array.isArray(position) || position.length < 2
            || !Number.isFinite(position[0]) || !Number.isFinite(position[1])
            || position[0] < west || position[0] > east || position[1] < south || position[1] > north) {
            throw new DataError(`Hay coordenadas fuera del área de ${city.name}.`);
          }
        }
        if (ring[0][0] !== ring.at(-1)![0] || ring[0][1] !== ring.at(-1)![1]) {
          throw new DataError('Hay un contorno abierto o incompleto.');
        }
      }
    }
    ids.add(properties.id);
  }
}
