"""Plan and validate one run from the worktree root. Python 3.9+."""
import argparse
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
import uuid
import xml.etree.ElementTree as ET

import test_registry as reg

JAVA = Path('src/test/java')
WEB = Path('frontend/e2e')
REPORTS = Path('target/surefire-reports')


def require(ok, message):
    if not ok:
        raise ValueError(message)


def arguments():
    parser = argparse.ArgumentParser(allow_abbrev=False, description='Domains: ' + ', '.join(reg.DOMAINS)
                                     + ', formal-projects (alias), or all')
    parser.add_argument('domains', help='comma-separated domain names')
    parser.add_argument('--impact', help='shared changes: ' + ', '.join(reg.SHARED)
                        + ' (unknown impact expands to all)')
    parser.add_argument('--e2e', action='store_true', help='also run LOCAL_ACTOR then SESSION')
    parser.add_argument('--list', action='store_true', help='check registry and show plan only')
    args = parser.parse_args()
    names = [reg.ALIASES.get(key, key) for key in args.domains.split(',')]
    if names == ['all']:
        names = list(reg.DOMAINS)
    if not set(names) <= reg.DOMAINS.keys():
        parser.error('invalid domain, empty item or mixed all')
    if args.impact is not None:
        for key in args.impact.split(','):
            if not key:
                parser.error('empty impact')
            names.extend(reg.SHARED[key].split() if key in reg.SHARED else reg.DOMAINS)
    return set(names), args


def inventory(root, suffix, exclude=()):
    files = {}
    for file in root.rglob('*' + suffix):
        if file.stem in exclude:
            continue
        key = file.stem if suffix.endswith('.java') else file.relative_to(root).as_posix()
        require(key not in files, f'ambiguous test: {key}')
        files[key] = file
    return files


def collect(groups, selected, prefix='', suffix='', session=False):
    rows = {}
    for group, names in groups.items():
        owners = set(reg.SHARED.get(group, group).split())
        require(owners <= reg.DOMAINS.keys(), f'unknown consumers: {group}')
        if session:
            owners.add('admin')
        for name in names.split():
            key = prefix + name + suffix
            require(key not in rows, f'duplicate registration: {key}')
            rows[key] = bool(selected & owners)
    return rows


def check(files, rows):
    require(files.keys() == rows.keys(),
            f'unregistered: {sorted(files.keys()-rows.keys())}, missing: {sorted(rows.keys()-files.keys())}')
    return sorted(name for name, enabled in rows.items() if enabled)


def plan(selected):
    units = inventory(JAVA, 'Test.java')
    integrations = inventory(JAVA, 'IT.java', reg.BASES)
    it = collect(reg.SPECIAL, selected)
    owners = {}
    for domain, (_, _, names) in reg.DOMAINS.items():
        for name in names.split():
            domains = owners.setdefault(name, set())
            require(name not in it and domain not in domains, f'duplicate IT: {name}')
            domains.add(domain)
    for name, domains in owners.items():
        # ProjectApprovalIT still owns scenarios from both domains.
        require(len(domains) == 1 or (name == 'ProjectApprovalIT' and domains == {'opportunities', 'workflow'}),
                f'unexpected shared IT: {name}')
        it[name] = bool(selected & domains)
    local = collect(reg.LOCAL_ACTOR, selected, suffix='.spec.ts')
    session = collect(reg.SESSION, selected, 'session/', '.spec.ts', session=True)
    specs = inventory(WEB, '.spec.ts')
    check(specs, {**local, **session})
    result = {
        'unit': check(units, collect(reg.UNIT, selected)),
        'integration': check(integrations, it),
        'frontend-unit': check(inventory(WEB, '.unit.mts'), collect(reg.FRONTEND, selected, suffix='.unit.mts')),
        'LOCAL_ACTOR': sorted(k for k in local if local[k]),
        'SESSION': sorted(k for k in session if session[k]),
    }
    for layer, names in result.items():
        require(names, f'empty selection: {layer}')
    return result, {**units, **integrations}


def xml_cases(file):
    root = ET.parse(file).getroot()
    cases = list(root.iter('testcase'))
    require(cases, f'no testcases: {file}')
    for suite in root.iter('testsuite'):
        for key in ('errors', 'failures', 'skipped'):
            require(int(suite.get(key, 0)) == 0, f'{key}: {file}')
    for case in cases:
        # node:test emits a synthetic passing testcase named after each empty file.
        require(not case.get('name', '').endswith('.unit.mts'), f'empty test module: {case.get("name")}')
        require(not any(case.find(tag) is not None for tag in ('skipped', 'failure', 'error')),
                f'failed or skipped: {file} {case.get("name")}')
    return cases


