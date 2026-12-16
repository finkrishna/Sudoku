import json
import unittest
from zipfile import ZipFile

import numpy as np
from baseline import ROOT, TF
from train_v2 import HOLDOUT, augment, fonts


class V2Tests(unittest.TestCase):
    def test_family_split(self):
        train, test = fonts(False), fonts(True)
        self.assertTrue(train)
        self.assertEqual({p.split('/')[1] for p in test}, HOLDOUT)
        self.assertTrue({p.split('/')[1] for p in train}.isdisjoint(HOLDOUT))
        with ZipFile(TF/'fonts/google.zip') as archive:
            self.assertTrue({archive.read(p) for p in train}.isdisjoint(
                archive.read(p) for p in test))

    def test_export(self):
        directory = ROOT/'app/public/models/digits-v2'
        manifest, = json.loads((directory/'model.json').read_text())['weightsManifest']
        self.assertEqual(manifest['weights'][-1]['shape'], [10])
        weights = np.fromfile(directory/manifest['paths'][0], '<f4')
        self.assertEqual(weights.size, sum(np.prod(w['shape']) for w in manifest['weights']))
        self.assertTrue(np.isfinite(weights).all())

    def test_blank_variation(self):
        rng = np.random.default_rng(82)
        cells = np.stack([augment(None, rng) for _ in range(32)])
        self.assertEqual(cells.shape, (32, 20, 20))
        self.assertGreater(cells.mean((1, 2)).std(), 0)
        self.assertGreater(cells.std((1, 2)).min(), 0)
