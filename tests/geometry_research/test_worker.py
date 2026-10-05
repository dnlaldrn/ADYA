import hashlib
import json
import pathlib
import shutil
import subprocess
import tempfile
import unittest
from test_candidates import archive_fixture


class WorkerIntegrationTests(unittest.TestCase):
    def test_actual_node_worker_packet_and_nonzero_runtime_failure(self):
        with tempfile.TemporaryDirectory() as root:
            root = pathlib.Path(root); source_root = root / 'sources'; source_root.mkdir()
            source = archive_fixture(source_root)
            sources = []
            for hazard in ('flood','landslide','surge'):
                archive = f'{hazard}.zip'; shutil.copyfile(source['archive'], source_root/archive)
                sources.append({**source,'sourceId':hazard,'hazardId':hazard,'archive':archive})
            config = root / 'inputs.json'; config.write_text(json.dumps({'schemaVersion':1,'purpose':'geometry-research','sources':sources}))
            repo = pathlib.Path(__file__).resolve().parents[2]
            import sys
            command = ['node',str(repo/'tools/hazards/geometry-research.mjs'),'--inputs',str(config),'--source-root',str(source_root),
                       '--output-root',str(root/'outputs'),'--python',sys.executable]
            result = subprocess.run(command, capture_output=True, text=True, cwd=repo)
            self.assertEqual(result.returncode,0,result.stdout+result.stderr)
            run = pathlib.Path(json.loads(result.stdout)['runDirectory'])
            manifest = json.loads((run/'manifest.json').read_text())
            self.assertEqual(manifest['runStatus'],'completed'); self.assertEqual(manifest['approvalStatus'],'not-approved')
            self.assertFalse(manifest['releaseEligible']); self.assertEqual(len(manifest['features']),3)
            for file, checksum in manifest['artifactHashes'].items():
                with (run/file).open('rb') as stream: self.assertEqual(hashlib.file_digest(stream,'sha256').hexdigest(),checksum,file)
            command[-1] = str(root/'missing-python.exe')
            failed = subprocess.run(command,capture_output=True,text=True,cwd=repo)
            self.assertNotEqual(failed.returncode,0)
            run = pathlib.Path(json.loads(failed.stdout)['runDirectory'])
            self.assertFalse((run/'manifest.json').exists()); self.assertEqual(json.loads((run/'failure.json').read_text())['runStatus'],'failed')


if __name__ == '__main__': unittest.main()
