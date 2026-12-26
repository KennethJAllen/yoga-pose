# Yoga Pose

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
d_{SO(3)}(A,B) = \arccos\left(\frac{\operatorname{tr}(A^\top B)-1}{2}\right).
$$

The weights $w_j > 0$ control each joint's contribution. Set $w_j = 1$
for all joints to give equal weight to equal angular changes.
