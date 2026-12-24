"""Import the "barrios" of Bucaramanga (Secretaría de Planeación) without third-party Python dependencies.

The layer does not say which commune each area belongs to. It is calculated as in Bogotá, by
overlaying the communes that the same office publishes.
"""

import concurrent.futures

from publish import last_edit, make_feature, number_repeated, publish
from sync_bogota import MINIMUM_SHARE, ROMAN_TO_30, assign_locality, count_query, edges, locality_shares, query
from sync_neiva import (
    ROOT, check_complete, clean_text, display_name, fetch_json, is_integer, slug, validate_and_round_geometry,
)

SERVICES = "https://services6.arcgis.com/KmKGWMjOsgTLFBpe/arcgis/rest/services"
# The newer "Barrios_Bucaramanga" of the same office has the same areas but leaves out Ciudadela Real de Minas.
LAYER = f"{SERVICES}/POT_Barrios/FeatureServer/0"
COMMUNES = f"{SERVICES}/comunas_1/FeatureServer/0"
ITEM = "https://www.arcgis.com/sharing/rest/content/items/c0e132c2f15642cfab2670bb8c2290ca?f=json"
CITY = {
    "slug": "bucaramanga", "name": "Bucaramanga", "department": "Santander", "code": "68001",
    "bounds": (-73.2, 7.05, -73.05, 7.2),
}
COMMUNE_COUNT = 17
TOLERANCE = 0.00001  # Degrees, about one meter: the API simplifies the outlines this much.


def read_communes(collection):
    names, sides = {}, {}
    for feature in collection["features"]:
        source = feature.get("properties") or {}
        number, name = source.get("CODIGO"), clean_text(source.get("NMS"))
        if not name or not is_integer(number) or not 1 <= number <= COMMUNE_COUNT or number in names:
            raise ValueError("A commune has no name or an invalid or repeated number.")
        names[number] = display_name(name)
        if not feature.get("geometry"):
            raise ValueError("A commune has no geometry.")
        # Only measured, never published: the slivers of the source, smaller than the rounding, do no harm.
        sides[number] = edges(feature["geometry"])
    if len(names) != COMMUNE_COUNT:
        raise ValueError("The layer of communes is incomplete.")
    return names, sides


def main():
    query_url = query(LAYER, "1=1", orderByFields="FID", maxAllowableOffset=f"{TOLERANCE:.5f}")
    communes_url = query(COMMUNES, "1=1", orderByFields="FID")
    urls = [
        query_url, count_query(LAYER, "1=1"), f"{LAYER}?f=json",
        communes_url, count_query(COMMUNES, "1=1"), ITEM,
    ]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        collection, count, layer, commune_collection, commune_count, item = list(pool.map(fetch_json, urls))
    check_complete(collection, count)
    check_complete(commune_collection, commune_count)
    names, sides = read_communes(commune_collection)

    areas = []
    for feature in collection["features"]:
        original_name = clean_text((feature.get("properties") or {}).get("NOMBRE"))
        if not original_name:
            raise ValueError("A source record has no name.")
        areas.append({
            "source_id": None, "slug": slug(original_name), "original_name": original_name,
            "geometry": validate_and_round_geometry(feature.get("geometry"), CITY["bounds"]),
        })
    number_repeated(areas)
    features = []
    for area in areas:
        commune = assign_locality(locality_shares(area["geometry"], sides))
        features.append(make_feature(
            CITY, source_id=area["source_id"], slug=area["slug"],
            name=display_name(area["original_name"], ROMAN_TO_30), original_name=area["original_name"],
            commune=commune, commune_name=names.get(commune),
            source="Secretaría de Planeación de Bucaramanga", geometry=area["geometry"],
        ))
    publish(ROOT, CITY, features, {
        "publisher": "Secretaría de Planeación de Bucaramanga",
        "layerName": layer["name"], "layerUrl": LAYER, "queryUrl": query_url, "communesUrl": communes_url,
        "metadataUrl": ITEM, "serviceLastEditedAt": last_edit(layer),
        "license": clean_text(item.get("licenseInfo")),
        "notes": [
            "La Secretaría publica otra copia de estos barrios (Barrios_Bucaramanga), sin Ciudadela Real de Minas. Su "
            "ficha dice que la fuente original, la fecha de corte y la vigencia están pendientes de confirmar.",
            "La comuna no viene en la capa: se calcula por superposición con la capa municipal de comunas y queda "
            f"sin asignar si ninguna contiene al menos el {MINIMUM_SHARE * 100:.0f} % del área.",
            "La fuente no trae códigos: los identificadores se forman con el nombre. Las áreas distintas que "
            "comparten nombre se numeran de occidente a oriente.",
            f"La API simplifica los contornos con una tolerancia de {TOLERANCE:.5f} grados, cerca de un metro.",
            "Los nombres se presentan con mayúscula inicial; no se agregan tildes ni se corrige su ortografía.",
            "La fecha de modificación del servicio no indica la fecha de la cartografía.",
        ],
    }, unique="id")


if __name__ == "__main__":
    main()
