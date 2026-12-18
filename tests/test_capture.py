from copy import deepcopy
import json
from pathlib import Path
import sys
import unittest
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'scripts'))
from capture import parse_kp, parse_fireballs, parse_orbits, validate

class Sources(unittest.TestCase):
    def setUp(self):
        self.saved=json.loads((ROOT/'web/editions/2026-12-18.json').read_text())

    def test_kp_preserves_positions_and_flag(self):
        row = '1932 01 01 0 0.5 1352 10 3.333 0 -1.000 2.000 1.333 9.000 8.667 6.667 18 12 9 12 18 12 18 18 15 22 -1.0 -1.0 0'
        self.assertEqual(parse_kp(row.encode())['bins'],'Pa0_64rqk')
        for text in [row+'\n'+row,row.replace('3.333','3.999'),row[:-2],row.replace('01 01','01 02')]:
            with self.assertRaises(ValueError):parse_kp(text.encode())

    def test_reordered_fireball_columns(self):
        rows=dict(signature=dict(source='NASA/JPL Fireball Data API',version='1.2'),count='2',
                  fields=['alt','date','lat','lon-dir','lon','lat-dir'],
                  data=[['38','2026-09-11 01:12:11','54.4','W','100.1','N'],
                        [None,'2025-01-01 00:00:00',None,None,None,None]])
        parsed=parse_fireballs(json.dumps(rows))
        self.assertEqual(parsed[-1],['2026-09-11T01:12:11Z',54.4,-100.1,38])
        self.assertIsNone(parsed[0][1])
        with self.assertRaises(ValueError):parse_fireballs(json.dumps(dict(rows,count='3')))
        with self.assertRaises(ValueError):parse_fireballs(json.dumps(dict(rows,data=rows['data']*2,count='4')))

    def test_original_counts_and_partial_refreshes(self):
        self.assertEqual(len(self.saved['fireball']),1074)
        self.assertEqual(sum(x[1] is not None for x in self.saved['fireball']),888)
        self.assertEqual(len(self.saved['kp']['bins']),34685*9)
        for key in ['fireball','satellite','kp']:
            after=deepcopy(self.saved)
            if key=='fireball':after[key].pop(10)
            if key=='satellite':after[key]['objects'].pop()
            if key=='kp':after[key]['bins']='D_'+after[key]['bins'][2:]
            with self.assertRaises(ValueError):validate(after,self.saved)

    def test_orbits(self):
        sat=self.saved['satellite']
        self.assertEqual(len(parse_orbits(json.dumps(sat))['objects']),7)
        with self.assertRaises(ValueError):parse_orbits(json.dumps(dict(sat,objects=sat['objects']*2)))
