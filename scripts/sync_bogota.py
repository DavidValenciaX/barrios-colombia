"""Import Bogotá's urban and mixed cadastral sectors (UAECD / IDECA) without third-party Python dependencies.

The sector layer does not say which "localidad" each sector belongs to. It is calculated by
overlaying the official layer of localidades, and left empty when no single one holds nearly all
of the sector.
"""

import concurrent.futures
import hashlib
import json
import re
import urllib.parse
from collections import Counter
from datetime import datetime, timezone

from sync_neiva import (
    ROMAN, ROOT, check_complete, clean_text, display_name, fetch_json, is_integer, slug,
    validate_and_round_geometry, write_atomically,
)

SERVICES = "https://serviciosgis.catastrobogota.gov.co/arcgis/rest/services"
SECTORS = f"{SERVICES}/catastro/sectorcatastral/MapServer/0"
LOCALITIES = f"{SERVICES}/ordenamientoterritorial/localidad/MapServer/0"
DATASET = "https://datosabiertos.bogota.gov.co/api/3/action/package_show?id=sector-catastral"

CODE = "11001"
BOUNDS = (-74.46, 3.72, -73.98, 4.85)
# SCATIPO: urban ones are "barrios" and mixed ones, rural land with urban features. 1, "veredas", is left out.
SECTOR_TYPES = {0: "urbano", 2: "mixto"}
TOLERANCE = 0.00001  # Degrees, about one meter: the API simplifies the outlines this much.
LOCALITY_COUNT = 20
MINIMUM_SHARE = 0.9
SCAN_LINES = 60
# San Bernardino XXV, Juan XXIII…
ROMAN_TO_30 = {tens + units for tens in ("", "X", "XX") for units in ROMAN}


def query(layer, where, **extra):
    params = {
        "where": where, "outFields": "*", "outSR": 4326, "returnGeometry": "true",
        "orderByFields": "OBJECTID", "f": "geojson", **extra,
    }
    return f"{layer}/query?{urllib.parse.urlencode(params)}"


def count_query(layer, where):
    return f"{layer}/query?{urllib.parse.urlencode({'where': where, 'returnCountOnly': 'true', 'f': 'pjson'})}"


def edges(geometry):
    """Every non-horizontal side of every ring, holes included: the even-odd rule sorts them out."""
    polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
    return [
        (a[0], a[1], b[0], b[1]) for polygon in polygons for ring in polygon
        for a, b in zip(ring, ring[1:]) if a[1] != b[1]
    ]


def spans(sides, latitude):
    """The stretches of a parallel inside the shape, as (west, east) pairs."""
    crossings = sorted(
        x1 + (latitude - y1) * (x2 - x1) / (y2 - y1)
        for x1, y1, x2, y2 in sides if (y1 > latitude) != (y2 > latitude)
    )
    return list(zip(crossings[::2], crossings[1::2]))


def locality_shares(geometry, localities):
    """The approximate share of the area inside each localidad, measured along parallels."""
    sides = edges(geometry)
    south = min(min(side[1], side[3]) for side in sides)
    north = max(max(side[1], side[3]) for side in sides)
    nearby = {}
    for number, locality_sides in localities.items():
        near = [s for s in locality_sides if min(s[1], s[3]) <= north and max(s[1], s[3]) >= south]
        if near:
            nearby[number] = near
    total = 0
    shares = Counter()
    for i in range(SCAN_LINES):
        latitude = south + (i + 0.5) * (north - south) / SCAN_LINES
        inside = spans(sides, latitude)
        total += sum(east - west for west, east in inside)
        for number, near in nearby.items():
            for west, east in spans(near, latitude):
                shares[number] += sum(max(0, min(east, e) - max(west, w)) for w, e in inside)
    return {number: share / total for number, share in shares.items() if share}


def assign_locality(shares):
    """The localidad with nearly all of the area, or None: a divided sector is not guessed."""
    number, share = max(shares.items(), key=lambda item: item[1], default=(None, 0))
    return number if share >= MINIMUM_SHARE else None


def read_localities(collection):
    names, sides = {}, {}
    for feature in collection["features"]:
        source = feature.get("properties") or {}
        name = clean_text(source.get("LOCNOMBRE"))
        code = clean_text(source.get("LOCCLOCALI")) or ""
        number = int(code) if re.fullmatch(r"[0-9]+", code) else 0
        if not name or not 1 <= number <= LOCALITY_COUNT or number in names:
            raise ValueError("A localidad has no name or an invalid or repeated number.")
        names[number] = display_name(name)
        sides[number] = edges(validate_and_round_geometry(feature.get("geometry"), BOUNDS))
    if len(names) != LOCALITY_COUNT:
        raise ValueError("The layer of localidades is incomplete.")
    return names, sides


