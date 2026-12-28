"""Export poses or sampled sequences from local MOYO / AMASS files."""

import argparse
import json
from pathlib import Path

import numpy as np


def read_rotations(path: Path) -> np.ndarray:
    """Read the first 22 SMPL body joints, excluding hand and face parameters."""
    with np.load(path, allow_pickle=False) as archive:
        if "poses" in archive:
            poses = archive["poses"]
            if poses.ndim == 3 and poses.shape[2] == 3:
                poses = poses.reshape(len(poses), poses.shape[1] * 3)
        elif {"root_orient", "pose_body"} <= set(archive):
            root, body = archive["root_orient"], archive["pose_body"]
            if root.ndim != 2 or root.shape[1] != 3 or body.ndim != 2:
                raise ValueError("expected root_orient (F, 3) and pose_body (F, 63)")
            poses = np.concatenate((root, body), axis=1)
        else:
            raise ValueError("expected poses or root_orient and pose_body")

    if poses.ndim != 2 or poses.shape[1] < 66 or poses.shape[1] % 3:
        raise ValueError("expected an array of frames with at least 22 rotation vectors")
    return poses[:, :66].reshape(len(poses), 22, 3)


def checked_angles(angles: np.ndarray) -> list:
    angles = angles.astype(float)
    if not np.isfinite(angles).all():
        raise ValueError("rotations must be finite")
    return angles.tolist()


def load_pose(path: Path, frame: int | None) -> dict:
    poses = read_rotations(path)
    index = len(poses) // 2 if frame is None else frame
    if not 0 <= index < len(poses):
        raise ValueError(f"frame {index} is outside the sequence of {len(poses)} frames")
    return {"name": path.stem, "rotations": checked_angles(poses[index])}


def load_sequence(path: Path) -> dict:
    poses = read_rotations(path)
    if len(poses) < 2:
        raise ValueError("a sequence needs at least two frames")
    # Keep the first and last observations and bound the browser's DTW cost.
    indices = np.linspace(0, len(poses) - 1, min(180, len(poses))).round().astype(int)
    return {
        "name": path.stem,
        "indices": indices.tolist(),
        "rotations": checked_angles(poses[indices]),
    }


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sequences", type=Path, nargs="+", help="AMASS-format .npz files")
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--sequence", action="store_true", help="sample up to 180 frames per file")
    mode.add_argument("--frame", type=int, help="zero-based frame, defaults to midpoint")
    parser.add_argument("--up", choices=("y", "z"), default="z", help="source vertical axis")
    parser.add_argument("-o", "--output", type=Path, help="output JSON path")
    args = parser.parse_args()
    key = "sequences" if args.sequence else "poses"
    limit = 12 if args.sequence else 48
    if len(args.sequences) > limit:
        parser.error(f"choose up to {limit} files per import")
    if args.output is None:
        args.output = Path("local-data") / f"{key}.json"
    items = []
    for path in args.sequences:
        if path.resolve() == args.output.resolve():
            parser.error("the output must differ from the inputs")
        try:
            items.append(load_sequence(path) if args.sequence else load_pose(path, args.frame))
        except (OSError, ValueError) as exc:
            parser.error(f"{path}: {exc}")
    version = "yoga-sequence-v1" if args.sequence else "yoga-pose-v1"
    data = {"format": version, "up": args.up, key: items}
    args.output.parent.mkdir(exist_ok=True, parents=True)
    args.output.write_text(json.dumps(data, allow_nan=False) + "\n", encoding="utf-8")
    print(f"Wrote {len(items)} {key} to {args.output}")


if __name__ == "__main__":
    main()
