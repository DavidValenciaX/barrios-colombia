"""Shared steps of the city importers: building each record and writing the copy with its metadata."""

import hashlib
import json
from collections import Counter
from datetime import datetime, timezone

from sync_neiva import validate_and_round_geometry, write_atomically


def make_feature(city, *, source_id, slug, name, original_name, commune, commune_name, source, geometry, sector_type=None):
    """A normalized record. `city` holds the name, department, DIVIPOLA code and bounds."""
    identifier = "-".join(str(part) for part in (city["code"], source_id, slug) if part)
    return {
        "type": "Feature",
        "id": identifier,
        "properties": {
            "id": identifier,
            "name": name,
            "originalName": original_name,
            "municipalityCode": city["code"],
            "city": city["name"],
            "department": city["department"],
            "commune": commune,
            "communeName": commune_name,
            "source": source,
            "approvalReference": None,
            "sourceId": source_id or slug,
            **({"sectorType": sector_type} if sector_type else {}),
        },
        "geometry": validate_and_round_geometry(geometry, city["bounds"]),
    }


def publish(root, city, features, meta):
    """Checks the ids, then replaces both published files together."""
    if len({feature["properties"]["sourceId"] for feature in features}) != len(features):
        raise ValueError("Duplicate source identifiers; review the source before importing.")
    features = sorted(features, key=lambda feature: feature["id"])
    serialized = json.dumps(
        {"type": "FeatureCollection", "features": features}, ensure_ascii=False, separators=(",", ":"),
    ) + "\n"
    digest = hashlib.sha256(serialized.encode("utf-8")).hexdigest()
    unassigned = sum(feature["properties"]["commune"] is None for feature in features)
    notes = meta.pop("notes")
    meta = {
        "city": city["name"], "department": city["department"], "municipalityCode": city["code"], **meta,
        "retrievedAt": datetime.now(timezone.utc).isoformat(),
        "cartographyDate": None,
        "coordinateSystem": "WGS84 (EPSG:4326)", "featureCount": len(features),
        "unassignedCommuneCount": unassigned,
        "geometryCounts": dict(Counter(feature["geometry"]["type"] for feature in features)),
        "sha256": digest,
        "notes": ["Las áreas publicadas no equivalen a un conteo certificado de barrios oficiales vigentes.", *notes],
    }
    output = root / "public" / "data"
    output.mkdir(parents=True, exist_ok=True)
    write_atomically([
        (output / f"{city['slug']}.geojson", serialized),
        (output / f"{city['slug']}.meta.json", json.dumps(meta, ensure_ascii=False, indent=2) + "\n"),
    ])
    print(f"Imported {len(features)} areas of {city['name']}. SHA-256: {digest}")
    print(f"Records without an assigned division: {unassigned}")
