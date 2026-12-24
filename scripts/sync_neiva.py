"""Import the public ANSV layer without third-party Python dependencies."""

import concurrent.futures
import hashlib
import json
import math
import os
import re
import unicodedata
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
LAYER = (
    "https://srvansvargweb.ansv.gov.co/server/rest/services/Hosted/"
    "MapaSiniestralidadNeiva/FeatureServer/4"
)
ITEM = (
    "https://srvansvargweb.ansv.gov.co/portalansv/sharing/rest/content/items/"
    "54d967caae5f42cb8e5dbace63fbc769?f=pjson"
)


def fetch_json(url):
    request = urllib.request.Request(
        url, headers={
            "User-Agent": "barrios-colombia/0.1 (+https://barrios-colombia.pages.dev/; public cartography research)",
            # Medellín's catalogue answers with XML otherwise.
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        data = json.load(response)
    if isinstance(data, dict) and "error" in data:
        raise RuntimeError(f"The source returned an error: {data['error']}")
    return data


def slug(value):
    normalized = unicodedata.normalize("NFKD", value).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", normalized.lower()).strip("-")


ROMAN = {"I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"}
LOWER_WORDS = {"al", "de", "del", "la", "las", "los", "el", "y"}


def _display_part(part, roman):
    # Keeps roman numerals and abbreviations such as E/C, capitalizes each hyphenated piece.
    if not part or part.upper() in roman or "/" in part:
        return part.upper()
    return part[0].upper() + part[1:].lower()


def display_name(value, roman=ROMAN):
    words = value.strip().split()
    result = []
    for i, word in enumerate(words):
        if i and word.lower() in LOWER_WORDS:
            result.append(word.lower())
            continue
        # Quotes and parentheses around a word must not hide its first letter or a roman numeral.
        prefix, core, suffix = re.match(r"^(\W*)(.*?)(\W*)$", word).groups()
        result.append(prefix + "-".join(_display_part(part, roman) for part in core.split("-")) + suffix)
    return " ".join(result)


def is_integer(value):
    """JSON booleans are ints in Python; never accept them as identifiers or communes."""
    return isinstance(value, int) and not isinstance(value, bool)


def clean_text(value):
    return value.strip() or None if isinstance(value, str) else None


# Valid coordinates: west, south, east, north.
BOUNDS = (-75.7, 2.6, -74.9, 3.4)


def validate_and_round_geometry(geometry, bounds=BOUNDS):
    west, south, east, north = bounds
    if not isinstance(geometry, dict) or geometry.get("type") not in {"Polygon", "MultiPolygon"}:
        raise ValueError("Only Polygon and MultiPolygon geometries can be imported.")
    polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
    if not polygons:
        raise ValueError("Empty geometry.")
    result = []
    for polygon in polygons:
        if not polygon:
            raise ValueError("Empty polygon.")
        rings = []
        for ring in polygon:
            if len(ring) < 4 or ring[0][:2] != ring[-1][:2]:
                raise ValueError("A polygon ring must have at least four positions and be closed.")
            positions = []
            for position in ring:
                if len(position) < 2 or not all(
                    isinstance(n, (float, int)) and not isinstance(n, bool) and math.isfinite(n)
                    for n in position[:2]
                ):
                    raise ValueError("Invalid coordinate.")
                longitude, latitude = position[:2]
                if not (west < longitude < east and south < latitude < north):
                    raise ValueError("Coordinate outside the expected city area; check the CRS.")
                positions.append([round(longitude, 6), round(latitude, 6)])
            if len({tuple(position) for position in positions}) < 3:
                raise ValueError("Degenerate polygon ring after rounding.")
            rings.append(positions)
        result.append(rings)
    return {"type": geometry["type"], "coordinates": result[0] if geometry["type"] == "Polygon" else result}


def check_complete(collection, count):
    """Rejects truncated downloads. With f=geojson ArcGIS reports the limit under "properties"."""
    if not isinstance(collection, dict) or collection.get("type") != "FeatureCollection":
        raise ValueError("Incomplete or invalid FeatureCollection.")
    if collection.get("exceededTransferLimit") or (collection.get("properties") or {}).get("exceededTransferLimit"):
        raise ValueError("Incomplete or invalid FeatureCollection.")
    expected = count.get("count") if isinstance(count, dict) else None
    if not is_integer(expected) or expected < 1 or len(collection.get("features") or []) != expected:
        raise ValueError("Downloaded feature count does not match the API count.")


def write_atomically(files):
    """Writes every file to a temporary sibling first, then swaps them in together."""
    temporary = []
    try:
        for path, text in files:
            tmp = path.with_suffix(path.suffix + ".tmp")
            tmp.write_text(text, encoding="utf-8", newline="\n")
            temporary.append((tmp, path))
        for tmp, path in temporary:
            os.replace(tmp, path)
    finally:
        for tmp, _ in temporary:
            tmp.unlink(missing_ok=True)


def iso_timestamp(milliseconds):
    return datetime.fromtimestamp(milliseconds / 1000, timezone.utc).isoformat() if milliseconds else None


def main():
    params = urllib.parse.urlencode({
        "where": "1=1", "outFields": "*", "outSR": 4326,
        "returnGeometry": "true", "orderByFields": "fid", "f": "geojson",
    })
    query_url = f"{LAYER}/query?{params}"
    urls = [query_url, f"{LAYER}/query?where=1%3D1&returnCountOnly=true&f=pjson", f"{LAYER}?f=pjson", ITEM]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        collection, count, layer, item = list(pool.map(fetch_json, urls))

    check_complete(collection, count)

    features = []
    for feature in collection["features"]:
        source = feature.get("properties") or {}
        original_name = clean_text(source.get("nom_barrio"))
        if not original_name:
            raise ValueError("A source record has no name.")
        source_id = source.get("fid", feature.get("id"))
        if not is_integer(source_id):
            raise ValueError("A source record has no stable numeric identifier.")
        # Similar names can belong to distinct source polygons. Preserve both.
        identifier = f"41001-{source_id}-{slug(original_name)}"
        commune = source.get("no__comuna")
        features.append({
            "type": "Feature",
            "id": identifier,
            "properties": {
                "id": identifier,
                "name": display_name(original_name),
                "originalName": original_name,
                "municipalityCode": "41001",
                "city": "Neiva",
                "department": "Huila",
                "commune": commune if is_integer(commune) and 1 <= commune <= 10 else None,
                "source": clean_text(source.get("fuente")),
                "approvalReference": clean_text(source.get("aprobado")),
                "sourceId": source_id,
            },
            "geometry": validate_and_round_geometry(feature.get("geometry")),
        })
    if len({feature["id"] for feature in features}) != len(features):
        raise ValueError("Duplicate normalized identifiers; review names before importing.")
    features.sort(key=lambda feature: feature["id"])
    normalized = {"type": "FeatureCollection", "features": features}
    serialized = json.dumps(normalized, ensure_ascii=False, separators=(",", ":")) + "\n"
    digest = hashlib.sha256(serialized.encode("utf-8")).hexdigest()
    meta = {
        "city": "Neiva", "department": "Huila", "municipalityCode": "41001",
        "publisher": "Agencia Nacional de Seguridad Vial (ANSV)",
        "layerName": layer["name"], "layerUrl": LAYER, "queryUrl": query_url,
        "metadataUrl": ITEM, "retrievedAt": datetime.now(timezone.utc).isoformat(),
        "serviceLastEditedAt": iso_timestamp(layer.get("editingInfo", {}).get("lastEditDate")),
        "itemLastModifiedAt": iso_timestamp(item.get("modified")),
        "cartographyDate": None, "license": clean_text(item.get("licenseInfo")),
        "coordinateSystem": "WGS84 (EPSG:4326)", "featureCount": len(features),
        "unassignedCommuneCount": sum(f["properties"]["commune"] is None for f in features),
        "sourceCounts": dict(Counter(f["properties"]["source"] or "Sin especificar" for f in features)),
        "geometryCounts": dict(Counter(f["geometry"]["type"] for f in features)),
        "sha256": digest,
        "notes": [
            "Las áreas publicadas no equivalen a un conteo certificado de barrios oficiales vigentes.",
            "La fecha de modificación del servicio no indica la fecha de la cartografía.",
            "La fuente no especifica la licencia de reutilización en sus metadatos.",
            "Se comprueban estructura, conteo y coordenadas; no se certifica la topología ni la vigencia normativa.",
        ],
    }
    output = ROOT / "public" / "data"
    output.mkdir(parents=True, exist_ok=True)
    # Everything is validated before either published file is replaced.
    write_atomically([
        (output / "neiva.geojson", serialized),
        (output / "neiva.meta.json", json.dumps(meta, ensure_ascii=False, indent=2) + "\n"),
    ])
    print(f"Imported {len(features)} named areas. SHA-256: {digest}")
    print(f"Records without an assigned commune: {meta['unassignedCommuneCount']}")


if __name__ == "__main__":
    main()
