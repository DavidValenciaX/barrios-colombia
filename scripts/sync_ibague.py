"""Import the "barrios" of Ibagué (published by Cortolima) without third-party Python dependencies.

The layer does not say which commune each area belongs to. It is calculated as in Bogotá, by
overlaying the communes that Cortolima publishes too.
"""

import concurrent.futures
import re

from publish import make_feature, number_repeated, publish
from sync_bogota import MINIMUM_SHARE, ROMAN_TO_30, assign_locality, count_query, edges, locality_shares, query
from sync_neiva import ROOT, check_complete, clean_text, display_name, fetch_json, slug, validate_and_round_geometry

SERVICES = "https://sia.cortolima.gov.co/arcgis/rest/services/Hosted"
LAYER = f"{SERVICES}/Barrios_de_Ibague/FeatureServer/0"
COMMUNES = f"{SERVICES}/Comunas_de_Ibague/FeatureServer/0"
CITY = {
    "slug": "ibague", "name": "Ibagué", "department": "Tolima", "code": "73001",
    "bounds": (-75.35, 4.35, -75.05, 4.5),
}
COMMUNE_COUNT = 13
UNNAMED = "Sin informacion POT"
TOLERANCE = 0.00001  # Degrees, about one meter: the API simplifies the outlines this much.


def read_communes(collection):
    sides = {}
    for feature in collection["features"]:
        found = re.fullmatch(r"COMUNA ([0-9]+)", clean_text((feature.get("properties") or {}).get("comunas")) or "")
        number = int(found[1]) if found else 0
        if not 1 <= number <= COMMUNE_COUNT or number in sides:
            raise ValueError("A commune has an invalid or repeated number.")
        sides[number] = edges(validate_and_round_geometry(feature.get("geometry"), CITY["bounds"]))
    if len(sides) != COMMUNE_COUNT:
        raise ValueError("The layer of communes is incomplete.")
    return sides


def read_name(original_name):
    """Splits "URB.LA CEIBA" and starts the name that follows an abbreviation with a capital letter."""
    name = display_name(re.sub(r"\.(?=\w)", ". ", original_name), ROMAN_TO_30)
    return re.sub(r"(?<=\. )[a-z]", lambda found: found[0].upper(), name)


def main():
    query_url = query(LAYER, "1=1", orderByFields="fid", maxAllowableOffset=f"{TOLERANCE:.5f}")
    communes_url = query(COMMUNES, "1=1", orderByFields="fid")
    urls = [query_url, count_query(LAYER, "1=1"), f"{LAYER}?f=json", communes_url, count_query(COMMUNES, "1=1")]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        collection, count, layer, commune_collection, commune_count = list(pool.map(fetch_json, urls))
    check_complete(collection, count)
    check_complete(commune_collection, commune_count)
    sides = read_communes(commune_collection)

    areas, unnamed = [], 0
    for feature in collection["features"]:
        original_name = clean_text((feature.get("properties") or {}).get("barrios"))
        if not original_name:
            raise ValueError("A source record has no name.")
        if original_name == UNNAMED:
            unnamed += 1
            continue
        areas.append({
            "source_id": None, "slug": slug(original_name), "original_name": original_name,
            "geometry": validate_and_round_geometry(feature.get("geometry"), CITY["bounds"]),
        })
    number_repeated(areas)
    features = [
        make_feature(
            CITY, source_id=area["source_id"], slug=area["slug"],
            name=read_name(area["original_name"]), original_name=area["original_name"],
            commune=assign_locality(locality_shares(area["geometry"], sides)), commune_name=None,
            source="Cortolima", geometry=area["geometry"],
        ) for area in areas
    ]
    publish(ROOT, CITY, features, {
        "publisher": "Corporación Autónoma Regional del Tolima (Cortolima)",
        "layerName": layer["name"], "layerUrl": LAYER, "queryUrl": query_url, "communesUrl": communes_url,
        "metadataUrl": f"{LAYER}?f=json", "license": None,
        "sourceRecordCount": len(collection["features"]), "unnamedOmittedCount": unnamed,
        "notes": [
            f"Se omiten los registros que la fuente llama «{UNNAMED}».",
            "La comuna no viene en la capa: se calcula por superposición con la capa de comunas de Cortolima y queda "
            f"sin asignar si ninguna contiene al menos el {MINIMUM_SHARE * 100:.0f} % del área.",
            "La fuente no trae códigos: los identificadores se forman con el nombre. Las áreas distintas que "
            "comparten nombre se numeran de occidente a oriente.",
            f"La API simplifica los contornos con una tolerancia de {TOLERANCE:.5f} grados, cerca de un metro.",
            "Los nombres se presentan con mayúscula inicial; no se agregan tildes.",
            "La fuente no especifica la licencia de reutilización.",
        ],
    }, unique="id")


if __name__ == "__main__":
    main()
