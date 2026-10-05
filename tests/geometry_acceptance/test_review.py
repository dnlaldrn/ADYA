import pathlib
import sys
import unittest
from osgeo import ogr

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools/hazards'))


class IntersectionTests(unittest.TestCase):
    def test_actual_dimensions_and_empty(self):
        from geometry_acceptance import intersection_inventory
        for wkt, dimensions in [('POINT (1 2)', [0]), ('LINESTRING (0 0,1 1)', [1]),
                                ('POLYGON ((0 0,2 0,2 2,0 0))', [2]),
                                ('GEOMETRYCOLLECTION (POINT (1 2),LINESTRING (0 0,1 1),POLYGON ((0 0,2 0,2 2,0 0)))', [0, 1, 2]),
                                ('GEOMETRYCOLLECTION EMPTY', [])]:
            value = intersection_inventory(ogr.CreateGeometryFromWkt(wkt))
            self.assertEqual(value['dimensions'], dimensions)
            self.assertEqual(value['empty'], not dimensions)
            self.assertEqual(value['units'], {'length': 'degrees', 'area': 'square degrees'})

    def test_real_shared_contacts(self):
        from geometry_acceptance import intersection_inventory
        a = ogr.CreateGeometryFromWkt('POLYGON ((0 0,1 0,1 1,0 1,0 0))')
        for wkt, dims in [('POLYGON ((1 0,2 0,2 1,1 1,1 0))', [1]),
                          ('POLYGON ((1 1,2 1,2 2,1 2,1 1))', [0]),
                          ('POLYGON ((0.5 0,2 0,2 1,0.5 1,0.5 0))', [2])]:
            self.assertEqual(intersection_inventory(a.Intersection(ogr.CreateGeometryFromWkt(wkt)))['dimensions'], dims)

    def test_failures_do_not_become_zero(self):
        from geometry_acceptance import intersection_inventory
        with self.assertRaises(ValueError):
            intersection_inventory(None)
        with self.assertRaises(ValueError):
            intersection_inventory(ogr.CreateGeometryFromWkt('POINT Z (1 2 3)'))


if __name__ == '__main__':
    unittest.main()
