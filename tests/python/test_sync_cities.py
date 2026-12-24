"""Unit tests for the offline parts of the importers built on publish.py (no network access)."""

import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import publish  # noqa: E402
import sync_barranquilla  # noqa: E402
import sync_bucaramanga  # noqa: E402
import sync_cali  # noqa: E402
import sync_cartagena  # noqa: E402
import sync_ibague  # noqa: E402
import sync_manizales  # noqa: E402
import sync_medellin  # noqa: E402
import sync_pereira  # noqa: E402


def square(module, shift=0):
    west, south, east, north = module.CITY["bounds"]
    x, y = (west + east) / 2 + shift, (south + north) / 2
    ring = [[x, y], [x + 0.005, y], [x + 0.005, y + 0.005], [x, y + 0.005], [x, y]]
    return {"type": "MultiPolygon", "coordinates": [[ring]]}


class CityTest:
    """Runs a whole import against fake answers of the source."""

    module = None
    record = {}
    invalid = []

    def responses(self, collection):
        raise NotImplementedError

    def run_main(self, *changes, **collection):
        module = self.module
        # "shift" moves an area; "geometry" replaces it.
        features = [{
            "properties": {**self.record, **{k: v for k, v in change.items() if k not in ("shift", "geometry")}},
            "geometry": change["geometry"] if "geometry" in change else square(module, change.get("shift", 0)),
        } for change in changes]
        answers = self.responses({"type": "FeatureCollection", "features": features, **collection})
        with tempfile.TemporaryDirectory() as directory:
            with mock.patch.object(module, "ROOT", Path(directory)), mock.patch("builtins.print"), \
                    mock.patch.object(module.concurrent.futures, "ThreadPoolExecutor") as pool:
                pool.return_value.__enter__.return_value.map.return_value = answers
                module.main()
            output = Path(directory) / "public" / "data"
            text = (output / f"{module.CITY['slug']}.geojson").read_bytes()
            meta = json.loads((output / f"{module.CITY['slug']}.meta.json").read_text(encoding="utf-8"))
        self.assertEqual(meta["sha256"], hashlib.sha256(text).hexdigest())
        return [feature["properties"] for feature in json.loads(text)["features"]], meta

    def test_rejects_unusable_records(self):
        for change in self.invalid:
            with self.subTest(change), self.assertRaises(ValueError):
                self.run_main(change)

    def test_rejects_repeated_records(self):
        with self.assertRaises(ValueError):
            self.run_main({}, {})


class CaliTest(CityTest, unittest.TestCase):
    module = sync_cali
    record = {"barnombre": "San  Antonio", "barcodigo": "0303", "barcomuna": "03", "barcategor": "Barrio"}
    invalid = [
        {"barnombre": " "}, {"barcodigo": "303"}, {"barcodigo": None}, {"barcomuna": "04"},
        {"barcodigo": "2301", "barcomuna": "23"}, {"barcategor": "Vereda"},
    ]

    def responses(self, collection):
        return [{"numberMatched": len(collection["features"]), **collection},
                {"result": {"license_title": "CC BY", "metadata_modified": "2026-07-24T17:07:30"}}]

    def test_normalizes_records(self):
        (area,), meta = self.run_main({})
        self.assertEqual((area["id"], area["name"], area["commune"]), ("76001-0303-san-antonio", "San Antonio", 3))
        self.assertEqual((meta["license"], meta["datasetUpdatedAt"]), ("CC BY", "2026-07-24"))
        self.assertEqual(meta["categoryCounts"], {"Barrio": 1})

    def test_rejects_a_truncated_download(self):
        with self.assertRaises(ValueError):
            self.run_main({}, numberMatched=2)


