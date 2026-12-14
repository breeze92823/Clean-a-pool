// First-person tools, parented to the camera: the skimmer net (long pole, green
// frame, see-through mesh basket that fills with a colourful heap and overflows
// when full), the sponge (big yellow block with a green scrub pad that turns
// brown as it soaks up grime), the hydro blaster and the magnet. The active
// head reaches out to the aimed point while in use; idle tools sway with walking.
import {
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Group,
  Euler,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Quaternion,
  TorusGeometry,
  Vector3,
} from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { add, box, cyl, mat } from '../lobby/kit.js'
import { makeBucket } from './models.js'

function netTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')
  g.strokeStyle = '#3fd35a'
  g.lineWidth = 3
  for (let i = 0; i <= 64; i += 8) {
    g.beginPath()
    g.moveTo(i, 0)
    g.lineTo(i, 64)
    g.stroke()
    g.beginPath()
    g.moveTo(0, i)
    g.lineTo(64, i)
    g.stroke()
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  t.wrapS = t.wrapT = RepeatWrapping
  t.repeat.set(3, 2)
  return t
}
// Sponge pores: colour map (darker pits) + a matching bump map (pits sink in).
function spongeTextures() {
  const mk = () => {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    return c
  }
  const c = mk()
  const b = mk()
  const g = c.getContext('2d')
  const h = b.getContext('2d')
  g.fillStyle = '#ffffff'
  g.fillRect(0, 0, 128, 128)
  h.fillStyle = '#ffffff'
  h.fillRect(0, 0, 128, 128)
  for (let i = 0; i < 160; i++) {
    const x = Math.random() * 128
    const y = Math.random() * 128
    const rx = 0.8 + Math.random() * 3.6
    const ry = 0.8 + Math.random() * 2.6
    const a = Math.random() * 3
    g.fillStyle = `rgba(150,110,10,${0.25 + Math.random() * 0.4})`
    g.beginPath()
    g.ellipse(x, y, rx, ry, a, 0, Math.PI * 2)
    g.fill()
    h.fillStyle = `rgba(0,0,0,${0.5 + Math.random() * 0.4})`
    h.beginPath()
    h.ellipse(x, y, rx, ry, a, 0, Math.PI * 2)
    h.fill()
  }
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  const bt = new CanvasTexture(b)
  return { map: t, bump: bt }
}

const tmp = new Vector3()
const tmp2 = new Vector3()
const qq = new Quaternion()
const ee = new Euler()

