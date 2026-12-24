"""Unit tests for the offline parts of the Cali, Medellín and Barranquilla importers (no network access)."""

import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import sync_barranquilla  # noqa: E402
import sync_cali  # noqa: E402
import sync_medellin  # noqa: E402


def square(module):
    west, south, east, north = module.CITY["bounds"]
    x, y = (west + east) / 2, (south + north) / 2
    ring = [[x, y], [x + 0.01, y], [x + 0.01, y + 0.01], [x, y + 0.01], [x, y]]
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
        features = [{"properties": {**self.record, **change}, "geometry": square(module)} for change in changes]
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


if __name__ == "__main__":
    unittest.main()
