// The crew depot on the north side of the plaza: a long snowy canopy on navy
// steel columns, six loading bays with box trucks backed in (rear doors open,
// ramps down), the party pads in front of each bay, bunting, garlands and
// fairy lights. Trucks and pad signs are live (index.js drives departures).
import { SphereGeometry, BufferAttribute, BufferGeometry, CatmullRomCurve3, DoubleSide, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, TubeGeometry, Vector3 } from 'three'
import { bake } from '../bake.js'
import { neon, solidBox } from '../propkit.js'
import { DEPOT, PLAZA } from './data.js'
import { groundGlow } from './fx.js'
import { locationArt } from './locationArt.js'
import { add, box, canvasTexture, cyl, fitPx, freeze, mat, outlined, roundRect } from './kit.js'

const NAVY = '#16264f'
const LUMP = new SphereGeometry(1, 12, 8)
const bayX = (i) => -((DEPOT.bays - 1) / 2) * DEPOT.bayWidth + i * DEPOT.bayWidth

// --- Truck -----------------------------------------------------------------------------
const logoTex = () =>
  canvasTexture(512, 256, (ctx, w, h) => {
    ctx.fillStyle = '#f7f9fc'
    ctx.fillRect(0, 0, w, h)
    // Water swoosh.
    const g = ctx.createLinearGradient(0, h * 0.55, 0, h)
    g.addColorStop(0, '#36c6e8')
    g.addColorStop(1, '#0f6aa8')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.moveTo(0, h * 0.78)
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * 0.8 + Math.sin(x / 45) * 10)
    ctx.lineTo(w, h)
    ctx.lineTo(0, h)
    ctx.fill()
    ctx.fillStyle = '#1aa3c9'
    ctx.beginPath()
    ctx.moveTo(0, h * 0.86)
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, h * 0.88 + Math.sin(x / 30 + 1) * 7)
    ctx.lineTo(w, h)
    ctx.lineTo(0, h)
    ctx.fill()
    // Droplet badge.
    ctx.fillStyle = '#1aa3c9'
    ctx.beginPath()
    ctx.moveTo(80, 40)
    ctx.bezierCurveTo(130, 110, 130, 150, 80, 160)
    ctx.bezierCurveTo(30, 150, 30, 110, 80, 40)
    ctx.fill()
    ctx.fillStyle = 'rgba(255,255,255,0.7)'
    ctx.beginPath()
    ctx.ellipse(66, 120, 9, 18, -0.3, 0, Math.PI * 2)
    ctx.fill()
    outlined(ctx, 'CLEAN A', 300, 75, 62, '#14306b', null)
    outlined(ctx, 'POOL', 300, 140, 78, '#1aa3c9', null)
  })

let truckProto = null
function buildTruckProto() {
  const g = new Group()
  const navy = mat(NAVY, { roughness: 0.5 })
  const white = mat('#f2f4f7', { roughness: 0.6 })
  const tire = mat('#1b1b1f', { roughness: 0.9 })
  const glass = mat('#7fb8e8', { roughness: 0.1, metalness: 0.3 })
  const chrome = mat('#c9d1da', { metalness: 0.8, roughness: 0.3 })
  const logo = new MeshStandardMaterial({ map: logoTex(), roughness: 0.6 })
  // Chassis.
  add(g, box(2.4, 0.4, 9), mat('#2a2f3a'), 0, 0.75, 0)
  // Cab (front at -Z).
  add(g, box(2.5, 2.0, 2.4), navy, 0, 1.95, -3.3)
  add(g, box(2.5, 0.9, 1.6), navy, 0, 3.3, -3.7)
  add(g, box(2.3, 0.9, 0.05), glass, 0, 3.25, -4.52)
  add(g, box(2.52, 0.5, 0.1), chrome, 0, 1.2, -4.52)
  for (const s of [-1, 1]) {
    add(g, box(0.05, 0.8, 1.2), glass, s * 1.26, 3.2, -3.6)
    add(g, box(0.3, 0.2, 0.06), mat('#fff6c8', { emissive: '#fff2b0', emissiveIntensity: 1 }), s * 0.95, 1.6, -4.53)
  }
  // Cargo box: white with the logo down both sides.
  add(g, box(2.7, 3.4, 6.6), white, 0, 2.85, 1.25)
  for (const s of [-1, 1]) {
    const p = add(g, new PlaneGeometry(6.2, 3.0), logo, s * 1.36, 2.9, 1.25, s * Math.PI / 2)
    p.scale.x = s // read correctly on both sides
  }
  add(g, box(2.75, 0.2, 6.65), navy, 0, 4.6, 1.25)
  // Rear frame + interior.
  add(g, box(2.72, 0.25, 0.2), navy, 0, 4.45, 4.55)
  add(g, box(2.5, 3.0, 0.05), mat('#d8dde4'), 0, 2.9, -1.9)
  // Wheels.
  for (const z of [-3.3, 2.0, 3.4]) for (const s of [-1, 1]) {
    add(g, cyl(0.55, 0.55, 0.45, 16), tire, s * 1.15, 0.55, z, 0, 0, Math.PI / 2)
    add(g, cyl(0.28, 0.28, 0.47, 10), chrome, s * 1.15, 0.55, z, 0, 0, Math.PI / 2)
  }
  // Tail lights.
  for (const s of [-1, 1]) add(g, box(0.3, 0.2, 0.06), mat('#ff2b2b', { emissive: '#ff1a1a', emissiveIntensity: 1.2 }), s * 1.1, 1.1, 4.58)
  truckProto = bake(freeze(g), true)
}

