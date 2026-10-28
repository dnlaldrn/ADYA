import hashlib
import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools/hazards'))
from osgeo import ogr, osr  # noqa: E402

BOWTIE = 'POLYGON((0 0,1 1,1 0,0 1,0 0))'
SQUARE = 'POLYGON((0 0,1 0,1 1,0 1,0 0))'
COLLAPSED = 'POLYGON((0 0,1 0,2 0,0 0))'


def write_shapefile(directory, name, rows, fields, epsg=4326, prj=True):
    directory.mkdir(parents=True, exist_ok=True)
    path = directory / f'{name}.shp'
    source = ogr.GetDriverByName('ESRI Shapefile').CreateDataSource(str(path))
    srs = None
    if prj:
        srs = osr.SpatialReference()
        srs.ImportFromEPSG(epsg)
    layer = source.CreateLayer(name, srs, ogr.wkbPolygon)
    for field in fields:
        layer.CreateField(ogr.FieldDefn(field, ogr.OFTInteger))
    for wkt, values in rows:
        feature = ogr.Feature(layer.GetLayerDefn())
        for field, value in values.items():
            feature.SetField(field, value)
        feature.SetGeometry(ogr.CreateGeometryFromWkt(wkt))
        layer.CreateFeature(feature)
    source = None
    return path


class PrepareTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = pathlib.Path(self.temp.name)
        self.extracted, self.out = self.root / 'extracted', self.root / 'prepared'

    def tearDown(self):
        self.temp.cleanup()

    def prepare(self, hazard, scenario, rows, fields, **options):
        from noah_prepare import prepare_source
        directory = f'{hazard}/{scenario}/Batangas'
        write_shapefile(self.extracted / directory, 'B', rows, fields, **options)
        members = [{'path': f'{directory}/{p.name}', 'bytes': p.stat().st_size, 'sha256': 'x'} for p in sorted((self.extracted / directory).iterdir())]
        item = {'hazard': hazard, 'scenario': scenario, 'province': 'Batangas', 'status': 'extracted', 'dir': directory, 'members': members}
        report = prepare_source(item, self.extracted, self.out, 'run-1')
        features_path = self.out / directory / 'features.geojsonl'
        features = [json.loads(line) for line in features_path.read_text().splitlines()] if features_path.exists() else None
        self.assertEqual(json.loads((self.out / directory / 'prepare-report.json').read_text()), report)
        return report, features

    def test_bowtie_is_repaired_and_valid(self):
        report, features = self.prepare('flood', 'flood-25yr', [(BOWTIE, {'Var': 3})], ['Var'])
        self.assertEqual(report['status'], 'prepared')
        self.assertEqual(len(features), 1)
        self.assertTrue(ogr.CreateGeometryFromJson(json.dumps(features[0]['geometry'])).IsValid())
        self.assertEqual(features[0]['properties'], {'Var': 3})
        self.assertEqual(features[0]['id'], 0)
        self.assertEqual(features[0]['adyaGeometryProvenance'], {'schemaVersion': 2, 'sourceId': 'flood-25yr-batangas', 'layer': 'B', 'featureId': 0, 'method': 'structure', 'prepareRunId': 'run-1'})
        self.assertEqual(report['features'][0]['repaired'], True)
        self.assertEqual(report['features'][0]['originallyValid'], False)

    def test_valid_feature_untouched(self):
        report, features = self.prepare('flood', 'flood-5yr', [(SQUARE, {'Var': 1})], ['Var'])
        # Keep dataset and feature referenced: osgeo frees children with their parent.
        dataset = ogr.Open(str(self.extracted / 'flood/flood-5yr/Batangas/B.shp'))
        feature = dataset.GetLayer(0).GetNextFeature()
        self.assertEqual(features[0]['geometry'], json.loads(feature.GetGeometryRef().ExportToJson()))
        self.assertEqual(report['features'][0]['repaired'], False)

    def test_collapsed_feature_excluded(self):
        report, features = self.prepare('flood', 'flood-5yr', [(COLLAPSED, {'Var': 2}), (SQUARE, {'Var': 1})], ['Var'])
        self.assertEqual(report['status'], 'prepared')
        self.assertEqual(report['featureCount'], 1)
        self.assertEqual([f['id'] for f in features], [1])
        self.assertTrue(report['features'][0]['excluded'])

    def test_unknown_class_rejects_source(self):
        report, features = self.prepare('flood', 'flood-5yr', [(SQUARE, {'Var': 4})], ['Var'])
        self.assertEqual(report['status'], 'rejected')
        self.assertIn('class value', report['reason'])
        self.assertIsNone(features)

    def test_missing_or_wrong_crs_rejects_source(self):
        report, _ = self.prepare('surge', 'ssa1', [(SQUARE, {'HAZ': 1})], ['HAZ'], prj=False)
        self.assertEqual(report['status'], 'rejected')
        self.assertIn('EPSG:4326', report['reason'])
        report, _ = self.prepare('surge', 'ssa2', [(SQUARE, {'HAZ': 1})], ['HAZ'], epsg=32651)
        self.assertEqual(report['status'], 'rejected')
        self.assertIn('EPSG:4326', report['reason'])

    def test_landslide_field_detection(self):
        report, features = self.prepare('landslide', 'landslide', [(SQUARE, {'LH': 2})], ['LH'])
        self.assertEqual(report['classField'], 'LH')
        self.assertEqual(features[0]['properties'], {'LH': 2})
        self.temp.cleanup()
        self.setUp()
        report, _ = self.prepare('landslide', 'landslide', [(SQUARE, {'LH': 2, 'HAZ': 2})], ['LH', 'HAZ'])
        self.assertEqual(report['status'], 'rejected')
        self.assertIn('ambiguous class field', report['reason'])

    def test_report_hash_matches_output(self):
        report, _ = self.prepare('flood', 'flood-100yr', [(SQUARE, {'Var': 1})], ['Var'])
        data = (self.out / 'flood/flood-100yr/Batangas/features.geojsonl').read_bytes()
        self.assertEqual(report['exportSha256'], hashlib.sha256(data).hexdigest())
        self.assertEqual(report['layerMember'], 'flood/flood-100yr/Batangas/B.shp')


if __name__ == '__main__':
    unittest.main()
