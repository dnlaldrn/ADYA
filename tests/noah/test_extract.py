import hashlib
import io
import json
import pathlib
import sys
import tempfile
import unittest
import zipfile

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2] / 'tools/hazards'))

SCENARIOS = ['flood-5yr', 'flood-25yr', 'flood-100yr', 'landslide', 'ssa1', 'ssa2', 'ssa3', 'ssa4']


def zip_bytes(members):
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, 'w', zipfile.ZIP_DEFLATED) as archive:
        for name, data in members.items():
            archive.writestr(name, data)
    return buffer.getvalue()


SHAPE = {f'Batangas/B.{ext}': f'{ext}-bytes'.encode() for ext in ['shp', 'shx', 'dbf', 'prj']}


class ExtractTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        root = pathlib.Path(self.temp.name)
        self.downloads, self.out = root / 'downloads', root / 'out'
        self.downloads.mkdir()
        self.flood_inner = zip_bytes(SHAPE)
        self.surge_inner = zip_bytes(SHAPE)
        self.outer = zip_bytes({
            'Flood/25yr/Batangas.zip': self.flood_inner,
            'Flood/metadata_flood.txt': b'metadata',
            'Storm Surge/StormSurgeAdvisory1/Batangas.zip': self.surge_inner,
        })
        (self.downloads / 'Flood-1.zip').write_bytes(self.outer)

    def tearDown(self):
        self.temp.cleanup()

    def run_extract(self, provinces):
        from noah_extract import extract
        return extract(self.downloads, self.out, provinces)

    def item(self, inventory, scenario, province='Batangas'):
        return next(i for i in inventory['items'] if i['scenario'] == scenario and i['province'] == province)

    def test_extracts_requested_province_with_hashes(self):
        inventory = self.run_extract(['Batangas'])
        item = self.item(inventory, 'flood-25yr')
        self.assertEqual(item['status'], 'extracted')
        self.assertEqual(item['hazard'], 'flood')
        self.assertEqual(item['outer'], {'name': 'Flood-1.zip', 'sha256': hashlib.sha256(self.outer).hexdigest()})
        self.assertEqual(item['inner'], {'path': 'Flood/25yr/Batangas.zip', 'sha256': hashlib.sha256(self.flood_inner).hexdigest()})
        self.assertEqual(len(item['members']), 4)
        for member in item['members']:
            data = (self.out / member['path']).read_bytes()
            self.assertEqual(member['bytes'], len(data))
            self.assertEqual(member['sha256'], hashlib.sha256(data).hexdigest())
            self.assertTrue(member['path'].startswith(item['dir'] + '/'))
        self.assertEqual(json.loads((self.out / 'inventory.json').read_text()), inventory)

    def test_province_match_is_case_insensitive(self):
        self.assertEqual(self.item(self.run_extract(['batangas']), 'ssa1', 'Batangas')['status'], 'extracted')

    def test_unknown_province_and_absent_scenarios_are_missing(self):
        inventory = self.run_extract(['Batangas', 'Nowhere'])
        self.assertEqual([self.item(inventory, s, 'Nowhere')['status'] for s in SCENARIOS], ['missing'] * 8)
        present = {s: self.item(inventory, s)['status'] for s in SCENARIOS}
        self.assertEqual([s for s, status in present.items() if status == 'extracted'], ['flood-25yr', 'ssa1'])

    def test_rerun_is_idempotent(self):
        first = self.run_extract(['Batangas'])
        self.assertEqual(self.run_extract(['Batangas'])['items'], first['items'])

    def test_changed_existing_file_stops(self):
        item = self.item(self.run_extract(['Batangas']), 'flood-25yr')
        dbf = self.out / next(m['path'] for m in item['members'] if m['path'].endswith('.dbf'))
        dbf.write_bytes(b'tampered')
        with self.assertRaisesRegex(RuntimeError, 'hash mismatch'):
            self.run_extract(['Batangas'])
        self.assertEqual(dbf.read_bytes(), b'tampered')

    def test_unsafe_member_names_rejected(self):
        for name in ['../evil.shp', '/abs.shp', 'C:/drive.shp']:
            outer = zip_bytes({'Flood/5yr/Batangas.zip': zip_bytes({name: b'x'})})
            (self.downloads / 'Flood-1.zip').write_bytes(outer)
            with self.assertRaisesRegex(RuntimeError, 'Unsafe archive member'):
                self.run_extract(['Batangas'])
            self.assertFalse((pathlib.Path(self.temp.name) / 'evil.shp').exists())

    def test_family_documents_copied(self):
        inventory = self.run_extract(['Batangas'])
        self.assertIn({'family': 'flood', 'path': 'flood/metadata_flood.txt', 'sha256': hashlib.sha256(b'metadata').hexdigest()}, inventory['documents'])
        self.assertEqual((self.out / 'flood/metadata_flood.txt').read_bytes(), b'metadata')


if __name__ == '__main__':
    unittest.main()
