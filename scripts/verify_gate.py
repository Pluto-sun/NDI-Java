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


def shared_changed(root=Path('.')):
    """Include committed, staged, unstaged and new paths. Missing history fails closed."""
    def git(*args):
        return subprocess.check_output(['git', *args], cwd=root, stderr=subprocess.PIPE, text=True)
    try:
        if os.getenv('GITHUB_ACTIONS'):
            base = os.getenv('NDI_CI_BASE')
            if not base:
                return True
        else:
            base = git('merge-base', os.getenv('NDI_GATE_BASE', 'main'), 'HEAD').strip()
        paths = git('diff', '--no-renames', '--name-only', '-z', base, 'HEAD', '--')
        paths += git('diff', '--no-renames', '--name-only', '-z', 'HEAD', '--')
        paths += git('diff', '--no-renames', '--name-only', '-z', '--cached', '--')
        paths += git('ls-files', '--others', '--exclude-standard', '-z')
        return any(path.startswith(reg.SHARED_PATHS) for path in paths.split('\0'))
    except (OSError, subprocess.CalledProcessError, UnicodeError):
        return True


GROUPS = set(reg.DOMAINS) | {'shared'}


def arguments():
    parser = argparse.ArgumentParser(allow_abbrev=False, description='Domains: ' + ', '.join(reg.DOMAINS)
                                     + ', shared, formal-projects (alias), or all (includes shared)')
    parser.add_argument('domains', help='comma-separated domain names')
    parser.add_argument('--impact', help='shared changes: ' + ', '.join(reg.SHARED)
                        + ' (unknown impact expands to all)')
    parser.add_argument('--e2e', action='store_true', help='run LOCAL_ACTOR then SESSION. Shared paths auto-add shared (local base: main or NDI_GATE_BASE)')
    parser.add_argument('--list', action='store_true', help='check registry and show plan only')
    args = parser.parse_args()
    names = [reg.ALIASES.get(key, key) for key in args.domains.split(',')]
    if names == ['all']:
        names = list(GROUPS)
    if not set(names) <= GROUPS:
        parser.error('invalid domain, empty item or mixed all')
    if args.impact is not None:
        for key in args.impact.split(','):
            if not key:
                parser.error('empty impact')
            names.extend(reg.SHARED[key].split() if key in reg.SHARED else reg.DOMAINS)
    if args.impact or ('shared' not in names and shared_changed()):
        names.append('shared')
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


def collect(groups, selected, prefix='', suffix=''):
    rows = {}
    for group, names in groups.items():
        owners = set(reg.SHARED.get(group, group).split())
        require(owners <= reg.DOMAINS.keys(), f'unknown consumers: {group}')
        for name in names.split():
            key = prefix + name + suffix
            require(key not in rows, f'duplicate registration: {key}')
            rows[key] = bool(selected & owners)
    return rows


def check(files, rows):
    require(files.keys() == rows.keys(),
            f'unregistered: {sorted(files.keys()-rows.keys())}, missing: {sorted(rows.keys()-files.keys())}')
    return sorted(name for name, enabled in rows.items() if enabled)


def browser_files():
    defaults = {}
    for prefix, groups in [('', reg.LOCAL_ACTOR), ('session/', reg.SESSION)]:
        for group, stems in groups.items():
            for stem in stems.split():
                name = prefix + stem + '.spec.ts'
                require(name not in defaults, f'duplicate registration: {name}')
                defaults[name] = set(group.split())
    for stem in reg.MIXED:
        defaults.setdefault(stem + '.spec.ts', set())
    return defaults


def owners(name, title=None):
    default = browser_files()[name]
    rules = reg.MIXED.get(name.removesuffix('.spec.ts'), {})
    matches = [set(group.split()) for prefix, group in rules.items()
               if title is None or title.startswith(prefix)]
    if title is None:
        result = default.union(*matches)
    else:
        require(len(matches) <= 1, f'ambiguous ownership: {name} {title}')
        result = matches[0] if matches else default
    require(result and result <= GROUPS, f'unknown ownership: {name} {title}')
    return result


def plan(selected):
    units = inventory(JAVA, 'Test.java')
    integrations = inventory(JAVA, 'IT.java', reg.BASES)
    it = collect(reg.SPECIAL, selected)
    for domain, (name, _) in reg.DOMAINS.items():
        require(name not in it, f'duplicate IT: {name}')
        it[name] = domain in selected
    specs = inventory(WEB, '.spec.ts')
    browser = check(specs, {name: bool(selected & owners(name)) for name in browser_files()})
    frontend = collect(reg.FRONTEND, selected, suffix='.unit.mts')
    if 'shared' in selected:
        for group, stems in reg.FRONTEND.items():
            if group in reg.SHARED:
                for stem in stems.split():
                    frontend[stem + '.unit.mts'] = True
    result = {
        'unit': check(units, collect(reg.UNIT, selected)),
        'integration': check(integrations, it),
        'frontend-unit': check(inventory(WEB, '.unit.mts'), frontend),
        'LOCAL_ACTOR': [k for k in browser if not k.startswith('session/')],
        'SESSION': [k for k in browser if k.startswith('session/')],
    }
    if selected == {'shared'}:
        # This standalone browser group has no Java domain. Registry checks above still run.
        del result['unit'], result['integration']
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


