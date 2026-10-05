"""Lossless selected-candidate export with streamed piece references."""
import hashlib
import json
import math
import pathlib
from contextlib import ExitStack
from osgeo import ogr
from geometry_candidates import geometry_json, geometry_pieces, digest


def decode_attributes(row):
    fields, values = row['fields'], row['values']
    if len(fields) != len(values):
        raise ValueError('Attribute accounting mismatch')
    result = {}
    names = set()
    for field, typed in zip(fields, values):
        name, kind = field['name'], field['type']
        if not isinstance(name, str) or not name or name in names or kind not in (0, 2, 4, 12) or typed['type'] != kind:
            raise ValueError('Unsupported/duplicate field')
        names.add(name)
        state, value = typed['state'], typed['value']
        if state in ('unset', 'null'):
            if value is not None:
                raise ValueError('Invalid null/unset attribute')
            if state == 'null':
                result[name] = None
            continue
        if state != 'value' or not isinstance(value, str):
            raise ValueError('Invalid typed scalar')
        if kind in (0, 12):
            parsed = int(value)
            if str(parsed) != value or abs(parsed) > 9007199254740991:
                raise ValueError('Unsafe/noncanonical integer')
            result[name] = parsed
        elif kind == 2:
            parsed = float.fromhex(value)
            if not math.isfinite(parsed) or (parsed == 0 and math.copysign(1, parsed) < 0):
                raise ValueError('Nonfinite/signed-zero real unsupported by JSON/PostGIS path')
            result[name] = parsed
        else:
            result[name] = value
    return result


def rows(file):
    with pathlib.Path(file).open(encoding='utf-8') as stream:
        for index, line in enumerate(stream):
            if not line.endswith('\n') or not line.strip():
                raise ValueError('Require nonempty LF-terminated JSONL rows')
            yield index, json.loads(line)


def identity(row):
    return tuple(row[k] for k in ('sourceId', 'layer', 'featureId', 'attributeRef'))


def write_row(stream, row):
    stream.write(json.dumps(row, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False) + '\n')


def checked_coordinates(geometry):
    if geometry.Is3D() or geometry.IsMeasured():
        raise ValueError('Require 2D geometry')
    kind = ogr.GT_Flatten(geometry.GetGeometryType())
    points = geometry.GetPoints() if kind in (ogr.wkbPoint, ogr.wkbLineString, ogr.wkbLinearRing) else []
    for point in points or []:
        x, y = point[:2]
        if not all(math.isfinite(v) and not (v == 0 and math.copysign(1, v) < 0) for v in (x, y)) or abs(x) > 180 or abs(y) > 90:
            raise ValueError('Unsafe EPSG:4326 coordinate')
    for index in range(geometry.GetGeometryCount()):
        checked_coordinates(geometry.GetGeometryRef(index))


