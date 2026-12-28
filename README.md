# The Geometry of Yoga

**What shape is a Sun Salutation?** A pose becomes a point, and a moving
body traces a curve through those points. The answer depends on which
differences you measure. Explore the moving figure and its path, change
the measurement, then compare poses or two performances of a flow.

## Run locally

Use Node.js 22.12+ and a WebGL 2 browser. From the repository root, run

```sh
npm ci
npm run dev
```

After the first install, restart with `npm run dev` from the current project
directory. Leave that terminal running and open the URL printed by Vite
(usually [localhost:5173](http://localhost:5173/)). No Python installation or
extra download is needed to use the demo. Run `npm run build` to produce a
static site in `dist/` and `npm run preview` to serve it.

## One minute in the demo

- **Flow** opens on a Sun Salutation. Drag along the curve, click a label or
  explore a heatmap column. Turn on **Highlight movement** to see the
  same four regions on the body. Change **Measure** while paused. The figure
  stays in the same pose while the path and heatmap change. Try 2× playback.
  The movement takes half as long on screen and travels the same distance.
- **Poses** opens on Mountain and Tree. With the default weights, Mountain's
  nearest named neighbor changes from Tree by position to Knee Lift by
  orientation to Staff by bend. Select a match under the models or choose
  A or B to assign a map point. Toggle **Side by side** to inspect one
  figure. Open the arrow beside **Pose distance** for the breakdown.
- **Sequences** compares two recorded repetitions. Select **Largest gap**
  and switch **Flexible pace** off and on. **Play pairs** advances through
  alignment rows at an even pace, pausing one figure for repeated indices. The four authored examples can
  also be edited, including repeating a pose to represent a longer hold.
  The comparisons use supplied samples. They do not generate transitions.

## From a body to a point

Earlier versions modeled a pose as $J = 21$ independent joint rotations in
$SO(3)^J$. That representation depends on how finely the skeleton is
subdivided: splitting a fixed bend $\theta$ uniformly across $n$ joints shrinks
an unweighted squared sum as $n(\theta/n)^2 = \theta^2/n \to 0$, and the large
torsion group $H_1(SO(3)^J; \mathbb{Z}) \cong (\mathbb{Z}/2)^J$ is largely an
artifact of discretization.

Instead, model the body as a **metric tree** $T$ of total modeled length $L$
with arc-length coordinate $s$. An idealized pose is a continuous orientation
field $R: T \to SO(3)$ (as in Cosserat rods), inducing pelvis-relative
positions $x: T \to \mathbb{R}^3$ and local curvature/twist
$\Omega(s) = R(s)^{-1}\frac{dR(s)}{ds}$. Because a tree is contractible, the
unrestricted pose space $\mathcal{P} = C(T, SO(3)) \simeq SO(3)$ has
$H_1(\mathcal{P}; \mathbb{Z}) \cong \mathbb{Z}/2$ (or $0$ with fixed root
orientation) regardless of subdivision.

Given region weights $w(s)$, three length-normalized $L^2$ metrics on $T$
answer different geometric questions:

$$
\begin{aligned}
d_{\mathrm{pos}}(P,Q)^2 &= \frac{1}{L}\int_T w(s)\,\|x_P(s) - x_Q(s)\|^2\,ds && \text{(position, m)} \\
d_{\mathrm{ori}}(P,Q)^2 &= \frac{1}{L}\int_T w(s)\,d_{SO(3)}\!\left(R_P(s), R_Q(s)\right)^2 ds && \text{(orientation, rad)} \\
d_{\mathrm{bend}}(P,Q)^2 &= \frac{1}{L}\int_T w(s)\,\|\Omega_P(s) - \Omega_Q(s)\|^2\,ds && \text{(bend \& twist, rad/m)}
\end{aligned}
$$

where $d_{SO(3)}(A,B) = \arccos\!\left(\frac{\mathrm{tr}(A^\top B)-1}{2}\right)$
is the shortest geodesic angle on $SO(3)$.

On the piecewise-rigid skeleton in [geometry.js](src/geometry.js) (including
short tip extensions for the hands, head, and toes), let $L_j$ be the total
outgoing segment length at joint $j$:

| Measure | Discrete evaluation | Notes |
|---|---|---|
| Position (m) | Two-point Gauss quadrature on each straight segment | Exact for linear $x(s)$ with pelvis origins aligned |
| Orientation (rad) | $\frac{1}{L}\sum_j w_j L_j\,d_{SO(3)}(R_j^P, R_j^Q)^2$ | Constant world orientation along each rigid segment |
| Bend & twist (rad/m) | $\frac{1}{L}\sum_{j \neq 0} w_j \theta_j^2 / L_j$ | Spreads parent-relative angle $\theta_j$ uniformly over $L_j$; pelvis is $0$ |

In the bend measure, $\theta_j = d_{SO(3)}(R_{\mathrm{rel},j}^P, R_{\mathrm{rel},j}^Q)$
uses the relative rotation between poses rather than subtracting rotation
vectors, avoiding jumps across the 180° cut. A uniform bend distributed
proportionally across subdivided lengths gives the same integrated score,
though the lengths assigned to joints are a modeling choice and cannot recover
unmeasured curvature. Only bend ignores rotation of the whole figure.

The sliders multiply each region's contribution, keeping $L$ fixed.
Percentages divide each contribution by $d(P,Q)^2$ (all zero when $d = 0$).
Heat on a comparison figure uses the largest contribution as its reference.
The viewer frames the figures individually for legibility.

## From a point to a curve

A yoga flow is a space-time map $R: T \times [0,\tau] \to SO(3)$ (or
$T \times S^1 \to SO(3)$ for a periodic loop)—a curve $\gamma(t)$ through pose
space. Its **path length**

$$
\mathcal{L}(\gamma) = \int_0^\tau \|\dot{\gamma}(t)\|\,dt
\approx \sum_{k=1}^{N} d(\gamma(t_{k-1}), \gamma(t_k))
$$

is invariant to time reparameterization, so changing playback speed leaves the
distance traveled unchanged. **Flow** estimates path length by summing
whole-body distances between successive recorded frames, while the gap compares
only the first and last frames. For example, the first excerpt from take 30
travels about 10.26 m through position space and finishes about 4.5 cm from its
initial pose. These are body-length-weighted measurements on the model, not
travel across the floor. Sampling rate and tracking noise can affect the
length.

For each recording and measure, PCA fits up to 48 evenly spaced reference
frames and projects all frames into the first two directions. The displayed
curve connects consecutive samples. No closing edge is added. Crossings
can hide differences in the full model. The heatmap averages each region's
contribution to speed over roughly 0.2 s bins, using the square root of
its summed squared contributions divided by the elapsed time. All four
rows share a scale within a recording and measure. Colors use a square-root
ramp that saturates at the 98th percentile.

## Recordings and limitations

Six excerpts from one performer are bundled as compact sampled rotations.
The data used in this project was obtained from the
[CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/).
The database was created with funding from NSF EIA-0196217.
See the [BVH conversion by Bruce Hahne](https://github.com/una-dinosauria/cmu-mocap)
and the [source recordings and download commands](analysis/README.md#reproduce).
To regenerate the three `src/cmu-*.json` files after downloading the BVHs, run
`node analysis/prepare-flow.js`.

The script removes the calibration frame, maps local rotation channels to the
display rig, aligns the leg rest frames and samples at about 24 Hz. It
quantizes unit quaternions before storing differences between consecutive
frames. The viewer decodes and normalizes them. The six boundaries are
approximate returns to standing, and the five landmarks per flow are visual
annotations. Each sequence comparison uses a subset of 90 frames per excerpt,
including landmarks. Distances use simplified skeleton proportions. Foot and
hand contacts can differ from the original recording. No balance, collision,
joint loading or anatomical feasibility is inferred.

The [earlier case study](analysis/README.md) and [loop experiment](analysis/homology.md)
use the original metric on 21 local rotations. Their reported distances and
thresholds are specific to that metric. The research scripts retain it for
reproducibility.

## Pose maps

The 24 named poses and 480 reproducible synthetic variations use the same
skeleton. Variations perturb free limbs and the neck and check some
collisions and floor crossings. Only Cobra, Reverse Warrior and Seated
Fold explicitly bend the authored spine. The rig distributes each bend
equally across three joints.

**MDS · Pose families** fits classical multidimensional scaling to the chosen
distances. **PCA · Learned groups** uses Euclidean position features or
rotation matrix features with chord distance $2\sin(\theta/2)$ in place of
angle $\theta$. K-means requests four groups on enough components to
capture at least 90% of the variance. The first two are shown. Select a group
in the legend to see its members. Nearest matches use the full score.

The two default maps fit the named poses and imported stills. Synthetic
variations are projected afterward. With four or more local stills or
sampled frames the menu offers an import-only PCA map. The recording map
uses up to 48 landmarks spread across the imported clips.

## Comparing sequences

At **equal progress**, the longer list determines the number of pairs.
Each side supplies the nearest sample at the same fraction of its length.
This preserves differences in the relative duration of a hold. It discards
absolute duration. For uniformly sampled observations, the squared RMS gap
approximates a time integral on normalized progress $u$.

$$
D^2 = \int_0^1 d(A(u),B(u))^2\,du.
$$

With **Flexible pace**, [dynamic time warping](https://tslearn.readthedocs.io/en/stable/user_guide/dtw.html)
chooses an order-preserving path $P$ minimizing the sum of squared pose
distances. The first and last samples match their counterparts. Each step
advances one sequence or both by one sample. The displayed score summarizes
the chosen path.

$$
\mathrm{RMS}(P) = \sqrt{\frac{1}{|P|}\sum_{(i,j)\in P} d(A_i,B_j)^2}.
$$

The algorithm minimizes the sum before dividing by path length. The result
is a dissimilarity score. Repeated copies of a pose can align at zero cost.
The largest gap identifies a pair worth inspecting. Neither score evaluates
balance, ground contact or the feasibility of a transition.

## Optional MOYO import

For locally licensed [MOYO](https://moyo.is.tue.mpg.de/) sequences, use the
[AMASS format](https://github.com/sha2nkt/moyo_toolkit#downloading-the-dataset-in-amass-format).
Keep source data and exports private and follow the
[dataset terms](https://moyo.is.tue.mpg.de/license.html).

With [uv](https://docs.astral.sh/uv/) installed, run

```sh
uv run --locked python main.py /path/to/sequence.npz /path/to/another.npz
```

Choose **Import MOYO** and select `local-data/poses.json`. The converter
takes the middle frame of each of up to 48 sequences. Use `--frame 120` to
select one zero-based frame index for all files. Inspect the selected frame
because the midpoint may be a transition.
The default assumes a Z-up source. Use `--up y` for Y-up recordings.

For ordered frames, run

```sh
uv run --locked python main.py --sequence /path/to/first.npz /path/to/second.npz
```

Import `local-data/sequences.json`. The converter accepts up to 12 clips,
each with at least two frames. It selects at most 180 evenly spaced frames
per clip, including both endpoints, and records their original zero-based
indices. Short events may be missed. No intermediate frames are synthesized.
Each import replaces the previous data of its kind. The browser accepts
JSON files up to 8 MB. Imported sequences are read-only.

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
