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

if __name__=='__main__':unittest.main()
