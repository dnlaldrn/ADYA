"""Export one admin-level-2 boundary (by pcode) from an HDX COD-AB source to GeoJSON."""
import argparse
import pathlib
import sys

from osgeo import ogr

ogr.UseExceptions()


def admin2_layer(dataset):
    layers = [dataset.GetLayer(i) for i in range(dataset.GetLayerCount())]
    if len(layers) == 1:
        return layers[0]
    matches = [layer for layer in layers if any(key in layer.GetName().lower() for key in ('adm2', 'admin2'))]
    if len(matches) != 1:
        raise RuntimeError(f'Expected exactly one admin-2 layer, found {[layer.GetName() for layer in matches]}')
    return matches[0]


def filter_boundary(source, pcode, out):
    dataset = ogr.Open(str(source))
    if dataset is None:
        raise RuntimeError(f'Cannot open {source}')
    layer = admin2_layer(dataset)
    definition = layer.GetLayerDefn()
    names = [definition.GetFieldDefn(i).GetName() for i in range(definition.GetFieldCount())]
    field = next((name for name in names if name.lower() == 'adm2_pcode'), None)
    if field is None:
        raise RuntimeError(f'No adm2_pcode field in {layer.GetName()}: {names}')
    matches = [feature for feature in layer if feature.GetField(field) == pcode]
    if len(matches) != 1:
        raise RuntimeError(f'Expected exactly one feature with {field}={pcode}, found {len(matches)}')
    out = pathlib.Path(out)
    out.unlink(missing_ok=True)
    target = ogr.GetDriverByName('GeoJSON').CreateDataSource(str(out))
    created = target.CreateLayer(layer.GetName(), layer.GetSpatialRef(), layer.GetGeomType(), ['SIGNIFICANT_FIGURES=17'])
    for i in range(definition.GetFieldCount()):
        created.CreateField(definition.GetFieldDefn(i))
    created.CreateFeature(matches[0])
    target = None
    return out


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--archive', required=True, help='HDX zip (read through /vsizip/) or a vector file')
    parser.add_argument('--pcode', required=True)
    parser.add_argument('--out', required=True)
    args = parser.parse_args(argv)
    source = f'/vsizip/{args.archive}' if args.archive.lower().endswith('.zip') else args.archive
    try:
        print(filter_boundary(source, args.pcode, args.out))
    except RuntimeError as error:
        print(error, file=sys.stderr)
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
