"""Import the "barrios" of Barranquilla (Alcaldía / datos.gov.co) without third-party Python dependencies.

The source has no code of its own for each area, so ids are built from the names, which are unique.
"""

import concurrent.futures
import urllib.parse
from datetime import datetime, timezone

from publish import make_feature, publish
from sync_neiva import ROOT, check_complete, clean_text, display_name, fetch_json, slug

DATASET = "https://www.datos.gov.co/d/qui6-qeux"
RESOURCE = "https://www.datos.gov.co/resource/qui6-qeux"
METADATA = "https://www.datos.gov.co/api/views/qui6-qeux.json"
LIMIT = 5000
CITY = {
    "slug": "barranquilla", "name": "Barranquilla", "department": "Atlántico", "code": "08001",
    "bounds": (-74.95, 10.88, -74.72, 11.13),
}
# As the source writes them. It does not number them: this order is only internal, so do not change it.
LOCALITIES = ["Metropolitana", "Norte - Centro Historico", "Riomar", "Suroccidente", "Suroriental"]


def read_locality(value):
    """The number of the localidad, or None when the source gives none or several."""
    name = clean_text(value)
    if name is None or "," in name:
        return None
    if name not in LOCALITIES:
        raise ValueError(f"Unknown localidad: {name}")
    return LOCALITIES.index(name) + 1


def main():
    query_url = f"{RESOURCE}.geojson?" + urllib.parse.urlencode({"$limit": LIMIT, "$order": ":id"})
    count_url = f"{RESOURCE}.json?" + urllib.parse.urlencode({"$select": "count(*) as count"})
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        collection, count, view = list(pool.map(fetch_json, [query_url, count_url, METADATA]))
    # Socrata writes numbers as text.
    check_complete(collection, {"count": int(count[0]["count"])})

    features, unnamed = [], 0
    for feature in collection["features"]:
        source = feature.get("properties") or {}
        original_name = clean_text(source.get("nombre"))
        if not original_name:
            unnamed += 1
            continue
        locality = read_locality(source.get("localidad"))
        features.append(make_feature(
            CITY, source_id=None, slug=slug(original_name),
            name=display_name(original_name), original_name=original_name,
            commune=locality, commune_name=LOCALITIES[locality - 1] if locality else None,
            source="Alcaldía de Barranquilla, según el POT", geometry=feature.get("geometry"),
        ))
    updated = view.get("rowsUpdatedAt")
    license_info = view.get("license") or {}
    publish(ROOT, CITY, features, {
        "publisher": "Alcaldía Distrital de Barranquilla",
        "layerName": view["name"], "layerUrl": DATASET, "queryUrl": query_url, "metadataUrl": METADATA,
        "datasetUpdatedAt": datetime.fromtimestamp(updated, timezone.utc).date().isoformat() if updated else None,
        "license": clean_text(license_info.get("name")),
        "licenseUrl": clean_text(license_info.get("termsLink")),
        "unnamedOmittedCount": unnamed,
        "notes": [
            "Se omiten las áreas que la fuente publica sin nombre.",
            "La fuente ubica algunas áreas en varias localidades o en ninguna: quedan sin asignar.",
            "La fuente no trae códigos: los identificadores se forman con el nombre, que no se repite.",
            "Los nombres se presentan con mayúscula inicial; no se agregan tildes.",
            "Esta copia adaptada se distribuye con la misma licencia del original.",
        ],
    })


if __name__ == "__main__":
    main()
