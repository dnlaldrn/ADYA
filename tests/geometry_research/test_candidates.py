import hashlib
import json
import pathlib
import sys
import tempfile
import unittest
import zipfile
import warnings
from unittest.mock import patch
from osgeo import ogr, osr

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools/hazards'))
from geometry_candidates import (inspect_runtime, make_candidates, typed_attributes, geometry_json,
                                 geometry_pieces, validate_fid, verify_archive, process_source)


def polygon(wkt='POLYGON ((0 0,2 0,2 2,0 2,0 0))'):
    return ogr.CreateGeometryFromWkt(wkt)


def archive_fixture(root, epsg=4326):
    folder = pathlib.Path(root) / 'shape'; folder.mkdir()
    ds = ogr.GetDriverByName('ESRI Shapefile').CreateDataSource(str(folder))
    crs = osr.SpatialReference(); crs.ImportFromEPSG(epsg)
    layer = ds.CreateLayer('shape', crs, ogr.wkbPolygon)
    layer.CreateField(ogr.FieldDefn('class', ogr.OFTInteger))
    f = ogr.Feature(layer.GetLayerDefn()); f.SetField('class', 1); f.SetGeometry(polygon()); layer.CreateFeature(f)
    f = None; layer = None; ds = None
    archive = pathlib.Path(root) / 'archive.zip'
    members = []
    with zipfile.ZipFile(archive, 'w') as z:
        for file in sorted(folder.iterdir()):
            z.write(file, file.name)
            members.append({'path': file.name, 'bytes': file.stat().st_size, 'sha256': hashlib.sha256(file.read_bytes()).hexdigest()})
    return {'sourceId': 'synthetic', 'hazardId': 'flood', 'archive': str(archive), 'sha256': hashlib.sha256(archive.read_bytes()).hexdigest(),
            'layerMember': 'shape.shp', 'expectedCrs': 'EPSG:4326', 'members': members}


class CandidateTests(unittest.TestCase):
    def test_geometry_round_trip_preserves_every_double(self):
        g = polygon('POLYGON ((120.123456789012345 13.987654321098765,121.234567890123456 13.987654321098765,121.234567890123456 14.876543210987654,120.123456789012345 13.987654321098765))')
        restored = ogr.CreateGeometryFromJson(json.dumps(geometry_json(g)))
        self.assertEqual(g.ExportToWkb(), restored.ExportToWkb())
        g = ogr.CreateGeometryFromWkt('LINESTRING (0.12345678901234566 0.0000000000000001,1 2)')
        restored = ogr.CreateGeometryFromJson(json.dumps(geometry_json(g)))
        self.assertEqual(g.ExportToWkb(), restored.ExportToWkb())

    def test_measured_geometry_rejects_lossy_geojson(self):
        with self.assertRaisesRegex(ValueError, 'measured'):
            geometry_json(ogr.CreateGeometryFromWkt('POINT M (1 2 3)'))

    def test_observed_flood_coordinate_survives_serialization(self):
        g = ogr.CreateGeometryFromWkt('LINESTRING (121.24662049200026 13.614619600000095,122 14)')
        restored = ogr.CreateGeometryFromJson(json.dumps(geometry_json(g)))
        self.assertEqual(g.ExportToIsoWkb(), restored.ExportToIsoWkb())

    def test_runtime_and_explicit_method_failure(self):
        versions = inspect_runtime(); self.assertIn('GDAL', versions); self.assertIn('GEOS', versions)
        with patch('geometry_candidates.make_candidates', side_effect=RuntimeError('unsupported')):
            with self.assertRaisesRegex(RuntimeError, 'unsupported'): inspect_runtime()

    def test_valid_and_self_crossing(self):
        original = polygon()
        for candidate in make_candidates(original).values():
            self.assertTrue(candidate.IsValid()); self.assertTrue(candidate.SymDifference(original).IsEmpty())
        for candidate in make_candidates(polygon('POLYGON ((0 0,2 2,0 2,2 0,0 0))')).values():
            self.assertTrue(candidate.IsValid())

    def test_collapsed_pieces_are_retained(self):
        candidates = make_candidates(polygon('POLYGON ((0 0,1 1,2 2,0 0))'))
        for method, candidate in candidates.items():
            pieces = list(geometry_pieces(candidate))
            self.assertTrue(pieces)
            self.assertTrue(any(p.GetDimension() < 2 for p in pieces), method)

    def test_exact_typed_null_and_large_integer(self):
        d = ogr.FeatureDefn('attrs')
        for name, kind in [('big', ogr.OFTInteger64), ('null', ogr.OFTString), ('text', ogr.OFTString), ('real', ogr.OFTReal)]:
            field = ogr.FieldDefn(name, kind); field.SetWidth(24); field.SetPrecision(3); d.AddFieldDefn(field)
        f = ogr.Feature(d); f.SetField('big', 9007199254740993); f.SetField('text', '<script>'); f.SetField('real', 0.125)
        attrs = typed_attributes(f)
        self.assertEqual(attrs['values'][0]['value'], '9007199254740993')
        self.assertEqual(attrs['values'][1]['state'], 'unset')
        f.SetFieldNull('null'); self.assertEqual(typed_attributes(f)['values'][1]['state'], 'null')
        self.assertEqual(attrs['fields'][0]['width'], 24)
        self.assertEqual(attrs['values'][3]['value'], '0x1.0000000000000p-3')

    def test_missing_duplicate_fid(self):
        seen = set(); validate_fid(0, seen)
        for fid in [0, -1, None]:
            with self.assertRaises(ValueError): validate_fid(fid, seen)

    def test_verified_inventory_and_crs(self):
        with tempfile.TemporaryDirectory() as root:
            s = archive_fixture(root); verify_archive(s)
            out = pathlib.Path(root) / 'out'; out.mkdir()
            result = process_source(s, out)
            self.assertEqual(result['featureCount'], 1)
            rows = [json.loads(line) for line in (out / 'pieces.jsonl').read_text().splitlines()]
            self.assertEqual({r['featureId'] for r in rows}, {'0'})
            for edit in ['hash', 'unlisted', 'missing']:
                bad = json.loads(json.dumps(s))
                if edit == 'hash': bad['members'][0]['sha256'] = '0' * 64
                elif edit == 'missing': bad['members'].pop()
                else: bad['members'].append({'path': 'extra', 'bytes': 0, 'sha256': '0' * 64})
                with self.assertRaises(ValueError): verify_archive(bad)
        with tempfile.TemporaryDirectory() as root:
            s = archive_fixture(root, 3857); out = pathlib.Path(root) / 'out'; out.mkdir()
            with self.assertRaisesRegex(ValueError, 'CRS'): process_source(s, out)

    def test_unsafe_and_duplicate_zip_members(self):
        for name in ['../escape', '/absolute', 'C:/absolute', 'a\\b', 'duplicate']:
            with tempfile.TemporaryDirectory() as root:
                archive = pathlib.Path(root) / 'bad.zip'
                with zipfile.ZipFile(archive, 'w') as z:
                    z.writestr(name, 'x')
                    if name == 'duplicate':
                        with warnings.catch_warnings():
                            warnings.simplefilter('ignore', UserWarning); z.writestr(name, 'y')
                with self.assertRaises(ValueError): verify_archive({'archive': str(archive), 'sha256': hashlib.sha256(archive.read_bytes()).hexdigest(), 'members': []})


if __name__ == '__main__': unittest.main()
