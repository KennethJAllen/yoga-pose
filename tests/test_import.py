import tempfile
import unittest
from pathlib import Path

import numpy as np

from main import load_pose, load_sequence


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

    def test_sequence_sampling(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "sample.npz"
            for count in (2, 45, 180, 601):
                frames = np.arange(count * 72).reshape(count, 24, 3)
                np.savez(path, poses=frames)
                clip = load_sequence(path)
                indices = clip["indices"]
                self.assertEqual(len(indices), min(180, count))
                self.assertEqual(indices, sorted(set(indices)))
                self.assertEqual((indices[0], indices[-1]), (0, count - 1))
                np.testing.assert_array_equal(clip["rotations"], frames[indices, :22])
            for poses in [np.zeros((1, 66)), np.full((2, 66), np.nan)]:
                np.savez(path, poses=poses)
                with self.assertRaises(ValueError):
                    load_sequence(path)

    def test_bad_inputs(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "bad.npz"
            for data in [np.zeros((2, 63)), np.full((2, 66), np.nan), np.zeros((0, 66))]:
                np.savez(path, poses=data)
                with self.assertRaises(ValueError):
                    load_pose(path, None)