// One truck: { group, doors: [left, right] pivots }. Rear (+Z) faces the plaza.
function truck() {
  if (!truckProto) buildTruckProto()
  const g = new Group()
  for (const m of truckProto.children) g.add(new Mesh(m.geometry, m.material))
  g.traverse((o) => {
    if (o.isMesh) o.castShadow = true
  })
  const doors = []
  for (const s of [-1, 1]) {
    const pivot = new Group()
    pivot.position.set(s * 1.35, 2.85, 4.62)
    const door = add(pivot, box(1.33, 3.3, 0.08), mat(NAVY, { roughness: 0.5 }), -s * 0.67, 0, 0)
    add(door, box(0.08, 2.6, 0.1), mat('#c9d1da', { metalness: 0.8, roughness: 0.3 }), -s * 0.45, 0, 0.06)
    g.add(pivot)
    doors.push(pivot)
  }
  const ramp = add(g, box(2.0, 0.12, 3.2), mat('#5d636e', { roughness: 0.8 }), 0, 0.55, 6.1)
  ramp.rotation.x = 0.33
  return { group: g, doors, ramp }
}

// --- Pad sign (live) -----------------------------------------------------------------------
function padSign(index) {
  const s = { title: `PARTY ${String(index + 1).padStart(2, '0')}`, count: '—/—', status: 'STEP ON TO CREATE A PARTY', color: '#4ff0ff' }
  const tex = canvasTexture(512, 256, (ctx, w, h) => {
    roundRect(ctx, 8, 8, w - 16, h - 16, 26)
    ctx.fillStyle = 'rgba(10, 30, 70, 0.35)'
    ctx.fill()
    outlined(ctx, s.title, w / 2, 44, 40, '#ffffff', '#13306b', 9)
    outlined(ctx, s.count, w / 2, 122, 84, s.color, '#0d1b3d', 14)
    const px = fitPx(ctx, s.status, 40, w - 40)
    outlined(ctx, s.status, w / 2, 205, px, '#ffffff', '#13306b', 8)
  })
  return {
    tex,
    set(next) {
      Object.assign(s, next)
      tex.repaint()
    },
  }
}

// Location card shown above a pad once its party has picked a pool (painted art + name banner).
function locationCard() {
  const s = { id: '', name: '' }
  const tex = canvasTexture(320, 230, (ctx, w, h) => {
    if (!s.id) return
    roundRect(ctx, 0, 0, w, h, 16)
    ctx.fillStyle = '#14306b'
    ctx.fill()
    ctx.save()
    roundRect(ctx, 8, 8, w - 16, h - 16, 12)
    ctx.clip()
    ctx.drawImage(locationArt(s.id), 8, 8, w - 16, h - 16)
    ctx.fillStyle = 'rgba(16, 36, 84, 0.85)'
    ctx.fillRect(8, h - 58, w - 16, 50)
    ctx.restore()
    const t = s.name.toUpperCase()
    outlined(ctx, t, w / 2, h - 33, fitPx(ctx, t, 30, w - 40), '#ffffff', '#0d1b3d', 6)
  })
  const mesh = new Mesh(new PlaneGeometry(3.6, 2.6), new MeshBasicMaterial({ map: tex, transparent: true, side: DoubleSide, fog: false }))
  mesh.visible = false
  return {
    mesh,
    show(loc) {
      if (!loc) {
        mesh.visible = false
        return
      }
      if (s.id !== loc.id) {
        s.id = loc.id
        s.name = loc.name
        tex.repaint()
      }
      mesh.visible = true
    },
  }
}

