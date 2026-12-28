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

## Drop into kjallen.com (Astro)

The interactive app lives in the self-contained module directory
[src/yoga-pose/](src/yoga-pose/) (exporting `mount(root: HTMLElement): () => void`)
and uses the exact same dependencies (`three`, `@types/three`, `katex`,
`@fontsource-variable/source-sans-3`, `vitest`) and CSS variables as
`kennethjallen.github.io`:

1. Copy `src/yoga-pose/` to `src/yoga-pose/` in the Astro site.
2. Copy [astro/index.astro](astro/index.astro) to `src/pages/yoga-pose/index.astro`.

No extra packages or configuration changes are needed.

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
quaternion eigenproblem. Under $\mathcal{P}/SO(3)$:

- **Upward Staff ↔ Downward Dog** collapses from `1.18 m` to `0.05 m` (`132°` rotation).
- **Handstand ↔ Upward Salute** collapses from `1.29 m` to `0.04 m` (`180°` flip).
- **Mountain ↔ Locust** collapses from `0.70 m` to `0.10 m` (`93°` tilt).
- Deterministic Ward clustering on the exact pairwise distance matrix
  reorganizes poses from gravity-based groups (*Standing / Seated / Floor*) into
  intrinsic body-shape groups.

A recorded Sun Salutation traces a curve $\gamma: [0,\tau] \to \mathcal{P}$ with
reparameterization-invariant path length
$\mathcal{L}(\gamma) = \int_0^\tau \|\dot{\gamma}(t)\|\,dt$. Projecting the
recorded flow into $\mathcal{P}/SO(3)$ pulls **Low plank** back near **Start**
(`0.63 m → 0.15 m`, `84°` pitch), folding the single loop into a figure-eight.

## The figure

[figure.ts](src/yoga-pose/figure.ts) draws the body as a flat 2D illustration. Each limb
is the union of ellipsoids swept along a bone; under orthographic projection these are
plain ellipses, so the silhouette is clean from every angle. Limbs are painted back to
front with a thin cut-out where they overlap, and limbs on the far side of the body are
lighter. [viewer.ts](src/yoga-pose/viewer.ts) handles rotation, comparison and transitions.

## The idealized flow

The default Sun Salutation in [ideal.ts](src/yoga-pose/ideal.ts) is choreographed, not
recorded. Its key poses set the pelvis, spine and contacts; monotone cubic curves join
them, and two-bone inverse kinematics solves the arms and legs, so planted hands and feet
stay fixed on the mat. To adjust the sequence or its timing, edit `KEYS`. In this flow Low
plank moves from `0.65 m` to `0.17 m` from Start modulo $SO(3)$ (`86°` pitch). The
recordings remain in the Sequence menu.

## Recordings and attribution

Six Sun Salutation excerpts from one performer are bundled in
[src/yoga-pose/](src/yoga-pose/) (`cmu-30.json`, `cmu-31.json`, `cmu-32.json`).
Motion capture data comes from the
[CMU Graphics Lab Motion Capture Database](https://mocap.cs.cmu.edu/) (Subject
144, takes 30–32, NSF EIA-0196217), with
[BVH conversion by Bruce Hahne](https://github.com/una-dinosauria/cmu-mocap).

The earlier exploratory case study and loop homology notes remain in
[analysis/README.md](analysis/README.md) and [analysis/homology.md](analysis/homology.md).
Optional local MOYO `.npz` conversion remains in [main.py](main.py) (tested via
`uv run --locked python -m unittest discover -s tests`).
