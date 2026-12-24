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
  division: {
    singular: string;
    plural: string;
    count: number;
    /** How a division with a name is called; "{number}" and "{name}" are replaced. */
    named?: string;
  };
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
    /** What this copy changed, as open licenses ask to state. Follows "Los datos se usan con esta licencia; ". */
    changes?: string;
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
  division: { singular: 'localidad', plural: 'localidades', count: 20, named: 'Localidad de {name}' },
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
    changes: 'se adaptaron los nombres y se simplificaron los contornos.',
  },
};

export const CALI: City = {
  slug: 'cali',
  name: 'Cali',
  department: 'Valle del Cauca',
  place: 'Cali, Valle del Cauca',
  titlePlace: 'Cali (Valle del Cauca)',
  region: 'Valle del Cauca',
  code: '76001',
  bounds: [-76.75, 3.25, -76.4, 3.6],
  division: { singular: 'comuna', plural: 'comunas', count: 22 },
  unassignedNote: 'La fuente no asigna una comuna a esta área.',
  searchExample: 'San Antonio, Granada…',
  map: { center: [3.419, -76.526], zoom: 12 },
  source: {
    layerName: 'Divipola: Barrios y Sectores',
    layerUrl: 'https://datos.cali.gov.co/dataset/servicio-wms-barrios-de-cali',
    attribution: 'Planeación de Cali (IDESC), CC BY',
    description: 'del Departamento Administrativo de Planeación de Santiago de Cali, publicada por la IDESC con licencia CC BY.',
    note: 'Es la división del suelo urbano adoptada por el Acuerdo 0636 de 2026, con barrios y sectores; no se incluyen los corregimientos ni sus veredas. Los límites son una referencia y no reemplazan un concepto oficial.',
    licenseUrl: 'https://www.opendefinition.org/licenses/cc-by',
    changes: 'solo se redondearon las coordenadas.',
  },
};

export const MEDELLIN: City = {
  slug: 'medellin',
  name: 'Medellín',
  department: 'Antioquia',
  place: 'Medellín, Antioquia',
  titlePlace: 'Medellín (Antioquia)',
  region: 'Antioquia',
  code: '05001',
  bounds: [-75.75, 6.1, -75.45, 6.4],
  division: { singular: 'comuna', plural: 'comunas', count: 16, named: 'Comuna {number} – {name}' },
  unassignedNote: 'La fuente no asigna una comuna a esta área.',
  searchExample: 'Laureles, Manrique…',
  map: { center: [6.243, -75.574], zoom: 12 },
  source: {
    layerName: 'Barrios y Veredas (Mapa de Referencia)',
    layerUrl: 'https://www.medellin.gov.co/geomedellin/datosAbiertos/234',
    attribution: 'Distrito de Medellín – GeoMedellín, CC BY-SA 4.0',
    description: 'del Distrito Especial de Ciencia, Tecnología e Innovación de Medellín – GeoMedellín. Dato proporcionado por el Departamento Administrativo de Planeación, con licencia CC BY-SA 4.0.',
    note: 'Son los barrios de las 16 comunas; no se incluyen los corregimientos, con sus veredas y cabeceras urbanas. La fuente cuenta entre los barrios algunas áreas institucionales, como universidades y parques. Los contornos están simplificados con una tolerancia cercana a un metro.',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/deed.es',
    changes: 'se simplificaron los contornos. Esta adaptación se distribuye con la misma licencia.',
  },
};

export const BARRANQUILLA: City = {
  slug: 'barranquilla',
  name: 'Barranquilla',
  department: 'Atlántico',
  place: 'Barranquilla, Atlántico',
  titlePlace: 'Barranquilla (Atlántico)',
  region: 'Atlántico',
  code: '08001',
  bounds: [-74.95, 10.88, -74.72, 11.13],
  division: { singular: 'localidad', plural: 'localidades', count: 5, named: 'Localidad {name}' },
  unassignedNote: 'La fuente ubica esta área en varias localidades o en ninguna.',
  searchExample: 'El Prado, Rebolo…',
  map: { center: [10.985, -74.81], zoom: 12 },
  source: {
    layerName: 'Barrios de Barranquilla según POT',
    layerUrl: 'https://www.datos.gov.co/d/qui6-qeux',
    attribution: 'Alcaldía de Barranquilla, CC BY-SA 4.0',
    description: 'de la Alcaldía Distrital de Barranquilla, publicada en datos.gov.co con licencia CC BY-SA 4.0.',
    note: 'La fuente publica ocho áreas sin nombre, que no se incluyen. Los límites y los nombres de las localidades son los de esa capa y pueden diferir de la delimitación vigente.',
    licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/deed.es',
    changes: 'se adaptaron los nombres, se redondearon las coordenadas y se omitieron las áreas sin nombre. Esta adaptación se distribuye con la misma licencia.',
  },
};

/** The first one is what the site root opens, as it did when it was the only city. The rest are in alphabetical order. */
export const CITIES: readonly City[] = [NEIVA, BARRANQUILLA, BOGOTA, CALI, MEDELLIN];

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
