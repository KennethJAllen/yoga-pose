# The Geometry of Yoga

**A pose is a configuration of joint rotations. A yoga flow traces a curve through those configurations.**
The animated figure and the path of each Sun Salutation share a color scale, so you can follow
the changes in the joints as the dot moves. Scrub the timeline to examine any moment.

Start with a palm turn, align two figures, explore the pose map, then trace Sun Salutations A and B.
Each mathematical explanation opens by default and can be collapsed independently.

## Run and integrate

Use Node.js 22.12+ and a modern browser.

~~~sh
npm ci
npm run dev
npm test
npm run build
~~~

The production build typechecks the project and writes a static site to dist/. The implementation uses
strict TypeScript, Canvas 2D, SVG, Three.js vector and quaternion math, and build-time KaTeX.

The standalone and Astro entries share [article.html](src/yoga-pose/article.html) and
[mount](src/yoga-pose/main.ts). For the portfolio integration, copy the src/yoga-pose directory into
the host's src/ and [the Astro entry](astro/index.astro) into src/pages/yoga-pose/index.astro.
The entry expects the portfolio Base layout and the host's Three.js and KaTeX dependencies.
Both entries run renderMath before mounting. Keep the article markup inside #yp-app.

## From a body to a pose

[The rig](src/yoga-pose/rig.ts) defines a rooted metric tree of 22 articulated frames and five terminal
tips. Each directed edge has a length in metres, a unit reference direction and an orientation inherited
from its starting frame. Gluing endpoints together gives the body

$$
T=\left(\bigsqcup_{e\in E}[0,\ell_e]\right)/{\sim},\qquad L=\sum_e\ell_e.
$$

A pose assigns a continuous position and an edgewise constant orientation. Forward kinematics gives

$$
R_j=R_{\mathrm{parent}(j)}Q_j,\qquad x_e(s)=x_e(0)+s R_e u_e.
$$

The quaternions store local rotations, except at the root where they store the pelvis orientation.
The origin is the pelvis, positive X is the figure's left, Y is up and Z is forward. Global translation
on the mat is stored separately for flow playback. Given the local rotations and the root pose, the
tree determines the framed body uniquely. With unrestricted joints the ambient space is
$SE(3)\times SO(3)^J$ for $J$ relative frames. Hinge constraints, fixed frames and spinal interpolation
restrict the modeled subset.

The illustrated body has width, thumbs and a curved torso. Measurements use the framed tree.
The palm example isolates a rotation about the hand centerline. It leaves every centerline point
fixed while changing the hand frame.

## Comparing poses

[comparePoses](src/yoga-pose/geometry.ts) returns the alignment, four scalar readings, per-joint angles
and per-edge contributions to squared position and orientation. Internally use metres and radians.
Treat input quaternion arrays and their elements as immutable because derived poses are cached by identity.

**Position.** On the mat, compare pelvis-relative coordinates directly. Aligned, minimize over a single
proper rotation and translation of the second body.

$$
d_X^2=\frac1L\int_T \lVert x_P(s)-g x_Q(s)-c\rVert^2\,ds .
$$

For endpoint displacement vectors $a,b$ the contribution of one edge is
$\ell_e(\lVert a\rVert^2+a\cdot b+\lVert b\rVert^2)/(3L)$.
Two-point Gauss quadrature is exact for the same quadratic. Matching length-weighted centroids
eliminates the translation. Horn's quaternion eigenproblem gives the optimal rotation. The alignment
angle measures that whole-body turn. It never exchanges left and right.

**Orientation.** For two frames write $\theta(A,B)=\lVert\operatorname{Log}(A^\top B)\rVert$.
With unit quaternions the shorter chord $h=\min(\lVert a-b\rVert,\lVert a+b\rVert)$ gives the
principal angle $4\arcsin(h/2)$, independent of quaternion sign.

$$
d_R^2=\frac1L\sum_e\ell_e\,\theta(R_{P,e},gR_{Q,e})^2 .
$$

Use the positional fit $g$ above, or identity on the mat. This diagnostic does not optimize a separate
orientation alignment. The two continuous measurements are unchanged by rigid subdivision.

**Joint rotation.** The atlas and both flows use 14 equally weighted relationships. Compare chest to pelvis,
head to chest, and each hip, knee, ankle, shoulder, elbow and hand to its preceding major frame.

$$
d_J^2=\frac1{14}\sum_j\theta(Q_{P,j},Q_{Q,j})^2 .
$$

