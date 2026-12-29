# The Geometry of Yoga

**What makes two yoga poses similar, and what shape is a Sun Salutation?**
Built in strict TypeScript + Canvas 2D + KaTeX (with Three.js for its vector and
quaternion math) as a drop-in page for
[kjallen.com](https://kjallen.com).

## Run locally

Use Node.js 22.12+ and any modern browser:

```sh
npm ci
npm run dev
```

Run `npm run build` to typecheck (`tsc --noEmit`) and build the static bundle in
`dist/`. Run `npm test` to execute the Vitest suite.

## Mathematical overview

Model the body as a continuous metric tree $T$ of total length $L$. A pose $P$
assigns each arc-length point $s \in T$ a pelvis-relative position
$x_P(s) \in \mathbb{R}^3$, giving the length-normalized $L^2$ pose distance

$$
d(P, Q)^2 = \frac{1}{L}\int_T \|x_P(s) - x_Q(s)\|^2\,ds.
$$

To compare internal body shape independent of gravity and orientation, take the
quotient space $\mathcal{P}/SO(3)$ (minimizing over all rigid rotations
$g \in SO(3)$ and translations $c \in \mathbb{R}^3$):

$$
d_{\mathcal{P}/SO(3)}(P, Q)^2 = \min_{g \in SO(3),\, c \in \mathbb{R}^3}
\frac{1}{L}\int_T \|g\,x_Q(s) + c - x_P(s)\|^2\,ds.
$$

In [geometry.ts](src/yoga-pose/geometry.ts), aligning the body-length centroids
reduces this to a closed-form Procrustes problem solved via Horn's $4\times 4$
quaternion eigenproblem.

The page is written for yoga practitioners, so it calls the two distances *On the mat* and
*Shape only* and keeps the formulas in a closed section at the end. It shows both in words and as
a percent difference, dividing each by the largest
gravity-aware distance in the catalog (Upward Salute ↔ Handstand, `1.29 m`). In metres,
under $\mathcal{P}/SO(3)$:

- **Staff, Arms Up ↔ Downward Dog** collapses from `1.18 m` to `0.05 m` (`132°` rotation).
- **Handstand ↔ Upward Salute** collapses from `1.29 m` to `0.04 m` (`180°` flip).
- **Mountain ↔ Locust** collapses from `0.69 m` to `0.09 m` (`93°` tilt).
- Deterministic Ward clustering on the exact pairwise distance matrix
  reorganizes poses from gravity-based groups (*Standing / Seated / Floor*) into
  intrinsic body-shape groups.

A Sun Salutation traces a closed curve $\gamma: [0,\tau] \to \mathcal{P}$ with
reparameterization-invariant path length
$\mathcal{L}(\gamma) = \int_0^\tau \|\dot{\gamma}(t)\|\,dt$, `7.78 m` for Sun Salutation A.
Projecting it into $\mathcal{P}/SO(3)$ shortens it to `5.17 m` and pulls **Low Plank** back
near **Mountain** (`0.65 m → 0.17 m`, `86°` pitch), so the path doubles back on itself.
In Sun Salutation B (`14.67 m → 9.48 m`), **Chair** lands near **Downward Dog**
(`0.91 m → 0.15 m`), but the right and left **Warrior I** stay `0.24 m` apart: they are
mirror images, and $SO(3)$ contains no reflections.

## The figure

[figure.ts](src/yoga-pose/figure.ts) draws the body as a flat 2D illustration. Each limb
is the union of ellipsoids swept along a bone; under orthographic projection these are
plain ellipses, so the silhouette is clean from every angle. Limbs are painted back to
front with a thin cut-out where they overlap, and limbs on the far side of the body are
lighter. [viewer.ts](src/yoga-pose/viewer.ts) handles rotation, comparison and transitions.

## Flows

The flows are defined in [flows.ts](src/yoga-pose/flows.ts). Each is
choreographed: key poses set the pelvis, spine and contacts, monotone cubic curves join
them, and two-bone inverse kinematics solves the arms and legs, so planted hands and feet
stay fixed on the mat ([choreography.ts](src/yoga-pose/choreography.ts)).

To add a flow, list its steps in `flows.ts`, each with its breath, and add an entry to `flows`; the
picker, cues, path, timeline and tests pick it up. Sanskrit names are in [data.ts](src/yoga-pose/data.ts). The pelvis and feet can turn out, as in Warrior I, but the
chest always faces forward, so poses that open sideways, such as Warrior II and Triangle,
need the solver extended first.

## Earlier analysis

An exploratory case study and loop homology notes, based on motion capture from the CMU
Graphics Lab, remain in [analysis/README.md](analysis/README.md) and
[analysis/homology.md](analysis/homology.md).
