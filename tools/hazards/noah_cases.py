"""Derive automated demo point cases natively (OGR) from prepared NOAH sources and the boundary.

Coverage is the Batangas boundary (NOAH metadata coverage statement): one class -> that level, several classes ->
the more severe (High > Medium > Low), no polygon -> the documented "Very low" class, outside the boundary -> outside_pilot.
"""
import argparse
import json
import pathlib
import sys

from osgeo import ogr

ogr.UseExceptions()
LABELS = {1.0: 'Low', 2.0: 'Medium', 3.0: 'High'}
PRIORITY = ['High', 'Medium', 'Low']
NAMED = [('batangas-city', 13.7565, 121.0583), ('lipa-inland', 13.9411, 121.1631), ('manila-outside', 14.5995, 120.9842)]


def load(path):
    dataset = ogr.Open(str(path))
    layer = dataset.GetLayer(0)
    # Clone so geometries outlive the dataset (osgeo frees children with their parent).
    return [(feature.GetFID() if feature.GetFID() >= 0 else index, dict(feature.items()), feature.GetGeometryRef().Clone()) for index, feature in enumerate(layer)]


def point(lat, lon):
    geometry = ogr.Geometry(ogr.wkbPoint)
    geometry.AddPoint_2D(lon, lat)
    return geometry


def expected_for(source, location, inside):
    base = {'hazardId': source['hazardId'], 'scenarioId': source['scenarioId']}
    if not inside:
        return {**base, 'state': 'unavailable', 'reason': 'outside_pilot', 'classification': None, 'coverageStatus': 'outside_pilot'}
    hits = [(fid, LABELS[float(props[source['classField']])]) for fid, props, geometry in source['features'] if geometry.Intersects(location)]
    classes = sorted({label for _, label in hits})
    if not hits:
        return {**base, 'state': 'available', 'reason': None, 'classification': 'Very low', 'coverageStatus': 'supported_at_point', 'featureIds': []}
    level = next(label for label in PRIORITY if label in classes)
    return {**base, 'state': 'available', 'reason': None, 'classification': level, 'coverageStatus': 'supported_at_point', 'featureIds': [str(fid) for fid, _ in hits]}


def build_cases(prepared_root, inventory, boundary_path, scenarios=None):
    boundary = [geometry for _, _, geometry in load(boundary_path)]
    sources = []
    for item in inventory['items']:
        if item['status'] != 'extracted' or (scenarios and item['scenario'] not in scenarios):
            continue
        report = json.loads((prepared_root / item['dir'] / 'prepare-report.json').read_text(encoding='utf-8'))
        if report['status'] != 'prepared':
            continue
        sources.append({'hazardId': item['hazard'], 'scenarioId': item['scenario'], 'classField': report['classField'],
                        'features': load(prepared_root / item['dir'] / 'features.geojsonl')})
    points = list(NAMED)
    for source in sources:
        for fid, _, geometry in source['features']:
            surface = geometry.PointOnSurface()
            points.append((f"{source['scenarioId']}-fid{fid}", round(surface.GetY(), 7), round(surface.GetX(), 7)))
    cases = []
    for case_id, lat, lon in points:
        location = point(lat, lon)
        inside = any(geometry.Intersects(location) for geometry in boundary)
        cases.append({'id': case_id, 'point': {'latitude': lat, 'longitude': lon}, 'expected': [expected_for(s, location, inside) for s in sources]})
    return cases


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--prepared', required=True)
    parser.add_argument('--inventory', required=True)
    parser.add_argument('--boundary', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--scenarios', help='comma-separated scenario ids to include (default: all prepared)')
    args = parser.parse_args(argv)
    inventory = json.loads(pathlib.Path(args.inventory).read_text(encoding='utf-8'))
    cases = build_cases(pathlib.Path(args.prepared), inventory, args.boundary, args.scenarios and args.scenarios.split(','))
    pathlib.Path(args.out).write_text(json.dumps(cases, indent=2), encoding='utf-8')
    print(json.dumps({'cases': len(cases)}))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
