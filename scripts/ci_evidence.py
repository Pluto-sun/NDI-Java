"""Rebuild failed Playwright attachments from a closed schema, never extract raw files."""
import io
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import zipfile

ACTIONS = set('click dblclick check uncheck fill press focus blur goto reload selectOption '
              'waitForSelector waitForTimeout waitForURL waitForEvent waitForResponse '
              'screenshot evaluate evaluateHandle hover type setInputFiles scrollIntoViewIfNeeded '
              'getAttribute textContent innerText isVisible count expect hook fixture test.step '
              'toBeVisible toBeHidden toHaveText toContainText toHaveValue toHaveURL toHaveCount '
              'toBeEnabled toBeDisabled toBeChecked toEqual toBe toMatch'.split())
LIMIT = 32 * 1024 * 1024


def number(value):
    if type(value) not in (int, float) or not 0 <= value <= 3600000:
        raise ValueError
    return round(value, 2)


def events(archive, name):
    entry = archive.getinfo(name)
    if entry.file_size > LIMIT:
        raise ValueError
    for line in archive.read(entry).splitlines():
        yield json.loads(line)


def category(error):
    message = str(error).lower()
    for token in ('timeout', 'timed out', 'strict mode', 'not visible', 'not stable',
                  'detached', 'closed', 'expect', 'assertion', 'interrupted'):
        if token in message:
            return token
    return 'failure'


def trace(source, status):
    # Only test.trace is rebuilt. Library events supply enum labels, never payloads.
    methods = {}
    unstable = set()
    clicks = {}
    with zipfile.ZipFile(source) as archive:
        for name in archive.namelist():
            if re.fullmatch(r'\d+-trace\.trace', name):
                for e in events(archive, name):
                    if e['type'] == 'before' and e['method'] in ACTIONS:
                        methods[e['callId']] = e['method']
                    elif e['type'] == 'log':
                        message = e['message'].strip()
                        if message == 'element is not stable':
                            unstable.add(e['callId'])
                        elif message == 'performing click action':
                            clicks[e['callId']] = number(e['time'])
        rows = events(archive, 'test.trace')
        context = next(rows)
        if context['type'] != 'context-options' or context['version'] != 10:
            raise ValueError
        start = number(context['monotonicTime'])
        output = [dict(type='context-options', version=10, origin='testRunner', browserName='',
                       options={}, platform='linux', wallTime=0, monotonicTime=0,
                       sdkLanguage='javascript', annotations=[], testTimeout=number(context['testTimeout']))]
        ids = {}
        for e in rows:
            kind = e['type']
            if kind == 'before':
                action = methods.get(e['callId'], e['method'])
                match = re.fullmatch(r'Expect "(\w+)"', e.get('title', ''))
                if match and match[1] in ACTIONS:
                    action = match[1]
                if action not in ACTIONS:
                    action = 'step'
                stack = e.get('stack') or [{}]
                line = number(stack[0].get('line', 0))
                call = ids[e['callId']] = f'toas@{len(ids)+1}'
                row = {'type': kind, 'class': 'Test', 'method': 'test.step', 'callId': call,
                       'startTime': number(e['startTime']) - start, 'params': {}, 'stack': [],
                       'title': f'{action} L{line}'}
                if action == 'click':
                    if e['callId'] in unstable:
                        row['title'] += ' unstable'
                    if e['callId'] in clicks:
                        delay = round(clicks[e['callId']] - e['startTime'])
                        row['title'] += f' dispatch +{delay}ms'
                if e.get('parentId') in ids:
                    row['parentId'] = ids[e['parentId']]
                output.append(row)
            elif kind == 'after' and e['callId'] in ids:
                row = dict(type=kind, callId=ids[e['callId']], annotations=[],
                           endTime=number(e['endTime']) - start)
                if e.get('error'):
                    row['error'] = dict(name='Error', message=category(e['error']))
                output.append(row)
            elif kind == 'error':
                output.append(dict(type='error', message=category(e.get('message')), stack=[]))
        if not ids:
            raise ValueError
        output.append(dict(type='error', message=status, stack=[]))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as clean:
        clean.writestr('test.trace', ''.join(json.dumps(row) + '\n' for row in output))
    return buf.getvalue()


def failures(report):
    for suite in report.get('suites', []):
        yield from failures(suite)
        for spec in suite.get('specs', []):
            for test in spec['tests']:
                if test['status'] == 'unexpected':
                    for result in test['results']:
                        if result['status'] in ('failed', 'timedOut', 'interrupted'):
                            yield spec['file'], number(spec['line']), result


def main(mode, report):
    if mode not in ('LOCAL_ACTOR', 'SESSION'):
        raise ValueError
    root = Path.cwd() / 'tmp/e2e-results'
    dest = Path(tempfile.mkdtemp(prefix='pw-safe-', dir=os.environ['RUNNER_TEMP']))
    saved = False
    # Resolve only checked-in spec basenames, never report paths or titles.
    specs = {p.name for p in Path('frontend/e2e').rglob('*.spec.ts')
             if re.fullmatch(r'[a-z0-9-]+\.spec\.ts', p.name)}
    for index, (filename, line, result) in enumerate(failures(json.loads(Path(report).read_bytes()))):
        spec = filename.split('.')[0] if filename in specs else 'case'
        folder = dest / f'{mode}-{spec}-L{line}-{index}'
        for attachment in result['attachments']:
            try:
                path = Path(attachment['path'])
                if (path.parent.parent != root or path.resolve(strict=True) != path
                        or not path.is_file() or path.stat().st_size > LIMIT):
                    continue
                if attachment['name'] == 'trace' and path.name == 'trace.zip':
                    name, data = 'trace.zip', trace(path, result['status'])
                elif attachment['name'] == 'screenshot' and re.fullmatch(r'test-failed-\d+\.png', path.name):
                    name = 'layout.png'
                    data = subprocess.run(['node', 'scripts/ci_layout.cjs'], input=path.read_bytes(),
                                          capture_output=True, timeout=8, check=True).stdout
                    if not data.startswith(b'\x89PNG\r\n\x1a\n'):
                        continue
                else:
                    continue
                folder.mkdir(exist_ok=True)
                (folder / name).write_bytes(data)
                saved = True
            except Exception:
                # A rejected attachment must never cause fallback to its original.
                continue
    if not saved:
        raise ValueError
    with open(os.environ['GITHUB_OUTPUT'], 'a') as output:
        print(f'evidence={dest}', file=output)


if __name__ == '__main__':
    main(*sys.argv[1:])
