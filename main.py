"""Export one frame per local MOYO / AMASS sequence for the pose atlas."""

import argparse
import json
from pathlib import Path

import numpy as np


def load_pose(path: Path, frame: int | None) -> dict:
    """Read the first 22 SMPL body joints, excluding hand and face parameters."""
    with np.load(path, allow_pickle=False) as archive:
        if "poses" in archive:
            poses = archive["poses"]
            if poses.ndim == 3 and poses.shape[2] == 3:
                poses = poses.reshape(len(poses), -1)
        elif {"root_orient", "pose_body"} <= set(archive):
            root, body = archive["root_orient"], archive["pose_body"]
            if root.ndim != 2 or root.shape[1] != 3 or body.ndim != 2:
                raise ValueError("expected root_orient (F, 3) and pose_body (F, 63)")
            poses = np.concatenate((root, body), axis=1)
        else:
            raise ValueError("expected poses or root_orient and pose_body")

    if poses.ndim != 2 or poses.shape[1] < 66 or poses.shape[1] % 3:
        raise ValueError("expected an array of frames with at least 22 rotation vectors")
    index = len(poses) // 2 if frame is None else frame
    if not 0 <= index < len(poses):
        raise ValueError(f"frame {index} is outside the sequence of {len(poses)} frames")
    angles = poses[index, :66].astype(float).reshape(22, 3)
    if not np.isfinite(angles).all():
        raise ValueError("rotations must be finite")
    return {"name": path.stem, "rotations": angles.tolist()}


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("sequences", type=Path, nargs="+", help="AMASS-format .npz files")
    parser.add_argument("--frame", type=int, help="zero-based frame, defaults to midpoint")
    parser.add_argument("--up", choices=("y", "z"), default="z", help="source vertical axis")
    parser.add_argument("-o", "--output", type=Path, default=Path("local-data/poses.json"))
    args = parser.parse_args()
    if len(args.sequences) > 48:
        parser.error("choose up to 48 sequences per import")
    poses = []
    for path in args.sequences:
        if path.resolve() == args.output.resolve():
            parser.error("the output must differ from the inputs")
        try:
            poses.append(load_pose(path, args.frame))
        except (OSError, ValueError) as exc:
            parser.error(f"{path}: {exc}")
    data = {"format": "yoga-pose-v1", "up": args.up, "poses": poses}
    args.output.parent.mkdir(exist_ok=True, parents=True)
    args.output.write_text(json.dumps(data, allow_nan=False) + "\n", encoding="utf-8")
    print(f"Wrote {len(poses)} pose(s) to {args.output}")


if __name__ == "__main__":
    main()
