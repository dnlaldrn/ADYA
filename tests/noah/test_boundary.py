import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools/hazards'))
from osgeo import ogr, osr  # noqa: E402


def write_admin2(path, rows):
    driver = ogr.GetDriverByName('GeoJSON')
    source = driver.CreateDataSource(str(path))
    srs = osr.SpatialReference()
    srs.ImportFromEPSG(4326)
    layer = source.CreateLayer('phl_admbnda_adm2', srs, ogr.wkbPolygon)
    layer.CreateField(ogr.FieldDefn('ADM2_PCODE', ogr.OFTString))
    for pcode, x in rows:
        feature = ogr.Feature(layer.GetLayerDefn())
        feature.SetField('ADM2_PCODE', pcode)
        feature.SetGeometry(ogr.CreateGeometryFromWkt(f'POLYGON(({x} 0,{x + 1} 0,{x + 1} 1,{x} 0))'))
        layer.CreateFeature(feature)
    source = None


class BoundaryFilterTests(unittest.TestCase):
    def test_exports_single_matching_province(self):
        from boundary_filter import filter_boundary
        with tempfile.TemporaryDirectory() as temp:
            source, out = pathlib.Path(temp) / 'adm2.geojson', pathlib.Path(temp) / 'out.geojson'
            write_admin2(source, [('PH04010', 0), ('PH04021', 5)])
            filter_boundary(source, 'PH04010', out)
            features = json.loads(out.read_text())['features']
            self.assertEqual([f['properties']['ADM2_PCODE'] for f in features], ['PH04010'])

    def test_no_match_raises(self):
        from boundary_filter import filter_boundary
        with tempfile.TemporaryDirectory() as temp:
            source = pathlib.Path(temp) / 'adm2.geojson'
            write_admin2(source, [('PH04021', 5)])
            with self.assertRaisesRegex(RuntimeError, 'exactly one'):
                filter_boundary(source, 'PH04010', pathlib.Path(temp) / 'out.geojson')


if __name__ == '__main__':
    unittest.main()
