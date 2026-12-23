// @ts-nocheck three r128 ships no types
// The 3D bathroom, drawn with three.js: the room, the Tx and Rx boxes and the signal that
// flows between them, coloured by device status. Every bathroom uses this same room.
// three is pinned to 0.128.0: later versions change light strength and colours.
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { statusOf } from '@/lib/mock-devices'

const COLOR = { ok: 0x3ee08f, warn: 0xffc24a, bad: 0xff5a4a, unknown: 0x8b8aa0 }
const HOME = new THREE.Vector3(8.4, 6.3, 9.2)
const TX = new THREE.Vector3(-1.63, 1.32, 0.15)
const RX = new THREE.Vector3(1.5, 1.32, 0.78)
const PARTICLES = 140

function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')
  const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  gradient.addColorStop(0, 'rgba(255,255,255,1)')
  gradient.addColorStop(0.25, 'rgba(255,255,255,.55)')
  gradient.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gradient
  g.fillRect(0, 0, 128, 128)
  return new THREE.CanvasTexture(c)
}

function tileTexture(base, line, n) {
  const px = 512
  const c = document.createElement('canvas')
  c.width = c.height = px
  const g = c.getContext('2d')
  g.fillStyle = base
  g.fillRect(0, 0, px, px)
  for (let i = 0; i < 300; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * 0.025})`
    g.fillRect(Math.random() * px, Math.random() * px, 30, 30)
  }
  g.strokeStyle = line
  g.lineWidth = 3
  for (let i = 0; i <= n; i++) {
    const p = (i * px) / n
    g.beginPath()
    g.moveTo(p, 0)
    g.lineTo(p, px)
    g.moveTo(0, p)
    g.lineTo(px, p)
    g.stroke()
  }
  const t = new THREE.CanvasTexture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.encoding = THREE.sRGBEncoding
  t.anisotropy = 8
  return t
}

const standard = (color, options = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.7, metalness: 0, ...options })

/** Helpers that add a mesh to `scene`, or to another parent */
function meshTools(scene) {
  const add = (geometry, material, x, y, z, parent = scene, shadow = true) => {
    const mesh = new THREE.Mesh(geometry, material)
    mesh.position.set(x, y, z)
    mesh.castShadow = mesh.receiveShadow = shadow
    parent.add(mesh)
    return mesh
  }
  const box = (w, h, d, material, x, y, z, parent) =>
    add(new THREE.BoxGeometry(w, h, d), material, x, y, z, parent)
  const cyl = (top, bottom, h, material, x, y, z, segments = 32, parent) =>
    add(new THREE.CylinderGeometry(top, bottom, h, segments), material, x, y, z, parent)
  return { add, box, cyl }
}

function addLights(scene) {
  scene.add(new THREE.HemisphereLight(0xf4f1ff, 0x2e2a44, 0.42))
  const sun = new THREE.DirectionalLight(0xfff3e2, 1.05)
  sun.position.set(4, 7.5, 5)
  sun.castShadow = true
  Object.assign(sun.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4, near: 1, far: 20 })
  sun.shadow.mapSize.set(2048, 2048)
  sun.shadow.bias = -0.0005
  sun.shadow.radius = 4
  scene.add(sun)
  const fill = new THREE.DirectionalLight(0xb9c6ff, 0.35)
  fill.position.set(-5, 3, -1)
  scene.add(fill)
}

function addRoom(scene, { add, box, cyl }, { chrome, frame }) {
  const W = 3.4
  const D = 2.6
  const H = 2.5
  const white = standard(0xf6f6f8, { roughness: 0.22 })
  const wall = standard(0xdcd8e6, { roughness: 0.9 })
  const wood = standard(0xb87b45, { roughness: 0.55 })
  const woodDark = standard(0x6e4527, { roughness: 0.7 })
  const woodLight = standard(0xcc9c66, { roughness: 0.5 })

  // Floor and two walls
  box(W + 0.3, 0.18, D + 0.3, frame, 0, -0.09, 0)
  const floor = tileTexture('#c9cad3', '#b3b4bf', 2)
  floor.repeat.set(W / 1.2, D / 1.2)
  box(W, 0.04, D, standard(0xffffff, { map: floor, roughness: 0.55 }), 0, 0.02, 0)
  box(W + 0.12, H, 0.12, wall, -0.06, H / 2, -D / 2 - 0.06)
  box(0.12, H, D, wall, -W / 2 - 0.06, H / 2, 0)
  box(W + 0.15, 0.06, 0.15, frame, -0.075, H + 0.03, -D / 2 - 0.06)
  box(0.15, 0.06, D, frame, -W / 2 - 0.075, H + 0.03, 0)

  // Wooden slats behind the basin
  box(1.44, H, 0.012, woodDark, -0.6, H / 2, -D / 2 + 0.006)
  for (let i = 0; i < 18; i++) {
    box(0.052, H - 0.01, 0.045, wood, -1.3 + i * 0.08 + 0.03, H / 2, -D / 2 + 0.03)
  }

  // Shower
  const tiles = tileTexture('#c3c7cf', '#aeb2bb', 4)
  tiles.repeat.set(1, 2.6)
  const tiled = standard(0xffffff, { map: tiles, roughness: 0.35 })
  box(0.95, H, 0.012, tiled, 1.225, H / 2, -D / 2 + 0.007)
  box(0.95, 0.03, 1.15, standard(0xf2f3f5, { roughness: 0.3 }), 1.225, 0.055, -0.72)
  box(0.6, 0.008, 0.05, chrome, 1.225, 0.075, -0.22)
  const glass = new THREE.MeshPhysicalMaterial({
    color: 0xdbeafe,
    transparent: true,
    opacity: 0.18,
    roughness: 0.05,
    metalness: 0.1,
    depthWrite: false,
  })
  add(new THREE.BoxGeometry(0.014, 2.0, 1.08), glass, 0.75, 1.07, -0.76, scene, false)
  box(0.03, 2.02, 0.03, chrome, 0.75, 1.07, -0.21)
  box(0.03, 0.03, 1.1, chrome, 0.75, 2.08, -0.76)
  box(0.04, 0.04, 0.42, chrome, 1.25, 2.18, -1.08)
  cyl(0.15, 0.15, 0.02, chrome, 1.25, 2.15, -0.88, 40)
  box(0.12, 0.18, 0.03, chrome, 1.25, 1.15, -1.28)
  box(0.02, 0.9, 0.02, chrome, 1.48, 1.5, -1.28)

  // Toilet
  box(0.4, 0.38, 0.17, white, 0.42, 0.66, -1.2)
  cyl(0.12, 0.15, 0.36, white, 0.42, 0.18, -1.0)
  add(new THREE.SphereGeometry(0.2, 32, 16), white, 0.42, 0.4, -0.94).scale.set(1, 0.45, 1.3)
  cyl(0.2, 0.2, 0.025, white, 0.42, 0.47, -0.94, 40).scale.set(1, 1, 1.3)
  box(0.08, 0.012, 0.03, chrome, 0.42, 0.86, -1.12)

  // Vanity with two basins
  box(1.22, 0.42, 0.5, woodLight, -0.6, 0.62, -1.04)
  box(1.2, 0.006, 0.004, woodDark, -0.6, 0.62, -0.789)
  box(1.26, 0.04, 0.53, white, -0.6, 0.85, -1.04)
  for (const x of [-0.9, -0.3]) {
    cyl(0.17, 0.1, 0.12, white, x, 0.93, -1.02, 40)
    cyl(0.15, 0.15, 0.004, standard(0xe1e4e9, { roughness: 0.3 }), x, 0.992, -1.02, 40)
    cyl(0.012, 0.012, 0.24, chrome, x, 1.0, -1.2, 12)
    box(0.02, 0.02, 0.13, chrome, x, 1.11, -1.14)
  }

  // Mirror with a light behind it
  const mirrorLight = standard(0xffffff, { emissive: 0xfff1d6, emissiveIntensity: 1.4 })
  box(1.06, 0.68, 0.02, mirrorLight, -0.6, 1.62, -1.236)
  box(1.0, 0.62, 0.03, standard(0x141724, { roughness: 0.06, metalness: 0.7 }), -0.6, 1.62, -1.222)
  const lamp = new THREE.PointLight(0xffe7c2, 0.5, 2.6)
  lamp.position.set(-0.6, 1.6, -0.9)
  scene.add(lamp)

  // Bathtub
  const profile = [
    [0, 0],
    [0.3, 0],
    [0.35, 0.03],
    [0.4, 0.28],
    [0.44, 0.54],
    [0.46, 0.58],
    [0.43, 0.6],
    [0.39, 0.55],
    [0.35, 0.25],
    [0.3, 0.12],
    [0, 0.11],
  ].map(([x, y]) => new THREE.Vector2(x, y))
  const enamel = standard(0xf7f7f9, { roughness: 0.2, side: THREE.DoubleSide })
  add(new THREE.LatheGeometry(profile, 64), enamel, -1.12, 0.04, 0.48).scale.set(1, 1, 1.85)
  const waterMaterial = standard(0x8fd3dd, {
    roughness: 0.05,
    transparent: true,
    opacity: 0.75,
    emissive: 0x1d5560,
    emissiveIntensity: 0.35,
  })
  const waterShape = new THREE.CircleGeometry(0.38, 48)
  const water = add(waterShape, waterMaterial, -1.12, 0.5, 0.48, scene, false)
  water.rotation.x = -Math.PI / 2
  water.scale.set(1, 1.8, 1)
  cyl(0.02, 0.025, 0.95, chrome, -1.12, 0.5, -0.55, 12)
  box(0.025, 0.025, 0.2, chrome, -1.12, 0.97, -0.46)

  // Stool with two rolled towels
  cyl(0.19, 0.19, 0.03, woodLight, -0.3, 0.46, 0.85)
  for (const a of [0, 2.1, 4.2]) {
    const x = -0.3 + Math.cos(a) * 0.13
    cyl(0.012, 0.012, 0.46, chrome, x, 0.23, 0.85 + Math.sin(a) * 0.13, 8)
  }
  cyl(0.055, 0.055, 0.26, standard(0xe8f4f1, { roughness: 1 }), -0.3, 0.53, 0.85).rotation.z =
    Math.PI / 2
  const towel = cyl(0.055, 0.055, 0.26, standard(0xffffff, { roughness: 1 }), -0.3, 0.62, 0.85)
  towel.rotation.z = Math.PI / 2
  towel.rotation.y = 0.5

  // Plant
  cyl(0.16, 0.12, 0.38, standard(0xe7e2da, { roughness: 0.8 }), -1.46, 0.21, -1.0)
  const leaf = standard(0x3e8f58, { roughness: 0.6, side: THREE.DoubleSide })
  const leafLight = standard(0x56a86c, { roughness: 0.6 })
  const leafShape = new THREE.SphereGeometry(1, 16, 10)
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4
    const x = -1.46 + Math.cos(a) * 0.07
    const z = -1.0 + Math.sin(a) * 0.07
    const mesh = add(leafShape, i % 3 ? leaf : leafLight, x, 0.62 + (i % 4) * 0.09, z)
    mesh.scale.set(0.03, 0.3, 0.11)
    mesh.rotation.set(Math.cos(a) * 0.5, a, Math.sin(a) * 0.5)
  }

  // Rug
  box(0.95, 0.012, 0.6, standard(0xf3f1ec, { roughness: 1 }), 0.15, 0.046, 0.4)
}

/** One ESP32 box with its status light */
function addDevice(scene, { add, box, cyl }, { frame, glow }, position, facing) {
  const group = new THREE.Group()
  group.position.copy(position)
  scene.add(group)
  box(0.15, 0.22, 0.05, standard(0xfafafc, { roughness: 0.35 }), 0, 0, 0, group)
  box(0.11, 0.012, 0.004, standard(0x9a99b0), 0, -0.06, 0.027, group)
  const ledMaterial = new THREE.MeshBasicMaterial({ color: COLOR.ok })
  add(new THREE.SphereGeometry(0.018, 16, 10), ledMaterial, 0, 0.06, 0.03, group, false)
  cyl(0.008, 0.008, 0.16, frame, 0.05, 0.19, 0, 10, group)
  const halo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glow,
      color: COLOR.ok,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  )
  halo.position.set(0, 0.06, 0.05)
  halo.scale.set(0.2, 0.2, 0.2)
  group.add(halo)
  const light = new THREE.PointLight(COLOR.ok, 0.25, 0.7)
  light.position.set(0, 0.06, 0.12)
  group.add(light)
  group.lookAt(facing)

  const color = new THREE.Color(COLOR.ok)
  const target = new THREE.Color()
  return {
    /** Fades to the colour of `state`; red blinks */
    update(state, now) {
      color.lerp(target.set(COLOR[state]), 0.1)
      ledMaterial.color.copy(color)
      halo.material.color.copy(color)
      light.color.copy(color)
      const pulse = state !== 'bad' || Math.sin(now / 180) > 0 ? 1 : 0.25
      halo.material.opacity = pulse
      light.intensity = 0.25 * pulse
    },
  }
}

/** Particles, rings and detection zone between Tx and Rx */
function addSignal(scene, { add }, glow, still) {
  const path = RX.clone().sub(TX)
  const length = path.length()
  const along = path.clone().normalize()
  const side = new THREE.Vector3().crossVectors(along, new THREE.Vector3(0, 1, 0)).normalize()
  const up = new THREE.Vector3().crossVectors(side, along).normalize()
  const center = TX.clone().add(RX).multiplyScalar(0.5)

  const see = (opacity, options = {}) => ({
    color: COLOR.ok,
    transparent: true,
    opacity,
    depthWrite: false,
    ...options,
  })
  const additive = { blending: THREE.AdditiveBlending }

  const dots = new THREE.InstancedMesh(
    new THREE.SphereGeometry(0.016, 8, 6),
    new THREE.MeshBasicMaterial(see(0.95, additive)),
    PARTICLES
  )
  const glows = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(0.07, 0.07),
    new THREE.MeshBasicMaterial(see(0.35, { map: glow, ...additive })),
    PARTICLES
  )
  dots.frustumCulled = glows.frustumCulled = false
  scene.add(dots, glows)

  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([TX, RX]),
    new THREE.LineDashedMaterial({
      color: COLOR.ok,
      dashSize: 0.06,
      gapSize: 0.05,
      transparent: true,
      opacity: 0.45,
    })
  )
  line.computeLineDistances()
  scene.add(line)

  const zone = new THREE.Mesh(
    new THREE.SphereGeometry(1, 48, 24),
    new THREE.MeshBasicMaterial(see(0.07, { side: THREE.DoubleSide }))
  )
  const zoneWire = new THREE.Mesh(
    new THREE.SphereGeometry(1, 28, 12),
    new THREE.MeshBasicMaterial(see(0.05, { wireframe: true }))
  )
  for (const mesh of [zone, zoneWire]) {
    mesh.scale.set(length / 2, 0.42, 0.42)
    mesh.position.copy(center)
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), along)
    scene.add(mesh)
  }
  const spotMaterial = new THREE.MeshBasicMaterial(see(0.1))
  const spotShape = new THREE.CircleGeometry(1, 48)
  const zoneSpot = add(spotShape, spotMaterial, center.x, 0.055, center.z, scene, false)
  zoneSpot.rotation.x = -Math.PI / 2
  zoneSpot.rotation.z = Math.atan2(along.z, along.x)
  zoneSpot.scale.set(length / 2, 0.5, 1)

  const rings = [0, 1, 2].map(() => {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.12, 0.006, 8, 48),
      new THREE.MeshBasicMaterial(see(1, additive))
    )
    ring.position.copy(TX)
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), along)
    scene.add(ring)
    return ring
  })

  const tinted = [dots, glows, line, zone, zoneWire, zoneSpot, ...rings].map((m) => m.material)
  const color = new THREE.Color(COLOR.ok)
  const target = new THREE.Color()
  const dummy = new THREE.Object3D()
  const hash = (i) => {
    const x = Math.sin(i * 127.1) * 43758.5453
    return x - Math.floor(x)
  }
  let time = 0
  let flow = 1
  let speed = 1

  return {
    center,
    setZone(visible) {
      zone.visible = zoneWire.visible = zoneSpot.visible = visible
    },
    /** Particles run at the packet rate; lost packets leave gaps */
    update(device, status, camera, now, dt) {
      const { flowing } = status
      color.lerp(target.set(COLOR[status.link]), 0.08)
      tinted.forEach((material) => material.color.copy(color))
      flow += ((flowing ? 1 : 0) - flow) * 0.06
      speed += ((flowing ? device.hz / 100 : 0) - speed) * 0.05
      if (!still) time += dt * speed
      const loss = flowing ? device.loss / 100 : 1

      for (let i = 0; i < PARTICLES; i++) {
        const phase = (i / PARTICLES + time * 0.28) % 1
        const envelope = Math.sin(Math.PI * phase)
        const angle = phase * Math.PI * 10 - time * 6 + (i % 2) * Math.PI
        dummy.position
          .copy(TX)
          .addScaledVector(along, phase * length)
          .addScaledVector(up, Math.sin(angle) * 0.16 * envelope)
          .addScaledVector(side, Math.cos(angle) * 0.07 * envelope)
        const visible = hash(i + Math.floor(time * 3) * PARTICLES) > loss ? flow : 0
        dummy.scale.setScalar(Math.max(0.001, (0.4 + envelope * 0.8) * visible))
        dummy.quaternion.identity()
        dummy.updateMatrix()
        dots.setMatrixAt(i, dummy.matrix)
        dummy.quaternion.copy(camera.quaternion)
        dummy.updateMatrix()
        glows.setMatrixAt(i, dummy.matrix)
      }
      dots.instanceMatrix.needsUpdate = glows.instanceMatrix.needsUpdate = true
      line.material.opacity = flowing ? 0.25 : 0.75

      rings.forEach((ring, i) => {
        const p = (now / 1400 + i / 3) % 1
        ring.scale.setScalar(0.4 + p * 2.6)
        ring.material.opacity = still ? 0 : (1 - p) * 0.7 * flow
      })
    },
  }
}

/**
 * Draws the room into `stage` until dispose() is called.
 * @param {{
 *   stage: HTMLElement,
 *   labels: Record<'tx' | 'rx' | 'link', HTMLElement | null>,  moved to follow the 3D points
 *   getDevice: () => import('@/lib/mock-devices').Device,  read on every frame
 *   still: boolean,  the user prefers reduced motion
 *   onGrab: () => void,  the user started to turn the room by hand
 * }} options
 */
export function createBathroom3D({ stage, labels, getDevice, still, onGrab }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.outputEncoding = THREE.sRGBEncoding
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.92
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = THREE.PCFSoftShadowMap
  const canvas = renderer.domElement
  canvas.className = 'absolute inset-0 size-full cursor-grab active:cursor-grabbing'
  canvas.setAttribute('role', 'img')
  canvas.setAttribute('aria-label', 'ภาพ 3D จำลองห้องน้ำ พร้อมตำแหน่ง Tx และ Rx')
  stage.append(canvas)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 100)
  camera.position.copy(HOME)
  const controls = new OrbitControls(camera, canvas)
  controls.target.set(0, 0.9, 0)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.enablePan = false
  controls.minDistance = 5
  controls.maxDistance = 18
  controls.minPolarAngle = 0.35
  controls.maxPolarAngle = 1.42
  controls.addEventListener('start', onGrab)

  const tools = meshTools(scene)
  const shared = {
    chrome: standard(0x2a2c34, { metalness: 0.85, roughness: 0.28 }),
    frame: standard(0x262838, { roughness: 0.6 }),
    glow: glowTexture(),
  }
  addLights(scene)
  addRoom(scene, tools, shared)
  // Stand for the Rx box
  tools.cyl(0.16, 0.18, 0.03, shared.frame, RX.x, 0.055, RX.z, 32)
  tools.cyl(0.018, 0.018, 1.2, shared.chrome, RX.x, 0.65, RX.z, 12)
  const tx = addDevice(scene, tools, shared, TX, RX)
  const rx = addDevice(scene, tools, shared, RX, TX)
  const signal = addSignal(scene, tools, shared.glow, still)

  const point = new THREE.Vector3()
  function moveLabel(element, position, dy) {
    if (!element) return
    point.copy(position)
    point.y += dy
    point.project(camera)
    const x = (point.x * 0.5 + 0.5) * stage.clientWidth
    const y = (-point.y * 0.5 + 0.5) * stage.clientHeight
    element.style.transform = `translate(${x}px, ${y}px) translate(-50%, -100%)`
  }

  let frame = 0
  let last = performance.now()
  function draw() {
    frame = requestAnimationFrame(draw)
    const now = performance.now()
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    const device = getDevice()
    const status = statusOf(device)
    tx.update(status.tx, now)
    rx.update(status.rx, now)
    signal.update(device, status, camera, now, dt)
    // OrbitControls turns a fixed step per frame; scale it so 144 Hz screens are not faster
    controls.autoRotateSpeed = 0.7 * dt * 60
    controls.update()
    moveLabel(labels.tx, TX, 0.32)
    moveLabel(labels.rx, RX, 0.32)
    moveLabel(labels.link, signal.center, 0.5)
    renderer.render(scene, camera)
  }

  const resize = new ResizeObserver(() => {
    const w = stage.clientWidth
    const h = stage.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.fov = w < 560 ? 40 : 30
    camera.updateProjectionMatrix()
  })
  resize.observe(stage)
  draw()

  return {
    setSpin(on) {
      controls.autoRotate = on
    },
    setZone: signal.setZone,
    resetView() {
      camera.position.copy(HOME)
      controls.target.set(0, 0.9, 0)
      controls.update()
    },
    dispose() {
      cancelAnimationFrame(frame)
      resize.disconnect()
      controls.dispose()
      scene.traverse((object) => {
        object.geometry?.dispose()
        object.material?.map?.dispose()
        object.material?.dispose()
      })
      renderer.dispose()
      renderer.forceContextLoss()
      canvas.remove()
    },
  }
}
