import * as T from 'three'
import { skeleton, offsets, type PoseRotations } from './rig'
import type { AlignmentResult } from './geometry'

const Y = new T.Vector3(0, 1, 0)
const v = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z)
const identity = new T.Quaternion()

// Palette harmonized with kjallen.com (global.css + covering-spaces).
const PALETTE = {
  ceramic: 0xe2e6eb,
  visor: 0x22262b,
  poseA: 0xd9467e, // rose-magenta (#e0417f tuned for lit 3D)
  poseB: 0x1f7a8c, // slate-teal
  heatCold: 0xe2e6eb,
  heatHot: 0xe0417f,
  ring: 0xbec3c9,
}

/**
 * Smooth tapered capsule along +Y from y = 0 (hemisphere radius r0)
 * to y = length (hemisphere radius r1). Keeps joints seamlessly rounded.
 */
function taperedCapsule(r0: number, r1: number, length: number, radial = 28): T.LatheGeometry {
  const pts: T.Vector2[] = []
  const capSteps = 8
  // Bottom hemisphere centered at y = 0
  for (let i = 0; i <= capSteps; i++) {
    const a = -Math.PI / 2 + (i / capSteps) * (Math.PI / 2)
    pts.push(new T.Vector2(Math.max(0.0005, Math.cos(a) * r0), Math.sin(a) * r0))
  }
  // Smooth waisted/tapered shaft
  const midSteps = 6
  for (let i = 1; i < midSteps; i++) {
    const t = i / midSteps
    const ease = t * t * (3 - 2 * t)
    const r = r0 + (r1 - r0) * ease
    pts.push(new T.Vector2(r, t * length))
  }
  // Top hemisphere centered at y = length
  for (let i = 0; i <= capSteps; i++) {
    const a = (i / capSteps) * (Math.PI / 2)
    pts.push(new T.Vector2(Math.max(0.0005, Math.cos(a) * r1), length + Math.sin(a) * r1))
  }
  const geo = new T.LatheGeometry(pts, radial)
  geo.computeVertexNormals()
  return geo
}

/** Sculpted sleek athletic head ovoid with slightly tapered jaw. */
function makeHeadGeometry(): T.BufferGeometry {
  const geo = new T.SphereGeometry(1, 32, 24)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const jaw = y < 0 ? 1 + 0.16 * y : 1
    pos.setXYZ(i, x * 0.084 * jaw, y * 0.108, z * 0.095 * jaw)
  }
  geo.computeVertexNormals()
  return geo
}

/** Minimalist curved visor strip flush across the front (+Z) of the head. */
function makeVisorGeometry(): T.BufferGeometry {
  const geo = new T.CylinderGeometry(0.097, 0.095, 0.028, 24, 1, false, -0.78, 1.56)
  geo.scale(0.89, 1, 1.01)
  return geo
}

/** Sleek minimalist foot wedge pointing along +Z. */
function makeFootGeometry(): T.BufferGeometry {
  const geo = new T.SphereGeometry(1, 24, 18)
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i)
    const y = pos.getY(i)
    const z = pos.getZ(i)
    const toe = T.MathUtils.smoothstep(z, -0.5, 0.85)
    const height = 0.042 - 0.02 * toe
    pos.setXYZ(
      i,
      x * (0.044 + 0.008 * toe),
      Math.max(-0.074, -0.074 + height * (1 + 1.15 * y)),
      0.062 + 0.115 * z,
    )
  }
  geo.computeVertexNormals()
  return geo
}

/** Sleek tapered hand paddle extending along +X (mirrored for right hand). */
function makeHandGeometry(side: 1 | -1): T.BufferGeometry {
  const geo = taperedCapsule(0.025, 0.018, 0.115, 20)
  geo.scale(1.25, 1, 0.52)
  geo.rotateZ(side === 1 ? -Math.PI / 2 : Math.PI / 2)
  return geo
}

interface LimbBone {
  a: number
  b: number
  mesh: T.Mesh
  length: number
}

interface FigurePart {
  mesh: T.Mesh
  joint: number
  accent?: boolean
}

interface PoseInfo {
  box: T.Box3
  center: T.Vector3
  size: T.Vector3
}

interface FigureRig {
  root: T.Group
  body: T.Group
  parts: FigurePart[]
  pose: (q: PoseRotations) => PoseInfo
  setOpacity: (alpha: number) => void
  setHeat: (energy: readonly number[], enabled: boolean) => void
}

