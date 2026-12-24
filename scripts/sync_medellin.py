"""Import Medellín's urban "barrios" (Planeación / GeoMedellín) without third-party Python dependencies."""

import concurrent.futures
import json
import re
import urllib.parse

from publish import make_feature, publish
from sync_neiva import ROOT, check_complete, clean_text, fetch_json, slug

LAYER = "https://www.medellin.gov.co/servidormapas/rest/services/ServiciosCiudad/CartografiaBase/MapServer/9"
# "Barrios y Veredas (Mapa de Referencia)" in the city's catalogue: it declares the license the layer omits.
RECORD = "https://www.medellin.gov.co/giscatalogacion/srv/api/records/61a04bc9-2991-4495-8491-7f18f40a2972"
CITY = {
    "slug": "medellin", "name": "Medellín", "department": "Antioquia", "code": "05001",
    "bounds": (-75.75, 6.1, -75.45, 6.4),
}
COMMUNE_COUNT = 16
# Subtype 1 is "barrio" and 2, "vereda". The communes leave out the five rural "corregimientos" (50 to 90).
WHERE = (
    "subtipo_barriovereda = 1 AND limitecomunacorregimientoid IN ("
    + ",".join(f"'{number:02}'" for number in range(1, COMMUNE_COUNT + 1)) + ")"
)
TOLERANCE = 0.00001  # Degrees, about one meter: the API simplifies the outlines this much.


def read_license(record):
    """The license and its address, or two empty values when the record stops declaring it."""
    found = re.search(r"(CC BY[ -]SA) (https://creativecommons\.org/[^\s\"\\]+)", json.dumps(record))
    return found.groups() if found else (None, None)


def main():
    query_url = f"{LAYER}/query?" + urllib.parse.urlencode({
        "where": WHERE, "outFields": "*", "outSR": 4326, "returnGeometry": "true",
        "orderByFields": "objectid", "maxAllowableOffset": f"{TOLERANCE:.5f}", "f": "geojson",
    })
    count_url = f"{LAYER}/query?" + urllib.parse.urlencode({"where": WHERE, "returnCountOnly": "true", "f": "pjson"})
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        collection, count, record = list(pool.map(fetch_json, [query_url, count_url, RECORD]))
    check_complete(collection, count)

    features, commune_names = [], {}
    for feature in collection["features"]:
        source = feature.get("properties") or {}
        original_name = clean_text(source.get("nombre"))
        commune_name = clean_text(source.get("nombre_comuna_corregimiento"))
        if not original_name or not commune_name:
            raise ValueError("A source record has no name or no commune name.")
        # objectid may change between publications of the layer; the code does not.
        source_id = clean_text(source.get("codigo")) or ""
        if not re.fullmatch(r"[0-9]{4}|Inst_[0-9]{1,2}", source_id):
            raise ValueError("A source record has no valid code.")
        code = clean_text(source.get("limitecomunacorregimientoid")) or ""
        commune = int(code) if re.fullmatch(r"[0-9]{2}", code) else 0
        if not 1 <= commune <= COMMUNE_COUNT or commune_names.setdefault(commune, commune_name) != commune_name:
            raise ValueError("A source record has an invalid commune.")
        source_id = source_id.lower().replace("_", "-")
        features.append(make_feature(
            CITY, source_id=source_id, slug=slug(original_name),
            name=" ".join(original_name.split()), original_name=original_name,
            commune=commune, commune_name=commune_name,
            source="Alcaldía de Medellín (GeoMedellín)", geometry=feature.get("geometry"),
            sector_type="institucional" if source_id.startswith("inst-") else None,
        ))
    license_name, license_url = read_license(record)
    publish(ROOT, CITY, features, {
        "publisher": "Departamento Administrativo de Planeación de Medellín",
        "layerName": "Barrios y Veredas (Mapa de Referencia)", "layerUrl": LAYER, "queryUrl": query_url,
        "metadataUrl": RECORD, "license": license_name, "licenseUrl": license_url,
        "institutionalAreaCount": sum("sectorType" in f["properties"] for f in features),
        "notes": [
            "Se incluyen los barrios de las 16 comunas; los cinco corregimientos, con sus cabeceras urbanas, "
            "veredas y áreas de expansión, quedan fuera.",
            "La fuente incluye entre los barrios áreas institucionales, como universidades y parques (códigos Inst).",
            f"La API simplifica los contornos con una tolerancia de {TOLERANCE:.5f} grados, cerca de un metro.",
            "La licencia viene de la ficha del conjunto en el catálogo geográfico de la Alcaldía.",
            "Los nombres se conservan como los escribe la fuente.",
        ],
    })


if __name__ == "__main__":
    main()
