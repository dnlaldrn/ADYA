"""Offline file-based CLI; final approval flags belong exclusively to Node."""
import argparse
import json
import pathlib
import sys
from geometry_candidates import inspect_runtime, process_source, METHODS, digest
from geometry_comparison import compare_feature, compare_source_overlaps, feature_visuals


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--inputs', required=True); parser.add_argument('--output', required=True)
    args = parser.parse_args()
    output = pathlib.Path(args.output).resolve()
    result = {'toolVersions': {}, 'settings': METHODS, 'sources': [], 'comparisonFailures': [], 'artifactHashes': {}}
    try:
        result['toolVersions'] = inspect_runtime()
        config = json.loads(pathlib.Path(args.inputs).read_text(encoding='utf-8'))
        panels = []
        for file in ('attributes.jsonl','originals.jsonl','candidates.jsonl','pieces.jsonl','comparisons.jsonl'):
            with (output / file).open('x', encoding='utf-8'): pass
        for source in config['sources']:
            source['archive'] = str(output / source['archive'])
            overlap_rows = []
            def on_feature(original, candidates, lineage, attrs, findings):
                comparison = compare_feature(original, candidates, lineage, output)
                if comparison['status'] != 'completed': result['comparisonFailures'].extend(comparison['failures'])
                else:
                    overlap_rows.append({**lineage, 'attributes': attrs, 'polygons': comparison['polygons'], 'originalPolygonFile': comparison['originalPolygonFile']})
                    panels.extend(feature_visuals(original, candidates, comparison, lineage, output))
                return comparison
            processed = process_source(source, output, on_feature)
            processed['overlaps'] = compare_source_overlaps(overlap_rows, output)
            for row in processed['overlaps']:
                if row['status'] != 'completed': result['comparisonFailures'].append(row['error'])
            result['sources'].append(processed)
        (output / 'visual-data.json').write_text(json.dumps({'panels': panels}, sort_keys=True, separators=(',', ':')), encoding='utf-8')
        for file in sorted(output.rglob('*')):
            if file.is_file() and (file.suffix in ('.jsonl','.geojson') or file.name == 'visual-data.json'):
                result['artifactHashes'][file.relative_to(output).as_posix()] = digest(file)
        (output / 'worker-result.json').write_text(json.dumps(result, sort_keys=True, indent=2), encoding='utf-8')
        return 1 if result['comparisonFailures'] else 0
    except Exception as error:
        result['error'] = str(error)
        (output / 'worker-result.json').write_text(json.dumps(result, indent=2), encoding='utf-8')
        print(str(error), file=sys.stderr)
        return 1


if __name__ == '__main__': sys.exit(main())
