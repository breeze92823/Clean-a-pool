// GPU-cheap effects: one Points draw per particle pool (CPU-simulated, small
// counts), a fully GPU-animated snowfall that wraps around the camera, twinkling
// fairy lights, light beams, ground glow rings and expanding shock rings.
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  NormalBlending,
  PlaneGeometry,
  Points,
  RingGeometry,
  ShaderMaterial,
  SRGBColorSpace,
} from 'three'

// --- Shared point-sprite textures ----------------------------------------------------
function spriteTex(draw, size = 64) {
  const c = document.createElement('canvas')
  c.width = c.height = size
  draw(c.getContext('2d'), size)
  const t = new CanvasTexture(c)
  t.colorSpace = SRGBColorSpace
  return t
}
export const TEX = {
  dot: spriteTex((g, s) => {
    const r = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2)
    r.addColorStop(0, 'rgba(255,255,255,1)')
    r.addColorStop(0.35, 'rgba(255,255,255,0.7)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, s, s)
  }),
  star: spriteTex((g, s) => {
    const c = s / 2
    const r = g.createRadialGradient(c, c, 0, c, c, c * 0.5)
    r.addColorStop(0, 'rgba(255,255,255,1)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, s, s)
    g.fillStyle = '#fff'
    g.beginPath()
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2
      const rad = i % 2 ? c * 0.12 : c * 0.98
      g.lineTo(c + Math.cos(a) * rad, c + Math.sin(a) * rad)
    }
    g.fill()
  }),
  flake: spriteTex((g, s) => {
    const c = s / 2
    g.strokeStyle = '#fff'
    g.lineCap = 'round'
    g.lineWidth = s * 0.07
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI
      g.beginPath()
      g.moveTo(c - Math.cos(a) * c * 0.85, c - Math.sin(a) * c * 0.85)
      g.lineTo(c + Math.cos(a) * c * 0.85, c + Math.sin(a) * c * 0.85)
      g.stroke()
    }
    const r = g.createRadialGradient(c, c, 0, c, c, c * 0.45)
    r.addColorStop(0, 'rgba(255,255,255,1)')
    r.addColorStop(1, 'rgba(255,255,255,0)')
    g.fillStyle = r
    g.fillRect(0, 0, s, s)
  }),
  coin: spriteTex((g, s) => {
    const c = s / 2
    g.fillStyle = '#b36b00'
    g.beginPath()
    g.arc(c, c, c * 0.92, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#ffcc33'
    g.beginPath()
    g.arc(c, c, c * 0.78, 0, Math.PI * 2)
    g.fill()
    g.fillStyle = '#fff2a8'
    g.beginPath()
    g.arc(c - c * 0.2, c - c * 0.2, c * 0.25, 0, Math.PI * 2)
    g.fill()
  }),
  square: spriteTex((g, s) => {
    g.fillStyle = '#fff'
    g.fillRect(s * 0.2, s * 0.3, s * 0.6, s * 0.4)
  }),
  bubble: spriteTex((g, s) => {
    const c = s / 2
    g.strokeStyle = 'rgba(255,255,255,0.95)'
    g.lineWidth = s * 0.08
    g.beginPath()
    g.arc(c, c, c * 0.8, 0, Math.PI * 2)
    g.stroke()
    g.fillStyle = 'rgba(255,255,255,0.25)'
    g.fill()
    g.fillStyle = '#fff'
    g.beginPath()
    g.arc(c - c * 0.3, c - c * 0.3, c * 0.15, 0, Math.PI * 2)
    g.fill()
  }),
}

// Pixels per world metre at distance 1: set on resize, shared by every point shader.
export const VIEW = { scale: { value: 500 }, time: { value: 0 }, bright: { value: 1 } }
export function setViewport(heightPx, fovDeg) {
  VIEW.scale.value = heightPx / (2 * Math.tan((fovDeg * Math.PI) / 360))
}

const pointVertex = /* glsl */ `
  attribute float size;
  attribute float alpha;
  attribute vec3 color;
  uniform float uScale;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vColor = color;
    vAlpha = alpha;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = clamp(size * uScale / -mv.z, 0.0, 256.0);
    gl_Position = projectionMatrix * mv;
  }`
const pointFragment = /* glsl */ `
  uniform sampler2D map;
  uniform float uBright;
  uniform float uAdditive;
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    vec4 t = texture2D(map, gl_PointCoord);
    float a = t.a * vAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(vColor * t.rgb * mix(1.0, uBright, uAdditive), a);
  }`