class MedellinTest(CityTest, unittest.TestCase):
    module = sync_medellin
    record = {
        "nombre": "Moravia", "codigo": "0405", "limitecomunacorregimientoid": "04",
        "nombre_comuna_corregimiento": "Aranjuez",
    }
    invalid = [
        {"nombre": None}, {"nombre_comuna_corregimiento": None}, {"codigo": "AE4"},
        {"limitecomunacorregimientoid": "70"}, {"limitecomunacorregimientoid": "SN01"},
    ]
    license = "CC BY SA https://creativecommons.org/licenses/by-sa/4.0/deed.es"

    def responses(self, collection):
        return [collection, {"count": len(collection["features"])}, {"useLimitation": {"#text": self.license}}]

    def test_normalizes_records_and_tells_institutions_apart(self):
        (area, institution), meta = self.run_main({}, {"nombre": "Parque Norte", "codigo": "Inst_9"})
        self.assertEqual((area["id"], area["commune"], area["communeName"]), ("05001-0405-moravia", 4, "Aranjuez"))
        self.assertNotIn("sectorType", area)
        self.assertEqual((institution["id"], institution["sectorType"]), ("05001-inst-9-parque-norte", "institucional"))
        self.assertEqual(meta["institutionalAreaCount"], 1)
        self.assertEqual(meta["licenseUrl"], "https://creativecommons.org/licenses/by-sa/4.0/deed.es")

    def test_a_commune_has_only_one_name(self):
        with self.assertRaises(ValueError):
            self.run_main({}, {"codigo": "0406", "nombre_comuna_corregimiento": "Manrique"})

    def test_does_not_assume_a_license(self):
        self.assertEqual(sync_medellin.read_license({"title": "Barrios"}), (None, None))


class BarranquillaTest(CityTest, unittest.TestCase):
    module = sync_barranquilla
    record = {"nombre": "LAS FLORES", "localidad": "Riomar"}
    invalid = [{"localidad": "Suba"}]

    def responses(self, collection):
        return [collection, [{"count": str(len(collection["features"]))}],
                {"name": "Barrios", "rowsUpdatedAt": 1640900243, "license": {"name": "CC BY-SA"}}]

    def test_normalizes_records_and_omits_the_unnamed(self):
        (area,), meta = self.run_main({}, {"nombre": None})
        self.assertEqual((area["id"], area["sourceId"], area["name"]), ("08001-las-flores", "las-flores", "Las Flores"))
        self.assertEqual((area["commune"], area["communeName"]), (3, "Riomar"))
        self.assertEqual((meta["unnamedOmittedCount"], meta["featureCount"]), (1, 1))
        self.assertEqual(meta["datasetUpdatedAt"], "2021-12-30")

    def test_several_localities_or_none_are_left_unassigned(self):
        for value in (None, " ", "Suroriente, Metropolitana"):
            with self.subTest(value):
                (area,), meta = self.run_main({"localidad": value})
                self.assertEqual((area["commune"], area["communeName"]), (None, None))
                self.assertEqual(meta["unassignedCommuneCount"], 1)


def cover(module, number_field, name_field=None, name="{}", number=int):
    """Communes that split the city into equal vertical strips."""
    west, south, east, north = module.CITY["bounds"]
    step = (east - west) / module.COMMUNE_COUNT
    features = []
    for i in range(module.COMMUNE_COUNT):
        x1, x2 = west + i * step + 1e-6, west + (i + 1) * step - 1e-6
        ring = [[x1, south + 1e-6], [x2, south + 1e-6], [x2, north - 1e-6], [x1, north - 1e-6], [x1, south + 1e-6]]
        properties = {number_field: number(i + 1)}
        if name_field:
            properties[name_field] = name.format(i + 1)
        features.append({"properties": properties, "geometry": {"type": "Polygon", "coordinates": [ring]}})
    return {"type": "FeatureCollection", "features": features}


def strip_center(module, number):
    """The shift that puts a square, 0.005 degrees wide, on the center of a strip."""
    west, _, east, _ = module.CITY["bounds"]
    return (number - 0.5) * (east - west) / module.COMMUNE_COUNT - (east - west) / 2 - 0.0025