interface SharedGeos {
  head: T.BufferGeometry
  visor: T.BufferGeometry
  foot: T.BufferGeometry
  handL: T.BufferGeometry
  handR: T.BufferGeometry
  pelvis: T.BufferGeometry
  abdomen: T.BufferGeometry
  ribcage: T.BufferGeometry
  collar: T.BufferGeometry
  neck: T.BufferGeometry
  limbs: { a: number; b: number; geo: T.BufferGeometry; length: number }[]
}

const LIMB_SPECS: readonly [number, number, number, number][] = [
  [1, 4, 0.074, 0.048], // L thigh
  [2, 5, 0.074, 0.048], // R thigh
  [4, 7, 0.048, 0.031], // L shin
  [5, 8, 0.048, 0.031], // R shin
  [16, 18, 0.048, 0.036], // L upper arm
  [17, 19, 0.048, 0.036], // R upper arm
  [18, 20, 0.036, 0.025], // L forearm
  [19, 21, 0.036, 0.025], // R forearm
]

function createSharedGeos(): SharedGeos {
  const pelvis = taperedCapsule(0.115, 0.098, 0.13, 28)
  pelvis.scale(1.16, 1, 0.72)

  const abdomen = taperedCapsule(0.096, 0.116, 0.155, 28)
  abdomen.scale(1.1, 1, 0.74)

  const ribcage = taperedCapsule(0.114, 0.128, 0.165, 28)
  ribcage.scale(1.18, 1, 0.74)

  const collar = taperedCapsule(0.052, 0.052, 0.34, 24)
  collar.scale(0.95, 1, 0.78)

  const neck = taperedCapsule(0.042, 0.038, 0.105, 24)

  const limbs = LIMB_SPECS.map(([a, b, r0, r1]) => {
    const length = offsets[b].length()
    return { a, b, geo: taperedCapsule(r0, r1, length, 24), length }
  })

  return {
    head: makeHeadGeometry(),
    visor: makeVisorGeometry(),
    foot: makeFootGeometry(),
    handL: makeHandGeometry(1),
    handR: makeHandGeometry(-1),
    pelvis,
    abdomen,
    ribcage,
    collar,
    neck,
    limbs,
  }
}

