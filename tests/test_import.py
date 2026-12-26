import tempfile
import unittest
from pathlib import Path

import numpy as np

from main import load_pose


class ImportTests(unittest.TestCase):
    def test_layouts(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sample.npz"
            frames = np.arange(3 * 72, dtype=float).reshape(3, 72) / 100
            for fields in [
                {"poses": frames},
                {"poses": frames.reshape(3, 24, 3)},
                {"root_orient": frames[:, :3], "pose_body": frames[:, 3:66]},
            ]:
                np.savez(path, **fields)
                pose = load_pose(path, None)
                np.testing.assert_allclose(pose["rotations"], frames[1, :66].reshape(22, 3))
                self.assertEqual(load_pose(path, 0)["rotations"][0], [0, .01, .02])
                with self.assertRaises(ValueError):
                    load_pose(path, 3)

    def test_bad_inputs(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bad.npz"
            for data in [np.zeros((2, 63)), np.full((2, 66), np.nan), np.zeros((0, 66))]:
                np.savez(path, poses=data)
                with self.assertRaises(ValueError):
                    load_pose(path, None)