class CartagenaTest(CityTest, unittest.TestCase):
    module = sync_cartagena
    record = {
        "Nombre_Ter": "PABLO VI - II", "Localidad": "Locaidad 2. De la Virgen y Turística", "Cod_ucg": "UCG 2",
        "Fuente": "Decreto 0977 de 2001 (POT)", "Categoria_": "BARRIO",
    }
    invalid = [{"Nombre_Ter": " "}, {"Localidad": None}, {"Localidad": "Localidad 4. Otra"}, {"geometry": None}]

    def responses(self, collection):
        return [collection, {"count": len(collection["features"])},
                {"name": "F_DP_Barrios", "editingInfo": {"lastEditDate": 1788464048111}}, {"licenseInfo": None}]

    def test_rejects_repeated_records(self):
        """The same name in another part of the city is not the same area, and cannot share its id."""
        with self.assertRaises(ValueError):
            self.run_main({}, {"Cod_ucg": "UCG 3"})

    def test_normalizes_records_and_merges_the_parts_of_an_area(self):
        (area,), meta = self.run_main({}, {"shift": 0.02})
        self.assertEqual((area["id"], area["name"]), ("13001-pablo-vi-ii", "Pablo VI - II"))
        self.assertEqual((area["commune"], area["communeName"]), (2, "De la Virgen y Turística"))
        self.assertEqual(area["source"], "Decreto 0977 de 2001 (POT)")
        self.assertEqual((meta["sourceRecordCount"], meta["featureCount"]), (2, 1))
        self.assertEqual(meta["categoryCounts"], {"BARRIO": 1})
        self.assertTrue(meta["serviceLastEditedAt"].startswith("2026-09-03"))
        self.assertIsNone(meta["license"])

    def test_a_locality_has_only_one_name(self):
        with self.assertRaises(ValueError):
            self.run_main({}, {"Nombre_Ter": "MANGA", "Localidad": "Localidad 2. Otra"})


class PereiraTest(CityTest, unittest.TestCase):
    module = sync_pereira
    record = {"NOMBRE": "Altos Del Otun *2, *3", "CODBAR": "010205", "CODCOM": "02", "COMUNA": "Rio Otun"}
    invalid = [
        {"NOMBRE": " "}, {"CODBAR": "0205"}, {"CODCOM": "03"}, {"CODBAR": "012005", "CODCOM": "20"},
        {"CODCOM": None}, {"geometry": None},
    ]

    def responses(self, collection):
        return [collection, {"count": len(collection["features"])}, {"name": "Barrios"}, {"licenseInfo": " "}]

    def test_rejects_repeated_records(self):
        """Different records of one area are its parts; the same name written in two ways is an error."""
        with self.assertRaises(ValueError):
            self.run_main({}, {"NOMBRE": "Altos  Del Otun"})

    def test_merges_the_parts_and_keeps_apart_the_areas_that_share_a_code(self):
        (first, other), meta = self.run_main({}, {"shift": 0.02}, {"NOMBRE": "Gilberto PelÃ¡ez"})
        self.assertEqual((first["id"], first["name"]), ("66001-010205-altos-del-otun", "Altos Del Otun"))
        self.assertEqual(first["originalName"], "Altos Del Otun *2, *3")
        self.assertEqual((first["commune"], first["communeName"]), (2, "Rio Otun"))
        self.assertEqual((other["id"], other["name"]), ("66001-010205-gilberto-pelaez", "Gilberto Peláez"))
        self.assertEqual((meta["sourceRecordCount"], meta["featureCount"]), (3, 2))

    def test_numbers_the_areas_without_code_and_omits_the_rural_one(self):
        blank = {"NOMBRE": "Altavista", "CODBAR": " ", "CODCOM": " ", "COMUNA": " "}
        areas, meta = self.run_main({**blank, "shift": 0.02}, blank, {**blank, "NOMBRE": "Vrd Mundo Nuevo"})
        self.assertEqual([area["id"] for area in areas], ["66001-1-altavista", "66001-2-altavista"])
        self.assertEqual({(area["commune"], area["communeName"]) for area in areas}, {(None, None)})
        self.assertEqual((meta["ruralOmittedCount"], meta["unassignedCommuneCount"]), (1, 2))

    def test_a_commune_has_only_one_name(self):
        with self.assertRaises(ValueError):
            self.run_main({}, {"NOMBRE": "Zea", "COMUNA": "Cuba"})

    def test_repairs_only_broken_names(self):
        self.assertEqual(sync_pereira.repair("Peláez"), "Peláez")
        self.assertEqual(sync_pereira.repair("Zea"), "Zea")


