"""Shared steps of the city importers: building each record and writing the copy with its metadata."""

import hashlib
import json
from collections import Counter
from datetime import datetime, timezone

from sync_neiva import iso_timestamp, validate_and_round_geometry, write_atomically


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


def merge_parts(geometries):
    """One geometry with every polygon of an area that the source publishes in several records."""
    if len(geometries) == 1:
        return geometries[0]
    polygons = []
    for geometry in geometries:
        # Anything else is left for the validation to reject.
        if not isinstance(geometry, dict) or geometry.get("type") not in {"Polygon", "MultiPolygon"}:
            return geometry
        polygons.extend([geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"])
    return {"type": "MultiPolygon", "coordinates": polygons}


def drop_collapsed_holes(geometry):
    """Removes the holes so small that rounding leaves them without area. Outer rings are never removed."""
    if not isinstance(geometry, dict) or geometry.get("type") not in {"Polygon", "MultiPolygon"}:
        return geometry

    def clean(polygon):
        return polygon[:1] + [
            hole for hole in polygon[1:] if len({(round(p[0], 6), round(p[1], 6)) for p in hole}) >= 3
        ]
    coordinates = geometry["coordinates"]
    if geometry["type"] == "Polygon":
        return {**geometry, "coordinates": clean(coordinates)}
    return {**geometry, "coordinates": [clean(polygon) for polygon in coordinates]}


def number_repeated(areas):
    """Gives distinct areas that share a name, and have no code, a number from west to east as their source id."""
    by_name = {}
    for area in areas:
        if area["source_id"] is None:
            by_name.setdefault(area["slug"], []).append(area)
    for group in by_name.values():
        if len(group) > 1:
            group.sort(key=lambda area: _west_and_south(area["geometry"]))
            for number, area in enumerate(group, 1):
                area["source_id"] = str(number)


def _west_and_south(geometry):
    polygons = [geometry["coordinates"]] if geometry["type"] == "Polygon" else geometry["coordinates"]
    positions = [position for polygon in polygons for ring in polygon for position in ring]
    return min(position[0] for position in positions), min(position[1] for position in positions)


def last_edit(layer):
    """When an ArcGIS layer was last edited, which is not the date of its cartography."""
    return iso_timestamp((layer.get("editingInfo") or {}).get("lastEditDate"))


def publish(root, city, features, meta, *, unique="sourceId"):
    """Checks the ids, then replaces both published files together.

    `unique` is "id" for the cities whose source id only tells areas apart together with their name.
    """
    if len({feature["properties"][unique] for feature in features}) != len(features):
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
