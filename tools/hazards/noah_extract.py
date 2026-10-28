"""Extract per-province NOAH shapefiles from the nested download archives with a hash inventory."""
import argparse
import datetime
import hashlib
import json
import os
import pathlib
import re
import sys
import tempfile
import zipfile

SCENARIO_DIRS = {
    'Flood/5yr/': ('flood', 'flood-5yr'),
    'Flood/25yr/': ('flood', 'flood-25yr'),
    'Flood/100yr/': ('flood', 'flood-100yr'),
    'Landslide/LandslideHazards/': ('landslide', 'landslide'),
    'Storm Surge/StormSurgeAdvisory1/': ('surge', 'ssa1'),
    'Storm Surge/StormSurgeAdvisory2/': ('surge', 'ssa2'),
    'Storm Surge/StormSurgeAdvisory3/': ('surge', 'ssa3'),
    'Storm Surge/StormSurgeAdvisory4/': ('surge', 'ssa4'),
}
DOCUMENTS = {
    'Flood/metadata_flood.txt': 'flood', 'Flood/01ReadMe_Flood.pdf': 'flood',
    'Landslide/metadata_landslide.txt': 'landslide', 'Landslide/01ReadMe_Landslide.pdf': 'landslide',
    'Storm Surge/metadata_stormsurge.txt': 'surge', 'Storm Surge/01ReadMe_StormSurge.pdf': 'surge',
}
CHUNK = 1 << 20


def safe_name(name):
    parts = name.replace('\\', '/').split('/')
    if name.startswith(('/', '\\')) or ':' in name or any(p in ('..', '.') for p in parts) or any(ord(c) < 32 for c in name):
        raise RuntimeError(f'Unsafe archive member: {name!r}')
    return '/'.join(p for p in parts if p)


def copy_hashed(source, target):
    digest, size = hashlib.sha256(), 0
    while chunk := source.read(CHUNK):
        digest.update(chunk)
        size += len(chunk)
        target.write(chunk)
    return digest.hexdigest(), size


def hash_file(path):
    digest = hashlib.sha256()
    with open(path, 'rb') as handle:
        while chunk := handle.read(CHUNK):
            digest.update(chunk)
    return digest.hexdigest()


def place(source, out, relative):
    """Write a stream to out/relative via temp file; an existing file must hash identically."""
    target = out / relative
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile(dir=target.parent, delete=False) as temp:
        sha256, size = copy_hashed(source, temp)
    if target.exists():
        os.unlink(temp.name)
        if hash_file(target) != sha256:
            raise RuntimeError(f'Extracted file hash mismatch: {relative}')
    else:
        os.replace(temp.name, target)
    return {'path': relative, 'bytes': size, 'sha256': sha256}


def extract(downloads, out, provinces):
    downloads, out = pathlib.Path(downloads), pathlib.Path(out)
    out.mkdir(parents=True, exist_ok=True)
    wanted = {p.lower(): p for p in provinces}
    found, documents = {}, {}
    for outer_path in sorted(downloads.glob('*.zip')):
        outer = {'name': outer_path.name, 'sha256': hash_file(outer_path)}
        with zipfile.ZipFile(outer_path) as archive:
            for info in archive.infolist():
                name = safe_name(info.filename)
                if name in DOCUMENTS and name not in documents:
                    family = DOCUMENTS[name]
                    with archive.open(info) as source:
                        placed = place(source, out, f'{family}/{name.rsplit("/", 1)[1]}')
                    documents[name] = {'family': family, 'path': placed['path'], 'sha256': placed['sha256']}
                    continue
                prefix = next((p for p in SCENARIO_DIRS if name.startswith(p)), None)
                match = prefix and re.fullmatch(r'([^/]+)\.zip', name[len(prefix):])
                if not match or match[1].lower() not in wanted:
                    continue
                hazard, scenario = SCENARIO_DIRS[prefix]
                province = match[1]
                directory = f'{hazard}/{scenario}/{province}'
                # Inner zips are not seekable inside the outer stream, so spool to disk first.
                with tempfile.TemporaryFile() as spool:
                    with archive.open(info) as source:
                        inner_sha, _ = copy_hashed(source, spool)
                    spool.seek(0)
                    members = []
                    with zipfile.ZipFile(spool) as inner:
                        for member in inner.infolist():
                            member_name = safe_name(member.filename)
                            if member.is_dir():
                                continue
                            with inner.open(member) as source:
                                members.append(place(source, out, f'{directory}/{member_name}'))
                found[(scenario, province.lower())] = {
                    'hazard': hazard, 'scenario': scenario, 'province': province, 'status': 'extracted',
                    'outer': outer, 'inner': {'path': name, 'sha256': inner_sha}, 'dir': directory, 'members': members,
                }
    items = []
    for key, requested in wanted.items():
        for prefix, (hazard, scenario) in SCENARIO_DIRS.items():
            items.append(found.get((scenario, key)) or {
                'hazard': hazard, 'scenario': scenario, 'province': requested, 'status': 'missing'})
    inventory = {
        'schemaVersion': 1,
        'generatedAt': datetime.datetime.now(datetime.timezone.utc).isoformat(),
        'items': items,
        'documents': sorted(documents.values(), key=lambda d: d['path']),
    }
    (out / 'inventory.json').write_text(json.dumps(inventory, indent=2), encoding='utf-8')
    return inventory


def main(argv):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--downloads', required=True)
    parser.add_argument('--out', required=True)
    parser.add_argument('--provinces', required=True, help='comma-separated province names as in the archives')
    args = parser.parse_args(argv)
    try:
        inventory = extract(args.downloads, args.out, [p.strip() for p in args.provinces.split(',') if p.strip()])
    except RuntimeError as error:
        print(error, file=sys.stderr)
        return 1
    counts = {}
    for item in inventory['items']:
        counts[item['status']] = counts.get(item['status'], 0) + 1
    print(json.dumps(counts))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
