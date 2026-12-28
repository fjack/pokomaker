import { drawCoast } from './beaconArt'
import { drawInterior } from './beaconInteriorArt'
import { organic, contactMaterial, softPaint } from './shapes'
import * as T from 'three'
import { catalog, festive, size } from './catalog'
import { type Block, hash, colorOf } from './world'

const cube = new T.BoxGeometry(1, 1, 1)
function wedge() {
  const g = new T.BufferGeometry()
  // Descends toward the front edge (+Z).
  const a = [-0.5, -0.5, -0.5],
    b = [0.5, -0.5, -0.5],
    c = [-0.5, -0.5, 0.5],
    d = [0.5, -0.5, 0.5],
    e = [-0.5, 0.5, -0.5],
    f = [0.5, 0.5, -0.5]
  g.setAttribute(
    'position',
    new T.Float32BufferAttribute(
      [a, b, c, b, d, c, a, e, b, b, e, f, a, c, e, b, f, d, c, d, e, e, d, f].flat(),
      3,
    ),
  )
  g.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      Array.from({ length: 8 }, (_, i) => (i % 2 ? [0, 1, 1, 0, 1, 1] : [0, 0, 1, 0, 0, 1])).flat(),
      2,
    ),
  )
  g.computeVertexNormals()
  return g
}
// A hip and a valley meet on a diagonal. Split the cap into triangles
// to keep adjoining courses flush even when viewed from the side.
function cornerRoof(valley: boolean) {
  const a = [-0.5, -0.5, -0.5],
    b = [0.5, -0.5, -0.5],
    c = [-0.5, -0.5, 0.5],
    d = [0.5, -0.5, 0.5]
  const e = [-0.5, 0.5, -0.5],
    f = valley ? [0.5, 0.5, -0.5] : b,
    g = valley ? [-0.5, 0.5, 0.5] : c
  const p = [a, b, c, b, d, c, a, e, b, b, e, f, a, c, e, c, g, e, e, g, d, e, d, f, b, f, d, c, d, g]
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(p.flat(), 3))
  geom.setAttribute(
    'uv',
    new T.Float32BufferAttribute(
      p.flatMap(([x, , z]) => [x + 0.5, z + 0.5]),
      2,
    ),
  )
  geom.computeVertexNormals()
  return geom
}
const ramp = wedge()
const forms: Record<string, T.BufferGeometry> = {
  ramp,
  hip: cornerRoof(false),
  valley: cornerRoof(true),
  cube,
  disc: new T.CylinderGeometry(0.5, 0.5, 1, 24),
  shadow: new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
}
for (const f of ['crown', 'bud', 'trunk', 'pine', 'blade']) forms[f] = organic(f)
function paint(name: string) {
  if (['crown', 'loam', 'trunk', 'grass', 'pond', 'soil'].includes(name)) return softPaint(name)
  const c = document.createElement('canvas')
  c.width = c.height = 64
  const g = c.getContext('2d')!
  function rect(x: number, y: number, w: number, h: number, f: string) {
    g.fillStyle = f
    g.fillRect(x, y, w, h)
  }
  rect(0, 0, 64, 64, 'white')
  for (let k = 0; k < 130; k++) {
    let x = Math.floor(hash(k, 34) * 16) * 4,
      y = Math.floor(hash(77, k) * 16) * 4
    rect(x, y, 4, 4, 'rgba(60,44,17,' + hash(33, k) * (name === 'leaf' ? 0.19 : 0.045) + ')')
  }
  if (name === 'siding') {
    for (let x = 0; x < 64; x += 16) {
      rect(x, 0, 1.4, 64, '#978e88')
      rect(x + 2, 0, 1.6, 64, '#fffcf5')
    }
  } else if (name === 'scales') {
    for (let j = 0; j < 3; j++)
      for (let i = -1; i < 3; i++) {
        const x = i * 32 + (j % 2) * 16,
          y = j * 22
        g.fillStyle = '#ac928d'
        g.beginPath()
        g.roundRect(x, y, 32, 24, 11)
        g.fill()
        g.fillStyle = '#fff8f5'
        g.beginPath()
        g.roundRect(x + 1, y, 30, 21, 10)
        g.fill()
      }
  } else if (name === 'wood' || name === 'log') {
    for (let j = 0; j < 4; j++) {
      rect(0, j * 16, 64, 1.4, '#9e8367')
      rect(0, j * 16 + 2, 64, 2, '#fff9e6')
      for (let k = 1; k < 7; k++)
        rect(hash(j, k) * 57, 5 + j * 16 + (k % 4) * 2, hash(j + 3, k) * 20, 1.5, '#76400f21')
      rect((j * 21 + 9) % 64, j * 16, 1.5, 16, '#9f856b')
    }
  } else if (name === 'paver') {
    // Chamfered sandstone paving with narrow joints on all sides.
    g.fillStyle = '#b9aea2'
    g.fillRect(0, 0, 64, 64)
    g.fillStyle = '#fffefb'
    g.beginPath()
    g.roundRect(0.75, 0.75, 62.5, 62.5, 4)
    g.fill()
    g.fillStyle = '#faf7f1'
    g.beginPath()
    g.roundRect(1.3, 2.3, 61, 60.8, 4)
    g.fill()
    for (let i = 0; i < 52; i++) {
      g.fillStyle = i % 3 ? '#98805a0e' : '#fffefb86'
      g.beginPath()
      g.ellipse(2 + 60 * hash(i, 15), 2 + 60 * hash(10, i), 0.5 + hash(i, 77) * 1.7, 0.8, 0, 0, Math.PI * 2)
      g.fill()
    }
  } else if (name === 'redBrick') {
    // Bake the clay colour here so tinting the bricks leaves the mortar light.
    rect(0, 0, 64, 64, '#ebba97')
    for (let j = 0; j < 4; j++)
      for (let i = -1; i < 2; i++) {
        const x = (j % 2) * 16 + i * 32
        rect(x, j * 16, 31, 15, festive.red)
        rect(x, j * 16, 31, 1, '#eb8463')
        rect(x, j * 16 + 1, 31, 14, 'rgba(103,40,19,' + hash(j, i) * 0.26 + ')')
      }
    for (let i = 0; i < 164; i++) rect(hash(i, 15) * 64, hash(i, 4) * 64, 2, 1, '#ffb99126')
  } else if (name === 'cotton') {
    for (let j = 0; j < 180; j++) {
      g.fillStyle = j % 3 ? '#b0bde015' : '#ffffff60'
      g.beginPath()
      g.arc(64 * hash(j, 7), 64 * hash(8, j), hash(j, 26) * 5, 0, Math.PI * 2)
      g.fill()
    }
  } else if (name === 'brick' || name === 'stone') {
    for (let j = 0; j < 4; j++) {
      rect(0, j * 16, 64, 2, '#9f9386')
      for (let i = 0; i < 3; i++) {
        const x = (j % 2) * 16 + 32 * i - 32
        rect(x, j * 16 + 2, 2, 14, '#9f9386')
        rect(x + 2, j * 16 + 2, 30, 2, '#fff9eb')
        rect(x + 2, j * 16 + 4, 30, 12, 'rgba(90,52,27,' + hash(j + 2, i) * 0.24 + ')')
      }
    }
  } else if (name === 'leaf' || name === 'grass') {
    for (let j = 0; j < (name === 'leaf' ? 46 : 14); j++) {
      let x = Math.floor(hash(j, 15) * 15) * 4,
        y = Math.floor(hash(3, j) * 15) * 4
      rect(x, y, 4 + (j % 3) * 2, 4, name === 'leaf' ? '#427b3542' : '#42772821')
      rect(x + 3, y - 4, 4, 4, '#feffd7')
    }
  } else if (name === 'rock') {
    for (let j = 0; j < 28; j++) rect(hash(j + 4, 16) * 60, hash(j + 33, 8) * 60, 3 + (j % 8), 5, '#6050382e')
  } else if (name === 'tile') {
    for (let i = 0; i < 4; i++) {
      rect(i * 16, 0, 2, 64, '#a45f403c')
      rect(i * 16 + 2, 0, 3, 64, '#fff8de')
      rect(0, i * 16, 64, 1, '#ecb682')
    }
  } else if (name === 'pond') {
    for (let j = 0; j < 6; j++)
      rect(hash(j, 8) * 54, hash(j + 33, 3) * 64, hash(j, 4) * 14 + 4, 1.7, '#96e7fc')
  }
  const texture = new T.CanvasTexture(c)
  texture.colorSpace = T.SRGBColorSpace
  texture.magFilter = T.LinearFilter
  texture.anisotropy = 4
  return texture
}
const materials = new Map<string, T.Material>()
function material(kind: string) {
  if (!materials.has(kind) && kind === 'glassPane')
    materials.set(kind, new T.MeshBasicMaterial({ transparent: true, opacity: 0.36, depthWrite: false }))
  if (!materials.has(kind) && kind === 'shadow') materials.set(kind, contactMaterial())
  if (!materials.has(kind) && ['crown', 'bud', 'trunk', 'pine', 'blade'].includes(kind))
    materials.set(
      kind,
      new T.MeshLambertMaterial({
        vertexColors: true,
        map: kind === 'trunk' || kind === 'crown' ? paint(kind) : null,
      }),
    )
  if (!materials.has(kind))
    materials.set(
      kind,
      kind === 'lit'
        ? new T.MeshBasicMaterial()
        : new T.MeshLambertMaterial({
            map: ['plain', 'grid'].includes(kind) ? null : paint(kind),
            side: kind === 'tile' ? T.DoubleSide : T.FrontSide,
          }),
    )
  return materials.get(kind)!
}
const lightcol = (color: string, v: number) => new T.Color(color).multiplyScalar(v)
type Entry = { m: T.Matrix4; c: T.Color; hit?: Block }
export class Batch {
  constructor(private winter = false) {}
  supports?: Map<string, number>
  store = new Map<string, Entry[]>()
  origin = new T.Matrix4()
  hit?: Block
  add(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string | T.Color,
    tex = 'plain',
    tilt = 0,
    slope: boolean | 'hip' | 'valley' = false,
  ) {
    const m = new T.Matrix4()
      .makeRotationX(tilt)
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z)
    const k = tex + ':' + (slope === true ? 'ramp' : slope || (forms[tex] ? tex : 'cube'))
    if (!this.store.has(k)) this.store.set(k, [])
    this.store
      .get(k)!
      .push({ m: m.premultiply(this.origin), c: typeof c === 'string' ? new T.Color(c) : c, hit: this.hit })
  }
  form(
    tex: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    col: string | T.Color,
    angle = 0,
    tilt = 0,
  ) {
    const m = new T.Matrix4()
      .makeRotationY(angle)
      .multiply(new T.Matrix4().makeRotationX(tilt))
      .scale(new T.Vector3(w, h, d))
      .setPosition(x, y, z)
    const k = tex + ':' + tex
    if (!this.store.has(k)) this.store.set(k, [])
    this.store.get(k)!.push({
      m: m.premultiply(this.origin),
      c: typeof col === 'string' ? new T.Color(col) : col,
      hit: this.hit,
    })
  }
  draw(b: Block, night = false, icon = false, target = b) {
    const { x, y, z, id, r } = b,
      it = catalog[id],
      kind = it.kind,
      col = b.tint || it.color
    const [width, , depth] = size(id, r),
      [w, h, d] = it.size
    this.origin.makeRotationY((-r * Math.PI) / 2).setPosition(x + width * 0.5, y, z + depth * 0.5)
    this.hit = target
    const add = this.add.bind(this),
      timber = '#825134',
      dark = '#563b29',
      gold = '#ffca64'
    const lit = night ? 'lit' : 'plain'
    const post = (a: number, v: number, l: number, c: string) => add(a, l / 2, v, 0.14, l, 0.14, c)
    if (
      !icon &&
      id !== 2105 &&
      [
        'tree',
        'flower',
        'bush',
        'pot',
        'table',
        'bed',
        'chair',
        'light',
        'bench',
        'kit',
        'fence',
        'fireplace',
      ].includes(kind)
    ) {
      const amount = kind === 'tree' ? 2.9 : kind === 'bush' || kind === 'flower' ? 1.47 : 1.23
      add(0, 0.013, 0, w * amount, 1, d * amount, '#ffffff', 'shadow')
    }
    // Keep the original functional kind for placement, even with a dedicated mesh.
    const shapeKind = [1106, 1414, 1522, 1858, 666, 2060, 530, 1384, 1628].includes(id)
      ? 'coastal'
      : id === 1589 || id === 1799 || id === 1381
        ? 'dining'
        : kind
    switch (shapeKind) {
      case 'dining':
        drawInterior(this, id, col, night)
        break
      case 'coastal':
        drawCoast(this, id, col, night)
        break
      case 'brick':
        if (id === 1105 && col === festive.red) add(0, 0.5, 0, 1, 1, 1, '#ffffff', 'redBrick')
        else add(0, 0.5, 0, 1, 1, 1, col, kind)
        break
      case 'grass':
        add(0, 0.365, 0, 1, 0.73, 1, '#e0bc8d', 'loam')
        add(0, 0.855, 0, 1.006, 0.29, 1.006, col, 'grass')
        for (let i = 0; i < 5; i++) {
          add(-0.4 + i * 0.2, 0.69, 0.5, 0.2, 0.12 + hash(i, 1) * 0.18, 0.013, col)
          add(0.5, 0.69, -0.4 + i * 0.2, 0.013, 0.14 + hash(i, 6) * 0.16, 0.2, col)
        }
        break
      case 'log':
        add(0, 0.5, 0, 1, 1, 1, col, 'soil')
        for (let i = 0; i < 4; i++) {
          add(0.5, 0.5, -0.42 + i * 0.26, 0.014, 1, 0.05, timber)
          add(-0.42 + i * 0.26, 0.5, 0.5, 0.05, 1, 0.014, timber)
        }
        add(0, 1, 0, 0.83, 0.016, 0.83, '#dfac68')
        add(0, 1.01, 0, 0.57, 0.012, 0.57, '#b88249')
        break
      case 'roof':
        if (id === 457 || id === 1391) {
          add(0, 0.58, 0, 1, 0.13, 1.14, col, 'plain', 0.54)
          for (let i = 0; i < 4; i++) this.form('bud', i * 0.25 - 0.375, 0.265, 0.444, 0.267, 0.33, 0.21, col)
          break
        }
        if (id === 455 || id === 456) {
          add(0, 0.5, 0, 1, 1, 1, col, 'scales', 0, id === 455 ? 'hip' : 'valley')
          break
        }
        add(0, 0.5, 0, 1, 1, 1, col, id === 454 ? 'scales' : 'tile', 0, true)
        if (id === 1409 || id === 1977 || icon)
          for (let i = 0; i < 4; i++)
            add(-0.43 + i * 0.25, 0.518, 0, 0.055, 0.065, 1.41, lightcol(col, 1.16), 'plain', Math.PI / 4)
        add(0, 0.039, 0.5, 1, 0.1, 0.08, lightcol(col, 0.78))
        for (let i = 0; i < 4; i++)
          this.form('bud', i * 0.25 - 0.375, 0.067, 0.484, 0.242, 0.106, 0.146, lightcol(col, 1.075))
        break
      case 'ridge':
        add(0, 0.378, 0, 1, 0.75, 1, col, 'tile')
        for (let i = 0; i < 4; i++) this.form('bud', i * 0.25 - 0.375, 0.75, 0, 0.28, 0.33, 1.28, col)
        break
      case 'stair':
        for (let i = 0; i < 4; i++)
          add(0, (i + 1) / 8, 0.375 - 0.25 * i, 1, (i + 1) / 4, 0.25, col, id === 1405 ? 'wood' : 'rock')
        break
      case 'ladder':
        post(0.34, 0, 1, col)
        post(-0.34, 0, 1, col)
        for (let i = 0; i < 3; i++) add(0, i / 3 + 0.12, 0, 0.7, 0.1, 0.1, col)
        break
      case 'window':
      case 'door': {
        const door = kind === 'door',
          frame = door ? dark : id === 1859 && b.tint ? col : timber
        const t = door ? 0.28 : 0.16
        add(
          0,
          h / 2,
          0,
          w - 0.16,
          h - 0.12,
          t,
          door ? col : night ? '#ffda80' : it.color,
          door ? 'wood' : lit,
        )
        if (!door && !night)
          for (let j of [-1, 1]) add(-0.19, h * 0.74, j * 0.087, 0.22, 0.05, 0.016, '#e2f9ff')
        for (let a of [-1, 1]) {
          add(a * (w / 2 - 0.071), h / 2, 0, 0.142, h, 0.33, frame)
          add(0, a * (h / 2 - 0.063) + h / 2, 0, w, 0.126, 0.34, frame)
          if (!door) {
            add(0, h / 2, a * 0.1, 0.069, h, 0.08, frame)
            add(0, h / 2, a * 0.1, w, 0.069, 0.08, frame)
            add(0, 0.03, a * 0.22, w, 0.1, 0.26, id === 1859 && b.tint ? col : '#ad7041')
          } else {
            add(0, h * 0.73, a * 0.145, 0.52, 0.49, 0.045, night ? '#ffcd65' : '#bde6e0', lit)
            add(0, h * 0.73, a * 0.177, 0.05, 0.5, 0.04, frame)
            this.form('bud', 0.25, 0.86, a * 0.185, 0.132, 0.132, 0.112, gold)
          }
        }
        break
      }
      case 'fence':
        for (let a of [-0.41, 0.41]) {
          post(a, 0, 0.9, col)
          add(a, 0.905, 0, 0.225, 0.07, 0.22, lightcol(col, 1.15))
        }
        for (let a of [0.28, 0.65]) add(0, a, 0.012, 1, 0.133, 0.096, col)
        break
      case 'tree': {
        const pine = id === 1229,
          palm = id === 1235,
          shape = this.form.bind(this)
        const tone = hash(x, z)
        const s = (icon ? 0.82 : 1.055) * (0.94 + 0.11 * tone)
        shape('trunk', 0, h * 0.265, 0, 0.51, h * 0.53, 0.51, '#9b6038')
        if (pine) {
          for (let j = 0; j < 4; j++) {
            const a = 2.65 - j * 0.45
            shape(
              'pine',
              0,
              1.58 + j * 0.59,
              0,
              a * s,
              1.45,
              a * s,
              ['#20475b', '#265868', '#227472', '#398c78'][j],
              j,
            )
            if (this.winter) {
              // Surface snow is part of the winter example's lighting preview.
              for (let i = 0; i < 9; i++) {
                const dir = (i * Math.PI * 2) / 9 + j
                const patch = hash(i + x, j + z)
                const radius = a * s * (0.39 - patch * 0.12)
                this.form(
                  'bud',
                  radius * Math.sin(dir),
                  1.22 + j * 0.59 + patch * 0.32,
                  radius * Math.cos(dir),
                  a * (0.18 + 0.2 * patch),
                  0.16,
                  a * 0.25,
                  '#f2f7ff',
                  dir,
                  0.85,
                )
              }
              if (j === 3) shape('pine', 0, 3.82, 0, 0.49 * s, 0.62, 0.49 * s, '#f5fbff', j)
            }
          }
        } else if (palm) {
          for (let i = 0; i < 10; i++) {
            const a = i * 0.628
            shape(
              'blade',
              Math.sin(a) * 0.77,
              2.41 + (i % 2) * 0.23,
              Math.cos(a) * 0.77,
              0.69,
              1.93,
              0.21,
              i % 2 ? '#8cca42' : '#40934d',
              a,
              1.38 + (i % 2) * 0.27,
            )
          }
        } else {
          shape('crown', 0, 1.93, 0, 2.55 * s, 2.18, 2.52 * s, tone > 0.6 ? '#93c963' : '#86c751', tone * 3)
          for (let i = 0; i < 8; i++) {
            const a = (i * Math.PI) / 4 + tone
            shape(
              'crown',
              Math.sin(a) * 0.76 * s,
              1.81 + Math.sin(i * 4) * 0.09,
              Math.cos(a) * 0.76 * s,
              1.24 * s,
              1.48,
              1.25 * s,
              '#8ac34f',
              a,
            )
          }
          shape('crown', 0, 2.39, 0, 2.29 * s, 1.56, 2.24 * s, '#aece47', tone)
          for (let i = 0; i < 5; i++) {
            const a = i * 1.27 + tone * 5,
              u = Math.sin(a) * s * 1.28,
              v = Math.cos(a) * s * 1.28,
              l = 1.8 + (i % 3) * 0.27
            shape('bud', u, l, v, 0.33, 0.32, 0.33, '#f64b30')
            shape('blade', u + 0.058, l + 0.18, v, 0.15, 0.22, 0.09, '#a5d94c', 1.57, 0.9)
          }
        }
        break
      }
      case 'lily':
        this.form('bud', 0, 0.04, 0, 0.91, 0.08, 0.83, col)
        break
      case 'pot':
      case 'bush':
      case 'flower': {
        const v = kind === 'pot' ? 0.38 : 0,
          bush = kind === 'bush'
        if (v) {
          this.form('trunk', 0, 0.18, 0, 0.51, 0.36, 0.51, '#cf7951', 0, Math.PI)
          add(0, 0.35, 0, 0.59, 0.084, 0.59, '#ecab78')
        }
        for (let i = 0; i < (bush ? 15 : 9); i++) {
          const dir = i * 2.4,
            dist = i % 3 === 0 ? 0.14 : 0.31
          const length = bush ? 0.58 + 0.24 * hash(i, x) : 0.36 + 0.14 * hash(i, z)
          this.form(
            'blade',
            Math.sin(dir) * dist,
            v + length * 0.4,
            Math.cos(dir) * dist,
            bush ? 0.32 : 0.37,
            length,
            0.22,
            i % 3 ? '#69c660' : '#46ab64',
            dir,
            dist + 0.18,
          )
        }
        if (!bush)
          for (let i = 0; i < 4; i++) {
            const j = (i * Math.PI) / 2 + 0.4 + x * 0.65,
              u = Math.sin(j) * 0.295,
              o = Math.cos(j) * 0.295,
              l = 0.44 + v + hash(i, z) * 0.17
            this.form('bud', u, l + 0.03, o, 0.15, 0.1, 0.15, '#ffbe34')
            for (let k = 0; k < 5; k++) {
              const a = k * Math.PI * 0.4
              this.form(
                'bud',
                u + Math.sin(a) * 0.112,
                l,
                o + Math.cos(a) * 0.112,
                0.152,
                0.095,
                0.186,
                v ? (i % 2 ? '#ffecd5' : '#ff7389') : col,
                a,
                -0.36,
              )
            }
          }
        break
      }
      case 'vine':
        for (let i = -4; i <= 4; i++) {
          const y = 0.36 + i * i * 0.021
          this.form('bud', i / 9, y, -0.44, 0.19, 0.07, 0.08, '#536334')
          this.form(
            'blade',
            i / 9,
            y + (i % 2 ? 0.07 : -0.06),
            -0.38,
            0.18,
            0.32,
            0.14,
            i % 2 ? '#73a045' : '#338047',
            i,
            i % 2 ? 0.4 : 2.7,
          )
        }
        break
      case 'cake':
        add(0, 0.035, 0, 0.88, 0.07, 0.88, '#fae7d6', 'disc')
        add(0, 0.22, 0, 0.7, 0.37, 0.7, col, 'disc')
        add(0, 0.25, 0, 0.71, 0.09, 0.71, '#b3e0d7', 'disc')
        add(0, 0.43, 0, 0.72, 0.14, 0.72, '#fff0ce', 'disc')
        for (let i = 0; i < 12; i++) {
          const a = (Math.PI * i) / 6
          this.form('bud', 0.29 * Math.sin(a), 0.42, 0.29 * Math.cos(a), 0.17, 0.22, 0.17, '#fff0ce')
        }
        for (const side of [-1, 1]) this.form('bud', 0.15 * side, 0.6, 0, 0.26, 0.29, 0.19, '#ff6679')
        this.form('bud', 0, 0.56, 0.04, 0.17, 0.14, 0.16, '#ed445f')
        break
      case 'fireplace':
        add(0, 0.96, -0.19, 1.84, 1.86, 0.52, dark)
        for (const side of [-1, 1]) add(0.74 * side, 1, 0.04, 0.41, 1.78, 0.81, col, 'stone')
        add(0, 1.56, 0.2, 1.86, 0.55, 0.52, col, 'stone')
        add(0, 0.15, 0, 1.96, 0.3, 1, col, 'stone')
        add(0, 1.91, 0, 2, 0.18, 1, timber, 'wood')
        for (let i = -2; i <= 2; i++) {
          const h = 0.78 - Math.abs(i) * 0.18
          add(i * 0.18, 0.35 + h / 2, 0.22, 0.18, h, 0.16, '#ff6b27', 'lit')
          add(i * 0.18, 0.35 + h / 4, 0.27, 0.18, h / 2, 0.14, '#ffe291', 'lit')
          this.form('trunk', i * 0.187, 0.39, 0.34, 0.19, 0.32, 0.18, timber, 0, Math.PI / 2)
        }
        break
      case 'light': {
        if (id === 2105) {
          add(0, 0.5, -0.32, 0.57, 0.6, 0.35, night ? '#ffeaab' : '#ffe09d', lit)
          for (const y of [0.2, 0.8]) add(0, y, -0.31, 0.63, 0.065, 0.38, col)
          break
        }
        const l = h - 0.64
        add(0, 0.09, 0, 0.42, 0.18, 0.42, col)
        add(0, l / 2, 0, 0.125, l, 0.125, col)
        add(0, l, 0, 0.52, 0.09, 0.52, col)
        add(0, l + 0.26, 0, 0.4, 0.48, 0.4, night ? '#ffdf82' : '#ffd068', lit)
        for (let a of [-0.204, 0.204])
          for (let v of [-0.204, 0.204]) add(a, l + 0.25, v, 0.04, 0.5, 0.04, col)
        add(0, l + 0.52, 0, 0.62, 0.12, 0.62, col)
        add(0, l + 0.63, 0, 0.32, 0.12, 0.32, col)
        break
      }
      case 'chair':
      case 'bench':
      case 'table':
      case 'bed':
        for (let a of [-1, 1])
          for (let v of [-1, 1])
            post(a * (w / 2 - 0.2), v * (d / 2 - 0.2), kind === 'table' ? 0.74 : 0.44, timber)
        add(0, kind === 'table' ? 0.78 : 0.45, 0, w - 0.11, 0.15, d - 0.12, col, 'wood')
        if (kind === 'bed') {
          add(0, 0.61, 0, w - 0.16, 0.23, d - 0.16, '#fff2d3')
          add(0, 0.71, 0.29, w - 0.15, 0.16, d - 0.65, col)
          add(0, 0.76, -0.65, w - 0.48, 0.14, 0.43, 'white')
        } else if (id === 466) {
          add(0, 0.86, 0, 1.8, 0.018, 1.8, gold)
          add(0, 0.87, 0, 1.74, 0.022, 1.74, lightcol(col, 1.3))
        } else if (kind !== 'table' && id !== 1339) add(0, 0.73, -0.35, w - 0.1, 0.49, 0.13, col)
        break
      case 'chest':
        add(0, 0.42, 0, 0.95, 0.8, 0.86, col, 'wood')
        add(0, 0.61, 0, 0.98, 0.085, 0.9, dark)
        add(0, 0.58, 0.46, 0.19, 0.24, 0.04, gold)
        break
      case 'kit':
        add(0, h * 0.35, 0, w, h * 0.7, d, '#f2d49a', 'wood')
        for (let i = 0; i < 3; i++)
          add(0, h * (0.74 + i * 0.1), 0, w + 0.18, h * 0.15, d * (1 - i * 0.28) + 0.2, col, 'leaf')
        add(0, h * 0.29, d / 2, w * 0.26, h * 0.58, 0.18, timber)
        for (let a of [-1, 1]) add(a * w * 0.32, h * 0.46, d / 2, 0.45, 0.5, 0.18, gold, lit)
        break
      default:
        add(
          0,
          h / 2,
          0,
          w,
          h,
          d,
          col,
          kind === 'plaster' || kind === 'paper' ? 'plain' : id === 1044 ? 'paver' : kind,
        )
    }
    this.origin.identity()
    this.hit = undefined
  }
  build(group: T.Group, shadows = true) {
    for (const [key, data] of this.store) {
      const [kind, form] = key.split(':')
      const mesh = new T.InstancedMesh(forms[form], material(kind), data.length)
      const targets: (Block | undefined)[] = []
      data.forEach(({ m, c, hit }, idx) => {
        mesh.setMatrixAt(idx, m)
        mesh.setColorAt(idx, c)
        targets.push(hit)
      })
      mesh.userData.targets = targets
      mesh.castShadow = shadows && kind !== 'shadow' && kind !== 'glassPane'
      mesh.receiveShadow = kind !== 'shadow'
      if (kind === 'shadow') mesh.raycast = () => {}
      group.add(mesh)
    }
  }
}
export function release(group: T.Object3D) {
  group.traverse((o) => {
    if (o instanceof T.InstancedMesh) o.dispose()
    else if (o instanceof T.LineSegments || o instanceof T.Mesh) {
      o.geometry.dispose()
      o.material.dispose()
    }
  })
  group.clear()
}
export function lighting(scene: T.Scene) {
  const sun = new T.DirectionalLight(0xfff3d5, 2.25),
    sky = new T.HemisphereLight(0xfffaff, 0xffe5de, 1.82)
  sun.position.set(-6, 12, 7)
  scene.add(sun, sun.target, sky)
  return { sun, sky }
}
const icons = new Map<number, string>()
export function preview(id: number) {
  if (icons.has(id)) return icons.get(id)
  const it = catalog[id]
  try {
    const draw = (iconRender ??= new T.WebGLRenderer({
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    }))
    draw.setSize(144, 144)
    const scene = new T.Scene(),
      group = new T.Group()
    lighting(scene)
    scene.add(group)
    const batch = new Batch()
    batch.draw({ x: 0, z: 0, y: 0, id, r: 0 }, false, true)
    batch.build(group)
    const bbox = new T.Box3().setFromObject(group),
      c = bbox.getCenter(new T.Vector3()),
      v = bbox.getSize(new T.Vector3())
    const r = Math.max(v.y * 0.58 + (v.x + v.z) * 0.154, (v.x + v.z) * 0.404, 0.65)
    const cam = new T.OrthographicCamera(-r, r, r, -r, 0.01, 80)
    cam.position.copy(c).add(new T.Vector3(6, 5.85, 9))
    cam.lookAt(c)
    draw.render(scene, cam)
    const url = draw.domElement.toDataURL()
    release(group)
    icons.set(id, url)
    return url
  } catch {
    return (
      'data:image/svg+xml,' +
      encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60"><rect rx="10" x="6" y="6" width="48" height="48" fill="' +
          it.color +
          '"/></svg>',
      )
    )
  }
}
let iconRender: T.WebGLRenderer | undefined
export function tintGround(id: number, x: number, z: number) {
  return lightcol(colorOf(id), 0.928 + hash(x, z) * 0.13)
}