export function createViewmodel(camera) {
  const root = new Group()
  camera.add(root)

  // --- Net ---
  const net = new Group()
  const pole = mat('#a9c4dc', { metalness: 0.3, roughness: 0.4 })
  const poleMesh = new Mesh(new CylinderGeometry(0.035, 0.045, 1, 10), pole)
  poleMesh.geometry.translate(0, 0.5, 0)
  const collar = new Mesh(new CylinderGeometry(0.05, 0.05, 0.12, 10), mat('#7f99b3', { metalness: 0.4 }))
  const head = new Group()
  const frameMat = mat('#2fd35a', { roughness: 0.35 })
  const FW = 0.75
  const FD = 0.5
  for (const [w, d, x, z] of [[FW, 0.04, 0, -FD / 2], [FW, 0.04, 0, FD / 2], [0.04, FD, -FW / 2, 0], [0.04, FD, FW / 2, 0]]) add(head, box(w, 0.045, d), frameMat, x, 0, z)
  const netMat = new MeshStandardMaterial({ map: netTexture(), transparent: true, alphaTest: 0.3, side: DoubleSide, color: '#ffffff', roughness: 0.7 })
  // Basket: a tapered open box (four sides + bottom).
  const basket = new Group()
  const H = 0.42
  const side = (w, h, x, y, z, rx, rz) => add(basket, box(w, h, 0.005), netMat, x, y, z, 0, rx, rz)
  side(FW * 0.95, H, 0, -H / 2, -FD / 2 + 0.03, -0.12, 0)
  side(FW * 0.95, H, 0, -H / 2, FD / 2 - 0.03, 0.12, 0)
  add(basket, box(0.005, H, FD * 0.9), netMat, -FW / 2 + 0.04, -H / 2, 0, 0, 0, 0.12)
  add(basket, box(0.005, H, FD * 0.9), netMat, FW / 2 - 0.04, -H / 2, 0, 0, 0, -0.12)
  add(basket, box(FW * 0.8, 0.005, FD * 0.75), netMat, 0, -H, 0)
  head.add(basket)
  add(head, box(0.12, 0.06, 0.12), frameMat, FW / 2 + 0.05, 0, 0) // socket
  // Heap of trash inside, scaled with the fill level.
  const heap = new Group()
  const heapCols = ['#d92b35', '#e6b84a', '#3f8f4a', '#1f9fa6', '#ffd23f', '#e8e4d4', '#b8243a', '#7fd6a8']
  for (let i = 0; i < 12; i++) {
    const m = add(heap, new IcosahedronGeometry(0.11 + Math.random() * 0.09, 0), mat(heapCols[i % heapCols.length], { flatShading: true }), (Math.random() - 0.5) * 0.5, (i / 12) * 0.35 - 0.2, (Math.random() - 0.5) * 0.3, Math.random() * 3, Math.random() * 3)
    m.userData.base = m.position.clone()
  }
  heap.position.y = -0.3
  head.add(heap)
  net.add(poleMesh, collar, head)

  // --- Sponge ---
  // sponge (pose) > spBody (squash + stretch about the scrubbing face) > parts.
  const sponge = new Group()
  const spBody = new Group()
  sponge.add(spBody)
  const spTex = spongeTextures()
  const spYellow = new MeshStandardMaterial({ color: '#ffd23f', map: spTex.map, bumpMap: spTex.bump, bumpScale: 2.5, roughness: 0.95 })
  const spGreen = new MeshStandardMaterial({ color: '#1f9f7a', roughness: 0.9, bumpMap: spTex.bump, bumpScale: 1 })
  add(spBody, new RoundedBoxGeometry(0.42, 0.14, 0.27, 3, 0.045), spYellow, 0, 0.085, 0)
  add(spBody, new RoundedBoxGeometry(0.42, 0.055, 0.27, 2, 0.018), spGreen, 0, -0.005, 0)
  spBody.position.y = -0.03
  // Foam blobs that build up on top while scrubbing.
  const foamMat = new MeshStandardMaterial({ color: '#ffffff', roughness: 0.35, emissive: '#cfefff', emissiveIntensity: 0.15 })
  const foam = []
  for (let i = 0; i < 9; i++) {
    const r = 0.035 + Math.random() * 0.035
    const m = add(spBody, new IcosahedronGeometry(r, 1), foamMat, (Math.random() - 0.5) * 0.36, 0.16 + Math.random() * 0.02, (Math.random() - 0.5) * 0.2)
    m.userData.base = m.position.clone()
    m.userData.k = i / 9
    m.scale.setScalar(0.001)
    foam.push(m)
  }
  // Clean -> green-brown -> black, as the sponge soaks up grime.
  const spStops = [new Color('#ffd23f'), new Color('#9b8a3a'), new Color('#3b2f1c')]
  const padStops = [new Color('#1f9f7a'), new Color('#3f5a2a'), new Color('#1f1a12')]
  const ramp = (out, stops, k) => {
    const f = Math.min(1, Math.max(0, k)) * (stops.length - 1)
    const i = Math.min(stops.length - 2, Math.floor(f))
    return out.copy(stops[i]).lerp(stops[i + 1], f - i)
  }
  let sq = 1 // squash (1 = rest)
  let sqV = 0
  let foamK = 0
  const lastAim = new Vector3()
  const aimVel = new Vector3()
  const tilt = new Vector3()
  const restWring = new Vector3(0.05, -0.42, -0.75)

  // --- Hydro blaster ---
  const gun = new Group()
  add(gun, box(0.14, 0.16, 0.6), mat('#2b6fd6'), 0, 0, 0)
  add(gun, cyl(0.09, 0.09, 0.28, 12), mat('#7dd8ff', { transparent: true, opacity: 0.75 }), 0, 0.17, 0.05)
  add(gun, cyl(0.03, 0.04, 0.36, 10), mat('#c8d0da', { metalness: 0.6 }), 0, 0.02, -0.45, Math.PI / 2, Math.PI / 2)
  add(gun, box(0.1, 0.22, 0.1), mat('#1f2a38'), 0, -0.17, 0.15, 0, 0.25)
  add(gun, box(0.16, 0.05, 0.2), mat('#ffd23f'), 0, 0.09, -0.12)
  const nozzle = new Group()
  nozzle.position.set(0, 0.02, -0.65)
  gun.add(nozzle)

  // --- Magnet ---
  const magnet = new Group()
  const magPole = new Mesh(new CylinderGeometry(0.035, 0.045, 1, 10), pole)
  magPole.geometry.translate(0, 0.5, 0)
  const magHead = new Group()
  add(magHead, new TorusGeometry(0.22, 0.08, 8, 16, Math.PI), mat('#e23b3b', { metalness: 0.3 }), 0, 0, 0, 0, 0, Math.PI)
  for (const s of [-1, 1]) add(magHead, box(0.16, 0.12, 0.16), mat('#d9dde3', { metalness: 0.6 }), s * 0.22, -0.02, 0)
  magnet.add(magPole, magHead)

  // --- Scrubber slot tools (built here, posed in update) ---
  // Pole brush: telescopic pole from the hand to a wide head; each bristle pivots at its root so
  // the tuft bends against the stroke and splays when pressed.
  const pb = new Group()
  const pbPole = new Mesh(new CylinderGeometry(0.03, 0.04, 1, 10), pole)
  pbPole.geometry.translate(0, 0.5, 0)
  const pbHead = new Group() // local -Y = bristle tips
  add(pbHead, new RoundedBoxGeometry(0.62, 0.07, 0.16, 2, 0.02), mat('#2a86d8', { roughness: 0.45 }), 0, 0.035, 0)
  add(pbHead, box(0.1, 0.05, 0.08), mat('#1f5fae'), 0, 0.09, 0)
  const bristleGeo = new CylinderGeometry(0.012, 0.007, 0.13, 5)
  bristleGeo.translate(0, -0.065, 0)
  const bristleMat = mat('#f4f4f4', { roughness: 0.9 })
  const bristles = []
  for (let i = 0; i < 12; i++)
    for (const z of [-0.045, 0.045]) {
      const b = add(pbHead, bristleGeo, bristleMat, -0.28 + i * 0.051, 0, z)
      b.userData.k = 0.8 + Math.random() * 0.4
      bristles.push(b)
    }
  pb.add(pbPole, pbHead)
  const bend = new Vector3() // x/z bend (rad), spring
  const bendV = new Vector3()
  let press = 0
  // Scraper: grip + steel blade, scraping edge along local -Y.
  const scr = new Group()
  add(scr, cyl(0.045, 0.05, 0.36, 10), mat('#ff8a2b', { roughness: 0.45 }), 0.08, 0.22, 0.14, 0, -1.0, -0.45)
  add(scr, box(0.1, 0.12, 0.06), mat('#1d2230'), 0, 0.1, 0.02)
  add(scr, box(0.34, 0.1, 0.012), mat('#dfe6ee', { metalness: 0.9, roughness: 0.2 }), 0, 0.02, 0)
  add(scr, box(0.34, 0.012, 0.014), mat('#ffffff', { metalness: 1, roughness: 0.05 }), 0, -0.03, 0)
  // Power scrubber: housing + handle, a disc pad that spins under it (local -Y = pad face).
  const pw = new Group()
  const pwRed = mat('#e0384f', { roughness: 0.4 })
  add(pw, cyl(0.15, 0.19, 0.12, 20), pwRed, 0, 0.1, 0)
  add(pw, cyl(0.07, 0.07, 0.07, 12), mat('#f4f7fb'), 0, 0.19, 0)
  add(pw, cyl(0.022, 0.022, 0.4, 8), mat('#dfe6ee', { metalness: 0.9, roughness: 0.2 }), 0, 0.36, 0.12, 0, -0.6)
  add(pw, box(0.26, 0.04, 0.05), mat('#1d2230'), 0, 0.52, 0.24)
  const disc = new Group()
  add(disc, cyl(0.22, 0.22, 0.04, 20), mat('#1d2230', { roughness: 0.8 }), 0, 0.03, 0)
  add(disc, cyl(0.21, 0.21, 0.03, 20), mat('#3fd0a0', { roughness: 0.9 }), 0, 0, 0)
  for (let i = 0; i < 4; i++) add(disc, box(0.4, 0.005, 0.03), mat('#2a9f80'), 0, -0.016, 0, (i / 4) * Math.PI)
  pw.add(disc)
  let spin = 0
  // Foam cannon: held like the blaster, foam tank on top, fan nozzle.
  const fc = new Group()
  add(fc, box(0.13, 0.15, 0.5), mat('#8f5fe0', { roughness: 0.35 }), 0, 0, 0)
  const fcTank = add(fc, cyl(0.1, 0.1, 0.22, 14), mat('#f2f5fa', { transparent: true, opacity: 0.85, roughness: 0.2 }), 0, 0.17, 0.04)
  const fcFoam = add(fc, new IcosahedronGeometry(0.09, 1), mat('#ffffff', { roughness: 0.5 }), 0, 0.24, 0.04)
  add(fc, cyl(0.025, 0.03, 0.3, 10), mat('#c8d0da', { metalness: 0.6 }), 0, 0.02, -0.38, Math.PI / 2, Math.PI / 2)
  add(fc, cyl(0.09, 0.03, 0.1, 12), mat('#ffd23f'), 0, 0.02, -0.56, 0, Math.PI / 2)
  add(fc, box(0.09, 0.2, 0.09), mat('#2a2f3a'), 0, -0.15, 0.12, 0, 0.25)
  const fcNozzle = new Group()
  fcNozzle.position.set(0, 0.02, -0.62)
  fc.add(fcNozzle)
  fc.scale.setScalar(0.62)
  // Robot remote: a little handset with an antenna and a blinking light.
  const rc = new Group()
  add(rc, new RoundedBoxGeometry(0.16, 0.05, 0.22, 2, 0.015), mat('#2fc4a0', { roughness: 0.4 }), 0, 0, 0)
  add(rc, box(0.1, 0.012, 0.08), mat('#0f1420'), 0, 0.03, -0.03)
  for (const x of [-0.04, 0.04]) add(rc, cyl(0.018, 0.018, 0.02, 10), mat('#ffd23f'), x, 0.03, 0.06)
  add(rc, cyl(0.006, 0.006, 0.16, 6), mat('#1d2230'), 0.06, 0.08, -0.08, 0, 0.3)
  const rcLed = add(rc, new IcosahedronGeometry(0.018, 0), new MeshStandardMaterial({ color: '#ff5a4e', emissive: '#ff2a1e', emissiveIntensity: 1 }), 0.06, 0.16, -0.1)
  rc.scale.setScalar(0.75)
  const SCRUB_VM = { poleBrush: pb, scraper: scr, powerScrubber: pw, foamCannon: fc, roboCleaner: rc }
  const pbAim = new Vector3()
  const pbVel = new Vector3()
  const nCam = new Vector3()
  const down = new Vector3(0, -1, 0)

  // --- Carried bucket (left hand) ---
  const bucket = makeBucket()
  bucket.scale.setScalar(0.6)
  bucket.position.set(-0.55, -0.85, -0.9)
  bucket.rotation.set(0.2, 0.3, 0.1)
  bucket.visible = false

  root.add(net, sponge, gun, magnet, bucket, pb, scr, pw, fc, rc)
  root.traverse((o) => {
    if (o.isMesh) {
      o.castShadow = false
      o.receiveShadow = false
    }
  })

  let tool = null
  const headPos = new Vector3() // camera-local, eased
  const restNet = new Vector3(0.42, -0.42, -1.9)
  const restSponge = new Vector3(0.62, -0.52, -1.05)
  const restGun = new Vector3(0.3, -0.28, -0.55)
  const hand = new Vector3(0.55, -0.85, -0.15)
  let sway = 0
  let fillShown = 0
  let equipT = 1

  function setPole(mesh, from, to) {
    tmp.subVectors(to, from)
    const len = tmp.length()
    mesh.position.copy(from)
    mesh.scale.set(1, len, 1)
    mesh.quaternion.setFromUnitVectors(tmp2.set(0, 1, 0), tmp.normalize())
  }

  const restRemote = new Vector3(0.3, -0.3, -0.72)
  // Orient a head so its local -Y points into the surface (camera-space normal), else rest.
  function faceSurface(obj, o, restX, restZ, k) {
    if (o.contact && o.normal) {
      nCam.copy(o.normal).transformDirection(camera.matrixWorldInverse).negate()
      qq.setFromUnitVectors(down, nCam)
      obj.quaternion.slerp(qq, k)
    } else {
      ee.set(restX, 0.3, restZ)
      qq.setFromEuler(ee)
      obj.quaternion.slerp(qq, k)
    }
  }
  function poseScrubber(dt, o) {
    const k = 1 - Math.exp(-12 * dt)
    if (tool === 'poleBrush') {
      pbHead.position.copy(headPos)
      faceSurface(pbHead, o, 0.25, 0.1, k)
      setPole(pbPole, hand, tmp.copy(headPos).add(tmp2.set(0.05, 0.1, 0.02)))
      // Bristles bend against the stroke (aimed-point velocity in camera space) and splay when pressed.
      if (o.using && o.target) {
        camera.worldToLocal(tmp.copy(o.target))
        pbVel.subVectors(tmp, pbAim).divideScalar(Math.max(dt, 1e-3))
        pbAim.copy(tmp)
      } else pbVel.set(0, 0, 0)
      const drag = o.contact ? 0.16 : 0.04
      const wantX = Math.max(-0.9, Math.min(0.9, pbVel.y * drag))
      const wantZ = Math.max(-0.9, Math.min(0.9, -pbVel.x * drag))
      bendV.x += ((wantX - bend.x) * 180 - bendV.x * 9) * dt
      bendV.z += ((wantZ - bend.z) * 180 - bendV.z * 9) * dt
      bend.x += bendV.x * dt
      bend.z += bendV.z * dt
      press += ((o.contact ? 1 : 0) - press) * Math.min(1, dt * 14)
      for (const b of bristles) {
        const kk = b.userData.k
        const splay = press * 0.35 * Math.sign(b.position.x || 1) * Math.min(1, Math.abs(b.position.x) * 4)
        b.rotation.set(bend.x * kk + press * 0.1 * Math.sign(b.position.z), 0, bend.z * kk + splay)
        b.scale.y = 1 - press * 0.22
      }
    } else if (tool === 'scraper') {
      scr.position.copy(headPos)
      faceSurface(scr, o, 0.6, -0.2, k)
      if (o.contact) scr.position.add(tmp.set((Math.random() - 0.5) * 0.012, (Math.random() - 0.5) * 0.012, 0).multiplyScalar(o.tough ? 2.2 : 1))
    } else if (tool === 'powerScrubber') {
      pw.position.copy(headPos)
      faceSurface(pw, o, 0.35, -0.15, k)
      spin += ((o.using ? (o.contact ? 32 : 46) : 0) - spin) * Math.min(1, dt * (o.using ? 6 : 1.5))
      disc.rotation.y += spin * dt
      if (spin > 1) pw.position.add(tmp.set((Math.random() - 0.5) * 0.008, (Math.random() - 0.5) * 0.008, 0).multiplyScalar(o.contact ? 1.6 : 0.6))
    } else if (tool === 'foamCannon') {
      fc.position.copy(headPos)
      if (o.using && o.target) fc.lookAt(o.target)
      else fc.rotation.set(0.05, 0.05, 0)
      if (o.using) fc.position.z += Math.sin(o.t * 40) * 0.006
      fcFoam.scale.setScalar(1 + Math.sin(o.t * (o.using ? 14 : 3)) * (o.using ? 0.12 : 0.04))
      fcTank.rotation.z = Math.sin(o.t * 7) * (o.using ? 0.05 : 0)
    } else if (tool === 'roboCleaner') {
      rc.position.copy(headPos)
      rc.rotation.set(o.using ? 0.9 : 0.5, 0.15, -0.1)
      rcLed.visible = Math.sin(o.t * (o.using ? 18 : 5)) > 0
    }
  }

  return {
    root,
    get tool() {
      return tool
    },
    setTool(id) {
      if (id === tool) return
      tool = id
      net.visible = id === 'net'
      sponge.visible = id === 'sponge'
      gun.visible = id === 'gun'
      magnet.visible = id === 'magnet'
      for (const k in SCRUB_VM) SCRUB_VM[k].visible = id === k
      equipT = 0
      headPos.copy(id === 'sponge' ? restSponge : id === 'gun' || id === 'foamCannon' ? restGun : id === 'roboCleaner' ? restRemote : id === 'scraper' || id === 'powerScrubber' ? restSponge : restNet).add(tmp.set(0, -0.6, 0))
    },
    setCarrying(on) {
      bucket.visible = on
    },
    // Rinse-water colour of the carried bucket (0 clean .. 1 filthy).
    bucketWater: bucket.userData.water.material,
    // Materials a tool-skin cosmetic must leave alone (animated here, or the bucket).
    noSkin: (() => {
      const set = new Set([spYellow, spGreen, foamMat, netMat, rcLed.material])
      bucket.traverse((o) => o.material && set.add(o.material))
      return set
    })(),
    // World position of the sponge's scrubbing face (drips, foam).
    spongeWorld(out) {
      return spBody.localToWorld(out.set(0, -0.03, 0))
    },
    // Fresh hit on a surface: a quick extra squish.
    slap() {
      sqV -= 3.5
    },
    // World position of the active head / nozzle.
    headWorld(out) {
      const obj = tool === 'foamCannon' ? fcNozzle : tool === 'poleBrush' ? pbHead : SCRUB_VM[tool] ? SCRUB_VM[tool] : tool === 'gun' ? nozzle : tool === 'magnet' ? magHead : tool === 'sponge' ? sponge : head
      return obj.getWorldPosition(out)
    },
    // o: { using, target (world Vector3 or null), fill 0..1, dirt 0..1, speed, t,
    //      contact (sponge touching a surface), tough (on stubborn grime), foam 0..1, wring 0..1 }
    update(dt, o) {
      equipT = Math.min(1, equipT + dt * 4)
      sway += dt * (o.speed > 0.5 ? 9 : 1.5)
      const amp = o.speed > 0.5 ? 0.025 : 0.008
      const bobX = Math.sin(sway) * amp
      const bobY = Math.abs(Math.cos(sway)) * amp * 1.4
      const want = tmp2
      if (tool === 'sponge' || tool === 'scraper' || tool === 'powerScrubber') want.copy(restSponge)
      else if (tool === 'foamCannon') want.copy(restGun)
      else if (tool === 'roboCleaner') want.copy(restRemote)
      else if (tool === 'gun') want.copy(restGun)
      else want.copy(restNet)
      if (o.using && o.target) {
        // Reach for the target, in camera space.
        camera.worldToLocal(tmp.copy(o.target))
        if (tool === 'sponge') want.copy(tmp).add(tmp.set(Math.sin(o.t * 18) * 0.05, 0.08 + Math.cos(o.t * 18) * 0.035, 0.05))
        else if (tool === 'net') want.lerp(tmp.add(new Vector3(0, 0.25, 0)), 0.85)
        else if (tool === 'poleBrush') {
          tmp.y += 0.02
          want.lerp(tmp, 0.92)
        } else if (tool === 'scraper' || tool === 'powerScrubber') {
          want.copy(tmp)
          want.x += 0.06
          want.y -= 0.04
          want.z += 0.1
        }
        else if (tool === 'magnet') want.lerp(tmp.add(new Vector3(0, 0.6, 0)), 0.5)
      }
      if (tool !== 'gun' && tool !== 'foamCannon' && tool !== 'roboCleaner' && want.z > -0.5) want.z = -0.5
      want.x += bobX
      want.y += bobY - (1 - equipT) * 0.6
      headPos.lerp(want, 1 - Math.exp(-(o.using ? 14 : 9) * dt))
      if (tool === 'net') {
        head.position.copy(headPos)
        head.rotation.set(o.using ? 0.25 : 0.05, -0.15, 0.06)
        setPole(poleMesh, hand, tmp.copy(headPos).add(tmp2.set(FW / 2 + 0.05, 0, 0)))
        collar.position.lerpVectors(hand, headPos, 0.35)
        collar.quaternion.copy(poleMesh.quaternion)
        fillShown += (o.fill - fillShown) * Math.min(1, dt * 8)
        const f = fillShown
        heap.visible = f > 0.01
        const over = Math.max(0, f - 0.85) * 4
        heap.scale.set(0.6 + f * 0.6 + over * 0.6, 0.15 + f * 1.1 + over * 1.2, 0.6 + f * 0.5 + over * 0.5)
        heap.position.y = -0.36 + f * 0.25 + over * 0.15
      } else if (tool === 'sponge') {
        // Stroke direction from how fast the aimed point moves (camera space).
        if (o.using && o.target) {
          camera.worldToLocal(tmp.copy(o.target))
          aimVel.subVectors(tmp, lastAim).divideScalar(Math.max(dt, 1e-3))
          lastAim.copy(tmp)
        } else aimVel.set(0, 0, 0)
        tilt.lerp(tmp.set(Math.max(-1, Math.min(1, aimVel.y * 0.25)), 0, Math.max(-1, Math.min(1, -aimVel.x * 0.25))), 1 - Math.exp(-10 * dt))
        // Squash spring: pressed flat on contact, springs back with a wobble.
        const sqWant = o.contact ? 0.7 - (o.tough ? 0.08 : 0) : 1
        sqV += ((sqWant - sq) * 260 - sqV * 13) * dt
        sq += sqV * dt
        sq = Math.max(0.5, Math.min(1.3, sq))
        const w = o.wring || 0
        const wr = Math.sin(Math.PI * w)
        spBody.scale.set(1 + (1 - sq) * 0.55 - wr * 0.35, sq * (1 + wr * 0.25), 1 + (1 - sq) * 0.45 - wr * 0.2)
        if (w > 0) {
          sponge.position.copy(headPos).lerp(restWring, Math.min(1, w * 4))
          sponge.rotation.set(0.2, 0.2, Math.sin(w * Math.PI * 4) * 0.7 + w * 1.4)
        } else {
          sponge.position.copy(headPos)
          if (o.tough && o.contact) sponge.position.add(tmp.set((Math.random() - 0.5) * 0.02, (Math.random() - 0.5) * 0.02, 0))
          sponge.rotation.set((o.using ? -0.9 : 0.35) + tilt.x * 0.4, 0.5, (o.using ? 0 : -0.25) + tilt.z * 0.5)
        }
        ramp(spYellow.color, spStops, o.dirt)
        ramp(spGreen.color, padStops, o.dirt)
        foamK += ((o.foam || 0) - foamK) * Math.min(1, dt * 3)
        for (const f of foam) {
          const on = Math.max(0, Math.min(1, (foamK - f.userData.k * 0.8) * 3))
          f.scale.setScalar(Math.max(0.001, on * (1 + Math.sin(o.t * 5 + f.userData.k * 9) * 0.08)))
          f.position.y = f.userData.base.y + (1 - sq) * 0.05
        }
      } else if (tool === 'gun') {
        gun.position.copy(headPos)
        if (o.using && o.target) {
          gun.lookAt(o.target)
        } else gun.rotation.set(0.05, 0.05, 0)
        if (o.using) gun.position.z += Math.sin(o.t * 50) * 0.01
      } else if (tool === 'magnet') {
        magHead.position.copy(headPos)
        magHead.rotation.set(0, 0, 0)
        magHead.scale.setScalar(o.using ? 1 + Math.sin(o.t * 20) * 0.06 : 1)
        setPole(magPole, hand, headPos)
      }
      if (SCRUB_VM[tool]) poseScrubber(dt, o)
      bucket.position.y = -0.85 + bobY * 2
    },
  }
}
