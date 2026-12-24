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
  /** The label side keeps the names of nearby cities apart on the map of the country. */
  map: { center: [number, number]; zoom: number; label: 'left' | 'right' | 'top' | 'bottom' };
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
  map: { center: [2.935, -75.278], zoom: 13, label: 'right' },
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
  map: { center: [4.65, -74.11], zoom: 11, label: 'right' },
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
  map: { center: [3.419, -76.526], zoom: 12, label: 'left' },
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
  map: { center: [6.243, -75.574], zoom: 12, label: 'left' },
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
  map: { center: [10.985, -74.81], zoom: 12, label: 'right' },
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

export const CARTAGENA: City = {
  slug: 'cartagena',
  name: 'Cartagena',
  department: 'Bolívar',
  place: 'Cartagena, Bolívar',
  titlePlace: 'Cartagena (Bolívar)',
  region: 'Bolívar',
  code: '13001',
  bounds: [-75.6, 10.2, -75.4, 10.5],
  division: { singular: 'localidad', plural: 'localidades', count: 3, named: 'Localidad {number} – {name}' },
  unassignedNote: 'La fuente no asigna una localidad a esta área.',
  searchExample: 'Getsemaní, Manga…',
  map: { center: [10.372, -75.498], zoom: 12, label: 'left' },
  source: {
    layerName: 'F_DP_Barrios',
    layerUrl: 'https://services5.arcgis.com/NH8goQnevWdS65Vx/arcgis/rest/services/F_DP_Barrios/FeatureServer/0',
    attribution: 'Planeación de Cartagena',
    description: 'de la Secretaría de Planeación Distrital de Cartagena de Indias; la mayoría de los registros cita el POT de 2001 (Decreto 0977).',
    note: 'Es la división del suelo urbano: barrios, urbanizaciones y algunas zonas de crecimiento o industriales. No se incluyen los corregimientos ni las islas. Los límites son una referencia y pueden diferir de la delimitación vigente. Los contornos están simplificados con una tolerancia cercana a un metro.',
    licenseUrl: null,
  },
};

export const BUCARAMANGA: City = {
  slug: 'bucaramanga',
  name: 'Bucaramanga',
  department: 'Santander',
  place: 'Bucaramanga, Santander',
  titlePlace: 'Bucaramanga (Santander)',
  region: 'Santander',
  code: '68001',
  bounds: [-73.2, 7.05, -73.05, 7.2],
  division: { singular: 'comuna', plural: 'comunas', count: 17, named: 'Comuna {number} – {name}' },
  unassignedNote: 'Esta área se reparte entre varias comunas o no coincide lo suficiente con una sola.',
  searchExample: 'Cabecera del Llano, Mutis…',
  map: { center: [7.125, -73.132], zoom: 13, label: 'right' },
  source: {
    layerName: 'POT_Barrios',
    layerUrl: 'https://services6.arcgis.com/KmKGWMjOsgTLFBpe/arcgis/rest/services/POT_Barrios/FeatureServer/0',
    attribution: 'Planeación de Bucaramanga',
    description: 'de la Secretaría de Planeación de Bucaramanga, que tiene pendiente confirmar la fuente original y la vigencia de esta cartografía.',
    note: 'Solo cubre el municipio de Bucaramanga, no toda su área metropolitana. La comuna se calcula superponiendo la capa de comunas de la misma Secretaría; si menos del 90 % del área cae en una sola, queda sin asignar. Los nombres conservan la ortografía de la fuente. Los contornos están simplificados con una tolerancia cercana a un metro.',
    licenseUrl: null,
  },
};

export const PEREIRA: City = {
  slug: 'pereira',
  name: 'Pereira',
  department: 'Risaralda',
  place: 'Pereira, Risaralda',
  titlePlace: 'Pereira (Risaralda)',
  region: 'Risaralda',
  code: '66001',
  bounds: [-75.9, 4.7, -75.6, 4.9],
  division: { singular: 'comuna', plural: 'comunas', count: 19, named: 'Comuna {name}' },
  unassignedNote: 'La fuente no asigna una comuna a esta área.',
  searchExample: 'Cuba, Los Álamos…',
  map: { center: [4.806, -75.711], zoom: 13, label: 'left' },
  source: {
    layerName: 'Barrios del municipio de Pereira',
    layerUrl: 'https://services3.arcgis.com/Zdpg0E6lri7EggIc/arcgis/rest/services/Barrios_del_municipio_de_Pereira/FeatureServer/0',
    attribution: 'Alcaldía de Pereira (SIGPER)',
    description: 'de la Alcaldía de Pereira, publicada por su sistema de información geográfica (SIGPER).',
    note: 'Las áreas pueden corresponder a barrios, conjuntos, etapas o sectores. No se incluye el municipio de Dosquebradas. Los límites son una referencia y pueden diferir de la delimitación vigente. Los nombres conservan la ortografía de la fuente, que omite tildes y eñes.',
    licenseUrl: null,
  },
};