function createFigure(geos: SharedGeos, scene: T.Scene, baseColor: number): FigureRig {
  const root = new T.Group()
  const body = new T.Group()
  root.add(body)
  scene.add(root)

  const parts: FigurePart[] = []
  function addMesh(geometry: T.BufferGeometry, joint: number, color = baseColor, accent = false) {
    const mat = new T.MeshPhysicalMaterial({
      color,
      roughness: accent ? 0.25 : 0.38,
      metalness: accent ? 0.15 : 0.04,
      clearcoat: accent ? 0.6 : 0.28,
      clearcoatRoughness: 0.32,
    })
    const mesh = new T.Mesh(geometry, mat)
    mesh.castShadow = true
    mesh.receiveShadow = false
    body.add(mesh)
    parts.push({ mesh, joint, accent })
    return mesh
  }

  const pelvis = addMesh(geos.pelvis, 0)
  const abdomen = addMesh(geos.abdomen, 3)
  const ribcage = addMesh(geos.ribcage, 6)
  const collar = addMesh(geos.collar, 9)
  const neck = addMesh(geos.neck, 12)
  const head = addMesh(geos.head, 15)
  const visor = addMesh(geos.visor, 15, PALETTE.visor, true)

  const limbs: LimbBone[] = geos.limbs.map(({ a, b, geo, length }) => ({
    a,
    b,
    mesh: addMesh(geo, a),
    length,
  }))

  const footL = addMesh(geos.foot, 7)
  const footR = addMesh(geos.foot, 8)
  const handL = addMesh(geos.handL, 20)
  const handR = addMesh(geos.handR, 21)

  function alignSegment(mesh: T.Mesh, pA: T.Vector3, pB: T.Vector3, nativeLen: number) {
    const dir = pB.clone().sub(pA)
    const len = dir.length()
    mesh.position.copy(pA)
    mesh.scale.set(1, len / nativeLen, 1)
    if (len > 1e-6) mesh.quaternion.setFromUnitVectors(Y, dir.divideScalar(len))
  }

  function pose(q: PoseRotations): PoseInfo {
    const { p, world } = skeleton(q)

    // Pelvis, abdomen, ribcage follow the spine chain cleanly.
    pelvis.position.copy(p[0])
    pelvis.quaternion.copy(world[0])

    abdomen.position.copy(p[3])
    abdomen.quaternion.copy(world[3])

    ribcage.position.copy(p[6])
    ribcage.quaternion.copy(world[6])

    // Sculpted shoulder bar spans from right shoulder to left shoulder.
    alignSegment(collar, p[17], p[16], 0.34)

    // Neck & head.
    alignSegment(neck, p[9], p[15], 0.105)
    head.position.copy(v(0, 0.068, 0).applyQuaternion(world[15])).add(p[15])
    head.quaternion.copy(world[15])
    visor.position.copy(v(0, 0.072, 0.008).applyQuaternion(world[15])).add(p[15])
    visor.quaternion.copy(world[15])

    // Limbs with seamless rounded joints.
    for (const { a, b, mesh, length } of limbs) {
      alignSegment(mesh, p[a], p[b], length)
    }

    // Hands and feet.
    handL.position.copy(p[20])
    handL.quaternion.copy(world[20])
    handR.position.copy(p[21])
    handR.quaternion.copy(world[21])

    footL.position.copy(p[7])
    footL.quaternion.copy(world[7])
    footR.position.copy(p[8])
    footR.quaternion.copy(world[8])

    body.position.set(0, 0, 0)
    root.position.set(0, 0, 0)
    root.quaternion.identity()
    root.updateMatrixWorld(true)

    const box = new T.Box3()
    for (const { mesh } of parts) box.expandByObject(mesh, true)
    return { box, center: box.getCenter(v()), size: box.getSize(v()) }
  }

  function setOpacity(alpha: number) {
    const translucent = alpha < 0.99
    for (const { mesh } of parts) {
      const mat = mesh.material as T.MeshPhysicalMaterial
      mat.transparent = translucent
      mat.opacity = alpha
      mat.depthWrite = !translucent
      mat.polygonOffset = translucent
      mat.polygonOffsetFactor = -1
      mat.polygonOffsetUnits = -1
      mesh.renderOrder = translucent ? 2 : 0
      mesh.castShadow = !translucent
    }
  }

  function setHeat(energy: readonly number[], enabled: boolean) {
    for (const { mesh, joint, accent } of parts) {
      if (accent) continue
      const mat = mesh.material as T.MeshPhysicalMaterial
      if (enabled) {
        const level = Math.min(1, Math.sqrt(Math.max(0, energy[joint] ?? 0)))
        mat.color.set(PALETTE.heatCold).lerp(new T.Color(PALETTE.heatHot), level)
      } else {
        mat.color.set(baseColor)
      }
    }
  }

  return { root, body, parts, pose, setOpacity, setHeat }
}

function makeFloorRing(scene: T.Scene): T.Group {
  const group = new T.Group()
  for (const r of [0.68, 1.0]) {
    const ring = new T.Mesh(
      new T.RingGeometry(r, r + 0.003, 96),
      new T.MeshBasicMaterial({
        color: PALETTE.ring,
        transparent: true,
        opacity: 0.45,
        side: T.DoubleSide,
      }),
    )
    ring.rotation.x = -Math.PI / 2
    ring.position.y = 0.001
    group.add(ring)
  }
  scene.add(group)
  return group
}

export interface PoseViewer {
  position: (q: PoseRotations, energy: readonly number[]) => void
  setComparison: (
    qA: PoseRotations,
    qB: PoseRotations,
    alignment: AlignmentResult,
    aligned: boolean,
    animate?: boolean,
  ) => void
  reset: () => void
  toggleHeat: () => boolean
  dispose: () => void
}