def export_selected(packet_root, verified_review, output_root):
    root, output = pathlib.Path(packet_root), pathlib.Path(output_root)
    sources = {s['sourceId']: s for s in verified_review['sources']}
    if not sources or any(s['disposition'] != 'accepted' or s.get('method') not in ('linework', 'structure') for s in sources.values()):
        raise ValueError('All source decisions must be accepted')
    output.mkdir(exist_ok=False)
    hashes = {file: digest(root / file) for file in ('attributes.jsonl', 'candidates.jsonl', 'pieces.jsonl')}
    manifest = json.loads((root / 'manifest.json').read_text(encoding='utf-8')) if (root / 'manifest.json').exists() else {'features': []}
    findings = {identity(f): f for f in manifest['features']}
    candidates = iter(rows(root / 'candidates.jsonl'))
    pieces = iter(rows(root / 'pieces.jsonl'))
    current_piece = next(pieces, None)
    accounting = {s: {'sourceId': s, 'featureCount': 0, 'pieceCount': 0, 'featureIds': []} for s in sources}
    seen = set()
    with ExitStack() as stack:
        stack.callback(candidates.close)
        stack.callback(pieces.close)
        attribute_rows = rows(root / 'attributes.jsonl')
        stack.callback(attribute_rows.close)
        files = {s: (stack.enter_context((output / (s + '.geojsonl')).open('x', encoding='utf-8', newline='\n')),
                     stack.enter_context((output / (s + '-lineage.jsonl')).open('x', encoding='utf-8', newline='\n'))) for s in sources}
        for attribute_index, attrs in attribute_rows:
            key = identity(attrs)
            source_id, layer, fid, reference = key
            if source_id not in sources or (source_id, fid) in seen:
                raise ValueError('Unknown/duplicate original FID')
            seen.add((source_id, fid))
            selected_method = sources[source_id]['method']
            selected = None
            selected_index = None
            for method in ('linework', 'structure'):
                candidate_index, candidate = next(candidates)
                if identity(candidate) != key or candidate['method'] != method:
                    raise ValueError('Candidate attribute/order lineage mismatch')
                if method == selected_method:
                    selected, selected_index = candidate, candidate_index
                candidate = None
            geometry = ogr.CreateGeometryFromJson(json.dumps(selected['geometry'], allow_nan=False))
            if geometry is None or geometry.GetGeometryName() not in ('POLYGON', 'MULTIPOLYGON') or geometry.IsEmpty() or not geometry.IsValid():
                raise ValueError('Selected candidate is not valid nonempty polygonal geometry')
            checked_coordinates(geometry)
            native = geometry_json(geometry)
            properties = decode_attributes(attrs)
            finding = findings.get(key)
            expected_count = finding['candidates'][selected_method]['pieces'] if finding else selected.get('pieces')
            if not isinstance(expected_count, int) or expected_count <= 0:
                raise ValueError('Missing selected piece accounting')
            data, sidecar = files[source_id]
            write_row(data, {'type': 'Feature', 'id': fid, 'properties': properties, 'geometry': native,
                             'adyaGeometryProvenance': {'schemaVersion': 1, 'sourceId': source_id, 'layer': layer, 'featureId': fid,
                                                        'method': selected_method, 'researchManifestSha256': verified_review['researchManifestSha256'],
                                                        'acceptanceReviewSha256': verified_review['reviewHash']}})
            write_row(sidecar, {'kind': 'feature', 'sourceId': source_id, 'layer': layer, 'featureId': fid, 'method': selected_method,
                               'attributes': attrs, 'attributeRow': attribute_index, 'attributeSha256': hashes['attributes.jsonl'],
                               'candidateRow': selected_index, 'candidateSha256': hashes['candidates.jsonl'],
                               'geometryIsoWkbSha256': hashlib.sha256(geometry.ExportToIsoWkb()).hexdigest(), 'pieceCount': expected_count})
            expected_pieces = iter(geometry_pieces(geometry))
            selected_count = 0
            while current_piece is not None and identity(current_piece[1]) == key:
                piece_index, piece = current_piece
                if piece['method'] == selected_method:
                    if piece['pieceIndex'] != selected_count:
                        raise ValueError('Selected piece sequence mismatch')
                    expected = next(expected_pieces, None)
                    actual = ogr.CreateGeometryFromJson(json.dumps(piece['geometry'], allow_nan=False))
                    if expected is None or actual is None or expected.ExportToIsoWkb() != actual.ExportToIsoWkb():
                        raise ValueError('Selected piece/full candidate mismatch')
                    write_row(sidecar, {'kind': 'piece', 'sourceId': source_id, 'layer': layer, 'featureId': fid, 'method': selected_method,
                                       'pieceIndex': selected_count, 'pieceRow': piece_index, 'pieceSha256': hashes['pieces.jsonl']})
                    selected_count += 1
                    expected = None
                    actual = None
                current_piece = next(pieces, None)
            if selected_count != expected_count or next(expected_pieces, None) is not None:
                raise ValueError('Missing selected lineage pieces')
            accounting[source_id]['featureCount'] += 1
            accounting[source_id]['pieceCount'] += selected_count
            accounting[source_id]['featureIds'].append(fid)
            geometry = None
            selected = None
            native = None
        if next(candidates, None) is not None or current_piece is not None or any(s['featureCount'] == 0 for s in accounting.values()):
            raise ValueError('Incomplete export source accounting')
    for file, checksum in hashes.items():
        if digest(root / file) != checksum:
            raise ValueError('Export input mutation')
    return {'sourceInventory': list(accounting.values()), 'artifactHashes': {file.name: digest(file) for file in sorted(output.iterdir())}}