// --- Particle pool -------------------------------------------------------------------
// spawn({ x, y, z, vx, vy, vz, life, size, color, gravity, drag, grow, fadeIn }).
export class Particles {
  constructor(parent, max, { texture = TEX.dot, additive = true, floor = 0.03 } = {}) {
    this.max = max
    this.floor = floor // y the falling particles bounce on
    this.count = 0
    this.pos = new Float32Array(max * 3)
    this.col = new Float32Array(max * 3)
    this.siz = new Float32Array(max)
    this.alp = new Float32Array(max)
    this.vel = new Float32Array(max * 3)
    this.life = new Float32Array(max)
    this.maxLife = new Float32Array(max)
    this.size0 = new Float32Array(max)
    this.grav = new Float32Array(max)
    this.drag = new Float32Array(max)
    this.grow = new Float32Array(max)
    const g = new BufferGeometry()
    this.aPos = new BufferAttribute(this.pos, 3)
    this.aCol = new BufferAttribute(this.col, 3)
    this.aSiz = new BufferAttribute(this.siz, 1)
    this.aAlp = new BufferAttribute(this.alp, 1)
    for (const a of [this.aPos, this.aCol, this.aSiz, this.aAlp]) a.setUsage(35048) // DynamicDrawUsage
    g.setAttribute('position', this.aPos)
    g.setAttribute('color', this.aCol)
    g.setAttribute('size', this.aSiz)
    g.setAttribute('alpha', this.aAlp)
    g.setDrawRange(0, 0)
    const m = new ShaderMaterial({
      uniforms: { map: { value: texture }, uScale: VIEW.scale, uBright: VIEW.bright, uAdditive: { value: additive ? 1 : 0 } },
      vertexShader: pointVertex,
      fragmentShader: pointFragment,
      transparent: true,
      depthWrite: false,
      blending: additive ? AdditiveBlending : NormalBlending,
    })
    this.points = new Points(g, m)
    this.points.frustumCulled = false
    this.points.renderOrder = 5
    parent.add(this.points)
    this.tmp = new Color()
  }

  spawn(o) {
    if (this.count >= this.max) return
    const i = this.count++
    this.pos[i * 3] = o.x
    this.pos[i * 3 + 1] = o.y
    this.pos[i * 3 + 2] = o.z
    this.vel[i * 3] = o.vx || 0
    this.vel[i * 3 + 1] = o.vy || 0
    this.vel[i * 3 + 2] = o.vz || 0
    const c = this.tmp.set(o.color ?? 0xffffff)
    this.col[i * 3] = c.r
    this.col[i * 3 + 1] = c.g
    this.col[i * 3 + 2] = c.b
    this.life[i] = this.maxLife[i] = o.life || 1
    this.size0[i] = o.size || 0.3
    this.grav[i] = o.gravity || 0
    this.drag[i] = o.drag || 0
    this.grow[i] = o.grow || 0
    this.siz[i] = this.size0[i]
    this.alp[i] = 0
  }

  update(dt) {
    let n = this.count
    for (let i = 0; i < n; i++) {
      this.life[i] -= dt
      if (this.life[i] <= 0) {
        n--
        this.copy(n, i)
        i--
        continue
      }
      const k = i * 3
      const d = Math.max(0, 1 - this.drag[i] * dt)
      this.vel[k] *= d
      this.vel[k + 1] = this.vel[k + 1] * d + this.grav[i] * dt
      this.vel[k + 2] *= d
      this.pos[k] += this.vel[k] * dt
      this.pos[k + 1] += this.vel[k + 1] * dt
      this.pos[k + 2] += this.vel[k + 2] * dt
      if (this.pos[k + 1] < this.floor && this.grav[i] < 0) {
        this.pos[k + 1] = this.floor
        this.vel[k + 1] *= -0.35
        this.vel[k] *= 0.6
        this.vel[k + 2] *= 0.6
      }
      const t = this.life[i] / this.maxLife[i] // 1 -> 0
      this.alp[i] = Math.min(1, (1 - t) * 8) * Math.min(1, t * 3)
      this.siz[i] = this.size0[i] * (1 + this.grow[i] * (1 - t))
    }
    this.count = n
    this.points.geometry.setDrawRange(0, n)
    if (n > 0) {
      for (const a of [this.aPos, this.aCol, this.aSiz, this.aAlp]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, n * a.itemSize)
        a.needsUpdate = true
      }
    }
  }

  copy(from, to) {
    for (let c = 0; c < 3; c++) {
      this.pos[to * 3 + c] = this.pos[from * 3 + c]
      this.vel[to * 3 + c] = this.vel[from * 3 + c]
      this.col[to * 3 + c] = this.col[from * 3 + c]
    }
    this.life[to] = this.life[from]
    this.maxLife[to] = this.maxLife[from]
    this.size0[to] = this.size0[from]
    this.grav[to] = this.grav[from]
    this.drag[to] = this.drag[from]
    this.grow[to] = this.grow[from]
    this.siz[to] = this.siz[from]
    this.alp[to] = this.alp[from]
  }
}

