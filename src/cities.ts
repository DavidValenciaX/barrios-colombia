/** Everything that differs between cities. Pure data: the browser, the build and the scripts share it. */

export interface City {
  /** Path segment of its static pages and data files, and value of the "ciudad" parameter. */
  slug: string;
  name: string;
  /** Null for Bogotá, which does not belong to a department. */
  department: string | null;
  /** The city with its department, as shown in the interface. */
  place: string;
  /** The same, as written inside the title of a static page. */
  titlePlace: string;
  /** Small text next to the city name. */
  region: string;
  /** DIVIPOLA code. Area ids start with it, so a shared link tells its city. */
  code: string;
  /** Valid coordinates: west, south, east, north. */
  bounds: [number, number, number, number];
  /** How the city is divided; communes and "localidades" are numbered from 1 to count. */
  division: { singular: string; plural: string; count: number };
  /** Shown when an area has no division. */
  unassignedNote: string;
  searchExample: string;
  map: { center: [number, number]; zoom: number };
  source: {
    layerName: string;
    layerUrl: string;
    attribution: string;
    /** Follows the layer name in "Los contornos vienen de la capa pública …". */
    description: string;
    note: string;
    licenseUrl: string | null;
  };
}

export const NEIVA: City = {
  slug: 'neiva',
  name: 'Neiva',
  department: 'Huila',
  place: 'Neiva, Huila',
  titlePlace: 'Neiva (Huila)',
  region: 'Huila',
  code: '41001',
  bounds: [-75.7, 2.6, -74.9, 3.4],
  division: { singular: 'comuna', plural: 'comunas', count: 10 },
  unassignedNote: 'La fuente no asigna una comuna a esta área.',
  searchExample: 'Timanco, Las Granjas…',
  map: { center: [2.935, -75.278], zoom: 13 },
  source: {
    layerName: 'Barrios_Neiva',
    layerUrl: 'https://srvansvargweb.ansv.gov.co/server/rest/services/Hosted/MapaSiniestralidadNeiva/FeatureServer/4',
    attribution: 'ANSV / POT Neiva',
    description: 'de la Agencia Nacional de Seguridad Vial (ANSV); la mayoría identifica su origen como POT Neiva.',
    note: 'Las áreas pueden corresponder a barrios, etapas o urbanizaciones. Sus límites son una referencia y pueden diferir de la delimitación vigente. Los registros sin comuna permanecen identificados.',
    licenseUrl: null,
  },
};

export const BOGOTA: City = {
  slug: 'bogota',
  name: 'Bogotá',
  department: null,
  place: 'Bogotá, D. C.',
  titlePlace: 'Bogotá',
  region: 'Distrito Capital',
  code: '11001',
  bounds: [-74.46, 3.72, -73.98, 4.85],
  division: { singular: 'localidad', plural: 'localidades', count: 20 },
  unassignedNote: 'Esta área se reparte entre varias localidades o no coincide lo suficiente con una sola.',
  searchExample: 'Quiroga, La Carolina…',
  map: { center: [4.65, -74.11], zoom: 11 },
  source: {
    layerName: 'Sector catastral',
    layerUrl: 'https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services/catastro/sectorcatastral/MapServer/0',
    attribution: 'Catastro Bogotá (UAECD) / IDECA, CC BY 4.0',
    description: 'de la Unidad Administrativa Especial de Catastro Distrital (UAECD), publicada por IDECA con licencia CC BY 4.0.',
    note: 'Son los sectores catastrales urbanos y los mixtos, que son rurales con características urbanas; no se incluyen veredas. Pueden diferir de los barrios que reconoce cada comunidad. Los contornos están simplificados con una tolerancia cercana a un metro. La localidad se calcula superponiendo la capa oficial de localidades; si menos del 90 % del área cae en una sola, queda sin asignar.',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
  },
};

/** The first one is what the site root opens, as it did when it was the only city. */
export const CITIES: readonly City[] = [NEIVA, BOGOTA];

/** The city an area belongs to, by its DIVIPOLA code. */
export function cityByCode(code: string): City {
  const city = CITIES.find((candidate) => candidate.code === code);
  if (!city) throw new Error(`Unknown municipality code: ${code}`);
  return city;
}

/** The city a link opens: that of its area when the id tells it, then the "ciudad" parameter, then the default. */
export function cityFromUrl(currentUrl: string): City {
  const { searchParams } = new URL(currentUrl);
  const area = searchParams.get('barrio') ?? '';
  return CITIES.find(({ code }) => area.startsWith(`${code}-`))
    ?? CITIES.find(({ slug }) => slug === searchParams.get('ciudad'))
    ?? CITIES[0];
}