class OverlayTest(CityTest):
    """Cities whose communes are calculated."""

    def communes(self):
        raise NotImplementedError

    def test_rejects_repeated_records(self):
        """Distinct areas can share a name: they are numbered from west to east."""
        areas, _ = self.run_main({"shift": 0.02}, {})
        code = self.module.CITY["code"]
        self.assertEqual([area["sourceId"] for area in areas], ["1", "2"])
        self.assertTrue(all(area["id"].startswith(f"{code}-{area['sourceId']}-") for area in areas))
        self.assertLess(areas[0]["commune"] or 0, areas[1]["commune"] or 99)

    def test_assigns_only_the_commune_with_nearly_all_of_the_area(self):
        (area,), _ = self.run_main({"shift": strip_center(self.module, 3)})
        self.assertEqual(area["commune"], 3)
        west, south, east, north = self.module.CITY["bounds"]
        ring = [[west + 0.001, south + 0.01], [east - 0.001, south + 0.01], [east - 0.001, north - 0.01],
                [west + 0.001, north - 0.01], [west + 0.001, south + 0.01]]
        (area,), meta = self.run_main({"geometry": {"type": "Polygon", "coordinates": [ring]}})
        self.assertEqual((area["commune"], area["communeName"], meta["unassignedCommuneCount"]), (None, None, 1))

    def test_rejects_an_incomplete_or_repeated_layer_of_communes(self):
        collection = self.communes()
        for features in (collection["features"][1:], [*collection["features"][1:], collection["features"][1]]):
            with self.assertRaises(ValueError):
                self.module.read_communes({"features": features})


class IbagueTest(OverlayTest, unittest.TestCase):
    module = sync_ibague
    record = {"barrios": "URB.LA CEIBA NORTE"}
    invalid = [{"barrios": " "}, {"geometry": None}]

    def communes(self):
        return cover(sync_ibague, "comunas", number="COMUNA {}".format)

    def responses(self, collection):
        return [collection, {"count": len(collection["features"])}, {"name": "Barrios_Ibague"},
                self.communes(), {"count": 13}]

    def test_normalizes_records_and_omits_the_unnamed(self):
        (area,), meta = self.run_main({}, {"barrios": "Sin informacion POT", "geometry": None})
        self.assertEqual((area["id"], area["name"]), ("73001-urb-la-ceiba-norte", "Urb. La Ceiba Norte"))
        self.assertEqual((meta["unnamedOmittedCount"], meta["featureCount"]), (1, 1))


class BucaramangaTest(OverlayTest, unittest.TestCase):
    module = sync_bucaramanga
    record = {"NOMBRE": "PIO XII"}
    invalid = [{"NOMBRE": " "}, {"geometry": None}]

    def communes(self):
        return cover(sync_bucaramanga, "CODIGO", "NMS", "COMUNA {}")

    def responses(self, collection):
        return [collection, {"count": len(collection["features"])}, {"name": "POT_Barrios"},
                self.communes(), {"count": 17}, {}]

    def test_normalizes_records(self):
        (area,), meta = self.run_main({"shift": strip_center(sync_bucaramanga, 3)})
        self.assertEqual((area["id"], area["name"]), ("68001-pio-xii", "Pio XII"))
        self.assertEqual((area["commune"], area["communeName"]), (3, "Comuna 3"))
        self.assertIsNone(meta["license"])

    def test_rejects_a_commune_without_geometry(self):
        collection = self.communes()
        collection["features"][0]["geometry"] = None
        with self.assertRaises(ValueError):
            sync_bucaramanga.read_communes(collection)


