"""Unit tests for the offline parts of the Bogotá importer (no network access)."""

import hashlib
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
import sync_bogota  # noqa: E402


def box(west, south, east, north):
    return [[west, south], [east, south], [east, north], [west, north], [west, south]]


def polygon(*rings):
    return {"type": "Polygon", "coordinates": list(rings)}


class LocalityTest(unittest.TestCase):
    def shares(self, geometry, **localities):
        return sync_bogota.locality_shares(
            geometry, {int(name[1:]): sync_bogota.edges(shape) for name, shape in localities.items()})

    def test_measures_the_share_inside_each_locality(self):
        shares = self.shares(
            polygon(box(-74.10, 4.60, -74.08, 4.61)),
            _1=polygon(box(-74.20, 4.50, -74.085, 4.70)), _2=polygon(box(-74.085, 4.50, -74.0, 4.70)),
            _3=polygon(box(-74.20, 4.0, -74.0, 4.1)),
        )
        self.assertAlmostEqual(shares[1], 0.75)
        self.assertAlmostEqual(shares[2], 0.25)
        self.assertNotIn(3, shares)

    def test_holes_do_not_count(self):
        sector = polygon(box(-74.10, 4.60, -74.08, 4.61))
        with_hole = polygon(box(-74.20, 4.50, -74.0, 4.70), box(-74.09, 4.55, -74.05, 4.65))
        self.assertAlmostEqual(self.shares(sector, _1=with_hole)[1], 0.5)

    def test_a_divided_or_uncovered_sector_is_left_unassigned(self):
        self.assertEqual(sync_bogota.assign_locality({1: 0.9, 2: 0.1}), 1)
        self.assertIsNone(sync_bogota.assign_locality({1: 0.89, 2: 0.11}))
        self.assertIsNone(sync_bogota.assign_locality({}))

    def test_rejects_an_incomplete_or_invalid_layer(self):
        def layer(*records):
            return {"features": [
                {"properties": {"LOCNOMBRE": name, "LOCCLOCALI": code}, "geometry": polygon(box(-74.2, 4.5, -74.1, 4.6))}
                for name, code in records]}
        for records in ([("SUBA", "11")], [("SUBA", "21")], [("SUBA", None)], [("", "1")], [("SUBA", "1"), ("BOSA", "1")]):
            with self.subTest(records), self.assertRaises(ValueError):
                sync_bogota.read_localities(layer(*records))


class MainTest(unittest.TestCase):
    """Runs the whole import against fake API responses."""

    def responses(self, *sectors):
        localities = [
            {"properties": {"LOCNOMBRE": f"LOCALIDAD {n}", "LOCCLOCALI": str(n)},
             "geometry": polygon(box(-74.40 + n / 100, 4.5, -74.39 + n / 100, 4.6))}
            for n in range(1, 21)
        ]
        features = [
            {"properties": {"SCANOMBRE": "SAN BERNARDINO XXV", "SCACODIGO": "002593", "SCATIPO": 0, **sector},
             "geometry": polygon(box(-74.389, 4.51, -74.381, 4.52))}
            for sector in sectors
        ]
        return [
            {"type": "FeatureCollection", "features": features}, {"count": len(features)}, {"name": "Sector catastral"},
            {"type": "FeatureCollection", "features": localities}, {"count": 20},
            {"result": {"license_title": "CC BY", "license_url": "https://example.test/", "inf_citation_date": "2026-11-29"}},
        ]

    def run_main(self, *sectors):
        with tempfile.TemporaryDirectory() as directory:
            with mock.patch.object(sync_bogota, "ROOT", Path(directory)), mock.patch("builtins.print"), \
                    mock.patch.object(sync_bogota.concurrent.futures, "ThreadPoolExecutor") as pool:
                pool.return_value.__enter__.return_value.map.return_value = self.responses(*sectors)
                sync_bogota.main()
            output = Path(directory) / "public" / "data"
            text = (output / "bogota.geojson").read_bytes()
            return json.loads(text), json.loads((output / "bogota.meta.json").read_text(encoding="utf-8")), text

    def test_normalizes_records_and_hashes_the_published_text(self):
        collection, meta, text = self.run_main({})
        properties = collection["features"][0]["properties"]
        self.assertEqual(properties["id"], "11001-002593-san-bernardino-xxv")
        self.assertEqual(properties["name"], "San Bernardino XXV")
        self.assertEqual((properties["commune"], properties["communeName"]), (1, "Localidad 1"))
        self.assertEqual(meta["sha256"], hashlib.sha256(text).hexdigest())
        self.assertEqual((meta["license"], meta["datasetUpdatedAt"]), ("CC BY", "2026-11-29"))

    def test_labels_mixed_sectors(self):
        collection, meta, _ = self.run_main({}, {"SCACODIGO": "102113", "SCATIPO": 2})
        self.assertEqual([f["properties"]["sectorType"] for f in collection["features"]], ["urbano", "mixto"])
        self.assertEqual(meta["sectorTypeCounts"], {"urbano": 1, "mixto": 1})

    def test_rejects_unusable_records(self):
        for sectors in ([{"SCANOMBRE": " "}], [{"SCACODIGO": "12"}], [{"SCACODIGO": None}], [{"SCATIPO": 1}], [{}, {}]):
            with self.subTest(sectors), self.assertRaises(ValueError):
                self.run_main(*sectors)


if __name__ == "__main__":
    unittest.main()