// --- Snowfall: positions are computed on the GPU, wrapped around the camera ---------------
export function createSnow(parent, count) {
  const BOX = [70, 34, 70]
  const seeds = new Float32Array(count * 3)
  const extra = new Float32Array(count * 2) // speed, phase
  for (let i = 0; i < count; i++) {
    seeds[i * 3] = Math.random()
    seeds[i * 3 + 1] = Math.random()
    seeds[i * 3 + 2] = Math.random()
    extra[i * 2] = 1.2 + Math.random() * 1.6
    extra[i * 2 + 1] = Math.random() * 6.283
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new BufferAttribute(seeds, 3))
  g.setAttribute('extra', new BufferAttribute(extra, 2))
  const m = new ShaderMaterial({
    uniforms: { uTime: VIEW.time, uScale: VIEW.scale, uCenter: { value: [0, 0, 0] }, uBox: { value: BOX }, map: { value: TEX.flake } },
    vertexShader: /* glsl */ `
      attribute vec2 extra;
      uniform float uTime;
      uniform float uScale;
      uniform vec3 uCenter;
      uniform vec3 uBox;
      varying float vA;
      void main() {
        vec3 p = position * uBox;
        p.y = mod(p.y - uTime * extra.x, uBox.y);
        p.x += sin(uTime * 0.7 + extra.y) * 1.2;
        p.z += cos(uTime * 0.5 + extra.y * 1.3) * 1.2;
        p.x = mod(p.x - uCenter.x + uBox.x * 0.5, uBox.x) + uCenter.x - uBox.x * 0.5;
        p.z = mod(p.z - uCenter.z + uBox.z * 0.5, uBox.z) + uCenter.z - uBox.z * 0.5;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float s = 0.11 + fract(extra.y) * 0.09;
        gl_PointSize = clamp(s * uScale / -mv.z, 1.0, 40.0);
        vA = smoothstep(0.0, 3.0, p.y) * (1.0 - smoothstep(uBox.y - 4.0, uBox.y, p.y));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D map;
      varying float vA;
      void main() {
        vec4 t = texture2D(map, gl_PointCoord);
        if (t.a * vA < 0.02) discard;
        gl_FragColor = vec4(vec3(1.0), t.a * vA * 0.9);
      }`,
    transparent: true,
    depthWrite: false,
  })
  const pts = new Points(g, m)
  pts.frustumCulled = false
  pts.renderOrder = 6
  parent.add(pts)
  return {
    points: pts,
    follow(x, z) {
      m.uniforms.uCenter.value = [x, 0, z]
    },
  }
}

// --- Fairy lights: twinkling bulbs, one draw call for every string in the lobby ------------
export class FairyLights {
  constructor() {
    this.pos = []
    this.col = []
    this.ph = []
  }
  add(x, y, z, color, phase = Math.random() * 6.283) {
    this.pos.push(x, y, z)
    const c = new Color(color)
    this.col.push(c.r, c.g, c.b)
    this.ph.push(phase)
  }
  // A sagging string from a to b with `n` bulbs cycling through `palette`.
  string(a, b, n, sag, palette) {
    for (let i = 0; i <= n; i++) {
      const t = i / n
      const y = a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag
      this.add(a[0] + (b[0] - a[0]) * t, y, a[2] + (b[2] - a[2]) * t, palette[i % palette.length])
    }
  }
  build(parent, size = 0.32) {
    const g = new BufferGeometry()
    g.setAttribute('position', new BufferAttribute(new Float32Array(this.pos), 3))
    g.setAttribute('color', new BufferAttribute(new Float32Array(this.col), 3))
    g.setAttribute('phase', new BufferAttribute(new Float32Array(this.ph), 1))
    const m = new ShaderMaterial({
      uniforms: { uTime: VIEW.time, uScale: VIEW.scale, uBright: VIEW.bright, uSize: { value: size }, map: { value: TEX.dot } },
      vertexShader: /* glsl */ `
        attribute float phase;
        attribute vec3 color;
        uniform float uTime;
        uniform float uScale;
        uniform float uSize;
        varying vec3 vColor;
        varying float vTw;
        void main() {
          vColor = color;
          vTw = 0.55 + 0.45 * sin(uTime * 2.3 + phase * 3.0) * sin(uTime * 0.9 + phase);
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(uSize * uScale / -mv.z, 1.5, 64.0);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map;
        uniform float uBright;
        varying vec3 vColor;
        varying float vTw;
        void main() {
          vec4 t = texture2D(map, gl_PointCoord);
          float core = smoothstep(0.55, 0.9, t.a);
          vec3 c = mix(vColor, vec3(1.0), core * 0.6) * (0.6 + vTw * uBright);
          gl_FragColor = vec4(c * t.a, t.a);
        }`,
      transparent: true,
      depthWrite: false,
      blending: AdditiveBlending,
    })
    const pts = new Points(g, m)
    pts.frustumCulled = false
    parent.add(pts)
    return pts
  }
}

