# Yoga Pose

Explore 24 hand-authored poses and 480 synthetic variations. Choose two poses,
compare joint rotations, and scrub through the shortest rotation path while
watching its projection on a 2D map. All computation runs in the browser.

## Run locally

Use Node.js 22.12+ and a WebGL 2 browser. From the repository root, run

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite. No Python installation or dataset download
is needed for the built-in atlas. Use `npm run build` to produce a static site
in `dist/` and `npm run preview` to serve it.

## Try it

1. Start with Warrior II and Tree. Choose A or B below the map, then click a
   dot or label. The dropdowns also list all the variants.
2. Drag the model to rotate it. The arrow keys work when the model has focus.
   Use the zoom controls to inspect individual joints.
3. Enable **Joint heat** and open the arrow beside **Pose distance**. The
   table reports the angle and share of squared distance for every joint.
4. Increase the arm weight and watch the ranking of contributions and the
   map change. **Reset** restores unit weights.
5. Play the transition or drag the slider. The dashed line and moving point
   show the projected path. Swapping endpoints preserves the displayed pose.

## Data and interpretation

- **Canonical** poses in [src/data.js](src/data.js) specify body orientation
  and limb directions for one stylized skeleton. Forward kinematics uses 22
  joints in SMPL body order and fixed bone lengths.
- **Synthetic** samples use a seeded generator with 20 variations per pose.
  It applies small random rotations to free limbs and the neck, leaves
  near-ground support chains fixed, and rejects new ground crossings and
  some collisions using sampled segment clearances. These checks are
  approximate. There is no biomechanics or balance solver.
- **MOYO** is optional. The importer reads local files in memory for this
  tab. Reloading clears them. No motion capture data is bundled.

Classical multidimensional scaling (MDS) fits the named and imported
landmarks using the two largest positive eigenvalues of the centered Gram
matrix. Variations and intermediate poses project into the same coordinate
system. Hiding variations preserves the layout. Distances and contributions
are computed in the full rotation space. The 2D projection can distort them,
and clusters around the authored poses arise by design.

## Proposed distance between poses

Compare two poses by measuring the smallest rotation needed to align each
pair of corresponding joints. For poses $P$ and $Q$ on the same skeleton,
let $R_j^P, R_j^Q \in SO(3)$ be the rotations of joint $j$ relative to its
parent. Exclude the global pelvis orientation so that turning the whole
body leaves the distance unchanged.

The weighted distance on the product of $J$ joint rotation spaces is

$$
d(P,Q) = \sqrt{\sum_{j=1}^{J} w_j \, d_{SO(3)}(R_j^P, R_j^Q)^2}.
$$

The geodesic distance between two rotations $A$ and $B$ is the angle of
their relative rotation, measured in radians.

$$
d_{SO(3)}(A,B) = \arccos\left(\frac{\mathrm{tr}(A^\top B)-1}{2}\right).
$$

The weights $w_j > 0$ control each joint's contribution. Set $w_j = 1$
for all joints to give equal weight to equal angular changes.

The sliders share a positive weight across joints in each region. Percentages
divide each contribution by the squared distance. At zero distance all shares
display as zero. Heat colors are relative to the largest joint contribution.

## Interpolation

For each joint, follow a shortest arc at constant angular speed.

$$
R_j(t) = R_j^A \exp\left(t\log\left((R_j^A)^\top R_j^B\right)\right),
\qquad 0 \le t \le 1.
$$

The implementation uses unit quaternions. The root also interpolates for
display. The viewer recenters the model and places it on the floor. Feet may
slide and body parts can intersect during transitions. This is a geometric
illustration and does not prescribe a physical movement.

## Optional MOYO import

For locally licensed [MOYO](https://moyo.is.tue.mpg.de/) sequences, use the
[AMASS format](https://github.com/sha2nkt/moyo_toolkit#downloading-the-dataset-in-amass-format).
Keep source data and exports private and follow the
[dataset terms](https://moyo.is.tue.mpg.de/license.html).

With [uv](https://docs.astral.sh/uv/) installed, run

```sh
uv run --locked python main.py /path/to/sequence.npz /path/to/another.npz
```

Choose **Import MOYO** and select `local-data/poses.json`. Each import replaces
the previous one. The converter takes the middle frame of each of up to 48
sequences. Use `--frame 120` to select one zero-based frame index for all
files. Inspect the selected frame because the midpoint may be a transition.
The default assumes a Z-up source. Use `--up y` for Y-up recordings.

The converter expects axis-angle vectors in radians in numeric `poses`
arrays of shape (frames, 3 × joints) or (frames, joints, 3), or separate
`root_orient` and `pose_body` arrays. It keeps the first 22 rotations and
discards translation, body shape, fingers, and face parameters. The viewer
applies rotations to its own skeleton, so the geometry is approximate.

## Tests

```sh
npm test
uv run --locked python -m unittest discover -s tests
```

The importer tests create small synthetic arrays and require no MOYO files.
