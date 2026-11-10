"""Choose each version once; retained baseline snapshots are only a consistency check."""
import pathlib, hashlib

def canonical(text):
    return text.rstrip()+'\n'

def plan_migrations(directory, baseline):
    by_version={}
    for path in sorted(pathlib.Path(directory).glob('*.sql')):
        version=path.name.split('_',1)[0]
        if version in by_version:
            raise ValueError('duplicate migration version: '+version)
        by_version[version]=path
    overlays=[]
    for path in sorted(pathlib.Path(baseline).glob('*.sql')):
        version=path.stem
        if version in by_version:
            if canonical(path.read_text())!=canonical(by_version[version].read_text()):
                raise ValueError('restored migration differs from validated baseline: '+version)
        else:
            by_version[version]=path
            overlays.append(version)
    return [by_version[version] for version in sorted(by_version)],overlays

def plan_fingerprint(paths):
    return hashlib.sha256(''.join(path.name.split('_',1)[0].removesuffix('.sql')+':'+hashlib.sha256(canonical(path.read_text()).encode()).hexdigest()+'\n' for path in paths).encode()).hexdigest()
