"""Import the "barrios" of Pereira (Alcaldía / SIGPER) without third-party Python dependencies."""

import concurrent.futures
import re

from publish import last_edit, make_feature, merge_parts, number_repeated, publish
from sync_bogota import count_query, query
from sync_neiva import ROOT, check_complete, clean_text, fetch_json, slug

LAYER = (
    "https://services3.arcgis.com/Zdpg0E6lri7EggIc/arcgis/rest/services/"
    "Barrios_del_municipio_de_Pereira/FeatureServer/0"
)
ITEM = "https://www.arcgis.com/sharing/rest/content/items/900f6ace1d54413d8056494b749e25bf?f=json"
CITY = {
    "slug": "pereira", "name": "Pereira", "department": "Risaralda", "code": "66001",
    "bounds": (-75.9, 4.7, -75.6, 4.9),
}
COMMUNE_COUNT = 19


def repair(name):
    """Undoes a UTF-8 name that the source stored as Latin-1, such as "PelÃ¡ez"."""
    try:
        return name.encode("latin-1").decode("utf-8")
    except UnicodeError:
        return name


def read_name(original_name):
    """The name without the source's reference marks, as in "Altos Del Otun *2, *3"."""
    return " ".join(re.sub(r"\s*\*[0-9]+(,\s*\*[0-9]+)*$", "", repair(original_name)).split())


def main():
    query_url = query(LAYER, "1=1", orderByFields="FID")
    urls = [query_url, count_query(LAYER, "1=1"), f"{LAYER}?f=json", ITEM]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        collection, count, layer, item = list(pool.map(fetch_json, urls))
    check_complete(collection, count)

    areas, commune_names, rural = {}, {}, 0
    for index, feature in enumerate(collection["features"]):
        source = feature.get("properties") or {}
        original_name = clean_text(source.get("NOMBRE"))
        if not original_name:
            raise ValueError("A source record has no name.")
        if original_name.startswith("Vrd "):
            rural += 1
            continue
        code = clean_text(source.get("CODBAR"))
        commune = clean_text(source.get("CODCOM"))
        commune_name = clean_text(source.get("COMUNA"))
        if commune is not None and not (re.fullmatch(r"[0-9]{2}", commune) and 1 <= int(commune) <= COMMUNE_COUNT):
            raise ValueError("A source record has an invalid commune.")
        # The middle digits of the code are the commune.
        if code is not None and not (re.fullmatch(r"01[0-9]{4}", code) and code[2:4] == commune):
            raise ValueError("A source record has an invalid code or a different commune than its code.")
        if commune and commune_name and commune_names.setdefault(commune, commune_name) != commune_name:
            raise ValueError("A commune has more than one name.")
        # Several areas share a code, but the records that also share the name are parts of one area.
        # Those without a code may be different places, so they are not merged.
        key = (code, original_name) if code else index
        areas.setdefault(key, {
            "source_id": code, "slug": slug(read_name(original_name)), "original_name": original_name,
            "commune": commune, "parts": [],
        })["parts"].append(feature.get("geometry"))
    for area in areas.values():
        area["geometry"] = merge_parts(area.pop("parts"))
    number_repeated(areas.values())
    features = [
        make_feature(
            CITY, source_id=area["source_id"], slug=area["slug"],
            name=read_name(area["original_name"]), original_name=area["original_name"],
            commune=int(area["commune"]) if area["commune"] else None,
            commune_name=commune_names[area["commune"]] if area["commune"] else None,
            source="Alcaldía de Pereira (SIGPER)", geometry=area["geometry"],
        ) for area in areas.values()
    ]
    publish(ROOT, CITY, features, {
        "publisher": "Alcaldía de Pereira (SIGPER)",
        "layerName": layer["name"], "layerUrl": LAYER, "queryUrl": query_url, "metadataUrl": ITEM,
        "serviceLastEditedAt": last_edit(layer), "license": clean_text(item.get("licenseInfo")),
        "sourceRecordCount": len(collection["features"]), "ruralOmittedCount": rural,
        "notes": [
            "Los registros con el mismo código y nombre son partes de una misma área y se unen.",
            "Varias áreas distintas comparten código: el identificador combina el código y el nombre.",
            "Las áreas sin código no se unen; si repiten nombre, se numeran de occidente a oriente.",
            "Se omite la única vereda que incluye la capa.",
            "Los registros a los que la fuente no asigna comuna quedan sin asignar.",
            "Se quitan de los nombres las marcas de referencia de la fuente, como «*2», y se corrige un error de "
            "codificación; no se agregan tildes ni eñes.",
            "La fecha de modificación del servicio no indica la fecha de la cartografía.",
        ],
    }, unique="id")


if __name__ == "__main__":
    main()
