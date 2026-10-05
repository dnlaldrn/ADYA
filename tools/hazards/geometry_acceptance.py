"""Describe retained intersection dimensions without selecting a repair or class."""
import math
from osgeo import gdal, ogr

gdal.UseExceptions()
ogr.UseExceptions()


def intersection_inventory(geometry):
    if geometry is None:
        raise ValueError('Intersection operation returned no geometry')
    counts = {'0': 0, '1': 0, '2': 0}
    locations = []
    area = 0.0
    length = 0.0
    errors = []

    def visit(item):
        nonlocal area, length
        if item.Is3D() or item.IsMeasured():
            raise ValueError('Require 2D intersection geometry')
        if item.IsEmpty():
            return
        kind = ogr.GT_Flatten(item.GetGeometryType())
        if kind in (ogr.wkbGeometryCollection, ogr.wkbMultiPolygon, ogr.wkbMultiLineString, ogr.wkbMultiPoint):
            for i in range(item.GetGeometryCount()):
                visit(item.GetGeometryRef(i))
            return
        dimension = item.GetDimension()
        if dimension not in (0, 1, 2):
            raise ValueError('Unsupported intersection component')
        counts[str(dimension)] += 1
        if dimension == 2:
            area += item.GetArea()
        if dimension == 1:
            length += item.Length()
        if len(locations) < 8:
            sample = item.GetGeometryRef(0) if kind == ogr.wkbPolygon else item
            if sample.GetPointCount():
                coordinate = list(sample.GetPoint(0)[:2])
                if not all(math.isfinite(v) for v in coordinate):
                    raise ValueError('Nonfinite diagnostic coordinate')
                locations.append({'coordinate': coordinate, 'construction': 'first-retained-component-vertex', 'dimension': dimension})

    gdal.PushErrorHandler(lambda kind, code, message: errors.append(message))
    try:
        visit(geometry)
    finally:
        gdal.PopErrorHandler()
    if errors or not all(math.isfinite(v) and v >= 0 for v in (area, length)):
        raise ValueError('Intersection measurement failed')
    return {'empty': bool(geometry.IsEmpty()), 'dimensions': [int(d) for d, n in counts.items() if n],
            'componentCounts': counts, 'length': length, 'area': area,
            'units': {'length': 'degrees', 'area': 'square degrees'}, 'diagnosticLocations': locations,
            'sampling': 'At most eight first component vertices; observations are not independent expected cases.'}
