import contextlib
import io
import json
import os
import sys
import subprocess
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import verify_gate as gate

ROOT = Path(__file__).resolve().parents[1]


class GateTest(unittest.TestCase):
    def cli(self, domains, code=0):
        result = subprocess.run(['bash', 'scripts/verify-gate.sh', domains, '--list'],
                                cwd=ROOT, capture_output=True, text=True)
        self.assertEqual(result.returncode, code, result.stderr)
        return result.stdout

    def test_golden_ownership(self):
        for domain, (_, golden) in gate.reg.DOMAINS.items():
            local = gate.plan({domain})[0]['LOCAL_ACTOR']
            self.assertIn(golden + '.spec.ts', local)

    def test_cross_mode_duplicate(self):
        with patch.dict(gate.reg.LOCAL_ACTOR, admin='http-crypto session/session'):
            with self.assertRaisesRegex(ValueError, 'duplicate registration: session/session.spec.ts'):
                gate.plan({'admin'})

    def test_selection(self):
        single = self.cli('formal')
        self.assertEqual(single, self.cli('formal-projects'))
        both = self.cli('formal,admin,formal-projects')
        self.assertEqual(both, self.cli('admin,formal'))
        for name in ['FormalProjectIT', 'AdministrationIT', 'session/administration.spec.ts']:
            self.assertEqual(both.count(name), 1)
        self.assertNotIn('RevenueIT', both)

    def test_domain_inventory(self):
        expected = {
            'formal': ['FormalProjectIT'],
            'opportunities': ['OpportunityIT'],
            'workflow': ['WorkflowIT'],
            'admin': ['AdministrationIT', 'ApplicationHarnessIT', 'BackupArchiveIT', 'MinioObjectStorageIT'],
            'revenue': ['RevenueIT'],
            'scheduling': ['ProductionPlanIT'],
            'capability': ['CapabilityIT', 'WangwuCockpitIT'],
        }
        self.assertEqual(set(gate.reg.DOMAINS), set(expected))
        for domain, suites in expected.items():
            with self.subTest(domain=domain):
                self.assertEqual(gate.plan({domain})[0]['integration'], suites)
        self.assertEqual(gate.plan(set(expected))[0]['integration'],
                         sorted(name for suites in expected.values() for name in suites))

    def test_domain_cannot_reuse_another_suite_or_special(self):
        for suite in ('RevenueIT', 'ApplicationHarnessIT'):
            with self.subTest(suite=suite), patch.dict(gate.reg.DOMAINS, scheduling=(suite, 'scheduling')):
                with self.assertRaisesRegex(ValueError, 'duplicate IT: ' + suite):
                    gate.plan({'scheduling'})

    def test_invalid(self):
        for value in ['', 'formal,', ',admin', 'admin,,formal', 'ALL', 'all,admin', 'foo', 'SESSION']:
            self.cli(value, 2)

    def test_shared_and_discovery(self):
        all_tests = self.cli('all')
        for key in ('permission', 'unknown'):
            output = subprocess.check_output(['bash', 'scripts/verify-gate.sh', 'admin',
                                              '--list', '--impact', key], cwd=ROOT, text=True)
            self.assertEqual(output, all_tests)
        for domain in gate.reg.DOMAINS:
            self.cli(domain)
        with TemporaryDirectory() as directory:
            root = Path(directory)
            with patch.object(gate, 'WEB', root):
                with self.assertRaisesRegex(ValueError, 'missing: .*opportunities'):
                    gate.plan({'formal'})
                (root / 'extra.spec.ts').touch()
                with self.assertRaisesRegex(ValueError, 'unregistered: .*extra'):
                    gate.plan({'formal'})

    def test_core_and_shared_are_complete(self):
        groups = set(gate.reg.DOMAINS) | {'shared'}
        all_layers = gate.plan(groups)[0]
        shared = gate.plan({'shared'})[0]
        self.assertIn('management-ledger-views.spec.ts', shared['LOCAL_ACTOR'])
        self.assertIn('session/column-order.spec.ts', shared['SESSION'])
        self.assertIn('session/session.spec.ts', shared['SESSION'])
        self.assertIn('session/session.spec.ts', gate.plan({'admin'})[0]['SESSION'])
        for mode in ('LOCAL_ACTOR', 'SESSION'):
            union = set()
            for domain in groups:
                names = gate.plan({domain})[0][mode]
                union.update(names)
                if domain != 'shared':
                    self.assertNotIn('management-ledger-views.spec.ts', names)
                    self.assertNotIn('session/column-order.spec.ts', names)
                if domain not in ('admin', 'shared'):
                    self.assertNotIn('admin.spec.ts', names)
                    if domain != 'scheduling':
                        self.assertNotIn('session/session.spec.ts', names)
            self.assertEqual(sorted(union), all_layers[mode])
        for domain in ('opportunities', 'formal'):
            self.assertIn('session/import-wizard.spec.ts', gate.plan({domain})[0]['SESSION'])
        for domain in ('opportunities', 'workflow', 'revenue'):
            self.assertIn('session/approval-self-review.spec.ts', gate.plan({domain})[0]['SESSION'])
        for domain in ('opportunities', 'workflow', 'admin', 'formal'):
            self.assertIn(domain + '.unit.mts', gate.plan({domain})[0]['frontend-unit'])
        self.assertIn('revenue-precision.unit.mts', gate.plan({'revenue'})[0]['frontend-unit'])
        self.assertIn('wangwu-metrics.unit.mts', gate.plan({'capability'})[0]['frontend-unit'])
        for domain in ('opportunities', 'workflow', 'revenue', 'scheduling', 'capability'):
            self.assertIn('session/' + domain + '.spec.ts', gate.plan({domain})[0]['SESSION'])
        self.assertIn('shared-ledger-filters.spec.ts', shared['LOCAL_ACTOR'])

    def test_changed_paths(self):
        with TemporaryDirectory() as directory, patch.dict(os.environ, {}, clear=True):
            def git(*args):
                return subprocess.check_output(['git', *args], cwd=directory, text=True).strip()
            def changed():
                return gate.shared_changed(Path(directory))
            git('init', '-q', '-b', 'main')
            git('config', 'user.name', 'Test')
            git('config', 'user.email', 'test@example.invalid')
            git('commit', '--allow-empty', '-qm', 'base')
            base = git('rev-parse', 'HEAD')
            git('switch', '-qc', 'feature')
            path = Path(directory) / 'frontend/src/shared/ui/a.tsx'
            path.parent.mkdir(parents=True)
            self.assertFalse(changed())
            path.write_text('first')
            self.assertTrue(changed())
            git('add', '.')
            self.assertTrue(changed())
            git('commit', '-qm', 'component')
            self.assertTrue(changed())
            os.environ['NDI_GATE_BASE'] = 'HEAD'
            self.assertFalse(changed())
            path.write_text('second')
            self.assertTrue(changed())
            path.unlink()
            self.assertTrue(changed())
            git('restore', '.')
            with patch.dict(os.environ, GITHUB_ACTIONS='true', NDI_CI_BASE=base):
                self.assertTrue(changed())
                os.environ['NDI_CI_BASE'] = ''
                self.assertTrue(changed())
                os.environ['NDI_CI_BASE'] = 'HEAD'
                self.assertFalse(changed())
            os.environ['NDI_GATE_BASE'] = 'missing'
            self.assertTrue(changed())

    def test_automatic_expansion(self):
        for name, changed in [('formal', True), ('formal', False), ('shared', False), ('all', False)]:
            with patch.object(sys, 'argv', ['gate', name]), patch.object(gate, 'shared_changed', return_value=changed):
                selected, _ = gate.arguments()
                self.assertEqual('shared' in selected, changed or name != 'formal')
        self.cli('shared')
        self.cli('all,shared', 2)

    def test_mixed_ownership(self):
        self.assertEqual(gate.owners('import-limits.spec.ts', '月度 Token 拒绝超限源行'), {'capability'})
        self.assertEqual(gate.owners('session/session.spec.ts', '管理员创建完整备份'), {'admin'})
        self.assertEqual(gate.owners('session/session.spec.ts', '取消保持会话'), {'shared'})

    def test_mixed_shared_scenarios_stay_out_of_core(self):
        self.assertEqual(gate.owners('opportunities.spec.ts', '七张列表在桌面视口下保持布局健康'), {'shared'})
        self.assertEqual(gate.owners('admin.spec.ts', '十一张表使用独立的列偏好'), {'shared'})
        with self.assertRaisesRegex(ValueError, 'unknown ownership'):
            gate.owners('import-limits.spec.ts', '未登记的新归属')
        with patch.dict(gate.reg.MIXED['import-limits'], {'月度': 'admin'}):
            with self.assertRaisesRegex(ValueError, 'ambiguous ownership'):
                gate.owners('import-limits.spec.ts', '月度 Token 拒绝超限源行')

    def test_runner_failure(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
            gate.step('fixture', ['bash', '-c', 'exit 37'])
        self.assertEqual(error.exception.code, 37)

    def test_restore_cli_is_packaged_before_archive_tests(self):
        for domains, goal in [({'admin'}, 'package'), ({'formal'}, 'test')]:
            layers, files = gate.plan(domains)
            with TemporaryDirectory() as folder, patch.object(gate, 'step') as step:
                gate.run(layers, files, Path(folder), {})
            unit, integration = step.call_args_list[:2]
            self.assertEqual(unit.args[1][-1], goal)
            self.assertEqual(integration.args[1][-1], 'test')

    def test_order(self):
        layers, files = gate.plan({'formal', 'admin'})
        with TemporaryDirectory() as folder, patch.object(gate, 'step') as step:
            gate.run(layers, files, Path(folder), {mode: {'case': 'title'} for mode in ('LOCAL_ACTOR', 'SESSION')})
        self.assertEqual([call.args[0] for call in step.call_args_list],
                         ['unit', 'integration', 'frontend-unit', 'frontend', 'LOCAL_ACTOR', 'SESSION'])
        self.assertEqual(step.call_args_list[-1].kwargs['NDI_E2E_AUTH_MODE'], 'SESSION')

    def test_cockpit_components_only_with_browser_layer(self):
        layers, files = gate.plan({'shared'})
        self.assertIn('shell-test-ids.unit.mts', layers['frontend-unit'])
        self.assertIn('workbench-contract-alignment.unit.mts', gate.plan({'opportunities'})[0]['frontend-unit'])
        cases = {mode: {'case': 'title'} for mode in ('LOCAL_ACTOR', 'SESSION')}
        for selected, count in (({}, 0), (cases, 1)):
            with TemporaryDirectory() as folder, patch.object(gate, 'step') as step:
                gate.run(layers, files, Path(folder), selected)
            self.assertEqual(sum('test:cockpit-components' in call.args[1] for call in step.call_args_list), count)

    def test_current_xml_and_nested(self):
        with TemporaryDirectory() as folder, patch.object(gate, 'REPORTS', Path(folder)):
            path = Path(folder) / 'ExampleIT.java'
            path.write_text('package demo;\nclass ExampleIT { @Nested class Child {} }')
            report = Path(folder) / 'TEST-demo.ExampleIT-now.xml'
            parent = '<testcase classname="demo.ExampleIT"/>'
            nested = '<testcase classname="demo.ExampleIT$Child"/>'
            files = {'ExampleIT': path}
            report.write_text('<testsuite>' + parent + nested + '</testsuite>')
            self.assertEqual(gate.java_results(files, files, 'now'), 2)
            with self.assertRaises(ValueError):
                gate.java_results(files, files, 'later')
            for content in ['', parent, '<testcase><skipped/></testcase>',
                            parent + nested + '<testcase><failure/></testcase>',
                            parent + nested + '<testcase><skipped/></testcase>']:
                report.write_text('<testsuite>' + content + '</testsuite>')
                with self.assertRaises(ValueError):
                    gate.java_results(files, files, 'now')

    def test_session_json(self):
        with TemporaryDirectory() as directory:
            file = Path(directory) / 'session.json'
            names = ['session/a.spec.ts']
            test = dict(projectName='desktop', status='expected', results=[dict(status='passed')])
            spec = dict(file='a.spec.ts', title='example', tests=[test])
            data = dict(suites=[dict(suites=[dict(specs=[spec])])])
            file.write_text(json.dumps(data))
            self.assertEqual(gate.playwright_results(file, names, 'SESSION', False), 1)
            spec['id'] = 'one'
            file.write_text(json.dumps(data))
            with self.assertRaisesRegex(ValueError, 'case inventory'):
                gate.playwright_results(file, names, 'SESSION', False, {('one', 'desktop'), ('two', 'desktop')})
            with self.assertRaises(ValueError):
                gate.playwright_results(file, names + ['session/b.spec.ts'], 'SESSION', False)
            for statuses in [[], ['skipped'], ['failed'], ['passed', 'skipped'], ['failed', 'passed']]:
                test['results'] = [dict(status=status) for status in statuses]
                file.write_text(json.dumps(data))
                with self.assertRaises(ValueError):
                    gate.playwright_results(file, names, 'SESSION', False)

    def test_node_empty_file_is_not_a_test(self):
        with TemporaryDirectory() as directory:
            file = Path(directory) / 'node.xml'
            file.write_text('<testsuites><testcase name="e2e/empty.unit.mts"/></testsuites>')
            with self.assertRaises(ValueError):
                gate.xml_cases(file)