def browser_cases(data, mode, selected):
    require(not data.get('errors'), f'Playwright discovery errors: {data.get("errors")}')
    prefix = 'session/' if mode == 'SESSION' else ''
    found, matched, cases = set(), set(), {}

    def walk(suite, parents):
        titles = [*parents, suite['title']]
        for spec in suite.get('specs', []):
            name = prefix + spec['file']
            found.add(name)
            title = spec['title']
            stem = name.removesuffix('.spec.ts')
            for key in reg.MIXED.get(stem, {}):
                if title.startswith(key):
                    matched.add((stem, key))
            if owners(name, title) & selected:
                for test in spec['tests']:
                    identity = (spec['id'], test['projectName'])
                    require(identity not in cases, f'duplicate case: {identity}')
                    cases[identity] = ' › '.join([*titles, title])
        for child in suite.get('suites', []):
            walk(child, titles)

    for suite in data['suites']:
        walk(suite, [])
    expected = {name for name in browser_files() if name.startswith('session/') == bool(prefix)}
    require(found == expected, f'Playwright discovery mismatch: {found ^ expected}')
    rules = {(stem, key) for stem, keys in reg.MIXED.items() for key in keys
             if stem.startswith('session/') == bool(prefix)}
    require(matched == rules, f'unmatched mixed cases: {rules - matched}')
    require(cases, f'empty case selection: {mode}')
    return cases


def discover(mode, selected):
    result = subprocess.run(['node', 'node_modules/@playwright/test/cli.js', 'test', '--list', '--reporter=json'],
                            cwd='frontend', stdout=subprocess.PIPE, text=True,
                            env={**os.environ, 'NDI_E2E_ENABLED': '1', 'NDI_E2E_AUTH_MODE': mode})
    require(result.returncode == 0, f'Playwright --list failed: {mode} {result.stdout[-500:]}')
    return browser_cases(json.loads(result.stdout), mode, selected)


def playwright_results(report, names, mode, matrix, cases=None):
    data = json.loads(report.read_text())
    require(not data.get('errors'), f'Playwright errors: {report}')
    projects = {'chrome', 'firefox', 'edge'} if matrix else {'desktop'}
    expected = {(name, project) for name in names for project in projects}
    passed = set()
    seen = set()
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
                if cases is not None:
                    identity = (spec['id'], test['projectName'])
                    require(identity not in seen, f'duplicate Playwright case: {identity}')
                    seen.add(identity)
                require(key in expected, f'unexpected test: {key}')
                statuses = [run['status'] for run in test['results']]
                if matrix and statuses == ['skipped'] and (name, spec['title']) in reg.DESKTOP_ONLY:
                    continue
                require(statuses == ['passed'] and test['status'] == 'expected',
                        f'failed or skipped: {key} {spec["title"]}')
                passed.add(key)
                total += 1
    if cases is not None:
        require(seen == set(cases), f'Playwright case inventory mismatch: {seen ^ set(cases)}')
    require(passed == expected, f'missing Playwright results: {sorted(expected-passed)}')
    return total


def step(label, command, validate=None, **env):
    start = time.monotonic()
    evidence = os.getenv('NDI_FAILURE_EVIDENCE') == '1' and label in ('LOCAL_ACTOR', 'SESSION')
    # Compact failure snippets can contain assertion values. Keep raw browser logs local.
    sink = subprocess.DEVNULL if evidence else None
    result = subprocess.run(['bash', 'scripts/test-compact.sh', *command], env={**os.environ, **env},
                            stdout=sink, stderr=sink)
    if evidence and result.returncode:
        # The JSON report belongs to main's TemporaryDirectory. Consume before unwind.
        try:
            subprocess.run([sys.executable, '-I', 'scripts/ci_evidence.py', label,
                            env['PLAYWRIGHT_JSON_OUTPUT_FILE']], stdout=sink, stderr=sink, timeout=60, check=True)
        except (OSError, KeyError, subprocess.SubprocessError):
            print('Browser evidence unavailable', file=sys.stderr)
    if result.returncode:
        print(f'{label} FAIL ({result.returncode})', file=sys.stderr)
        sys.exit(result.returncode)
    count = f' ({validate()} tests)' if validate else ''
    print(f'{label} PASS{count} {time.monotonic()-start:.1f}s', flush=True)


def run(layers, files, temp, cases):
    for layer in ('unit', 'integration'):
        if layer not in layers:
            continue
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
    if cases:
        if 'cockpit.unit.mts' in layers['frontend-unit']:
            step('cockpit-components', ['npm', '--prefix', 'frontend', 'run', 'test:cockpit-components'])
        for mode in ('LOCAL_ACTOR', 'SESSION'):
            names = layers[mode]
            report = temp / (mode + '.json')
            test_list = temp / (mode + '.txt')
            test_list.write_text(''.join(line + '\n' for line in dict.fromkeys(cases[mode].values())))
            patterns = ['/e2e/' + re.escape(name) + '$' for name in names]
            step(mode, ['bash', 'scripts/run-project-e2e.sh', '--reporter=list,json', '--test-list', str(test_list), *patterns],
                 lambda: playwright_results(report, names, mode, os.getenv('NDI_E2E_BROWSER_MATRIX') == '1', cases[mode]),
                 NDI_E2E_AUTH_MODE=mode, PLAYWRIGHT_JSON_OUTPUT_FILE=str(report))


def main():
    selected, args = arguments()
    layers, files = plan(selected)
    print('domains:', ','.join(sorted(selected)))
    for layer, names in layers.items():
        print(f'{layer} [{len(names)}]:', ','.join(names), flush=True)
    cases = {}
    if args.e2e:
        for mode in ('LOCAL_ACTOR', 'SESSION'):
            cases[mode] = discover(mode, selected)
            print(f'{mode} cases [{len(cases[mode])}]', flush=True)
            if args.list:
                for identity, title in cases[mode].items():
                    print(mode, *identity, title, sep='\t')
    if not args.list:
        with tempfile.TemporaryDirectory(prefix='ndi-gate-') as temp:
            run(layers, files, Path(temp), cases)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError, KeyError, ET.ParseError) as error:
        sys.exit(f'gate FAIL: {error}')
