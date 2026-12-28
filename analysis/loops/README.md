# Can a yoga flow shrink to stillness?

Open [the demo](http://localhost:5173/analysis/loops/) with the repository's
Vite server running. Try **Shrink to stillness** on a Sun Salutation. Add a
single arm circle to the same recording. Then compare two circles on one
shoulder with one on each shoulder.

## Reproduce

From the repository root, install the app's npm dependencies and download
the [three CMU BVH files](../README.md#reproduce). Run the following commands.

```sh
node analysis/loops/prepare.js
npm test
npm run dev
```

The generated recording data stays under `local-data/`. Without the file,
the three idealized examples still work. For a standalone static build,
run the following after preparing the recordings and after any main app build.
The main app build clears `dist/`.

```sh
./node_modules/.bin/vite build analysis/loops --base ./ --outDir ../../dist/loops
cp local-data/loops.json dist/loops/loops.json
```

Serve `dist/loops/` over HTTP. The demo is separate from the main app.

## What the animation establishes

We use the [same six paths](../homology.md) from one performer, joining
successive samples and closing the final gap with shortest rotation arcs.
The display skeleton has simplified proportions and a moving pelvis.
The calculation uses just the 21 rotations relative to each joint's parent.
The preparation script checks that thinning and rounding the recordings for
the browser preserve the result computed at 120 Hz.

For a loop in SO(3)²¹, track each joint continuously on the unit quaternion
sphere. The graph plots the inner product of the left shoulder quaternion
with its starting value. At the end only +1 and −1 are possible. The
21 signs determine both the homotopy class and the integral homology class
because the fundamental group is already abelian. A single endpoint of −1
prevents contraction. Two different joints with −1 still prevent it.

For each recorded path, the lifted rotations avoid the antipode of the
starting point. Normalizing the straight blend from each quaternion to its
start therefore gives a continuous contraction. The double turn passes
through that antipode. For that example we instead blend the relative
quaternion toward a perpendicular unit quaternion, then multiply by the
inverse of the deformed starting point to hold the base pose fixed.

The arm examples prescribe full rotations of a rigid segment. A hand tracing
a circle does not determine the shoulder's rotation. Joint limits, contact,
self-collision and balance are outside this model. Intermediate figures can
float or intersect. The data credit and source are in the demo footer.