def main():
    where = f"SCATIPO IN ({','.join(map(str, SECTOR_TYPES))})"
    query_url = query(SECTORS, where, maxAllowableOffset=f"{TOLERANCE:.5f}")
    localities_url = query(LOCALITIES, "1=1")
    urls = [
        query_url, count_query(SECTORS, where), f"{SECTORS}?f=pjson",
        localities_url, count_query(LOCALITIES, "1=1"), DATASET,
    ]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        collection, count, layer, locality_collection, locality_count, dataset = list(pool.map(fetch_json, urls))

    check_complete(collection, count)
    check_complete(locality_collection, locality_count)
    names, sides = read_localities(locality_collection)

    features = []
    for feature in collection["features"]:
        source = feature.get("properties") or {}
        original_name = clean_text(source.get("SCANOMBRE"))
        if not original_name:
            raise ValueError("A source record has no name.")
        # OBJECTID may change between publications of the layer; the cadastral code does not.
        source_id = clean_text(source.get("SCACODIGO")) or ""
        if not re.fullmatch(r"[0-9]{6}", source_id):
            raise ValueError("A source record has no valid cadastral code.")
        if not is_integer(source.get("SCATIPO")) or source["SCATIPO"] not in SECTOR_TYPES:
            raise ValueError("The source returned a sector that is neither urban nor mixed.")
        identifier = f"{CODE}-{source_id}-{slug(original_name)}"
        geometry = validate_and_round_geometry(feature.get("geometry"), BOUNDS)
        locality = assign_locality(locality_shares(geometry, sides))
        features.append({
            "type": "Feature",
            "id": identifier,
            "properties": {
                "id": identifier,
                "name": display_name(original_name, ROMAN_TO_30),
                "originalName": original_name,
                "municipalityCode": CODE,
                "city": "Bogotá",
                "department": "Bogotá, D. C.",
                "commune": locality,
                "communeName": names.get(locality),
                "source": "Catastro Distrital (UAECD)",
                "approvalReference": None,
                "sourceId": source_id,
                "sectorType": SECTOR_TYPES[source["SCATIPO"]],
            },
            "geometry": geometry,
        })
    if len({feature["properties"]["sourceId"] for feature in features}) != len(features):
        raise ValueError("Duplicate cadastral codes; review the source before importing.")
    features.sort(key=lambda feature: feature["id"])
    serialized = json.dumps(
        {"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":"),
    ) + "\n"
    digest = hashlib.sha256(serialized.encode("utf-8")).hexdigest()
    package = dataset.get("result") or {}
    meta = {
        "city": "Bogotá", "department": "Bogotá, D. C.", "municipalityCode": CODE,
        "publisher": "Unidad Administrativa Especial de Catastro Distrital (UAECD)",
        "layerName": layer["name"], "layerUrl": SECTORS, "queryUrl": query_url,
        "localitiesUrl": localities_url, "metadataUrl": DATASET,
        "retrievedAt": datetime.now(timezone.utc).isoformat(),
        "datasetUpdatedAt": clean_text(package.get("inf_citation_date")),
        "cartographyDate": None,
        "license": clean_text(package.get("license_title")),
        "licenseUrl": clean_text(package.get("license_url")),
        "coordinateSystem": "WGS84 (EPSG:4326)", "featureCount": len(features),
        "unassignedCommuneCount": sum(f["properties"]["commune"] is None for f in features),
        "sectorTypeCounts": dict(Counter(f["properties"]["sectorType"] for f in features)),
        "geometryCounts": dict(Counter(f["geometry"]["type"] for f in features)),
        "sha256": digest,
        "notes": [
            "Se incluyen los sectores catastrales urbanos y mixtos; los rurales (veredas) quedan fuera.",
            "Los sectores catastrales no equivalen a un conteo certificado de barrios oficiales vigentes.",
            f"La API simplifica los contornos con una tolerancia de {TOLERANCE:.5f} grados, cerca de un metro.",
            "La localidad no viene en la capa: se calcula por superposición con la capa oficial de localidades "
            f"y queda sin asignar si ninguna contiene al menos el {MINIMUM_SHARE:.0%} del área.".replace("90%", "90 %"),
            "Los nombres se presentan con mayúscula inicial; no se agregan tildes.",
        ],
    }
    output = ROOT / "public" / "data"
    output.mkdir(parents=True, exist_ok=True)
    # Everything is validated before either published file is replaced.
    write_atomically([
        (output / "bogota.geojson", serialized),
        (output / "bogota.meta.json", json.dumps(meta, ensure_ascii=False, indent=2) + "\n"),
    ])
    print(f"Imported {len(features)} sectors. SHA-256: {digest}")
    print(f"Records without an assigned localidad: {meta['unassignedCommuneCount']}")


if __name__ == "__main__":
    main()
