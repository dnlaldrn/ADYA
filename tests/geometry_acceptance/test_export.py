import json
import pathlib
import sys
import tempfile
import unittest
from osgeo import ogr

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools/hazards'))


def attributes(values):
    return {'fields': [{'name': name, 'type': kind, 'subtype': 0, 'width': 0, 'precision': 0, 'typeName': label}
                       for name, kind, label, state, value in values],
            'values': [{'type': kind, 'state': state, 'value': value} for name, kind, label, state, value in values]}


class ExportTests(unittest.TestCase):
    def test_typed_scalars_null_and_unset(self):
        from geometry_export import decode_attributes
        row = attributes([('integer', 0, 'Integer', 'value', '3'), ('real', 2, 'Real', 'value', float(1.5).hex()),
                          ('text', 4, 'String', 'value', 'São <raw>'), ('null', 4, 'String', 'null', None),
                          ('unset', 4, 'String', 'unset', None)])
        self.assertEqual(decode_attributes(row), {'integer': 3, 'real': 1.5, 'text': 'São <raw>', 'null': None})

    def test_unsafe_values_are_rejected(self):
        from geometry_export import decode_attributes
        for kind, value in [(12, '9007199254740992'), (2, '-0x0.0p+0'), (2, 'inf'), (2, 'nan'), (1, ['1']), (4, 3)]:
            with self.subTest(kind=kind, value=value), self.assertRaises(ValueError):
                decode_attributes(attributes([('value', kind, 'unsupported', 'value', value)]))

    def test_exact_selected_geometry_holes_fids_and_streamed_lineage(self):
        from geometry_export import export_selected
        with tempfile.TemporaryDirectory() as folder:
            root = pathlib.Path(folder)
            geom = ogr.CreateGeometryFromWkt('MULTIPOLYGON (((121 13.614619600000095,122 13.614619600000095,122 15,121 15,121 13.614619600000095),(121.2 14,121.4 14,121.4 14.2,121.2 14.2,121.2 14)),((123 14,124 14,124 15,123 14)))')
            from geometry_candidates import geometry_json
            geometry = geometry_json(geom)
            lineage = {'sourceId': 'flood', 'layer': 'shape', 'featureId': '42', 'attributeRef': '["flood","shape","42"]'}
            attrs = {**lineage, **attributes([('raw', 2, 'Real', 'value', float(3).hex())])}
            candidates = [{**lineage, 'method': m, 'geometry': geometry, 'pieces': 2} for m in ('linework', 'structure')]
            pieces = [{**lineage, 'method': m, 'pieceIndex': i, 'geometry': geometry_json(geom.GetGeometryRef(i))} for m in ('linework', 'structure') for i in range(2)]
            for name, rows in [('attributes', [attrs]), ('candidates', candidates), ('pieces', pieces)]:
                (root / (name + '.jsonl')).write_text(''.join(json.dumps(row) + '\n' for row in rows), encoding='utf-8')
            review = {'reviewHash': 'b' * 64, 'researchManifestSha256': 'a' * 64,
                      'sources': [{'sourceId': 'flood', 'method': 'linework', 'disposition': 'accepted'}]}
            out = root / 'export'
            result = export_selected(root, review, out)
            feature = json.loads((out / 'flood.geojsonl').read_text(encoding='utf-8'))
            self.assertEqual(feature['id'], '42')
            self.assertEqual(feature['properties'], {'raw': 3.0})
            restored = ogr.CreateGeometryFromJson(json.dumps(feature['geometry']))
            self.assertEqual(restored.ExportToIsoWkb(), geom.ExportToIsoWkb())
            sidecar = [json.loads(line) for line in (out / 'flood-lineage.jsonl').read_text().splitlines()]
            self.assertEqual(sidecar[0]['attributes'], attrs)
            self.assertEqual(sidecar[0]['pieceCount'], 2)
            self.assertEqual([r['pieceIndex'] for r in sidecar[1:]], [0, 1])
            self.assertEqual(result['sourceInventory'][0]['featureCount'], 1)


if __name__ == '__main__':
    unittest.main()
