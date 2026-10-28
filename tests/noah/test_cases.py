import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools/hazards'))


def feature(fid, props, ring):
    return json.dumps({'type': 'Feature', 'id': fid, 'properties': props, 'geometry': {'type': 'Polygon', 'coordinates': [ring]}})


def box(x0, y0, x1, y1):
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1], [x0, y0]]


class CaseTests(unittest.TestCase):
    def test_expectations_follow_demo_policy(self):
        from noah_cases import expected_for, load, point
        with tempfile.TemporaryDirectory() as temp:
            path = pathlib.Path(temp) / 'f.geojsonl'
            path.write_text('\n'.join([feature(0, {'Var': 1.0}, box(0, 0, 2, 2)), feature(1, {'Var': 3.0}, box(1, 1, 3, 3))]) + '\n')
            source = {'hazardId': 'flood', 'scenarioId': 'flood-5yr', 'classField': 'Var', 'features': load(path)}
            single = expected_for(source, point(0.5, 0.5), True)
            self.assertEqual((single['state'], single['classification'], single['coverageStatus'], single['featureIds']), ('available', 'Low', 'supported_at_point', ['0']))
            self.assertNotIn('classificationBasis', single)
            overlap = expected_for(source, point(1.5, 1.5), True)
            self.assertEqual((overlap['state'], overlap['classification'], overlap['coverageStatus'], overlap['featureIds']), ('available', 'High', 'supported_at_point', ['0', '1']))
            blank = expected_for(source, point(5, 5), True)
            self.assertEqual((blank['state'], blank['reason'], blank['classification'], blank['coverageStatus']), ('available', None, 'Very low', 'supported_at_point'))
            outside = expected_for(source, point(0.5, 0.5), False)
            self.assertEqual((outside['reason'], outside['coverageStatus']), ('outside_pilot', 'outside_pilot'))
            self.assertNotIn('classificationBasis', outside)


if __name__ == '__main__':
    unittest.main()
