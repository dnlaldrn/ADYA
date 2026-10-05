"""Retain original attributes and complete, explicitly selected OGR repair results."""
import hashlib
import json
import math
import pathlib
import platform
import stat
import zipfile
from osgeo import gdal, ogr, osr

gdal.UseExceptions()
ogr.UseExceptions()
METHODS = {'linework': ['METHOD=LINEWORK'], 'structure': ['METHOD=STRUCTURE', 'KEEP_COLLAPSED=YES']}


def digest(file):
    with open(file, 'rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def make_candidates(geometry):
    results = {}
    for name, options in METHODS.items():
        errors = []
        gdal.PushErrorHandler(lambda kind, code, message: errors.append(message))
        try:
            candidate = geometry.MakeValid(options)
        finally:
            gdal.PopErrorHandler()
        if candidate is None or errors:
            raise RuntimeError(f'MakeValid {name} unavailable/failed: {errors}')
        results[name] = candidate
    return results


def inspect_runtime():
    gdal_version = gdal.VersionInfo('RELEASE_NAME')
    geos = (ogr.GetGEOSVersionMajor(), ogr.GetGEOSVersionMinor(), ogr.GetGEOSVersionMicro())
    if tuple(int(n) for n in gdal_version.split('.')[:2]) < (3, 9) or geos < (3, 10, 0):
        raise RuntimeError('Require GDAL >= 3.9 and GEOS >= 3.10')
    # A nested shell becomes a hole under linework and a filled union under structure.
    fixture = ogr.CreateGeometryFromWkt('MULTIPOLYGON (((0 0,4 0,4 4,0 4,0 0)),((1 1,2 1,2 2,1 2,1 1)))')
    candidates = make_candidates(fixture)
    if candidates['linework'].SymDifference(candidates['structure']).IsEmpty():
        raise RuntimeError('Explicit method support could not be established')
    collapse = make_candidates(ogr.CreateGeometryFromWkt('POLYGON ((0 0,1 1,2 2,0 0))'))
    if not any(p.GetDimension() < 2 for p in geometry_pieces(collapse['structure'])):
        raise RuntimeError('KEEP_COLLAPSED support could not be established')
    return {'Python': platform.python_version(), 'GDAL': gdal_version, 'GEOS': '.'.join(map(str, geos)), 'methodsVerified': True}


def safe_member(name):
    if not isinstance(name, str) or not name or '\\' in name or ':' in name or name.startswith('/') or any(p in ('', '.', '..') for p in name.split('/')) or any(ord(c) < 32 for c in name):
        raise ValueError('Unsafe ZIP member')


def verify_archive(source):
    if digest(source['archive']) != source['sha256']:
        raise ValueError('Archive checksum mismatch')
    expected = {}
    for item in source['members']:
        safe_member(item['path'])
        if item['path'].casefold() in expected: raise ValueError('Duplicate inventory member')
        expected[item['path'].casefold()] = item
    with zipfile.ZipFile(source['archive']) as archive:
        seen = set()
        for info in archive.infolist():
            safe_member(info.filename)
            key = info.filename.casefold()
            if key in seen or key not in expected or info.filename != expected[key]['path'] or info.is_dir() or stat.S_ISLNK(info.external_attr >> 16):
                raise ValueError('Duplicate, unlisted or unsupported ZIP member')
            seen.add(key); item = expected[key]
            with archive.open(info) as stream: checksum = hashlib.file_digest(stream, 'sha256').hexdigest()
            if info.file_size != item['bytes'] or checksum != item['sha256']: raise ValueError('Member checksum/size mismatch')
        if seen != set(expected): raise ValueError('Missing ZIP members')


def validate_fid(fid, seen):
    if not isinstance(fid, int) or fid < 0 or fid in seen: raise ValueError('Absent or duplicate original FID')
    seen.add(fid)


def typed_attributes(feature):
    fields, values = [], []
    for index in range(feature.GetFieldCount()):
        field = feature.GetFieldDefnRef(index)
        kind = field.GetType()
        fields.append({'name': field.GetName(), 'type': kind, 'typeName': field.GetTypeName(), 'subtype': field.GetSubType(), 'width': field.GetWidth(), 'precision': field.GetPrecision()})
        state = 'unset' if not feature.IsFieldSet(index) else 'null' if feature.IsFieldNull(index) else 'value'
        value = feature.GetField(index) if state == 'value' else None
        if state == 'value':
            if kind in (ogr.OFTInteger, ogr.OFTInteger64): value = str(value)
            elif kind == ogr.OFTReal:
                if not math.isfinite(value): raise ValueError('Nonfinite attribute')
                value = value.hex()
            elif kind in (ogr.OFTIntegerList, ogr.OFTInteger64List): value = [str(v) for v in value]
            elif kind == ogr.OFTRealList:
                if any(not math.isfinite(v) for v in value): raise ValueError('Nonfinite attribute')
                value = [v.hex() for v in value]
            elif kind == ogr.OFTBinary: value = bytes(feature.GetFieldAsBinary(index)).hex()
            elif kind in (ogr.OFTDate, ogr.OFTTime, ogr.OFTDateTime): value = list(feature.GetFieldAsDateTime(index))
            elif kind not in (ogr.OFTString, ogr.OFTStringList): raise ValueError(f'Unsupported attribute type {kind}')
        values.append({'type': kind, 'state': state, 'value': value})
    result = {'fields': fields, 'values': values}
    if json.loads(json.dumps(result, allow_nan=False)) != result: raise ValueError('Attribute serialization mismatch')
    return result


def geometry_pieces(geometry):
    if ogr.GT_Flatten(geometry.GetGeometryType()) in (ogr.wkbGeometryCollection, ogr.wkbMultiPolygon, ogr.wkbMultiLineString, ogr.wkbMultiPoint):
        for i in range(geometry.GetGeometryCount()): yield from geometry_pieces(geometry.GetGeometryRef(i))
    else:
        yield geometry.Clone()


def geometry_json(geometry):
    if geometry.IsMeasured(): raise ValueError('Unsupported measured geometry; GeoJSON would lose M ordinates')
    def native_coordinates(g):
        kind = ogr.GT_Flatten(g.GetGeometryType())
        dimension = g.GetCoordinateDimension()
        if kind == ogr.wkbPoint: return [] if g.IsEmpty() else list(g.GetPoint()[:dimension])
        if kind in (ogr.wkbLineString, ogr.wkbLinearRing): return [list(p[:dimension]) for p in (g.GetPoints() or [])]
        return [native_coordinates(g.GetGeometryRef(i)) for i in range(g.GetGeometryCount())]
    kinds = {ogr.wkbPoint:'Point',ogr.wkbLineString:'LineString',ogr.wkbPolygon:'Polygon',ogr.wkbMultiPoint:'MultiPoint',
             ogr.wkbMultiLineString:'MultiLineString',ogr.wkbMultiPolygon:'MultiPolygon',ogr.wkbGeometryCollection:'GeometryCollection'}
    kind = ogr.GT_Flatten(geometry.GetGeometryType())
    if kind not in kinds: raise ValueError('Unsupported geometry type for lossless GeoJSON')
    if kind == ogr.wkbGeometryCollection:
        value = {'type':'GeometryCollection','geometries':[geometry_json(geometry.GetGeometryRef(i)) for i in range(geometry.GetGeometryCount())]}
    else: value = {'type':kinds[kind],'coordinates':native_coordinates(geometry)}
    # Python's shortest round-trip float encoding avoids OGR formatter rounding even at 17 figures.
    text = json.dumps(value, separators=(',', ':'), allow_nan=False)
    restored = ogr.CreateGeometryFromJson(text)
    if restored is None or restored.ExportToIsoWkb() != geometry.ExportToIsoWkb():
        raise ValueError('Geometry JSON serialization is not lossless')
    return value


def validity(geometry):
    messages = []
    gdal.PushErrorHandler(lambda kind, code, message: messages.append(message))
    try: valid = bool(geometry.IsValid())
    finally: gdal.PopErrorHandler()
    return {'valid': valid, 'empty': bool(geometry.IsEmpty()), 'type': geometry.GetGeometryName(), 'diagnostics': messages}


def append_row(output_dir, file, row):
    with open(pathlib.Path(output_dir) / file, 'a', encoding='utf-8', newline='\n') as stream:
        stream.write(json.dumps(row, sort_keys=True, separators=(',', ':'), ensure_ascii=False, allow_nan=False) + '\n')


def process_source(source, output_dir, on_feature=None):
    verify_archive(source)
    safe_member(source['layerMember'])
    member_names = {m['path'] for m in source['members']}
    for ext in ('shp', 'shx', 'dbf', 'prj'):
        if source['layerMember'][:-3] + ext not in member_names: raise ValueError('Missing shapefile companion')
    filename = '/vsizip/' + str(pathlib.Path(source['archive']).resolve()).replace('\\', '/') + '/' + source['layerMember']
    ds = ogr.Open(filename, 0)
    if ds is None or ds.GetLayerCount() != 1: raise ValueError('Configured layer unavailable')
    layer = ds.GetLayer(0)
    if layer.GetName() != pathlib.PurePosixPath(source['layerMember']).stem: raise ValueError('Layer identity mismatch')
    expected = osr.SpatialReference(); expected.ImportFromEPSG(4326)
    expected.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    actual = layer.GetSpatialRef()
    if actual: actual.SetAxisMappingStrategy(osr.OAMS_TRADITIONAL_GIS_ORDER)
    if source['expectedCrs'] != 'EPSG:4326' or actual is None or not actual.IsSame(expected):
        layer = None; ds = None
        raise ValueError('Unsupported CRS')
    seen, features, candidate_count, piece_count = set(), [], 0, 0
    for feature in layer:
        fid = feature.GetFID(); validate_fid(fid, seen)
        lineage = {'sourceId': source['sourceId'], 'layer': layer.GetName(), 'featureId': str(fid)}
        reference = json.dumps([lineage[k] for k in ('sourceId', 'layer', 'featureId')], separators=(',', ':'))
        attrs = typed_attributes(feature)
        append_row(output_dir, 'attributes.jsonl', {**lineage, 'attributeRef': reference, **attrs})
        geometry = feature.GetGeometryRef()
        if geometry is None: raise ValueError('Missing source geometry')
        append_row(output_dir, 'originals.jsonl', {**lineage, 'attributeRef': reference, 'geometry': geometry_json(geometry), **validity(geometry)})
        candidates = make_candidates(geometry)
        findings = {**lineage, 'attributeRef': reference, 'original': validity(geometry), 'candidates': {}}
        for method, candidate in candidates.items():
            status = validity(candidate); counts = {'pieces': 0, 'polygons': 0, 'holes': 0, 'lowerDimensions': 0}
            append_row(output_dir, 'candidates.jsonl', {**lineage, 'method': method, 'attributeRef': reference, 'geometry': geometry_json(candidate), **status})
            candidate_count += 1
            for index, piece in enumerate(geometry_pieces(candidate)):
                append_row(output_dir, 'pieces.jsonl', {**lineage, 'method': method, 'pieceIndex': index, 'attributeRef': reference, 'geometry': geometry_json(piece)})
                counts['pieces'] += 1; piece_count += 1
                if piece.GetDimension() < 2 and not piece.IsEmpty(): counts['lowerDimensions'] += 1
                if piece.GetGeometryName() == 'POLYGON':
                    counts['polygons'] += 1; counts['holes'] += max(0, piece.GetGeometryCount() - 1)
            findings['candidates'][method] = {**status, **counts}
        if on_feature: findings['comparison'] = on_feature(geometry, candidates, lineage, attrs, findings)
        features.append(findings)
        candidates = None; geometry = None; feature = None
    if len(seen) != layer.GetFeatureCount() or not seen: raise ValueError('Incomplete source feature accounting')
    layer = None; ds = None
    if digest(source['archive']) != source['sha256']: raise ValueError('Archive mutation')
    return {'sourceId': source['sourceId'], 'featureCount': len(seen), 'candidateCount': candidate_count, 'pieceCount': piece_count, 'features': features}
