"""Import the urban "barrios" of Cartagena (Planeación Distrital) without third-party Python dependencies.

The source has no code of its own for each area, so ids are built from the names.
"""

import concurrent.futures
import re
from collections import Counter

from publish import last_edit, make_feature, merge_parts, publish
from sync_bogota import ROMAN_TO_30, count_query, query
from sync_neiva import ROOT, check_complete, clean_text, display_name, fetch_json, slug

LAYER = "https://services5.arcgis.com/NH8goQnevWdS65Vx/arcgis/rest/services/F_DP_Barrios/FeatureServer/0"
ITEM = "https://www.arcgis.com/sharing/rest/content/items/1a46dd6e6dc4481ea45fc1cdf2791fe0?f=json"
CITY = {
    "slug": "cartagena", "name": "Cartagena", "department": "Bolívar", "code": "13001",
    "bounds": (-75.6, 10.2, -75.4, 10.5),
}
LOCALITY_COUNT = 3
TOLERANCE = 0.00001  # Degrees, about one meter: the API simplifies the outlines this much.


def read_locality(value):
    """The number and name of the localidad. The source writes "Locaidad 2" for the second one."""
    found = re.fullmatch(r"Local?idad ([0-9])\. (.+)", clean_text(value) or "")
    if not found or not 1 <= int(found[1]) <= LOCALITY_COUNT:
        raise ValueError(f"Unknown localidad: {value}")
    return int(found[1]), " ".join(found[2].split())


def main():
    query_url = query(LAYER, "1=1", orderByFields="FID", maxAllowableOffset=f"{TOLERANCE:.5f}")
    urls = [query_url, count_query(LAYER, "1=1"), f"{LAYER}?f=json", ITEM]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        collection, count, layer, item = list(pool.map(fetch_json, urls))
    check_complete(collection, count)

    areas, locality_names, categories = {}, {}, Counter()
    for feature in collection["features"]:
        source = feature.get("properties") or {}
        original_name = clean_text(source.get("Nombre_Ter"))
        if not original_name:
            raise ValueError("A source record has no name.")
        locality, locality_name = read_locality(source.get("Localidad"))
        if locality_names.setdefault(locality, locality_name) != locality_name:
            raise ValueError("A localidad has more than one name.")
        # Policarpa comes in two records: the area and a sliver of about 100 square meters.
        key = (original_name, locality, clean_text(source.get("Cod_ucg")))
        if key not in areas:
            categories[clean_text(source.get("Categoria_")) or "Sin especificar"] += 1
        areas.setdefault(key, {"source": clean_text(source.get("Fuente")), "parts": []})["parts"].append(
            feature.get("geometry"))
    features = [
        make_feature(
            CITY, source_id=None, slug=slug(original_name),
            name=display_name(original_name, ROMAN_TO_30), original_name=original_name,
            commune=locality, commune_name=locality_names[locality],
            source=area["source"], geometry=merge_parts(area["parts"]),
        ) for (original_name, locality, _), area in areas.items()
    ]
    publish(ROOT, CITY, features, {
        "publisher": "Secretaría de Planeación Distrital de Cartagena de Indias",
        "layerName": layer["name"], "layerUrl": LAYER, "queryUrl": query_url, "metadataUrl": ITEM,
        "serviceLastEditedAt": last_edit(layer), "license": clean_text(item.get("licenseInfo")),
        "sourceRecordCount": len(collection["features"]), "categoryCounts": dict(categories),
        "notes": [
            "Es la división del suelo urbano; los corregimientos y las islas quedan fuera.",
            "La fuente distingue barrios, urbanizaciones, zonas de crecimiento y otras áreas; se importan todas.",
            "Los registros con el mismo nombre, localidad y unidad comunera se unen en una sola área.",
            "La fuente no trae códigos: los identificadores se forman con el nombre, que no se repite.",
            f"La API simplifica los contornos con una tolerancia de {TOLERANCE:.5f} grados, cerca de un metro.",
            "Los nombres se presentan con mayúscula inicial; no se agregan tildes.",
            "La fecha de modificación del servicio no indica la fecha de la cartografía.",
        ],
    })


if __name__ == "__main__":
    main()
