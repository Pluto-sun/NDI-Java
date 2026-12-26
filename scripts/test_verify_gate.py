import contextlib
import io
import json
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

    def test_admin_shared_journeys(self):
        for dependency in ('permission', 'sorting'):
            for domain in gate.reg.SHARED[dependency].split():
                self.assertIn('admin.spec.ts', gate.plan({domain})[0]['LOCAL_ACTOR'])
        admin = gate.plan({'admin'})[0]
        self.assertIn('admin.unit.mts', admin['frontend-unit'])
        self.assertEqual(admin['SESSION'], gate.plan(set(gate.reg.DOMAINS))[0]['SESSION'])

    def test_session_golden_covers_permission_consumers(self):
        golden = gate.reg.SESSION_GOLDEN + '.spec.ts'
        for domain in gate.reg.SHARED['permission'].split():
            selected = gate.plan({domain})[0]['SESSION']
            self.assertEqual(selected.count(golden), 1, domain)
        for domain in ('opportunities', 'formal'):
            self.assertIn('session/import-wizard.spec.ts', gate.plan({domain})[0]['SESSION'])

    def test_opportunity_and_workflow_journeys(self):
        for domain in ('opportunities', 'workflow'):
            layers = gate.plan({domain})[0]
            self.assertIn(domain + '.unit.mts', layers['frontend-unit'])
            self.assertIn(domain + '.spec.ts', layers['LOCAL_ACTOR'])
            self.assertIn('session/' + domain + '.spec.ts', layers['SESSION'])
        for domain in ('opportunities', 'revenue'):
            self.assertIn('workflow.spec.ts', gate.plan({domain})[0]['LOCAL_ACTOR'])
        for domain in ('opportunities', 'workflow', 'revenue'):
            self.assertIn('session/approval-self-review.spec.ts', gate.plan({domain})[0]['SESSION'])

    def test_revenue_scheduling_capability_journeys(self):
        for domain in ('revenue', 'scheduling', 'capability'):
            layers = gate.plan({domain})[0]
            self.assertEqual(layers['LOCAL_ACTOR'].count(domain + '.spec.ts'), 1)
            self.assertEqual(layers['SESSION'].count('session/' + domain + '.spec.ts'), 1)
        for domain in ('opportunities', 'scheduling', 'revenue'):
            self.assertIn('shared-ledger-filters.spec.ts', gate.plan({domain})[0]['LOCAL_ACTOR'])

    def test_runner_failure(self):
        with contextlib.redirect_stderr(io.StringIO()), self.assertRaises(SystemExit) as error:
            gate.step('fixture', ['bash', '-c', 'exit 37'])
        self.assertEqual(error.exception.code, 37)

    def test_restore_cli_is_packaged_before_archive_tests(self):
        for domains, goal in [({'admin'}, 'package'), ({'formal'}, 'test')]:
            layers, files = gate.plan(domains)
            with TemporaryDirectory() as folder, patch.object(gate, 'step') as step:
                gate.run(layers, files, Path(folder), False)
            unit, integration = step.call_args_list[:2]
            self.assertEqual(unit.args[1][-1], goal)
            self.assertEqual(integration.args[1][-1], 'test')

    def test_order(self):
        layers, files = gate.plan({'formal', 'admin'})
        with TemporaryDirectory() as folder, patch.object(gate, 'step') as step:
            gate.run(layers, files, Path(folder), True)
        self.assertEqual([call.args[0] for call in step.call_args_list],
                         ['unit', 'integration', 'frontend-unit', 'frontend', 'LOCAL_ACTOR', 'SESSION'])
        self.assertEqual(step.call_args_list[-1].kwargs['NDI_E2E_AUTH_MODE'], 'SESSION')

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