A global rotation cancels in the relative frames. The hand includes forearm twist. These model angles
are not clinical measurements. Grouping the spine and neck avoids changing the score merely by
splitting one net bend across more joints. The weights reflect a model choice.

**Combined distance (internal only).** The geometry module retains a product distance for experiments
and regression tests. Its scale $\lambda$ defaults to 0.30 metres per radian.

$$
d_\lambda^2=(d_X/\lambda)^2+d_J^2 .
$$

The joint term is constant under global alignment, so the same exact positional minimizer applies.
This is a product distance on the measured features. Individual components can be pseudometrics on
the full framed pose space because they discard information. The result describes endpoint differences,
not the length of a shortest anatomically feasible transition.

### Examples from the catalog

| Pair | Aligned gap | Joint RMS |
|---|---:|---:|
| Upward Salute and Handstand | 3.7 cm | 47.1° |
| Staff, Arms Up and Downward Dog | 5.1 cm | 39.2° |
| Star and Warrior II | 15.1 cm | 40.0° |
| Upward Salute and Warrior III | 30.2 cm | 23.7° |

## Maps and flows

The atlas starts with **Joint rotation**. Switch to **Body shape** to compare aligned positions.
Upward Salute’s closest neighbor changes from Warrior III to Handstand. The atlas and comparison
share selected poses. Their controls leave the flow’s geometry and playback unchanged.

[Distance tables](src/yoga-pose/distances.ts) cache component matrices independently of scale.
Nearest neighbors use the full distances. Classical multidimensional scaling uses two leading
directions of the double-centered squared-distance matrix. The display can distort neighborhoods.
Four groups are formed by minimizing successive increases in within-group pairwise dispersion,
a Ward-style criterion. For non-Euclidean distances it need not equal Euclidean centroid variance.

### Following joint motion

Both flows use joint rotation exclusively. The projection for each choreography uses 36 evenly
spaced frames as landmarks. The trajectory and figure use the same fractional frame index,
including during keyboard and pointer scrubbing.

A flow is a curve $\gamma$ in pose space. Its sampled length sums distances between consecutive
frames at 30 Hz before projection. This approximates the continuous length, which is independent of
speed. Both flows return to Mountain, so the final gap is zero even after considerable movement.
At equal joint weights A accumulates about 1,021° of joint RMS steps and B about 2,085°.
These totals combine many joints and directions. They measure neither effort nor revolutions of one joint.

[Flow analysis](src/yoga-pose/flow-analysis.ts) computes the angular step and the change in
each joint frame for every interval. In the continuous limit, with angular velocities
$\omega_j=(Q_j^\top \dot Q_j)^\vee$, the speed and the contribution of region $B$ are

$$
v_J=\sqrt{\frac1{14}\sum_j\lVert\omega_j\rVert^2},\qquad
c_B=\frac{\sum_{j\in B}\lVert\omega_j\rVert^2}{\sum_j\lVert\omega_j\rVert^2}.
$$

The display sums squared angular steps in a centered nine-sample window before computing
shares. Raw stationary steps remain neutral. Each region’s tint scales with the square root
of its share. The cursor and traveled trail use the leading region, while future steps stay gray.

| Region | Color | Joint groups |
|---|---|---|
| Arms | Rose | Shoulders, elbows, hands |
| Legs | Teal | Hips, knees, ankles |
| Torso | Gold | Chest relative to pelvis |
| Head | Violet | Head relative to chest |

The text groups left and right sides. It names one joint group if that group accounts for at
least half the squared movement, otherwise the top two. During playback a new ranking must
persist for 250 ms. Seeking, pausing and entering or leaving holds update immediately.
The smoothing affects only the visual explanation. The path and lengths use raw angles.

[Choreography](src/yoga-pose/choreography.ts) interpolates key poses and solves two-link inverse
kinematics for planted hands and feet. The chest faces forward in the flow solver. To add a flow,
define steps, timing, cues and a movement caption in [flows.ts](src/yoga-pose/flows.ts) and Sanskrit names
in [data.ts](src/yoga-pose/data.ts). The selector, timeline and distance calculations use the shared frames.

For the geometry of rotations see [Solà, Deray and Atchuthan](https://arxiv.org/abs/1812.01537),
especially Example 7 and Appendix B. Earlier motion-capture experiments with a different model
remain in [analysis](analysis/README.md) and the [loop homology notes](analysis/homology.md).
