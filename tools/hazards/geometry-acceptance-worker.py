"""Measure existing private artifacts; never manufacture acceptance decisions."""
import argparse
import json
import pathlib
from osgeo import ogr
from geometry_candidates import inspect_runtime, digest
from geometry_acceptance import intersection_inventory


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--packet', required=True)
    parser.add_argument('--inventory', required=True)
    parser.add_argument('--output', required=True)
    parser.add_argument('--mode', choices=('prepare', 'export'), default='prepare')
    parser.add_argument('--review')
    args = parser.parse_args()
    root = pathlib.Path(args.packet).resolve()
    inventory = json.loads(pathlib.Path(args.inventory).read_text(encoding='utf-8'))
    if args.mode == 'export':
        from geometry_export import export_selected
        review = json.loads(pathlib.Path(args.review).read_text(encoding='utf-8'))
        result = export_selected(root, review, pathlib.Path(args.output))
        result['toolVersions'] = inspect_runtime()
        with (pathlib.Path(args.output) / 'worker-result.json').open('x', encoding='utf-8') as stream:
            json.dump(result, stream, ensure_ascii=False, allow_nan=False, indent=2)
        return
    result = {'schemaVersion': 1, 'purpose': 'geometry-intersection-inventory', 'approvalStatus': 'not-approved',
              'releaseEligible': False, 'researchManifestSha256': inventory['manifestHash'],
              'toolVersions': inspect_runtime(), 'pairs': []}
    for pair in inventory['pairs']:
        row = {'sourceId': pair['sourceId'], 'featureIds': pair['featureIds'], 'methods': {}}
        for method, ref in pair['artifacts'].items():
            file = (root / ref['file']).resolve()
            if not file.is_relative_to(root) or digest(file) != ref['sha256']:
                raise ValueError('Intersection artifact checksum/path mismatch')
            value = json.loads(file.read_text(encoding='utf-8'))
            geometry = ogr.CreateGeometryFromJson(json.dumps(value.get('geometry', value), allow_nan=False))
            row['methods'][method] = {**intersection_inventory(geometry), 'artifact': ref}
            geometry = None
            value = None
            if digest(file) != ref['sha256']:
                raise ValueError('Intersection artifact mutation')
        result['pairs'].append(row)
    with pathlib.Path(args.output).open('x', encoding='utf-8', newline='\n') as stream:
        json.dump(result, stream, ensure_ascii=False, allow_nan=False, indent=2)
        stream.write('\n')


if __name__ == '__main__':
    main()
