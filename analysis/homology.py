"""Pair observed Sun Salutation cycles with persistent 1-cocycles.

Run from the repo root after fetching the three BVH files in analysis/README.md.
uv run --locked --with ripser==0.7.1 python analysis/homology.py local-data/cmu
"""

import json
import subprocess
import sys
from pathlib import Path

import numpy as np
from ripser import ripser

PRIME = 47
SCALES = (1.0, 1.05, 1.1, 1.2)
ROOT = Path(__file__).resolve().parents[1]


def load(directory):
    # Use the same channel order and quaternion conventions as the case study.
    js = """
    import { recording } from './analysis/cmu.js'
    for (const id of [30,31,32]) {
      const frames = recording(process.argv[1], id)
      console.log(JSON.stringify(frames.map(f => f.q.slice(1).map(q => q.toArray()))))
    }
    """
    result = subprocess.check_output(
        ["node", "--input-type=module", "-e", js, str(directory.resolve())], cwd=ROOT
    )
    return [np.asarray(json.loads(row)) for row in result.splitlines()]


def distances(q):
    # Vectorized unit-weight rotation distance used in the case study.
    d = np.zeros((len(q), len(q)))
    for joint in q.transpose(1, 0, 2):
        dot = np.abs(joint @ joint.T)
        d += (2 * np.arccos(dot.clip(max=1))) ** 2
    np.fill_diagonal(d, 0)
    return np.sqrt(d)


def odd_lifts(path):
    # Use shortest arcs, including the closing edge. A sign change on return
    # represents the nonzero element in H_1(SO(3)). Exclude ambiguous half turns.
    dots = (path * np.roll(path, -1, axis=0)).sum(axis=2)
    assert np.min(np.abs(dots)) > 1e-7
    return int(np.count_nonzero((dots < 0).sum(axis=0) % 2))


def row_basis(rows):
    """Independent tests on the six cycles, reduced over the coefficient field."""
    a = np.array(rows, dtype=int).reshape(-1, 6) % PRIME
    r = 0
    for j in range(6):
        candidates = np.flatnonzero(a[r:, j])
        if not len(candidates):
            continue
        i = r + candidates[0]
        a[[r, i]] = a[[i, r]]
        a[r] = a[r] * pow(int(a[r, j]), -1, PRIME) % PRIME
        for i in range(len(a)):
            if i != r:
                a[i] = (a[i] - a[i, j] * a[r]) % PRIME
        r += 1
    return a[:r].tolist()


def check_closed(c, edges):
    # Every triangle must sum to zero. Triangles with no nonzero edge are automatic.
    for i, j in zip(*np.nonzero(np.triu(c))):
        common = edges[i] & edges[j]
        if np.any((c[i, j] + c[j, common] - c[i, common]) % PRIME):
            raise ValueError("Cocycle failed the triangle check")


def analyze(clips, n):
    samples = [np.linspace(0, len(c) - 1, n).round().astype(int) for c in clips]
    q = np.concatenate([c[idx] for c, idx in zip(clips, samples)])
    d = distances(q)
    cycles = []
    required = []
    print(f"\n{n} samples per take")
    for k, (clip, idx) in enumerate(zip(clips, samples)):
        start = k * n

        def near(lo, hi):
            left = start + int(lo * n)
            return left + np.argmin(d[start, left : start + int(hi * n)])

        mid, end = near(0.4, 0.6), near(0.85, 1)
        print(30 + k, "returns (s)", (idx[[mid - start, end - start]] / 120).round(2))
        for u, v in [(start, mid), (mid, end)]:
            # Use every original frame for the lift, even when testing a coarse cloud.
            path = clip[idx[u - start] : idx[v - start] + 1]
            print("  odd joints", odd_lifts(path))
            cycles.append((u, v, start))
            required.append(max(d.diagonal(1)[u:v].max(), d[v, u], d[v, start]))
    print(f"Minimum scale covering all paths and both closures: {max(required):.4f}")
    if max(required) > max(SCALES):
        return
    ph = ripser(d, distance_matrix=True, maxdim=1, coeff=PRIME, do_cocycles=True, thresh=1.21)
    for scale in SCALES:
        if scale < max(required):
            continue
        edges = d <= scale
        tests = []
        for (birth, death), cocycle in zip(ph["dgms"][1], ph["cocycles"][1]):
            if not birth <= scale < death:
                continue
            c = np.zeros(d.shape, dtype=np.int16)
            i, j, value = cocycle.T
            c[i, j] = value * edges[i, j]
            c[j, i] = -c[i, j]
            check_closed(c, edges)
            evaluation = []
            for u, v, start in cycles:
                # Direct closure and closure via the initial pose differ by a triangle.
                assert (c[v, u] - c[v, start] - c[start, u]) % PRIME == 0
                evaluation.append(c.diagonal(1)[u:v].sum() + c[v, u])
            tests.append(evaluation)
        basis = row_basis(tests)
        print(f"scale {scale:.2f}, beta1 {len(tests)}, cycle rank {len(basis)}, tests {basis}")


if __name__ == "__main__":
    clips = load(Path(sys.argv[1]))
    for count in (180, 720, 900, 1080):
        analyze(clips, count)