// --- Bunting: one mesh of coloured triangles along a sagging line ---------------------------------
function bunting(points, colors) {
  const pos = []
  const col = []
  const c = new MeshStandardMaterial().color
  points.forEach(([a, b, n, sag]) => {
    for (let i = 0; i < n; i++) {
      const t0 = i / n
      const t1 = (i + 0.7) / n
      const p = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t]
      const A = p(t0)
      const B = p(t1)
      const M = [(A[0] + B[0]) / 2, (A[1] + B[1]) / 2 - 0.55, (A[2] + B[2]) / 2]
      pos.push(...A, ...M, ...B)
      c.set(colors[i % colors.length])
      for (let k = 0; k < 3; k++) col.push(c.r, c.g, c.b)
    }
  })
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3))
  g.setAttribute('color', new BufferAttribute(new Float32Array(col), 3))
  g.computeVertexNormals()
  return new Mesh(g, new MeshStandardMaterial({ vertexColors: true, side: DoubleSide, roughness: 0.8 }))
}

function garland(root, lights, a, b, sag) {
  const pts = []
  for (let i = 0; i <= 12; i++) {
    const t = i / 12
    pts.push(new Vector3(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t))
  }
  const tube = new Mesh(new TubeGeometry(new CatmullRomCurve3(pts), 24, 0.16, 6), mat('#1f6b35', { roughness: 0.95 }))
  root.add(tube)
  lights.string(a, b, 14, sag, ['#ff4d4d', '#ffd84d', '#4dff88', '#4dc3ff', '#ff7ae0'])
  // Bows.
  const bow = mat('#e02424', { roughness: 0.5 })
  for (const t of [0, 0.5, 1]) {
    const p = pts[Math.round(t * 12)]
    add(root, box(0.6, 0.35, 0.12), bow, p.x, p.y, p.z + 0.1, 0, 0, 0.0)
    add(root, box(0.14, 0.5, 0.12), bow, p.x - 0.1, p.y - 0.35, p.z + 0.1, 0, 0, 0.3)
    add(root, box(0.14, 0.5, 0.12), bow, p.x + 0.1, p.y - 0.35, p.z + 0.1, 0, 0, -0.3)
  }
}

const fasciaTex = () =>
  canvasTexture(2048, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h)
    g.addColorStop(0, '#1d3466')
    g.addColorStop(1, '#122249')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, w, h)
    ctx.fillStyle = '#2fd7ff'
    ctx.fillRect(0, h - 10, w, 4)
    roundRect(ctx, w / 2 - 520, 22, 1040, h - 44, 16)
    ctx.fillStyle = '#e9eef5'
    ctx.fill()
    outlined(ctx, 'CREW DEPOT  •  JOB DEPARTURES', w / 2, h / 2 + 2, 56, '#1b2f5e', null)
  })

const bayNumberTex = (n) =>
  canvasTexture(128, 96, (ctx, w, h) => {
    ctx.fillStyle = '#14275a'
    roundRect(ctx, 0, 0, w, h, 10)
    ctx.fill()
    ctx.strokeStyle = '#2fd7ff'
    ctx.lineWidth = 5
    roundRect(ctx, 5, 5, w - 10, h - 10, 8)
    ctx.stroke()
    outlined(ctx, String(n), w / 2, h / 2 - 6, 56, '#ffffff', null)
    outlined(ctx, 'BAY', w / 2, h - 16, 16, '#8fe9ff', null)
  })

