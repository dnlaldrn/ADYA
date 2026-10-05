"""Diagnostic comparisons in source degrees; no geographic acceptance policy."""
import itertools
import json
import math
import pathlib
import re
from osgeo import gdal, ogr
from geometry_candidates import geometry_pieces, geometry_json, validity, append_row


def checked_operation(operation, label):
    errors = []
    gdal.PushErrorHandler(lambda kind, code, message: errors.append(message))
    try: result = operation()
    finally: gdal.PopErrorHandler()
    if result is None or errors: raise RuntimeError(f'{label}: {errors or "no geometry returned"}')
    return result


def polygon_portion(geometry):
    result = ogr.Geometry(ogr.wkbMultiPolygon)
    for piece in geometry_pieces(geometry):
        if piece.GetGeometryName() == 'POLYGON': result.AddGeometry(piece)
    return result


def boundary_linework(geometry):
    result = ogr.Geometry(ogr.wkbMultiLineString)
    for piece in geometry_pieces(geometry):
        if piece.GetGeometryName() != 'POLYGON': continue
        for i in range(piece.GetGeometryCount()):
            ring = piece.GetGeometryRef(i); line = ogr.Geometry(ogr.wkbLineString)
            for j in range(ring.GetPointCount()): line.AddPoint_2D(*ring.GetPoint(j)[:2])
            result.AddGeometry(line)
    return result


def write_geometry(output_dir, filename, geometry, properties=None):
    file = pathlib.Path(output_dir) / filename; file.parent.mkdir(parents=True, exist_ok=True)
    value = geometry_json(geometry)
    if properties is not None: value = {'type': 'Feature', 'properties': properties, 'geometry': value}
    file.write_text(json.dumps(value, sort_keys=True, separators=(',', ':'), allow_nan=False), encoding='utf-8')
    return filename


def line_segments(geometry):
    if geometry.GetGeometryName() in ('LINESTRING', 'LINEARRING'):
        for i in range(1, geometry.GetPointCount()): yield geometry.GetPoint(i-1)[:2], geometry.GetPoint(i)[:2]
    else:
        for i in range(geometry.GetGeometryCount()): yield from line_segments(geometry.GetGeometryRef(i))


def observe(coordinate, polygons, construction, **extra):
    if not all(math.isfinite(v) for v in coordinate): raise RuntimeError('Nonfinite probe coordinate')
    point = ogr.Geometry(ogr.wkbPoint); point.AddPoint_2D(*coordinate)
    errors = []
    gdal.PushErrorHandler(lambda kind, code, message: errors.append(message))
    try: hits = {m: bool(p.Intersects(point)) for m, p in polygons.items()}
    finally: gdal.PopErrorHandler()
    if errors: raise RuntimeError(f'Probe failed: {errors}')
    return {'coordinate': list(coordinate), 'construction': construction, 'intersects': hits, **extra}