export function createViewer(
  container: HTMLElement,
  { motion = false, compare = false } = {},
): PoseViewer {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFSoftShadowMap
  renderer.toneMapping = T.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.06

  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute(
    'aria-label',
    '3D pose viewer. Drag or use arrow keys to rotate, plus and minus to zoom.',
  )
  container.prepend(canvas)

  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 40)

  // Clean 3-point studio lighting + soft real ground shadows.
  scene.add(new T.HemisphereLight(0xffffff, 0xd8dce3, 1.05))

  const key = new T.DirectionalLight(0xfffcf8, 1.8)
  key.position.set(-2.6, 5.2, 3.4)
  key.castShadow = true
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.camera.near = 0.5
  key.shadow.camera.far = 14
  const sc = 2.4
  key.shadow.camera.left = -sc
  key.shadow.camera.right = sc
  key.shadow.camera.top = sc
  key.shadow.camera.bottom = -sc
  key.shadow.bias = -0.0005
  key.shadow.radius = 4
  scene.add(key)

  const fill = new T.DirectionalLight(0xeef5ff, 0.75)
  fill.position.set(3.5, 2.5, -2.0)
  scene.add(fill)

  const rim = new T.DirectionalLight(0xffffff, 0.6)
  rim.position.set(0.5, 3.0, -4.5)
  scene.add(rim)

  // Shadow-catching invisible studio floor plane.
  const floor = new T.Mesh(
    new T.PlaneGeometry(10, 10),
    new T.ShadowMaterial({ opacity: 0.13 }),
  )
  floor.rotation.x = -Math.PI / 2
  floor.receiveShadow = true
  scene.add(floor)

  const geos = createSharedGeos()
  const figA = createFigure(geos, scene, compare ? PALETTE.poseA : PALETTE.ceramic)
  const figB = compare ? createFigure(geos, scene, PALETTE.poseB) : null
  const ringA = makeFloorRing(scene)
  const ringB = compare ? makeFloorRing(scene) : null

  const initialYaw = motion ? 1.24 : 0.44
  const initialElevation = motion ? 0.14 : 0.18
  let yaw = initialYaw
  let elevation = initialElevation
  let zoom = 1
  let heat = false
  let width = 0
  let height = 0

  let singleFrame: { q: PoseRotations; energy: readonly number[] } | null = null
  let cmp: { infoA: PoseInfo; infoB: PoseInfo; alignment: AlignmentResult } | null = null
  let blend = 0
  let targetBlend = 0
  let animRaf = 0
  let animStart = 0
  let animFrom = 0
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches

  function renderCamera(target: T.Vector3, spanX: number, spanY: number) {
    const span = Math.max(motion ? 1.85 : 1.72, spanY + 0.34, ((spanX + 0.34) * height) / width)
    const h = span / zoom
    const w = (h * width) / height
    Object.assign(camera, { top: h / 2, bottom: -h / 2, left: -w / 2, right: w / 2 })
    camera.updateProjectionMatrix()
    camera.position.setFromSphericalCoords(6, Math.PI / 2 - elevation, yaw).add(target)
    camera.lookAt(target)
    renderer.setViewport(0, 0, width, height)
    renderer.render(scene, camera)
  }

  function drawSingle() {
    if (!singleFrame || !width || !height) return
    const { q, energy } = singleFrame
    const info = figA.pose(q)
    figA.setHeat(energy, heat)
    figA.root.position.set(-info.center.x, -info.box.min.y, -info.center.z)
    const extent = Math.abs(Math.cos(yaw)) * info.size.x + Math.abs(Math.sin(yaw)) * info.size.z
    renderCamera(v(0, info.size.y / 2, 0), extent, info.size.y)
  }

  function drawCompare() {
    if (!cmp || !figB || !ringB || !width || !height) return
    const { infoA, infoB, alignment } = cmp
    const t = blend
    const halfWidth = Math.max(0.68, (infoA.size.x + infoB.size.x) * 0.34 + 0.24)
    const sep = halfWidth * (1 - t)

    const offsetA = v(-infoA.center.x - sep, -infoA.box.min.y, -infoA.center.z)
    figA.body.position.set(0, 0, 0)
    figA.root.position.copy(offsetA)
    figA.root.quaternion.identity()
    figA.setOpacity(1)

    const cB = alignment.centroidB
    const cA = alignment.centroidA
    figB.body.position.copy(cB).negate()

    const posB0 = v(-infoB.center.x + sep + cB.x, -infoB.box.min.y + cB.y, -infoB.center.z + cB.z)
    const posB1 = v(offsetA.x + cA.x, offsetA.y + cA.y, offsetA.z + cA.z)
    figB.root.position.lerpVectors(posB0, posB1, t)
    figB.root.quaternion.copy(identity).slerp(alignment.rotation, t)
    figB.setOpacity(1 - 0.54 * t)

    ringA.position.set(-sep, 0, 0)
    ringB.position.set(sep, 0, 0)
    ringB.visible = t < 0.96
    ringB.children.forEach((m) => {
      ;((m as T.Mesh).material as T.MeshBasicMaterial).opacity = 0.45 * (1 - t)
    })

    const box = new T.Box3()
    figA.root.updateMatrixWorld(true)
    figB.root.updateMatrixWorld(true)
    for (const { mesh } of figA.parts) box.expandByObject(mesh, true)
    for (const { mesh } of figB.parts) box.expandByObject(mesh, true)
    const size = box.getSize(v())
    const center = box.getCenter(v())
    const extent = Math.abs(Math.cos(yaw)) * size.x + Math.abs(Math.sin(yaw)) * size.z
    renderCamera(v(center.x, Math.max(size.y * 0.5, center.y), center.z), extent, size.y)
  }

  function draw() {
    if (compare) drawCompare()
    else drawSingle()
  }

  function animateTo(nextTarget: number) {
    targetBlend = nextTarget
    if (reducedMotion || Math.abs(blend - targetBlend) < 1e-4) {
      cancelAnimationFrame(animRaf)
      blend = targetBlend
      draw()
      return
    }
    cancelAnimationFrame(animRaf)
    animFrom = blend
    animStart = performance.now()
    const duration = 560
    function tick(now: number) {
      const p = Math.min(1, (now - animStart) / duration)
      const ease = p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2
      blend = animFrom + (targetBlend - animFrom) * ease
      draw()
      if (p < 1) animRaf = requestAnimationFrame(tick)
    }
    animRaf = requestAnimationFrame(tick)
  }

  const ro = new ResizeObserver(() => {
    width = container.clientWidth
    height = container.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    draw()
  })
  ro.observe(container)

  function rotate(dx: number, dy: number) {
    yaw -= dx
    elevation = T.MathUtils.clamp(elevation + dy, -0.25, 1.4)
    draw()
  }
  function magnify(factor: number) {
    zoom = T.MathUtils.clamp(zoom * factor, 0.6, 2.8)
    draw()
  }

  let last: PointerEvent | null = null
  const onDown = (e: PointerEvent) => {
    canvas.setPointerCapture(e.pointerId)
    last = e
  }
  const onMove = (e: PointerEvent) => {
    if (last && canvas.hasPointerCapture(e.pointerId)) {
      rotate((e.clientX - last.clientX) * 0.01, (e.clientY - last.clientY) * 0.009)
      last = e
    }
  }
  const onKey = (e: KeyboardEvent) => {
    const controls: Record<string, [number, number]> = {
      ArrowLeft: [-0.15, 0],
      ArrowRight: [0.15, 0],
      ArrowUp: [0, 0.1],
      ArrowDown: [0, -0.1],
    }
    if (controls[e.key]) {
      e.preventDefault()
      rotate(...controls[e.key])
    }
    if (e.key === '+' || e.key === '-') magnify(e.key === '+' ? 1.15 : 1 / 1.15)
  }
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('keydown', onKey)

  return {
    position(q, energy) {
      singleFrame = { q, energy }
      draw()
    },
    setComparison(qA, qB, alignment, aligned, animate = true) {
      if (!figB) return
      const infoA = figA.pose(qA)
      const infoB = figB.pose(qB)
      cmp = { infoA, infoB, alignment }
      if (animate) animateTo(aligned ? 1 : 0)
      else {
        cancelAnimationFrame(animRaf)
        blend = targetBlend = aligned ? 1 : 0
        draw()
      }
    },
    reset() {
      yaw = initialYaw
      elevation = initialElevation
      zoom = 1
      draw()
    },
    toggleHeat() {
      heat = !heat
      draw()
      return heat
    },
    dispose() {
      cancelAnimationFrame(animRaf)
      ro.disconnect()
      canvas.removeEventListener('pointerdown', onDown)
      canvas.removeEventListener('pointermove', onMove)
      canvas.removeEventListener('keydown', onKey)
      scene.traverse((o) => {
        const m = o as T.Mesh
        if (m.geometry) m.geometry.dispose()
        if (Array.isArray(m.material)) m.material.forEach((x) => x.dispose())
        else if (m.material) m.material.dispose()
      })
      renderer.dispose()
      canvas.remove()
    },
  }
}
