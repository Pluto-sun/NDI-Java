# -*- coding: utf-8 -*-
import unittest
from cleanup_revenue_six_key_conflicts import plan

class CleanupPlanTest(unittest.TestCase):
    def row(self, id, recognized=None, category='数字化', created='2026-01-01', pending=False):
        return dict(id=id, recognized=recognized,category=category,created=created,pending=pending,**{k:'' for k in ('fee','contract','clause','business','customer','product')})

    def test_prioritizes_recognized_even_when_newer_and_keeps_zero(self):
        rows=[self.row('a'),self.row('b','0',created='2026-02-01')]
        self.assertEqual([r['id'] for r in plan(rows) if not r['remove']],['b'])

    def test_unrecognized_uses_oldest_then_id_independently_of_input_order(self):
        rows=[self.row('c',created='2026-02-01'),self.row('b'),self.row('a')]
        self.assertEqual([r['id'] for r in plan(rows) if not r['remove']],['a'])
        self.assertEqual(plan(rows),plan(rows[::-1]))

    def test_network_is_never_changed(self):
        self.assertEqual(plan([self.row('a','10','网络化'),self.row('b','20','网络化')]),[])

    def test_multiple_recognized_and_pending_block(self):
        with self.assertRaises(ValueError):plan([self.row('a','10'),self.row('b','20')])
        with self.assertRaises(ValueError):plan([self.row('a'),self.row('b',pending=True)])

    def test_unique_rows_remain_unchanged_and_intelligent_is_included(self):
        self.assertEqual(plan([self.row('a')]),[])
        self.assertEqual(len(plan([self.row('a',category='智能化'),self.row('b',category='智能化')])),2)


class NativeClientTest(unittest.TestCase):
    def args(self, **values):
        from argparse import Namespace
        from pathlib import Path
        args=dict(native=True,container=None,database='ndi',login_path=None,defaults_extra_file=None,host=None,port=None,socket=None,user=None)
        args.update(values)
        return Namespace(**args)

    def test_login_path_reused_for_queries_and_backup_without_password_arguments(self):
        from cleanup_revenue_six_key_conflicts import client_commands
        query,backup=client_commands(self.args(login_path='ndi-maintenance'))
        self.assertEqual(query[0],'mysql')
        self.assertEqual(backup[0],'mysqldump')
        for command in (query,backup):
            self.assertEqual(command[1],'--login-path=ndi-maintenance')
            self.assertFalse(any('password' in value for value in command))
        self.assertIn('--single-transaction',backup)
        self.assertNotIn('--connect-timeout=15',backup)
        self.assertIn('--connect-timeout=15',query)

    def test_tcp_and_socket_flags(self):
        from cleanup_revenue_six_key_conflicts import client_commands
        query,backup=client_commands(self.args(host='127.0.0.1',port=3307,user='root'))
        for command in (query,backup):
            self.assertIn('--protocol=TCP',command)
            self.assertIn('--port=3307',command)
        query,_=client_commands(self.args(socket='/run/mysqld/mysqld.sock'))
        self.assertIn('--socket=/run/mysqld/mysqld.sock',query)
        self.assertNotIn('--protocol=TCP',query)

    def test_invalid_or_mixed_connection_modes_are_rejected(self):
        from cleanup_revenue_six_key_conflicts import client_commands
        for values in [dict(native=False,host='localhost'),dict(container='mysql'),dict(host='localhost',socket='/tmp/mysql.sock'),dict(port=0),dict(port=65536)]:
            with self.subTest(values=values),self.assertRaises(ValueError):
                client_commands(self.args(**values))
        query,_=client_commands(self.args(native=False))
        self.assertEqual(query[:4],['docker','exec','-i','ndi-java-mysql-1'])

    def test_private_defaults_file_first_and_public_file_rejected(self):
        from cleanup_revenue_six_key_conflicts import client_commands
        from pathlib import Path
        import tempfile
        with tempfile.TemporaryDirectory() as directory:
            config=Path(directory)/'client.cnf'
            config.write_text('[client]\nuser=fixture\n')
            config.chmod(0o600)
            query,backup=client_commands(self.args(defaults_extra_file=config))
            for command in (query,backup):
                self.assertEqual(command[1],'--defaults-extra-file='+str(config.resolve()))
            with self.assertRaises(ValueError):
                client_commands(self.args(defaults_extra_file=config,login_path='ndi'))
            config.chmod(0o644)
            with self.assertRaises(ValueError):client_commands(self.args(defaults_extra_file=config))

    def test_failed_native_backup_never_executes_cleanup_sql(self):
        import json
        import tempfile
        from types import SimpleNamespace
        from unittest.mock import patch
        import cleanup_revenue_six_key_conflicts as module
        rows = [dict(id=str(index),version=0,state='fixture',created='2026-01-01',recognized=None,pending=False,category='数字化',**{k:'' for k in module.KEYS}) for index in (1,2)]
        with tempfile.TemporaryDirectory() as directory:
            argv=['cleanup','--native','--login-path=fixture','--output',directory,'--apply']
            with patch('sys.argv',argv),patch.object(module.shutil,'which',return_value='/usr/bin/client'),patch.object(module,'execute',return_value='\n'.join(json.dumps(row) for row in rows)) as execute,patch.object(module.subprocess,'run',return_value=SimpleNamespace(returncode=1,stderr=b'backup denied')):
                with self.assertRaisesRegex(RuntimeError,'备份失败'):
                    module.main()
                self.assertEqual(execute.call_count,1)

if __name__=='__main__':unittest.main()
