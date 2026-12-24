"""Import the "barrios" and sectors of Cali (Planeación / IDESC) without third-party Python dependencies."""

import concurrent.futures
import re
import urllib.parse
from collections import Counter

from publish import make_feature, publish
from sync_neiva import ROOT, check_complete, clean_text, fetch_json, slug

SERVICE = "https://ws-idesc.cali.gov.co/geoserver/wfs"
LAYER = "dapm:pdt_dpa_barrios_sectores"
DATASET = "https://datos.cali.gov.co/dataset/servicio-wms-barrios-de-cali"
DATASET_API = "https://datos.cali.gov.co/api/3/action/package_show?id=servicio-wms-barrios-de-cali"
CITY = {
    "slug": "cali", "name": "Cali", "department": "Valle del Cauca", "code": "76001",
    "bounds": (-76.75, 3.25, -76.4, 3.6),
}
COMMUNE_COUNT = 22
CATEGORIES = {"Barrio", "Sector"}


def main():
    query_url = f"{SERVICE}?" + urllib.parse.urlencode({
        "service": "WFS", "version": "2.0.0", "request": "GetFeature", "typeNames": LAYER,
        "outputFormat": "application/json", "srsName": "EPSG:4326",
    })
    with concurrent.futures.ThreadPoolExecutor(max_workers=2) as pool:
        collection, dataset = list(pool.map(fetch_json, [query_url, DATASET_API]))
    # GeoServer reports the total next to the records it returned.
    check_complete(collection, {"count": collection.get("numberMatched")})

    features, categories = [], Counter()
    for feature in collection["features"]:
        source = feature.get("properties") or {}
        original_name = clean_text(source.get("barnombre"))
        if not original_name:
            raise ValueError("A source record has no name.")
        source_id = clean_text(source.get("barcodigo")) or ""
        commune = clean_text(source.get("barcomuna")) or ""
        # The first two digits of the code are the commune.
        if not re.fullmatch(r"[0-9]{4}", source_id) or source_id[:2] != commune:
            raise ValueError("A source record has an invalid code or a different commune than its code.")
        if not 1 <= int(commune) <= COMMUNE_COUNT:
            raise ValueError("A source record has an invalid commune.")
        if source.get("barcategor") not in CATEGORIES:
            raise ValueError("A source record is neither a barrio nor a sector.")
        categories[source["barcategor"]] += 1
        features.append(make_feature(
            CITY, source_id=source_id, slug=slug(original_name),
            name=" ".join(original_name.split()), original_name=original_name,
            commune=int(commune), commune_name=None,
            source="Planeación de Cali (IDESC), Acuerdo 0636 de 2026", geometry=feature.get("geometry"),
        ))
    package = dataset.get("result") or {}
    publish(ROOT, CITY, features, {
        "publisher": "Departamento Administrativo de Planeación de Santiago de Cali (IDESC)",
        "layerName": "Divipola: Barrios y Sectores", "layerUrl": DATASET, "queryUrl": query_url,
        "metadataUrl": DATASET_API,
        "datasetUpdatedAt": (clean_text(package.get("metadata_modified")) or "")[:10] or None,
        "license": clean_text(package.get("license_title")),
        "licenseUrl": clean_text(package.get("license_url")),
        "categoryCounts": dict(categories),
        "notes": [
            "La división fue adoptada mediante el Acuerdo 0636 de 2026 (Divipola) y cubre el suelo urbano.",
            "La fuente distingue barrios y sectores; se importan ambos.",
            "Los nombres se conservan como los escribe la fuente.",
        ],
    })


if __name__ == "__main__":
    main()