export const IBAGUE: City = {
  slug: 'ibague',
  name: 'Ibagué',
  department: 'Tolima',
  place: 'Ibagué, Tolima',
  titlePlace: 'Ibagué (Tolima)',
  region: 'Tolima',
  code: '73001',
  bounds: [-75.35, 4.35, -75.05, 4.5],
  division: { singular: 'comuna', plural: 'comunas', count: 13 },
  unassignedNote: 'Esta área se reparte entre varias comunas o no coincide lo suficiente con una sola.',
  searchExample: 'La Pola, Cádiz…',
  map: { center: [4.426, -75.199], zoom: 13, label: 'bottom' },
  source: {
    layerName: 'Barrios_Ibague',
    layerUrl: 'https://sia.cortolima.gov.co/arcgis/rest/services/Hosted/Barrios_de_Ibague/FeatureServer/0',
    attribution: 'Cortolima',
    description: 'de la Corporación Autónoma Regional del Tolima (Cortolima).',
    note: 'Las áreas pueden corresponder a barrios, urbanizaciones, conjuntos o instituciones. La fuente publica 46 áreas sin nombre, que no se incluyen. La comuna se calcula superponiendo la capa de comunas de la misma entidad; si menos del 90 % del área cae en una sola, queda sin asignar. Los contornos están simplificados con una tolerancia cercana a un metro.',
    licenseUrl: null,
  },
};

export const MANIZALES: City = {
  slug: 'manizales',
  name: 'Manizales',
  department: 'Caldas',
  place: 'Manizales, Caldas',
  titlePlace: 'Manizales (Caldas)',
  region: 'Caldas',
  code: '17001',
  bounds: [-75.6, 5.0, -75.4, 5.15],
  division: { singular: 'comuna', plural: 'comunas', count: 12, named: 'Comuna {number} – {name}' },
  unassignedNote: 'La fuente no asigna una comuna a esta área.',
  searchExample: 'Chipre, La Enea…',
  map: { center: [5.064, -75.487], zoom: 13, label: 'top' },
  source: {
    layerName: 'Límite de barrios Municipio de Manizales',
    layerUrl: 'https://sig.manizales.gov.co/wadmzl/rest/services/20_WEB/2021_consulta_catas_urbano_web/FeatureServer/1',
    attribution: 'Alcaldía de Manizales',
    description: 'de la Alcaldía de Manizales, que la presenta conforme a los Acuerdos Municipales 589 de 2004 y 1038 de 2019.',
    note: 'Son los barrios de las 12 comunas; no se incluyen los corregimientos. Los límites son una referencia y no reemplazan un concepto oficial. Los nombres conservan la ortografía de la fuente. Los contornos están simplificados con una tolerancia cercana a un metro.',
    licenseUrl: null,
  },
};

/** The first one is what a link to an area without a city opens, as it did when it was the only city. The rest are in alphabetical order. */
export const CITIES: readonly City[] = [
  NEIVA, BARRANQUILLA, BOGOTA, BUCARAMANGA, CALI, CARTAGENA, IBAGUE, MANIZALES, MEDELLIN, PEREIRA,
];

/** The city an area belongs to, by its DIVIPOLA code. */
export function cityByCode(code: string): City {
  const city = CITIES.find((candidate) => candidate.code === code);
  if (!city) throw new Error(`Unknown municipality code: ${code}`);
  return city;
}

/**
 * The city a link opens: that of its area when the id tells it, then the "ciudad" parameter. An area
 * with an unknown id opens the default city, and an address with neither, the map of the country: null.
 */
export function cityFromUrl(currentUrl: string): City | null {
  const { searchParams } = new URL(currentUrl);
  const area = searchParams.get('barrio');
  return CITIES.find(({ code }) => area?.startsWith(`${code}-`))
    ?? CITIES.find(({ slug }) => slug === searchParams.get('ciudad'))
    ?? (area ? CITIES[0] : null);
}
