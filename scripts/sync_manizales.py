"""Import the "barrios" of Manizales (Alcaldía) without third-party Python dependencies.

The layer has no code for each area, so ids are built from the names.
"""

import concurrent.futures
import re

from publish import drop_collapsed_holes, make_feature, merge_parts, publish
from sync_bogota import ROMAN_TO_30, count_query, query
from sync_neiva import ROOT, check_complete, clean_text, display_name, fetch_json, is_integer, slug

SERVICE = "https://sig.manizales.gov.co/wadmzl/rest/services/20_WEB/2021_consulta_catas_urbano_web/FeatureServer"
COMMUNES = f"{SERVICE}/0"
LAYER = f"{SERVICE}/1"
# "Límite de barrios Municipio de Manizales", published by the Alcaldía.
ITEM = "https://www.arcgis.com/sharing/rest/content/items/53ddc71c63e9474486a44af3ef334684?f=json"
CITY = {
    "slug": "manizales", "name": "Manizales", "department": "Caldas", "code": "17001",
    "bounds": (-75.6, 5.0, -75.4, 5.15),
}
COMMUNE_COUNT = 12
TOLERANCE = 0.00001  # Degrees, about one meter: the API simplifies the outlines this much.


def read_communes(collection):
    """The name of each commune by number. A commune may come in several records."""
    names = {}
    for feature in collection["features"]:
        source = feature.get("properties") or {}
        number, name = source.get("nro"), clean_text(source.get("NOMBRES_CO"))
        if not name or not is_integer(number) or not 1 <= number <= COMMUNE_COUNT:
            raise ValueError("A commune has no name or an invalid number.")
        name = re.sub(r"^Comuna\s+", "", name)
        name = name[0].upper() + name[1:]
        if names.setdefault(number, name) != name:
            raise ValueError("A commune has more than one name.")
    if len(names) != COMMUNE_COUNT:
        raise ValueError("The layer of communes is incomplete.")
    return names


def main():
    query_url = query(LAYER, "1=1", maxAllowableOffset=f"{TOLERANCE:.5f}")
    communes_url = query(COMMUNES, "1=1", returnGeometry="false")
    urls = [query_url, count_query(LAYER, "1=1"), communes_url, count_query(COMMUNES, "1=1"), ITEM]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        collection, count, commune_collection, commune_count, item = list(pool.map(fetch_json, urls))
    check_complete(collection, count)
    check_complete(commune_collection, commune_count)
    names = read_communes(commune_collection)

    areas = {}
    for feature in collection["features"]:
        source = feature.get("properties") or {}
        original_name = clean_text(source.get("BARRIOS"))
        if not original_name:
            raise ValueError("A source record has no name.")
        commune = clean_text(source.get("Id_Comuna")) or ""
        if not re.fullmatch(r"[0-9]{2}", commune) or int(commune) not in names:
            raise ValueError("A source record has an invalid commune.")
        # Puerta del Sol comes in several records of the same commune.
        areas.setdefault((original_name, int(commune)), []).append(feature.get("geometry"))
    features = [
        make_feature(
            CITY, source_id=None, slug=slug(original_name),
            # "PUERTA DEL SOL(Corinto)"
            name=display_name(re.sub(r"(?<=\w)\(", " (", original_name), ROMAN_TO_30), original_name=original_name,
            commune=commune, commune_name=names[commune],
            source="Alcaldía de Manizales", geometry=drop_collapsed_holes(merge_parts(parts)),
        ) for (original_name, commune), parts in areas.items()
    ]
    publish(ROOT, CITY, features, {
        "publisher": "Alcaldía de Manizales",
        "layerName": clean_text(item.get("title")), "layerUrl": LAYER, "queryUrl": query_url,
        "communesUrl": communes_url, "metadataUrl": ITEM, "license": clean_text(item.get("licenseInfo")),
        "sourceRecordCount": len(collection["features"]),
        "notes": [
            "Según la fuente, los límites son conformes a los Acuerdos Municipales 589 de 2004 y 1038 de 2019.",
            "Los registros con el mismo nombre y comuna se unen en una sola área.",
            "Se omiten los huecos de menos de un metro, que desaparecen al redondear las coordenadas.",
            "La capa no trae códigos: los identificadores se forman con el nombre, que no se repite.",
            f"La API simplifica los contornos con una tolerancia de {TOLERANCE:.5f} grados, cerca de un metro.",
            "Los nombres se presentan con mayúscula inicial; no se agregan tildes ni se corrige su ortografía.",
        ],
    })


if __name__ == "__main__":
    main()
