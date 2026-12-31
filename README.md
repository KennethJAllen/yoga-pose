# The Geometry of Yoga

**A pose assigns an orientation to every point along the body. A flow traces a curve through those fields.**
Slide from Warrior II into Reverse Warrior, align two figures, explore the pose map and follow
Sun Salutations A and B. Each flow has one interactive path. Its dot tracks the figure, the dark
trail marks progress and the highlighted label identifies the destination or current hold.
The colors on the figure show which body regions contribute to the turn.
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

### Orientation fields

The ideal model uses a field $R$ that varies continuously along each edge. At joints, incident
edges may have different limiting frames. A point value at a joint has no effect on integration
against arc length. Let $u$ denote the reference direction and $o$ the root. The centerline is
continuous at joints and follows by integrating along the unique path from the root.

$$
x(s)=x(o)+\int_{[o,s]} R(r)u(r)\,dr.
$$

The rig discretizes this field with piecewise constant rotations. A local rotation $Q_j$
specifies the frame relative to its parent. The root stores the pelvis orientation.
Positive X points to the figure's left, Y up and Z forward. Translation is stored separately
for flow playback. The finite product of rotation groups parametrizes the discretization.

$$
R_j=R_{\mathrm{parent}(j)}Q_j,\qquad x_e(s)=x_e(0)+sR_eu_e.
$$

The opening demonstration interpolates local rotations between two poses with the same pelvis
and legs. It compares each selected segment to its starting position and orientation, normalizing
the position integral by that segment's own length. The left upper arm and forearm turn together.
Their displacements differ because the forearm is farther from the shoulder.

## Comparing two poses

[Geometry](src/yoga-pose/geometry.ts) uses normalized arc length on the tree for both measurements.
This assigns the same weight to every centimeter. It makes the integrals independent of rigid
subdivision. It is a geometric choice and carries no assumption about mass or effort.

**Orientation.** Express the field in the pelvis frame to remove any whole-body turn.
The principal angle between frames is $\theta(A,B)=\lVert\operatorname{Log}(A^\top B)^\vee\rVert$.
With unit quaternions the shorter chord $h=\min(\lVert a-b\rVert,\lVert a+b\rVert)$ gives the
same angle $4\arcsin(h/2)$, independent of quaternion sign.

$$
F_P(s)=R_{P,\mathrm{pelvis}}^\top R_P(s),\qquad
d_R^2=\frac{1}{L}\int_T\theta(F_P(s),F_Q(s))^2\,ds.
$$

For the discretized field the integral is exactly $\sum_e(\ell_e/L)\theta(F_{P,e},F_{Q,e})^2$.
Turning a shoulder can reorient the entire arm. Each affected length contributes, including
the hand. A pure axial hand twist changes the field even if it leaves the centerline fixed.

**Position.** On the mat the pelvises share an origin and the figures retain their orientations.
Alignment minimizes the gap over a proper rotation and translation of the second body.

$$
d_X^2=\frac1L\int_T \lVert x_P(s)-g x_Q(s)-c\rVert^2\,ds .
$$

For endpoint displacement vectors $a,b$ the contribution of one edge is
$\ell_e(\lVert a\rVert^2+a\cdot b+\lVert b\rVert^2)/(3L)$.
Two-point Gauss quadrature is exact for the same quadratic. Matching length-weighted centroids
eliminates the translation. Horn's quaternion eigenproblem gives the optimal rotation. The alignment
angle measures that whole-body turn. It never exchanges left and right.

The optional combined distance in the code is $\sqrt{(d_X/a)^2+d_R^2}$ for a scale $a$ in
meters per radian. The pelvis-relative angular term is independent of the positional fit.
This comparison does not impose motion or contact constraints.

## Maps and flows

The atlas starts with **Orientation**. Switch to **Body shape** to compare aligned positions.
Warrior I’s closest neighbor changes from Upward Salute to Chair. The atlas and comparison
share selected poses. Their controls leave the flow’s geometry and playback unchanged.

[Distance tables](src/yoga-pose/distances.ts) cache component matrices independently of scale.
Nearest neighbors use the full distances. Classical multidimensional scaling uses two leading
directions of the double-centered squared-distance matrix. The display can distort neighborhoods.
Four groups are formed by minimizing successive increases in within-group pairwise dispersion,
a Ward-style criterion. For non-Euclidean distances it need not equal Euclidean centroid variance.

### Following a field through time

A flow $F(s,t)$ has angular velocity $\omega=(F^\top\partial_t F)^\vee$ at each location.
The regional share $c_B$ is defined during motion. A hold renders the figure in gray.

$$
v(t)^2=\frac1L\int_T\lVert\omega\rVert^2\,ds,\qquad
c_B(t)=\frac{\int_B\lVert\omega\rVert^2\,ds}{\int_T\lVert\omega\rVert^2\,ds}.
$$

[Flow analysis](src/yoga-pose/flow-analysis.ts) estimates the shares from length-weighted
squared orientation changes at 30 samples per second. It sums over a centered window of nine
steps before normalizing. Each region owns the branches carried by its frames.

| Region | Color | Frames |
|---|---|---|
| Arms | Rose | Collars, upper arms, forearms, hands |
| Legs | Teal | Thighs, shins, feet, toes |
| Torso | Gold | Pelvis, spine |
| Head | Violet | Neck, head |

During playback a new leading region must persist for 250 ms before the caption changes.
Seeking, pausing and entering or leaving holds update immediately. Smoothing affects only
the explanation. Each sequence uses its own projection fitted to 36 evenly spaced samples
using $d_R$. Screen lengths control only the drawing of the trail. The mathematical path
length $\int v(t)\,dt$ is approximated by summing successive field distances before projection.

[Choreography](src/yoga-pose/choreography.ts) interpolates key poses and solves two-link inverse
kinematics for planted hands and feet. The chest faces forward in the flow solver. To add a flow,
define steps, timing, cues and a movement caption in [flows.ts](src/yoga-pose/flows.ts) and Sanskrit names
in [data.ts](src/yoga-pose/data.ts). The selector, timeline and distance calculations use the shared frames.

For the geometry of rotations see [Solà, Deray and Atchuthan](https://arxiv.org/abs/1812.01537),
especially Example 7 and Appendix B. Earlier motion-capture experiments with a different model
remain in [analysis](analysis/README.md) and the [loop homology notes](analysis/homology.md).