def java_results(files, names, token):
    total = 0
    for name in names:
        source = files[name].read_text()
        package = re.search(r'(?m)^package ([\w.]+);', source).group(1)
        base = package + '.' + name
        paths = [REPORTS / f'TEST-{base}-{token}.xml']
        paths.extend(REPORTS.glob(f'TEST-{base}$*-{token}.xml'))
        cases = [case for path in paths if path.exists() for case in xml_cases(path)]
        require(cases, f'no current results for {base}')
        total += len(cases)
        classes = {case.get('classname', '').split('(')[0] for case in cases}
        # Surefire can fold nested cases into the parent XML and use @DisplayName.
        for annotations, child in re.findall(
                r'@(?:org\.junit\.jupiter\.api\.)?Nested\b([^{}]*?)\bclass\s+(\w+)', source):
            display = re.search(r'DisplayName\("([^"]+)"\)', annotations)
            require(any(c.endswith('$' + child) or c == child or (display and c == display[1])
                        for c in classes), f'missing nested group: {base}${child}')
    return total


def playwright_results(report, names, mode, matrix):
    data = json.loads(report.read_text())
    require(not data.get('errors'), f'Playwright errors: {report}')
    projects = {'chrome', 'firefox', 'edge'} if matrix else {'desktop'}
    expected = {(name, project) for name in names for project in projects}
    passed = set()
    total = 0
    suites = list(data['suites'])
    while suites:
        suite = suites.pop()
        suites.extend(suite.get('suites', []))
        for spec in suite.get('specs', []):
            name = ('session/' if mode == 'SESSION' else '') + spec['file']
            require(spec['tests'], f'no tests: {name}')
            for test in spec['tests']:
                key = (name, test['projectName'])
                require(key in expected, f'unexpected test: {key}')
                statuses = [run['status'] for run in test['results']]
                if matrix and statuses == ['skipped'] and (name, spec['title']) in reg.DESKTOP_ONLY:
                    continue
                require(statuses == ['passed'] and test['status'] == 'expected',
                        f'failed or skipped: {key} {spec["title"]}')
                passed.add(key)
                total += 1
    require(passed == expected, f'missing Playwright results: {sorted(expected-passed)}')
    return total


def step(label, command, validate=None, **env):
    start = time.monotonic()
    result = subprocess.run(['bash', 'scripts/test-compact.sh', *command], env={**os.environ, **env})
    if result.returncode:
        print(f'{label} FAIL ({result.returncode})', file=sys.stderr)
        sys.exit(result.returncode)
    count = f' ({validate()} tests)' if validate else ''
    print(f'{label} PASS{count} {time.monotonic()-start:.1f}s', flush=True)


def run(layers, files, temp, e2e):
    for layer in ('unit', 'integration'):
        names = layers[layer]
        token = uuid.uuid4().hex
        # BackupArchiveIT invokes scripts/restore-backup.sh against this build's executable JAR.
        goal = 'package' if layer == 'unit' and 'BackupArchiveIT' in layers['integration'] else 'test'
        step(layer, ['./mvnw', '-B', '-ntp', '-DfailIfNoTests=true', '-Dsurefire.failIfNoSpecifiedTests=true',
                     '-Dsurefire.reportNameSuffix=' + token, '-Dtest=' + ','.join(names), goal],
             lambda: java_results(files, names, token))
    xml = temp / 'node.xml'
    step('frontend-unit', ['node', '--import', './scripts/unit-typescript.mjs', '--test',
                           '--test-reporter=spec', '--test-reporter-destination=stdout',
                           '--test-reporter=junit', '--test-reporter-destination=' + str(xml),
                           *[str(WEB / name) for name in layers['frontend-unit']]],
         lambda: len(xml_cases(xml)))
    step('frontend', ['bash', '-ec', 'cd frontend && npm run format:check && npm run build'])
    if e2e:
        for mode in ('LOCAL_ACTOR', 'SESSION'):
            names = layers[mode]
            report = temp / (mode + '.json')
            patterns = ['/e2e/' + re.escape(name) + '$' for name in names]
            step(mode, ['bash', 'scripts/run-project-e2e.sh', '--reporter=list,json', *patterns],
                 lambda: playwright_results(report, names, mode, os.getenv('NDI_E2E_BROWSER_MATRIX') == '1'),
                 NDI_E2E_AUTH_MODE=mode, PLAYWRIGHT_JSON_OUTPUT_FILE=str(report))


def main():
    selected, args = arguments()
    layers, files = plan(selected)
    print('domains:', ','.join(sorted(selected)))
    for layer, names in layers.items():
        print(f'{layer} [{len(names)}]:', ','.join(names), flush=True)
    if not args.list:
        with tempfile.TemporaryDirectory(prefix='ndi-gate-') as temp:
            run(layers, files, Path(temp), args.e2e)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, KeyError, ET.ParseError) as error:
        sys.exit(f'gate FAIL: {error}')