def compare_feature(original, candidates, lineage, output_dir):
    r = {**lineage, 'status': 'failed', 'unresolved': True, 'units': {'length': 'degrees', 'area': 'square degrees'},
         'artifacts': [], 'failures': [], 'probes': [], 'linework': {}, 'collapsed': [],
         'limitations': ['Invalid original interiors are not a truth baseline.', 'Both methods use GEOS; agreement is not independent corroboration.',
                         'Probe locations are observations, not comprehensive defect coverage.', 'Floating point overlay effects are retained without a tolerance.']}
    prefix = f'changes/{lineage["sourceId"]}-{lineage["featureId"]}'
    try:
        original_validity = validity(original)
        polygons = {m: polygon_portion(c) for m, c in candidates.items()}
        if any(not validity(p)['valid'] for p in polygons.values()): raise RuntimeError('Candidate polygon portion invalid; required comparison unavailable')
        original_lines = boundary_linework(original)
        empty_lines = ogr.Geometry(ogr.wkbMultiLineString)
        # GEOS union nodes segments; it does not buffer or move the original linework.
        noded_original = checked_operation(lambda: original_lines.Union(empty_lines), 'node original linework')
        unresolved = False
        r['polygons'] = {}
        for method, candidate in candidates.items():
            poly = polygons[method]
            r['polygons'][method] = write_geometry(output_dir, f'{prefix}-{method}-polygon-view.geojson', poly)
            r['artifacts'].append(r['polygons'][method])
            candidate_lines = boundary_linework(poly)
            noded_candidate = checked_operation(lambda: candidate_lines.Union(empty_lines), 'node candidate linework')
            missing = checked_operation(lambda: noded_original.Difference(noded_candidate), 'missing linework')
            added = checked_operation(lambda: noded_candidate.Difference(noded_original), 'added linework')
            r['linework'][method] = {'missingEmpty': bool(missing.IsEmpty()), 'addedEmpty': bool(added.IsEmpty()), 'missingLength': missing.Length(), 'addedLength': added.Length()}
            unresolved |= not missing.IsEmpty() or not added.IsEmpty()
            for name, change in [('missing', missing), ('added', added)]:
                r['artifacts'].append(write_geometry(output_dir, f'{prefix}-{method}-{name}.geojson', change, {**lineage, 'method': method, 'kind': name}))
            collapsed = ogr.Geometry(ogr.wkbGeometryCollection)
            for piece in geometry_pieces(candidate):
                if piece.GetDimension() < 2 and not piece.IsEmpty(): collapsed.AddGeometry(piece)
            r['artifacts'].append(write_geometry(output_dir, f'{prefix}-{method}-collapsed.geojson', collapsed, {**lineage, 'method': method}))
            if not collapsed.IsEmpty(): r['collapsed'].append(method); unresolved = True
            for piece in geometry_pieces(collapsed):
                if piece.GetGeometryName() == 'POINT': coordinate = piece.GetPoint()[:2]
                elif piece.GetGeometryName() == 'LINESTRING' and piece.GetPointCount(): coordinate = piece.GetPoint(piece.GetPointCount() // 2)[:2]
                else: continue
                r['probes'].append(observe(coordinate, polygons, 'collapsed-component-coordinate', method=method))
            status = validity(candidate)
            unresolved |= not status['valid'] or status['empty']
        diff = checked_operation(lambda: polygons['linework'].SymDifference(polygons['structure']), 'candidate symmetric difference')
        r['topologicallyEqual'] = bool(diff.IsEmpty()); r['symmetricDifferenceArea'] = diff.GetArea()
        r['differenceFile'] = write_geometry(output_dir, f'{prefix}-symmetric-difference.geojson', diff, lineage); r['artifacts'].append(r['differenceFile'])
        unresolved |= not diff.IsEmpty()
        r['originalEquality'] = None
        r['originalPolygonFile'] = None
        if original_validity['valid']:
            r['originalPolygonFile'] = write_geometry(output_dir, f'{prefix}-valid-original-polygon-view.geojson', polygon_portion(original))
            r['artifacts'].append(r['originalPolygonFile'])
            r['originalEquality'] = {m: bool(checked_operation(lambda p=p: p.SymDifference(original), 'valid original equality').IsEmpty()) for m, p in polygons.items()}
            unresolved |= not all(r['originalEquality'].values())
        for diagnostic in original_validity['diagnostics']:
            match = re.search(r'(?:point|at)\s+([-+\d.eE]+)\s+([-+\d.eE]+)', diagnostic)
            if match: r['probes'].append(observe((float(match[1]), float(match[2])), polygons, 'validity-diagnostic', diagnostic=diagnostic))
        if not diff.IsEmpty():
            for piece in geometry_pieces(diff):
                if piece.GetDimension() == 2 and not piece.IsEmpty():
                    point = checked_operation(piece.PointOnSurface, 'difference observation')
                    r['probes'].append(observe(point.GetPoint()[:2], polygons, 'difference-point-on-surface'))
        # A retained original boundary segment provides a boundary observation and both-side probes.
        segment = next((s for s in line_segments(original_lines) if s[0] != s[1]), None)
        if segment:
            a, b = segment; dx, dy = b[0]-a[0], b[1]-a[1]
            midpoint = ((a[0]+b[0])/2, (a[1]+b[1])/2)
            offset = (-dy/1024, dx/1024)
            for side in [0, -1, 1]:
                r['probes'].append(observe((midpoint[0]+side*offset[0], midpoint[1]+side*offset[1]), polygons, 'boundary-normal',
                                          segment=[list(a), list(b)], side=side, offset=list(offset), offsetRule='segment normal / 1024; observational distance, not tolerance'))
        if not r['probes']: r['probeNotice'] = 'No nonempty boundary, collapse, diagnostic or disagreement location is available.'
        r['status'] = 'completed'; r['unresolved'] = bool(unresolved)
    except Exception as error:
        r['failures'].append(str(error))
    append_row(output_dir, 'comparisons.jsonl', r)
    return r


def load_geometry(file):
    value = json.loads(pathlib.Path(file).read_text(encoding='utf-8'))
    return ogr.CreateGeometryFromJson(json.dumps(value.get('geometry', value)))


def compare_source_overlaps(feature_rows, output_dir):
    results = []
    for first, second in itertools.combinations(feature_rows, 2):
        if first['attributes'] == second['attributes']: continue
        for method in ('linework', 'structure'):
            r = {'sourceId': first['sourceId'], 'featureIds': [first['featureId'], second['featureId']], 'method': method,
                 'groups': [first['attributes'], second['attributes']], 'units': 'square degrees', 'status': 'failed',
                 'newOverlapArea': None, 'newOverlapArtifact': None,
                 'interpretation': 'Candidate overlap between distinct raw attribute groups; invalid originals cannot establish whether it is new.'}
            try:
                a = load_geometry(pathlib.Path(output_dir) / first['polygons'][method])
                b = load_geometry(pathlib.Path(output_dir) / second['polygons'][method])
                intersection = checked_operation(lambda: a.Intersection(b), 'source class overlap')
                r['empty'] = bool(intersection.IsEmpty()); r['area'] = intersection.GetArea()
                filename = f'changes/{first["sourceId"]}-{first["featureId"]}-{second["featureId"]}-{method}-overlap.geojson'
                r['artifact'] = write_geometry(output_dir, filename, intersection, {'sourceId': first['sourceId'], 'method': method, 'featureIds': r['featureIds']})
                if first.get('originalPolygonFile') and second.get('originalPolygonFile'):
                    first_original = load_geometry(pathlib.Path(output_dir) / first['originalPolygonFile'])
                    second_original = load_geometry(pathlib.Path(output_dir) / second['originalPolygonFile'])
                    baseline = checked_operation(lambda: first_original.Intersection(second_original), 'valid original overlap baseline')
                    new_overlap = checked_operation(lambda: intersection.Difference(baseline), 'new candidate overlap')
                    r['newOverlapArea'] = new_overlap.GetArea()
                    r['newOverlapArtifact'] = write_geometry(output_dir, filename.replace('-overlap.geojson','-new-overlap.geojson'), new_overlap)
                    r['interpretation'] = 'New overlap compared with both already-valid original polygon interiors.'
                    first_original = None; second_original = None; baseline = None; new_overlap = None
                r['status'] = 'completed'
                a = None; b = None; intersection = None
            except Exception as error: r['error'] = str(error)
            results.append(r)
    return results


def visual_panel(label, geometries, extent, max_segments=3500, detail=False):
    total = sum(sum(1 for _ in line_segments(g)) for g in geometries.values())
    stride = max(1, math.ceil(total/max_segments))
    lines = []; omitted = 0
    for name, geometry in geometries.items():
        for index, (a, b) in enumerate(line_segments(geometry)):
            if detail:
                if max(a[0],b[0]) < extent[0] or min(a[0],b[0]) > extent[1] or max(a[1],b[1]) < extent[2] or min(a[1],b[1]) > extent[3]: continue
                if len(lines) >= max_segments: omitted += 1; continue
            elif index % stride: continue
            lines.append({'method': name, 'points': [list(a), list(b)]})
    notice = f'Display-only segment sampling stride {stride}; {total} original/candidate segments; full files retain every vertex.' if not detail and stride > 1 else 'Display-only local segment selection; complete geometry is linked.'
    if omitted:
        return {'label': label, 'extent': extent, 'lines': [], 'omitted': True, 'notice': f'Panel omitted: local segment count exceeds {max_segments}; full geometry retained.'}
    return {'label': label, 'extent': extent, 'lines': lines, 'omitted': False, 'notice': notice}


def feature_visuals(original, candidates, comparison, lineage, output_dir):
    geometries = {'original': boundary_linework(original), **{m: boundary_linework(polygon_portion(g)) for m, g in candidates.items()}}
    diff = load_geometry(pathlib.Path(output_dir) / comparison['differenceFile'])
    geometries['difference'] = boundary_linework(diff)
    envelope = list(original.GetEnvelope())
    panels = [visual_panel(f'{lineage["sourceId"]} / {lineage["featureId"]} overview', geometries, envelope)]
    if comparison['probes']:
        x, y = comparison['probes'][0]['coordinate']; span = max(envelope[1]-envelope[0], envelope[3]-envelope[2])/1024 or math.ulp(x or 1)*1024
        extent = [x-span, x+span, y-span, y+span]
        panels.append(visual_panel(f'{lineage["sourceId"]} / {lineage["featureId"]} detail at {x}, {y}', geometries, extent, detail=True))
    if not diff.IsEmpty():
        extent = list(diff.GetEnvelope()); pad = max(extent[1]-extent[0],extent[3]-extent[2])/20
        extent = [extent[0]-pad,extent[1]+pad,extent[2]-pad,extent[3]+pad]
        panels.append(visual_panel(f'{lineage["sourceId"]} / {lineage["featureId"]} method difference detail',geometries,extent,detail=True))
    return panels
