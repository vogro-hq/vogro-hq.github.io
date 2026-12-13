"""Check the three-drug viewer without requiring the original trajectories."""

import base64
import json
from pathlib import Path
import struct
import unittest


class DrugComparisonTest(unittest.TestCase):
    def test_display_samples(self):
        root = Path(__file__).resolve().parents[1]
        data = json.loads((root / 'render/explorer/comparison.json').read_text())
        expected = [
            ('Sotorasib', '12345', [60, 60, 60]),
            ('Divarasib', 'ABCDE', [59, 60, 60]),
            ('Olomorasib', 'ABCDE', [1, 3, 7]),
        ]
        self.assertEqual(len(data['drugs']), len(expected))
        for drug, (name, labels, counts) in zip(data['drugs'], expected):
            self.assertEqual(drug['name'], name)
            self.assertEqual([r['run'] for r in drug['runs']], list(labels))
            distances = []
            for run in drug['runs']:
                self.assertEqual(len(run['samples']), 12)
                last_time = 0
                for sample in run['samples']:
                    self.assertLess(last_time, sample['ns'])
                    self.assertLessEqual(sample['ns'], 5000)
                    last_time = sample['ns']
                    self.assertGreater(sample['distance'], 0)
                    distances.append(sample['distance'])
                    self.assertEqual(len(base64.b64decode(sample['trace'], validate=True)), 164 * 6)
                    for key in ('lys', 'ligand'):
                        spans = base64.b64decode(sample[key], validate=True)
                        self.assertTrue(spans)
                        end = -1
                        for start, stop in struct.iter_unpack('<HH', spans):
                            self.assertLess(end, start)
                            self.assertLess(start, stop)
                            self.assertLessEqual(stop, data['size'] ** 3)
                            end = stop
            self.assertEqual([sum(d <= limit for d in distances) for limit in (4, 4.5, 5)], counts)