// --- Beams, glows, rings ----------------------------------------------------------------
// Upward light shaft with drifting bands.
export function beam(color, radiusTop, radiusBottom, height) {
  const geo = new CylinderGeometry(radiusTop, radiusBottom, height, 24, 1, true)
  geo.translate(0, height / 2, 0)
  const m = new ShaderMaterial({
    uniforms: { uTime: VIEW.time, uColor: { value: new Color(color) }, uH: { value: height }, uBright: VIEW.bright },
    vertexShader: /* glsl */ `
      varying float vY;
      varying float vU;
      varying vec3 vN;
      varying vec3 vV;
      uniform float uH;
      void main() {
        vY = position.y / uH;
        vU = atan(position.x, position.z);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uColor;
      uniform float uBright;
      varying float vY;
      varying float vU;
      varying vec3 vN;
      varying vec3 vV;
      void main() {
        float edge = pow(clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0), 1.5);
        float bands = 0.65 + 0.35 * sin(vU * 7.0 + uTime * 1.5) * sin(vY * 9.0 - uTime * 2.5);
        float a = pow(clamp(1.0 - vY, 0.0, 1.0), 1.6) * edge * bands * 0.55;
        gl_FragColor = vec4(uColor * a * (0.7 + 0.5 * uBright), a);
      }`,
    transparent: true,
    depthWrite: false,
    side: DoubleSide,
    blending: AdditiveBlending,
  })
  const mesh = new Mesh(geo, m)
  mesh.renderOrder = 4
  return mesh
}

const ringTex = spriteTex((g, s) => {
  const c = s / 2
  const r = g.createRadialGradient(c, c, 0, c, c, c)
  r.addColorStop(0, 'rgba(255,255,255,0.25)')
  r.addColorStop(0.72, 'rgba(255,255,255,0.35)')
  r.addColorStop(0.86, 'rgba(255,255,255,1)')
  r.addColorStop(0.93, 'rgba(255,255,255,0.4)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, s, s)
}, 128)
const softTex = spriteTex((g, s) => {
  const c = s / 2
  const r = g.createRadialGradient(c, c, 0, c, c, c)
  r.addColorStop(0, 'rgba(255,255,255,0.9)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, s, s)
}, 128)

// Flat glowing disc on the ground (interaction zones, spawn ring). kind: 'ring' | 'soft'.
export function groundGlow(color, radius, kind = 'ring', opacity = 0.8) {
  const m = new MeshBasicMaterial({ color, map: kind === 'ring' ? ringTex : softTex, transparent: true, opacity, depthWrite: false, blending: AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -2 })
  const mesh = new Mesh(new PlaneGeometry(radius * 2, radius * 2), m)
  mesh.rotation.x = -Math.PI / 2
  mesh.position.y = 0.03
  mesh.renderOrder = 3
  mesh.userData.base = opacity
  return mesh
}

// Expanding shock rings (rewards, purchases, party launch).
export class Shockwaves {
  constructor(parent, n = 6) {
    this.items = []
    const geo = new RingGeometry(0.8, 1, 48)
    geo.rotateX(-Math.PI / 2)
    for (let i = 0; i < n; i++) {
      const m = new Mesh(geo, new MeshBasicMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, side: DoubleSide }))
      m.visible = false
      m.renderOrder = 4
      parent.add(m)
      this.items.push({ mesh: m, t: 1, dur: 1, size: 1 })
    }
  }
  fire(x, y, z, color, size = 6, dur = 0.7) {
    const it = this.items.find((r) => r.t >= 1) || this.items[0]
    it.t = 0
    it.dur = dur
    it.size = size
    it.mesh.position.set(x, y, z)
    it.mesh.material.color.set(color)
    it.mesh.visible = true
  }
  update(dt) {
    for (const it of this.items) {
      if (it.t >= 1) continue
      it.t = Math.min(1, it.t + dt / it.dur)
      const e = 1 - Math.pow(1 - it.t, 3)
      it.mesh.scale.setScalar(0.2 + e * it.size)
      it.mesh.material.opacity = (1 - it.t) * 0.9
      if (it.t >= 1) it.mesh.visible = false
    }
  }
}
