# Did the return journey trace a loop?

A return to the starting pose can simply retrace the outward path. Alternatively,
the return can enclose a gap in the set of observed poses. The distinction is
testable before projecting any poses onto a screen.

## A small experiment

I used the [same three CMU recordings](README.md) of one performer. I selected
two candidate repetitions per recording using the frames closest to the
starting pose in the 40–60% and last 15% portions of each take. The first path
runs from the start to the middle return and the second continues from there
to the final return. I added a direct edge from each endpoint back to its
own start. These closures are mathematical conventions. The source does not
label those boundaries and the performer did not return exactly to the starting
configuration. **The number of candidate repetitions was supplied by hand.**

I used the project's weighted angular distance with all weights one on the
21 local rotations. For each sampling density I pooled the three recordings.
I connected poses within a threshold and filled every triangle of mutually
connected poses, as in the Vietoris–Rips complex. Chronology was used to trace
each candidate path, never to force an edge into the complex.

At threshold 1.00 or 1.05 aggregate radians, the six observed cycles span
**four independent classes** in first homology over the field of 47 elements.
The two repetitions of take 30 give independent classes. The two from take 31
represent the same nonzero class, as do the two from take 32. The classes from
31 and 32 are independent of one another. Sharing a class does not imply
identical paths. Separate classes do not establish which anatomical difference
caused the distinction.

| Samples per take | Minimum threshold to include all path and closure edges | Rank at 1.00 | 1.05 | 1.10 | 1.20 |
|---:|---:|---:|---:|---:|---:|
| 180 | 2.502 | — | — | — | — |
| 720 | 0.976 | 4 | 4 | 4 | 2 |
| 900 | 0.904 | 4 | 4 | 4 | 2 |
| 1,080 | 0.829 | 4 | 4 | 3 | 2 |

At 1.20 both take 30 cycles are boundaries. The other two classes survive.
The rank here is the dimension spanned by the six paths. At 1.00 the entire
complex has first Betti number five, so one independent direction is missing
from their span. At 180 samples per take, the current browser import cap,
some consecutive frames are too far apart for these tests. A dash means the
cycles cannot be evaluated by this method at that scale.

The thresholds are exploratory, chosen after looking at the data. They are
not universal tolerances. Sampling, joint weights, omitted root motion,
measurement noise, decisions about closure, and additional recordings can
change these results. A hole can disappear as more intermediate poses are
observed. Nothing here establishes a physical impossibility.

## How the calculation works

[homology.py](homology.py) uses [Ripser's representative cocycles](https://ripser.scikit-tda.org/en/latest/notebooks/Representative%20Cocycles.html).
For each scale it checks that the cocycles sum to zero around all filled
triangles. It sums each cocycle along the six closed paths and row reduces this
pairing matrix modulo 47. Columns are ordered 30a, 30b, 31a, 31b, 32a, 32b.
A zero column indicates a boundary. Equal columns indicate homologous paths.
Closing the second path via the recording's initial frame gives the same
answer here because all three return vertices span a filled triangle.

There is a separate test in the unrestricted model. The
[quaternion double cover](https://www.math.iitb.ac.in/~gopal/Algebraic_Topology/nptel.pdf#page=92)
gives one binary invariant per joint. Thus the integral first homology of
the product of 21 copies of SO(3) is a product of 21 copies of the cyclic
group of order two. The script uses all native frames between selected
endpoints and shortest rotation arcs, including the closure. It checks whether
a continuous quaternion lift returns with the opposite sign. **No joint in
any of the six loops did.** This test is separate because odd-prime coefficients
cannot detect that order-two torsion. The full model allows joint combinations
that may never occur in the data or be anatomically feasible.

## Demo idea

Show a recorded movement played forward and back alongside a recorded
round trip. Both finish where they began. The first has zero evaluation on
every cocycle by cancellation. Let the viewer vary what counts as a similar
pose and see when the second loop fills. Label any drawn loops as schematic.
A [circular coordinate](https://doi.org/10.1007/s00454-011-9344-x) could drive
a dial after verifying an integral lift and testing whether it tracks movement
phase on separate recordings. A finite-field evaluation alone is not a clock.

## Reproduce

Use the [recording download instructions](README.md#reproduce) and run from
the repository root with npm dependencies installed.

```sh
uv run --locked --with ripser==0.7.1 python analysis/homology.py local-data/cmu
```

Ripser is an analysis-only dependency. The script computes through threshold
1.21. Intervals still alive there are right-censored.
