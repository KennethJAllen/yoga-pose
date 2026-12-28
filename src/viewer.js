import * as T from 'three'
import { skeleton, names } from './rig.js'

const Y = new T.Vector3(0, 1, 0)
const v = (...xyz) => new T.Vector3(...xyz)
const clay = 0xc26b43
const dark = 0x84482f
const neutral = 0xe2c8ae
const hot = 0xc34215

export function viewer(container, { motion = false } = {}) {
  const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
  const canvas = renderer.domElement
  canvas.tabIndex = 0
  canvas.setAttribute(
    'aria-label',
    '3D pose. Drag or use arrow keys to rotate, plus and minus to zoom.',
  )
  container.prepend(canvas)
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 40)
  const model = new T.Group()
  scene.add(model, new T.HemisphereLight(0xfffaf3, 0xe4c3b5, 1.55))
  function light(color, strength, ...xyz) {
    const sun = new T.DirectionalLight(color, strength)
    sun.position.set(...xyz)
    scene.add(sun)
  }
  light(0xfff6e9, 2.35, -3, 5, 3)
  light(0xffe0ca, 1.6, 2, 3, -4)
  const sphere = new T.SphereGeometry(1, 32, 24)
  const parts = []
  function part(geometry, joint, base = clay) {
    const mesh = new T.Mesh(geometry, new T.MeshStandardMaterial({ color: base, roughness: 0.74 }))
    model.add(mesh)
    parts.push({ mesh, joint, base })
    return mesh
  }
  const ball = (j, x, y = x, z = x, color) => {
    const mesh = part(sphere, j, color)
    mesh.scale.set(x, y, z)
    return mesh
  }
  const head = ball(15, 0.091, 0.126, 0.102)
  const hips = ball(0, 0.163, 0.116, 0.113)
  const waist = ball(3, 0.122, 0.16, 0.092)
  const ribs = ball(6, 0.151, 0.174, 0.103)
  const chest = ball(9, 0.199, 0.134, 0.12)
  const neck = ball(12, 0.057, 0.102, 0.055, dark)
  const nose = ball(15, 0.019, 0.023, 0.024)
  const limbSpecs = [
    [1, 4, 0.084, 0.055],
    [2, 5, 0.084, 0.055],
    [4, 7, 0.059, 0.033],
    [5, 8, 0.059, 0.033],
    [16, 18, 0.057, 0.04],
    [17, 19, 0.057, 0.04],
    [18, 20, 0.043, 0.027],
    [19, 21, 0.043, 0.027],
  ]
  const limbs = limbSpecs.map(([a, b, top, end]) => {
    const profile = [
      [0, 0],
      [top * 0.92, 0.025],
      [top, 0.18],
      [top * 0.96, 0.37],
      [end * 1.02, 0.88],
      [end, 0.97],
      [0, 1],
    ]
    const shaft = part(
      new T.LatheGeometry(
        profile.map(([r, h]) => new T.Vector2(r, h)),
        32,
      ),
      a,
    )
    const joint = ball(a, top * 0.98, top * 0.98, top * 0.98, dark)
    return { a, b, shaft, joint }
  })
  const ankles = [7, 8].map((j) => ball(j, 0.038, 0.038, 0.038, dark))
  // Local +Z runs from heel to toes. Round the heel, lower the toe box
  // and flatten the sole to make the direction clear from either side.
  const footShape = sphere.clone()
  const vertices = footShape.attributes.position
  for (let i = 0; i < vertices.count; i++) {
    const z = vertices.getZ(i)
    const y = vertices.getY(i)
    const toe = T.MathUtils.smoothstep(z, -0.55, 0.85)
    const height = 0.051 - 0.024 * toe
    vertices.setXYZ(
      i,
      vertices.getX(i) * (0.051 + 0.012 * toe),
      Math.max(-0.079, -0.079 + height * (1 + 1.22 * y)),
      0.065 + 0.124 * z,
    )
  }
  footShape.computeVertexNormals()
  const feet = [7, 8].map((j) => part(footShape, j))
  const hands = [20, 21].map((j) => ball(j, 0.091, 0.035, 0.046))
  const markers = names.map((_, joint) => {
    const dot = new T.Mesh(
      new T.SphereGeometry(0.019, 12, 10),
      new T.MeshBasicMaterial({ depthTest: false }),
    )
    dot.renderOrder = 2
    model.add(dot)
    dot.visible = false
    return { dot, joint }
  })
  // A soft contact shadow per body segment, projected onto a fixed floor.
  const texture = document.createElement('canvas')
  texture.width = texture.height = 128
  const ctx = texture.getContext('2d')
  const gradient = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, '#fff')
  gradient.addColorStop(0.45, '#ffffff55')
  gradient.addColorStop(1, '#ffffff00')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 128, 128)
  const tex = new T.CanvasTexture(texture)
  const shadows = parts.map(() => {
    const plane = new T.Mesh(
      new T.PlaneGeometry(1, 1),
      new T.MeshBasicMaterial({ color: 0x5d3929, map: tex, transparent: true, depthWrite: false }),
    )
    plane.rotation.x = -Math.PI / 2
    scene.add(plane)
    return plane
  })
  for (const r of [0.72, 1.06]) {
    const ring = new T.Mesh(
      new T.RingGeometry(r, r + 0.0025, 128),
      new T.MeshBasicMaterial({
        color: 0xb3a592,
        transparent: true,
        opacity: 0.44,
        side: T.DoubleSide,
      }),
    )
    ring.rotation.x = -Math.PI / 2
    scene.add(ring)
  }
  const initialYaw = motion ? 1.26 : 0.42
  const initialElevation = motion ? 0.12 : 0.205
  let yaw = initialYaw,
    elevation = initialElevation,
    zoom = 1,
    heat = false,
    target = v(0, 0.8, 0)
  let width = 0,
    height = 0,
    frame

  // Draw A and B through one scene and one WebGL context. Scissoring also
  // keeps a magnified figure inside its half of the comparison.
  function draw() {
    if (!frame || !width || !height) return
    const { q, energy, second } = frame
    const count = second ? 2 : 1
    const cell = width / count
    renderer.setScissorTest(true)
    for (let i = 0; i < count; ++i) {
      const size = arrange(i ? second : q, energy, i)
      const extent = Math.abs(Math.cos(yaw)) * size.x + Math.abs(Math.sin(yaw)) * size.z
      const span = Math.max(motion ? 1.85 : 1.55, size.y + 0.32, ((extent + 0.25) * height) / cell)
      const h = span / zoom,
        w = (h * cell) / height
      Object.assign(camera, { top: h / 2, bottom: -h / 2, left: -w / 2, right: w / 2 })
      camera.updateProjectionMatrix()
      camera.position.setFromSphericalCoords(6, Math.PI / 2 - elevation, yaw).add(target)
      camera.lookAt(target)
      renderer.setViewport(i * cell, 0, cell, height)
      renderer.setScissor(i * cell, 0, cell, height)
      renderer.render(scene, camera)
    }
    renderer.setScissorTest(false)
  }
  function position(q, energy, second) {
    frame = { q, energy, second }
    draw()
  }
  function arrange(q, energy, side) {
    const { p, world } = skeleton(q)
    function place(mesh, j, x = 0, y = 0, z = 0) {
      mesh.position.copy(v(x, y, z).applyQuaternion(world[j])).add(p[j])
      mesh.quaternion.copy(world[j])
    }
    place(hips, 0, 0, 0.029)
    place(waist, 3)
    place(ribs, 6)
    place(chest, 9, 0, -0.027)
    place(neck, 12)
    place(head, 15, 0, 0.053)
    place(nose, 15, 0, 0.035, 0.095)
    for (const { a, b, shaft, joint } of limbs) {
      joint.position.copy(p[a])
      const dir = p[b].clone().sub(p[a])
      shaft.position.copy(p[a])
      shaft.scale.y = dir.length()
      shaft.quaternion.setFromUnitVectors(Y, dir.normalize())
    }
    ankles.forEach((m, i) => place(m, 7 + i))
    hands.forEach((m, i) => place(m, 20 + i, i === 0 ? 0.064 : -0.064))
    feet.forEach((m, i) => place(m, 7 + i))
    const max = motion ? 1 : Math.max(...energy, 0.000001)
    for (const { mesh, joint, base } of parts) {
      if (heat)
        mesh.material.color
          .set(motion ? 0xcce1da : neutral)
          .lerp(new T.Color(motion ? 0x07594f : hot), Math.sqrt(energy[joint] / max))
      else mesh.material.color.set(side ? (base === clay ? 0x35847b : 0x235853) : base)
    }

    for (const { dot, joint } of markers) {
      dot.position.copy(p[joint])
      dot.visible = heat && !motion
      dot.material.color.set(0xf1d9b7).lerp(new T.Color(0xac2506), Math.sqrt(energy[joint] / max))
    }
    model.position.set(0, 0, 0)
    model.updateMatrixWorld()
    const box = new T.Box3()
    for (const { mesh } of parts) box.expandByObject(mesh, true)
    target = box.getCenter(v())
    model.position.set(-target.x, -box.min.y, -target.z)
    const size = box.getSize(v())
    target.set(0, size.y / 2, 0)
    parts.forEach(({ mesh }, i) => {
      const pos = mesh.position.clone().add(model.position)
      const shadow = shadows[i]
      shadow.position.set(pos.x + 0.12 * pos.y, 0.001, pos.z - 0.1 * pos.y)
      shadow.scale.setScalar(0.33 + pos.y * 0.68)
      shadow.material.opacity = 0.19 / (1 + pos.y * 7)
    })
    return size
  }
  new ResizeObserver(() => {
    width = container.clientWidth
    height = container.clientHeight
    if (!width || !height) return
    renderer.setSize(width, height, false)
    draw()
  }).observe(container)
  function rotate(dx, dy) {
    yaw -= dx
    elevation = T.MathUtils.clamp(elevation + dy, -0.2, 1.4)
    draw()
  }
  function magnify(factor) {
    zoom = T.MathUtils.clamp(zoom * factor, 0.6, 2.8)
    draw()
  }
  let last
  canvas.onpointerdown = (e) => {
    canvas.setPointerCapture(e.pointerId)
    last = e
  }
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId)) {
      rotate((e.clientX - last.clientX) * 0.01, (e.clientY - last.clientY) * 0.009)
      last = e
    }
  }
  canvas.onkeydown = (e) => {
    const controls = {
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
  return {
    position,
    magnify,
    reset() {
      yaw = initialYaw
      elevation = initialElevation
      zoom = 1
      draw()
    },
    toggle() {
      heat = !heat
      draw()
      return heat
    },
  }
}
