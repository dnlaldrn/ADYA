"""Repair invalid NOAH polygons with GDAL MakeValid (STRUCTURE) and export lossless GeoJSONSeq per source."""
import argparse
import datetime
import hashlib
import json
import os
import pathlib
import sys
import tempfile

from osgeo import gdal, ogr

ogr.UseExceptions()
CLASS_FIELDS = {'flood': ['Var'], 'surge': ['HAZ'], 'landslide': ['LH', 'HAZ']}
POLYGONAL = {ogr.wkbPolygon, ogr.wkbMultiPolygon}


def hash_file(path):
    digest = hashlib.sha256()
    with open(path, 'rb') as handle:
        while chunk := handle.read(1 << 20):
            digest.update(chunk)
    return digest.hexdigest()


def polygonal_part(geometry):
    """Return (Polygon/MultiPolygon or None, number of dropped non-polygon parts)."""
    kind = ogr.GT_Flatten(geometry.GetGeometryType())
    if kind in POLYGONAL:
        return (None if geometry.IsEmpty() else geometry), 0
    if kind != ogr.wkbGeometryCollection:
        return None, 1
    result, dropped = ogr.Geometry(ogr.wkbMultiPolygon), 0
    for index in range(geometry.GetGeometryCount()):
        part, lost = polygonal_part(geometry.GetGeometryRef(index))
        dropped += lost
        if part is None:
            continue
        if ogr.GT_Flatten(part.GetGeometryType()) == ogr.wkbPolygon:
            result.AddGeometry(part)
        else:
            for p in range(part.GetGeometryCount()):
                result.AddGeometry(part.GetGeometryRef(p))
    return (None if result.IsEmpty() else result), dropped


def rejected(directory, report, reason):
    (directory / 'features.geojsonl').unlink(missing_ok=True)
    report.update(status='rejected', reason=reason)
    return report


def prepare_source(item, extract_root, out, run_id):
    extract_root, out = pathlib.Path(extract_root), pathlib.Path(out)
    directory = out / item['dir']
    directory.mkdir(parents=True, exist_ok=True)
    shp = next(m['path'] for m in item['members'] if m['path'].lower().endswith('.shp'))
    source_id = f"{item['scenario']}-{item['province'].lower()}"
    report = {'schemaVersion': 1, 'sourceId': source_id, 'status': 'prepared', 'reason': None, 'classField': None,
              'layerMember': shp, 'features': [], 'featureCount': 0,
              'gdalVersion': gdal.__version__, 'geosVersion': _geos_version(), 'exportSha256': None}
    try:
        dataset = ogr.Open(str(extract_root / shp))
        layer = dataset.GetLayer(0)
        srs = layer.GetSpatialRef()
        if srs is not None:
            srs.AutoIdentifyEPSG()
        if srs is None or srs.GetAuthorityName(None) != 'EPSG' or srs.GetAuthorityCode(None) != '4326':
            return finish(directory, rejected(directory, report, 'CRS must be EPSG:4326'))
        names = [layer.GetLayerDefn().GetFieldDefn(i).GetName() for i in range(layer.GetLayerDefn().GetFieldCount())]
        candidates = [f for f in CLASS_FIELDS[item['hazard']] if f in names]
        if len(candidates) != 1:
            return finish(directory, rejected(directory, report, 'ambiguous class field' if candidates else 'missing class field'))
        field = report['classField'] = candidates[0]
        layer.SetIgnoredFields(['OGR_GEOMETRY'])
        for feature in layer:
            value = feature.GetField(field)
            if value is None or float(value) not in (1.0, 2.0, 3.0):
                return finish(directory, rejected(directory, report, f'Unsupported class value {value!r} in {field}'))
        layer.SetIgnoredFields([])
        layer.ResetReading()
        with tempfile.NamedTemporaryFile('w', dir=directory, delete=False, encoding='utf-8', newline='\n') as temp:
            for feature in layer:
                fid, geometry = feature.GetFID(), feature.GetGeometryRef()
                valid = geometry is not None and geometry.IsValid()
                row = {'featureId': fid, 'originallyValid': valid, 'repaired': False, 'droppedLowerDimensions': 0, 'excluded': False}
                if geometry is not None and not valid:
                    geometry = geometry.MakeValid(['METHOD=STRUCTURE', 'KEEP_COLLAPSED=NO'])
                    row['repaired'] = True
                part, row['droppedLowerDimensions'] = polygonal_part(geometry) if geometry is not None else (None, 0)
                if part is None or not part.IsValid():
                    row['excluded'] = True
                    report['features'].append(row)
                    continue
                part.FlattenTo2D()
                properties = {names[i]: feature.GetField(i) for i in range(len(names))}
                provenance = {'schemaVersion': 2, 'sourceId': source_id, 'layer': layer.GetName(), 'featureId': fid, 'method': 'structure', 'prepareRunId': run_id}
                # Geometry JSON is spliced in as text so very large polygons are not re-parsed in Python.
                temp.write('{"type":"Feature","id":%d,"properties":%s,"geometry":%s,"adyaGeometryProvenance":%s}\n' % (
                    fid, json.dumps(properties), part.ExportToJson(['SIGNIFICANT_FIGURES=17']), json.dumps(provenance)))
                report['features'].append(row)
                report['featureCount'] += 1
        target = directory / 'features.geojsonl'
        os.replace(temp.name, target)
        report['exportSha256'] = hash_file(target)
        return finish(directory, report)
    except RuntimeError as error:
        return finish(directory, rejected(directory, report, f'GDAL error: {error}'))


def _geos_version():
    try:
        return f'{ogr.GetGEOSVersionMajor()}.{ogr.GetGEOSVersionMinor()}.{ogr.GetGEOSVersionMicro()}'
    except AttributeError:
        return None


def finish(directory, report):
    (directory / 'prepare-report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    return report


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--inventory', required=True)
    parser.add_argument('--out', required=True)
    args = parser.parse_args(argv)
    inventory_path = pathlib.Path(args.inventory)
    inventory = json.loads(inventory_path.read_text(encoding='utf-8'))
    run_id = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    summary = []
    for item in inventory['items']:
        if item['status'] != 'extracted':
            continue
        report = prepare_source(item, inventory_path.parent, args.out, run_id)
        summary.append({'sourceId': report['sourceId'], 'status': report['status'], 'reason': report['reason'], 'featureCount': report['featureCount'],
                        'repaired': sum(f['repaired'] for f in report['features']), 'excluded': [f['featureId'] for f in report['features'] if f['excluded']]})
        print(json.dumps(summary[-1]), flush=True)
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