// --- Depot -----------------------------------------------------------------------------------
export function buildDepot(scene, lights) {
  const root = new Group()
  root.name = 'depot'
  scene.add(root)
  const { front, back, height } = DEPOT
  const width = DEPOT.bays * DEPOT.bayWidth + 2
  const midZ = (front + back) / 2
  const depth = front - back

  const st = new Group()
  const navy = mat(NAVY, { roughness: 0.55, metalness: 0.2 })
  const concrete = mat('#8e939b', { roughness: 0.95 })
  const snow = mat('#f3f7ff', { roughness: 0.95 })
  // Floor (top y = 0) from the plaza edge to the back wall.
  add(st, box(width, 0.3, PLAZA.minZ - back), concrete, 0, -0.15, (PLAZA.minZ + back) / 2)
  solidBox(width / 2, 0.5, (PLAZA.minZ - back) / 2, 0, -0.5, (PLAZA.minZ + back) / 2)
  // Bay lines + yellow bollards.
  const yellow = mat('#ffc928', { roughness: 0.6 })
  for (let i = 0; i <= DEPOT.bays; i++) {
    const x = bayX(0) - DEPOT.bayWidth / 2 + i * DEPOT.bayWidth
    add(st, box(0.25, 0.02, depth - 2), yellow, x, 0.01, midZ)
    for (const z of [front - 1, front - 6]) {
      add(st, cyl(0.18, 0.18, 1.1, 10), yellow, x, 0.55, z)
      add(st, cyl(0.2, 0.2, 0.12, 10), mat('#1b1b1f'), x, 0.85, z)
    }
  }
  // Columns: front row, back row.
  for (let i = 0; i <= DEPOT.bays; i++) {
    const x = bayX(0) - DEPOT.bayWidth / 2 + i * DEPOT.bayWidth
    for (const z of [front - 0.5, back + 1]) {
      add(st, box(0.7, height, 0.7), navy, x, height / 2, z)
      solidBox(0.35, height / 2, 0.35, x, height / 2, z)
    }
    // Diagonal braces under the roof.
    const br = add(st, box(0.25, 0.25, 5), navy, x, height - 1.2, front - 3)
    br.rotation.x = 0.45
  }
  // Roof: deck, fascia band and a thick snow blanket.
  add(st, box(width + 2, 0.7, depth + 2), mat('#3c4a63'), 0, height + 0.35, midZ)
  add(st, box(width + 2.4, 1.1, depth + 2.4), snow, 0, height + 1.2, midZ)
  for (let i = 0; i < 9; i++) {
    const s = add(st, LUMP, snow, -width / 2 + 4 + i * (width / 8.6), height + 1.7, midZ + Math.sin(i * 2.1) * 4)
    s.scale.set(4 + (i % 3), 0.9, 3 + (i % 2))
    s.rotation.y = i * 0.7
  }
  add(st, box(width + 2.4, 2.2, 0.5), navy, 0, height - 0.3, front + 1.1)
  const sign = new Mesh(new PlaneGeometry(2.1 * 16, 2.1), new MeshStandardMaterial({ map: fasciaTex(), roughness: 0.6 }))
  sign.position.set(0, height - 0.3, front + 1.36)
  root.add(sign)
  // Back wall with openings for the trucks (header above).
  add(st, box(width, height - 5, 0.5), mat('#2b3752'), 0, 5 + (height - 5) / 2, back)
  for (let i = 0; i <= DEPOT.bays; i++) {
    const x = bayX(0) - DEPOT.bayWidth / 2 + i * DEPOT.bayWidth
    add(st, box(2.5, 5, 0.5), mat('#2b3752'), x, 2.5, back)
    solidBox(1.25, 2.5, 0.25, x, 2.5, back)
  }
  // Side walls.
  for (const s of [-1, 1]) {
    add(st, box(0.5, height, depth), mat('#2b3752'), s * (width / 2), height / 2, midZ)
    solidBox(0.25, height / 2, depth / 2, s * (width / 2), height / 2, midZ)
  }
  // Lights under the roof (emissive strips).
  const strip = mat('#ffffff', { emissive: '#ffffff', emissiveIntensity: 1.2 })
  for (let i = 0; i < DEPOT.bays; i++) for (const z of [front - 4, front - 11, front - 17]) add(st, box(2.2, 0.1, 0.4), strip, bayX(i), height - 0.05, z)
  // Bay number boards (hanging).
  for (let i = 0; i < DEPOT.bays; i++) {
    const m = new Mesh(new PlaneGeometry(1.6, 1.2), new MeshStandardMaterial({ map: bayNumberTex(i + 1), roughness: 0.6, emissive: '#ffffff', emissiveIntensity: 0.15 }))
    m.position.set(bayX(i) - 3.2, height - 2.4, front - 1.6)
    root.add(m)
    add(st, box(0.05, 1.2, 0.05), mat('#222'), bayX(i) - 3.2, height - 1.2, front - 1.6)
  }
  // Bunting + garlands along the fascia.
  const bunt = []
  for (let i = 0; i < DEPOT.bays; i++) {
    const x0 = bayX(i) - DEPOT.bayWidth / 2
    bunt.push([[x0, height - 1.4, front + 1.5], [x0 + DEPOT.bayWidth, height - 1.4, front + 1.5], 11, 0.6])
    garland(st, lights, [x0, height - 1.25, front + 1.45], [x0 + DEPOT.bayWidth, height - 1.25, front + 1.45], 0.9)
  }
  root.add(bunting(bunt, ['#e8423f', '#2f8fe0', '#f6c431', '#27a86b', '#ffffff', '#8f5fe0']))
  root.add(shadowsOff(bake(freeze(st), true)))

  // --- Trucks + party pads ---
  const bays = []
  const padStatic = new Group() // every pad's floor, posts and neon: baked into a few meshes
  const post = mat('#1d3f8c', { roughness: 0.4 })
  const cyan = neon('#2fe4ff', 3)
  const padFloor = mat('#f4f8ff', { emissive: '#bdeeff', emissiveIntensity: 0.25, roughness: 0.4 })
  for (let i = 0; i < DEPOT.bays; i++) {
    const x = bayX(i)
    const t = truck()
    t.group.position.set(x, 0, back + 8)
    t.home = t.group.position.z
    root.add(t.group)
    for (const d of t.doors) d.rotation.y = (d.position.x > 0 ? 1 : -1) * 1.75
    solidBox(1.4, 2.4, 4.6, x, 2.4, back + 8)

    // Pad: glowing floor tile + neon arch + live sign.
    const padZ = PLAZA.minZ + 3.2
    const pad = new Group()
    pad.position.set(x, 0, padZ)
    root.add(pad)
    const ps = new Group()
    ps.position.set(x, 0, padZ - 2.7)
    padStatic.add(ps)
    add(ps, box(8, 0.08, 5.2), padFloor, 0, 0.04, 2.7)
    const glow = groundGlow('#5fe8ff', 4.2, 'soft', 0.45)
    glow.scale.set(1, 0.68, 1)
    glow.position.y = 0.09
    pad.add(glow)
    const frame = new Group()
    frame.position.z = -2.7
    pad.add(frame)
    for (const s of [-1, 1]) {
      add(ps, box(0.35, 3.6, 0.35), post, s * 3.9, 1.8, 0)
      add(ps, box(0.12, 3.4, 0.4), cyan, s * 3.7, 1.8, 0)
      solidBox(0.2, 1.8, 0.2, x + s * 3.9, 1.8, padZ - 2.7)
    }
    add(ps, box(8.15, 0.4, 0.4), post, 0, 3.6, 0)
    add(ps, box(7.6, 0.12, 0.42), cyan, 0, 3.38, 0)
    add(ps, box(8.0, 0.1, 0.3), cyan, 0, 0.1, 0)
    const sign = padSign(i)
    const signMesh = new Mesh(new PlaneGeometry(6.4, 3.2), new MeshBasicMaterial({ map: sign.tex, transparent: true, depthWrite: false, fog: false }))
    signMesh.position.set(0, 1.75, 0.25)
    frame.add(signMesh)
    const card = locationCard()
    card.mesh.position.set(0, 5.1, 0.1)
    frame.add(card.mesh)
    bays.push({ index: i, x, z: padZ, halfW: 4, halfD: 2.6, truck: t, sign, card, glow, frame })
  }
  const padsBaked = bake(freeze(padStatic), true)
  padsBaked.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true
  })
  root.add(padsBaked)
  return { root, bays }
}

function shadowsOff(g) {
  g.traverse((o) => {
    if (o.isMesh) {
      o.receiveShadow = true
      o.castShadow = true
    }
  })
  return g
}