class ManizalesTest(CityTest, unittest.TestCase):
    module = sync_manizales
    record = {"BARRIOS": "PUERTA DEL SOL(Corinto)", "Id_Comuna": "05"}
    invalid = [{"BARRIOS": " "}, {"Id_Comuna": None}, {"Id_Comuna": "13"}, {"geometry": None}]

    def responses(self, collection):
        return [collection, {"count": len(collection["features"])},
                cover(sync_manizales, "nro", "NOMBRES_CO", "Comuna la {}"), {"count": 12},
                {"title": " Límite de barrios Municipio de Manizales"}]

    def test_rejects_repeated_records(self):
        """The same name in another commune is not the same area, and cannot share its id."""
        with self.assertRaises(ValueError):
            self.run_main({}, {"Id_Comuna": "06"})

    def test_normalizes_records_and_merges_the_parts_of_an_area(self):
        (area,), meta = self.run_main({}, {"shift": 0.02})
        self.assertEqual((area["id"], area["name"]), ("17001-puerta-del-sol-corinto", "Puerta del Sol (Corinto)"))
        self.assertEqual((area["commune"], area["communeName"]), (5, "La 5"))
        self.assertEqual((meta["sourceRecordCount"], meta["featureCount"]), (2, 1))
        self.assertEqual(meta["layerName"], "Límite de barrios Municipio de Manizales")

    def test_rejects_an_incomplete_or_invalid_layer_of_communes(self):
        features = cover(sync_manizales, "nro", "NOMBRES_CO", "Comuna {}")["features"]
        renamed = {"properties": {"nro": 1, "NOMBRES_CO": "Comuna Otra"}}
        unnamed = {"properties": {"nro": 1, "NOMBRES_CO": None}}
        for invalid in (features[1:], [*features, renamed], [*features, unnamed]):
            with self.assertRaises(ValueError):
                sync_manizales.read_communes({"features": invalid})


class GeometryTest(unittest.TestCase):
    outer = [[0, 0], [1, 0], [1, 1], [0, 0]]
    hole = [[0.5, 0.2], [0.6, 0.2], [0.6, 0.3], [0.5, 0.2]]
    speck = [[0.5, 0.2], [0.5000001, 0.2], [0.5, 0.2000001], [0.5, 0.2]]

    def test_drops_only_the_holes_without_area(self):
        polygon = {"type": "Polygon", "coordinates": [self.outer, self.hole, self.speck]}
        self.assertEqual(publish.drop_collapsed_holes(polygon)["coordinates"], [self.outer, self.hole])
        parts = {"type": "MultiPolygon", "coordinates": [[self.outer, self.speck], [self.speck]]}
        # An outer ring is never dropped: the validation rejects it.
        self.assertEqual(publish.drop_collapsed_holes(parts)["coordinates"], [[self.outer], [self.speck]])

    def test_merges_polygons_and_multipolygons(self):
        polygon = {"type": "Polygon", "coordinates": [self.outer]}
        several = {"type": "MultiPolygon", "coordinates": [[self.hole]]}
        self.assertIs(publish.merge_parts([polygon]), polygon)
        self.assertEqual(publish.merge_parts([polygon, several]),
                         {"type": "MultiPolygon", "coordinates": [[self.outer], [self.hole]]})
        self.assertIsNone(publish.merge_parts([polygon, None]))


if __name__ == "__main__":
    unittest.main()
