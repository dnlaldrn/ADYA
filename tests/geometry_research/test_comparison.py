import json
import pathlib
import sys
import tempfile
import unittest
from unittest.mock import patch
from osgeo import ogr
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools/hazards'))
from geometry_candidates import make_candidates, geometry_json
from geometry_comparison import compare_feature, compare_source_overlaps, polygon_portion, boundary_linework, checked_operation, feature_visuals


class ComparisonTests(unittest.TestCase):
    def compare(self, wkt):
        original = ogr.CreateGeometryFromWkt(wkt)
        with tempfile.TemporaryDirectory() as root:
            result = compare_feature(original, make_candidates(original), {'sourceId': 'test', 'layer': 'shape', 'featureId': '0'}, root)
            for file in result['artifacts']: self.assertTrue((pathlib.Path(root) / file).exists())
            return result

    def test_valid_holes_multipart_and_unchanged_edges(self):
        for wkt in ['POLYGON ((0 0,3 0,3 3,0 3,0 0),(1 1,1 2,2 2,2 1,1 1))',
                    'MULTIPOLYGON (((0 0,1 0,1 1,0 1,0 0)),((2 2,3 2,3 3,2 3,2 2)))']:
            r = self.compare(wkt); self.assertEqual(r['status'], 'completed')
            self.assertTrue(r['topologicallyEqual']); self.assertFalse(r['unresolved'])
            for method in r['linework'].values(): self.assertTrue(method['addedEmpty']); self.assertTrue(method['missingEmpty'])
            self.assertTrue(all(r['originalEquality'].values()))

    def test_noded_but_unmoved(self):
        r = self.compare('POLYGON ((0 0,2 2,0 2,2 0,0 0))')
        self.assertEqual(r['status'], 'completed'); self.assertIsNone(r['originalEquality'])
        self.assertNotIn('originalArea', r)
        for v in r['linework'].values(): self.assertTrue(v['addedEmpty']); self.assertTrue(v['missingEmpty'])
        self.assertTrue(r['probes']); self.assertTrue(any(p['construction'] == 'boundary-normal' for p in r['probes']))

    def test_method_disagreement(self):
        r = self.compare('MULTIPOLYGON (((0 0,4 0,4 4,0 4,0 0)),((1 1,2 1,2 2,1 2,1 1)))')
        self.assertFalse(r['topologicallyEqual']); self.assertTrue(r['unresolved']); self.assertGreater(r['symmetricDifferenceArea'], 0)
        self.assertTrue(any(p['construction'] == 'difference-point-on-surface' for p in r['probes']))

    def test_collapsed_lines_points_and_polygon_view(self):
        for wkt in ['POLYGON ((0 0,1 1,2 2,0 0))', 'POLYGON ((0 0,0 0,0 0,0 0))']:
            r = self.compare(wkt); self.assertTrue(r['unresolved']); self.assertTrue(r['collapsed'])
        collection = ogr.CreateGeometryFromWkt('GEOMETRYCOLLECTION (POINT (0 0),LINESTRING (0 0,1 1),POLYGON ((0 0,1 0,1 1,0 0)))')
        self.assertEqual(polygon_portion(collection).GetGeometryCount(), 1)

    def test_comparison_failures_are_not_zero_change(self):
        original = ogr.CreateGeometryFromWkt('POLYGON ((0 0,1 0,1 1,0 0))')
        with tempfile.TemporaryDirectory() as root:
            with patch('geometry_comparison.checked_operation', side_effect=RuntimeError('overlay failed')):
                r = compare_feature(original, make_candidates(original), {'sourceId': 't', 'layer': 's', 'featureId': '0'}, root)
            self.assertEqual(r['status'], 'failed'); self.assertNotIn('symmetricDifferenceArea', r); self.assertIn('overlay failed', r['failures'][0])
        with self.assertRaises(RuntimeError): checked_operation(lambda: None, 'null operation')

    def test_overlaps_preserve_raw_groups(self):
        with tempfile.TemporaryDirectory() as root:
            rows = []
            for i, wkt in enumerate(['POLYGON ((0 0,2 0,2 2,0 2,0 0))','POLYGON ((1 0,3 0,3 2,1 2,1 0))']):
                files = {}
                for method in ['linework','structure']:
                    file = f'{i}-{method}.geojson'; files[method] = file
                    (pathlib.Path(root)/file).write_text(json.dumps(geometry_json(ogr.CreateGeometryFromWkt(wkt))))
                rows.append({'sourceId': 't', 'layer': 's', 'featureId': str(i), 'attributes': {'class': i}, 'polygons': files})
            r = compare_source_overlaps(rows, root)
            self.assertEqual(len(r), 2); self.assertTrue(all(x['area'] == 2 for x in r)); self.assertEqual(r[0]['groups'], [{'class': 0}, {'class': 1}])
            self.assertTrue(all(x['newOverlapArea'] is None for x in r))

    def test_already_valid_overlap_baseline_and_change_visuals(self):
        with tempfile.TemporaryDirectory() as root:
            rows = []
            geometries = []
            for i, wkt in enumerate(['POLYGON ((0 0,2 0,2 2,0 2,0 0))','POLYGON ((1 0,3 0,3 2,1 2,1 0))']):
                g = ogr.CreateGeometryFromWkt(wkt); geometries.append(g)
                lineage = {'sourceId':'t','layer':'s','featureId':str(i)}
                r = compare_feature(g,make_candidates(g),lineage,root)
                rows.append({**lineage,'attributes':{'class':i},'polygons':r['polygons'],'originalPolygonFile':r['originalPolygonFile']})
            overlap = compare_source_overlaps(rows,root)
            self.assertTrue(all(x['newOverlapArea'] == 0 for x in overlap))
            g = ogr.CreateGeometryFromWkt('MULTIPOLYGON (((0 0,4 0,4 4,0 4,0 0)),((1 1,2 1,2 2,1 2,1 1)))')
            lineage = {'sourceId':'v','layer':'s','featureId':'0'}; candidates = make_candidates(g)
            r = compare_feature(g,candidates,lineage,root)
            panels = feature_visuals(g,candidates,r,lineage,root)
            self.assertTrue(any(line['method'] == 'difference' for p in panels for line in p['lines']))


if __name__ == '__main__': unittest.main()
