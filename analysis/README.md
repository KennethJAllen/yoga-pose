# What does a pose distance tell us about a flow?

**The most useful comparison in this pilot was between two occurrences of a movement.**
Across three Sun Salutation recordings of one performer, all six descents had a
recognizable hip rotation pattern. One take was nearly symmetric. In the other
two, opposite sides changed more. Comparing entire recordings hid much of this
difference. The map sometimes hid it completely.

This is an exploratory case study. The 24 authored poses test the assumptions
of the software. The three recordings give us repeated observations of
**one person**. The six descents and thousands of frames are correlated. They
cannot establish population prevalence, coaching advice, joint loading, or
which technique is preferable.

A [follow-up homology experiment](homology.md) tests whether the two trips
back to a similar pose in each recording trace the same loop.

## 1. Same sequence name, different routes

I used CMU subject 144, takes 30, 31 and 32, labeled Sun Salutation in the
[KIT catalogue](https://motion-database.humanoids.kit.edu/details/motions/1021/?listpage=1).
The [BVH release notes](https://github.com/una-dinosauria/cmu-mocap/blob/09a07f54f3bbb58797325f009282d0b2048a2871/READMEFIRST.txt)
describe the added T-pose, 120 Hz sampling and limitations of the conversion.
After removing that frame, the clips last 41.28, 40.27 and 43.34 seconds.

To locate the same event across clips, I used the two downward crossings of
40% of each take's mean pelvis height in its first second. Each analysis window
runs from three seconds before a crossing to one second after it. This uses
the source's vertical position, which the current importer discards. The
threshold is specific to these recordings and does not establish floor contact.

For each hip I measured the smallest rotation from its own orientation in
the first recorded frame. Subtracting right from left gives a signed contrast.
It measures an orientation change around any axis, so **+108° does not mean
108° of left hip flexion**. The table gives the signed extreme with greatest
magnitude during the three seconds before each crossing.

| Take | Crossings (s) | First descent | Second descent | Time above 60° absolute difference (s) |
|---|---|---:|---:|---:|
| 30 | 11.32, 31.69 | −8.8° | +7.6° | 0.00, 0.00 |
| 31 | 11.68, 29.61 | +107.9° | +111.2° | 1.70, 0.90 |
| 32 | 10.80, 31.19 | −119.5° | −118.1° | 0.99, 0.81 |

At 35%, 40% and 45% the same peaks fell inside the windows. Take 31 kept a
similar peak while spending almost twice as long above 60° on the first
descent. **How far and how long are separate observations.** The threshold
and windows were chosen after inspecting the traces. The pattern is a
candidate to test on new recordings.

### A whole-flow score can reverse the local conclusion

I mirrored take 32 by exchanging left and right joints and reflecting each
rotation across the sagittal plane. This is a geometric approximation on the
converted skeleton. Each comparison refits the time alignment.

| Takes 31 and 32 | Original RMS (rad) | Mirrored RMS (rad) | Change |
|---|---:|---:|---:|
| Whole recording, 180 samples | 1.083 | 1.158 | +7% |
| First descent, 120 samples | 1.676 | 0.949 | −43% |
| Second descent, 120 samples | 1.346 | 0.865 | −36% |

For the hips alone the first gap fell from 1.127 to 0.265 and the second
from 0.916 to 0.184. The remaining whole-body difference includes the
relative timing and orientation of other joints. It is worth showing both
the original and mirrored comparisons. Automatically taking the lower score
would erase which side changed.

I repeated the whole-body comparison with each region independently halved
or doubled, plus the baseline. Mirroring lowered both local scores in all
nine settings and lowered the whole-recording score in one. Using subsets of
the very same 180, 720 or 1,200 samples for both global and local measurements
preserved the direction of the effects at unit weights. This rules out a
simple sampling-density explanation here.

## 2. What the map misses

For each descent I compared the two actual peak frames from takes 31 and 32.
For each fitted PCA basis I measured the squared distance between their
projections divided by their squared distance in the original rotation-matrix
features. This is the fraction of **one specific contrast** retained. It is
different from the fraction of total training variance explained by PCA.

| Fit | Axes used for clustering | First peak pair, 2D / retained axes | Second peak pair, 2D / retained axes |
|---|---:|---:|---:|
| 48 uniform landmarks, current atlas | 7 | 0.76% / 4.66% | 0.20% / 2.96% |
| 144 uniform landmarks | 8 | 0.68% / 82.72% | 0.60% / 86.92% |
| 48 landmarks across the six descent windows | 5 | 85.56% / 92.10% | 86.82% / 94.60% |

The atlas uses the app's two-stage sampling of 180 frames per take followed by
16 landmarks per take. The denser fit takes 48 from each of those 180. The
local fit uses eight evenly spaced frames directly from each four-second
window. This changes which movements contribute to the covariance.

**A useful failure case.** Training on only the first descents and testing on
the second kept 85.65% in 2D and 92.80% across the five retained components.
Reversing the test kept just 0.15% in 2D, but 89.60% with the third component
and 91.79% with all five. Both fits used 48 landmarks. The side difference
can move between axes. A third display dimension would help in one of these
fits and do little for the uniform fit. These are within-person checks, with
the event definition and contrast chosen on the same recordings.

**Design implication.** Let the user select a movement interval to refit the
map, retain full-space distances alongside it, and display how much of the
selected pair's difference survived projection. A direction that explains
little of the whole routine can identify a distinctive transition.

### The static atlas has a similar limitation

Across the 24 named poses, the MDS plane preserved only 12 of 24 nearest
neighbors from the angular metric. Triangle's closest point on the map is
Dancer, which ranks **18th of 23** in rotation space. Its actual nearest
neighbor is Half Moon. The first two PCA axes explain 41.91% of the matrix
variance. Ten axes explain 90.36%. Even before projection, matrix distance
and angular distance disagree on six of the 24 nearest neighbors.

With the app's four-group fit, 85 pose pairs share a cluster. I repeated PCA
and K-means after removing each pose in turn. Each pair survives in 22
refits. Only 16 pairs stayed together in all 22, and eight split in at least
half. Warrior II and Reverse Warrior were stable mutual nearest neighbors.
Warrior I and Warrior II stayed together in only 10 refits. This measures
sensitivity to the sample and the fitting procedure, including seed selection.

The farthest synthetic variant is 0.373 rad from its source. The nearest two
authored centers are 1.051 rad apart. Since twice the maximum radius is below
that separation, **all 480 variants are guaranteed to be nearest to their
own source** at unit weights by the triangle inequality. A perfect source
retrieval score on these samples would tell us little about real people.

## 3. Fidelity in time and movement

[Dynamic time warping](https://tslearn.readthedocs.io/en/stable/user_guide/dtw.html)
(DTW) minimizes the sum of squared joint-space distances along an ordered
path. The app reports the root mean square over that path. The number of
matched pairs can change. A lower score after alignment cannot be interpreted
as a percentage of variation caused by timing.

| Takes | Equal progress | DTW | DTW with second take reversed | Peak gap | Peak after excluding final 5% |
|---|---:|---:|---:|---:|---:|
| 30 and 31 | 2.164 | 1.188 | 1.645 | 2.825 | 2.825 |
| 30 and 32 | 2.694 | 1.155 | 1.730 | 4.015 | 2.445 |
| 31 and 32 | 2.351 | 1.083 | 1.721 | 4.340 | 2.678 |

All values are aggregate radians at 180 samples. Reversal retains every pose
and changes their order. Forward comparisons score lower in all three cases.
Even the reversed DTW scores beat equal-progress forward scores, showing how
much freedom the alignment has. Compare scores within the same method.

The largest difference in both comparisons involving take 32 occurs in the
last second, with the left elbow contributing the most squared distance.
Removing nine samples at each clip's end and realigning changes both peaks
substantially. A deliberate finishing gesture and an unrelated movement
after the routine require context to distinguish. Show the time of the peak,
a sustained gap over a window, and editable start and end markers.

### Which measurements need more samples?

| Samples per clip | DTW RMS, 30–31 | 30–32 | 31–32 | Path length of take 30 (rad) |
|---|---:|---:|---:|---:|
| 48 | 1.502 | 1.583 | 1.427 | 106.3 |
| 90 | 1.298 | 1.238 | 1.241 | 143.7 |
| 180 | 1.188 | 1.155 | 1.083 | 165.9 |
| 360 | 1.119 | 1.100 | 1.032 | 179.8 |
| 720 | 1.106 | 1.087 | 1.016 | 186.2 |

At 180 samples these clips have about 4.1–4.4 intervals per second. Moving
to 720 changed equal-progress scores by at most 0.003 rad, but reduced DTW
scores by about 6–7% relative to 180. The closest pair at 90 samples differs
from the closest pair at 180. Small differences in rank deserve skepticism.

Path length sums consecutive pose distances. At 180 samples it was 10.5–12.9%
below the raw 120 Hz sum across the three clips. Finer sampling captures both
motion and tracking noise. Path length alone cannot
measure effort. Preserve source frames for analysis, test filtering and sampling
sensitivity, and decimate separately for display.

### Would a more realistic playback speed rescue the transition slider?

I compared each of 120 observations per descent with the closest of 201
points on the original shortest rotation path between that window's endpoints.
Each frame could choose any progress along the arc. This even allows going
backwards. The worst distance in each window ranged from **1.97 to 2.61 rad**
across the six windows. Arc discretization can overstate a minimum by at most
0.011 rad, half a grid step. These recorded routes leave the arc substantially.
A timing adjustment alone cannot reproduce them. This does not prove that a
different person could never follow such an arc.

## 4. Which anatomical details would change the answer?

Pooled over all 276 authored pairs, arms account for 49.17% of squared
distance, legs 49.11%, spine 0.17% and head 1.55%. At the default weights,
tripling the spine weight changes only one nearest neighbor. Halving the arm
weight changes seven. The two collar and two terminal foot rotations never
vary in the authored poses. Ankle and shoulder rotations do vary.

Within each recorded take, pooling over all pairs of its 180 sampled frames
gave a spine share of 3.39–3.63%. The three back channels have distinct peak
excursions. In the first descent of take 31 they reached 46.5°, 16.5° and
12.6° from their starting rotations, at possibly different instants. These
are model channels, not direct vertebral measurements. The tasks and rigs
differ, so these percentages cannot calibrate the authored poses.

There is also a mathematical reason to revisit spinal weighting. Suppose a
single net bend of angle θ is split equally over n local joints about the same
axis. Compared with straight, the squared penalty is n(θ/n)² = θ²/n. Adding
joints alone makes the same bend appear smaller. For a curvature comparison,
weight differences in incremental bend by inverse segment length before
summing squared increments. For observable torso pose, start with chest
orientation relative to pelvis plus a separate residual for the distribution
of the bend. These answer different questions. A continuous field becomes
more useful with independently measured segment orientations.

Gravity can already change the interpretation. Add the squared angle between
world up expressed in the two pelvis frames to the squared pose distance.
This preserves invariance to turning around the vertical. Plank's nearest
neighbor changes from Mountain to Tabletop. Three neighbors change overall.
Mountain and Locust stay nearest despite a 66° tilt difference. Distinguishing
support requires another signal such as tracked contact. [MOYO](https://moyo.is.tue.mpg.de/)
includes pressure and center-of-mass data. [The toolkit](https://github.com/sha2nkt/moyo_toolkit)
describes which sessions include each. The current rotation-only export drops
these channels.

## 5. What I would build and test next

1. **Preserve time and the floor reference.** Keep frame rate, source indices,
   translation, vertical axis and calibration. Let users mark the actual start
   and finish. Test whether peaks remain inside the intended phase across
   sample rates and modest changes to the boundaries.
2. **Compare repeated phases.** Show synchronized recordings with signed
   left/right traces, hold duration and both mirror scores. Compare a movement
   against repetitions of the same movement. Report the part of the path
   reused by DTW. Test a constrained alignment against independent event times.
3. **Expose what the projection loses.** Show true nearest neighbors,
   selected-pair retention and a map fitted on a selected phase. Validate by
   retrieving a marked phase in a different take, then in a different person.
4. **Measure support when the question needs it.** Use foot and hand motion
   relative to the floor for candidate contact periods. Check them against
   pressure or independent annotations before interpreting weight transfer.
5. **Evaluate learned features on held-out people.** Collect repeated variants,
   including opposite sides and deliberate changes of pace. Compare simple
   rotation, gravity and contact features with learned embeddings using the
   same held-out performers. Keep all frames of one person in one split.
   More synthetic neighbors would still leave these questions open.

## Reproduce

From the repository root with the app's npm dependencies installed, run
`node analysis/poses.js`. For the recorded analysis, the following commands
fetch about 11 MB from a pinned [CMU BVH mirror](https://github.com/una-dinosauria/cmu-mocap).
The scripts run locally and require no extra dependencies.

```sh
mkdir -p local-data/cmu
for take in 30 31 32; do
  curl -L --fail "https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/09a07f54f3bbb58797325f009282d0b2048a2871/data/144/144_${take}.bvh" -o "local-data/cmu/144_${take}.bvh"
done
node analysis/recordings.js local-data/cmu
```

[cmu.js](cmu.js) maps corresponding BVH channels into the app's joint order,
composing the two hip channels per side and the two neck channels. No body
retargeting is assumed. Comparisons stay within one rig. [recordings.js](recordings.js)
calls the existing distance, interpolation, sequence and PCA code. The BVH
reader is specific to these files and is separate from the browser importer.
All reported comparisons use unit joint weights unless stated otherwise.

Data credit goes to the CMU Graphics Lab Motion Capture Database, supported
by NSF EIA-0196217, and Bruce Hahne for the BVH conversion.
