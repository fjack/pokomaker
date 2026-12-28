import * as T from 'three'
import type { Batch } from './art'
const lightcol = (c: string, factor: number) => new T.Color(c).multiplyScalar(factor)

// Geometry is built from the planner's editable pieces. No game meshes,
// artwork, frame captures or external dependencies are needed for the preset.
export function drawCoast(b: Batch, id: number, col: string, night: boolean) {
  const add = b.add.bind(b),
    form = b.form.bind(b)
  const milk = '#faf4eb',
    metal = '#625552',
    gold = '#f3b963',
    green = '#78a65b'
  const tilt = (angle: number) => b.origin.multiply(new T.Matrix4().makeRotationY(angle))
  const disk = (x: number, y: number, z: number, w: number, h: number, c: string) =>
    add(x, y, z, w, h, w, c, 'disc')
  const ball = (x: number, y: number, z: number, s: number, c: string) => form('bud', x, y, z, s, s, s, c)
  if (id === 1106) {
    add(0, 0.5, 0, 1, 1, 1, col, 'siding')
  } else if (id === 1858 || id === 666 || id === 2060) {
    const door = id === 2060,
      diag = id === 666
    if (diag) tilt(Math.PI / 4)
    const w = diag ? Math.SQRT2 : 1,
      h = door ? 2 : 1
    const frame = '#aaaeb4',
      z = diag ? 0 : 0.47
    add(0, h / 2, z, w - 0.03, h - 0.04, 0.023, night ? '#fff1b9' : '#a5d5ee', 'glassPane')
    for (const s of [-1, 1]) {
      add((s * (w - 0.036)) / 2, h / 2, z, 0.04, h, 0.063, frame)
      add(0, h / 2 + (s * (h - 0.04)) / 2, z, w, 0.042, 0.063, frame)
    }
    if (door) add(0.36, 0.86, z, 0.1, 0.24, 0.205, metal)
    else add(-w * 0.27, 0.76, z + 0.018, w * 0.23, 0.025, 0.01, '#defbff', 'glassPane')
  } else if (id === 1522) {
    add(0, 1.5, 0, 1.9, 3, 0.28, col)
    add(0, 1.68, 0, 1.24, 1.75, 0.33, night ? '#ffda7e' : '#739498', night ? 'lit' : 'plain')
    for (let k = 0; k < 12; k++) {
      const t = (Math.PI * k) / 6
      ball(0.42 * Math.sin(t), 2.15 + 0.34 * Math.cos(t), 0.17, 0.1, milk)
    }
    for (const s of [-1, 1]) {
      add(s * 0.92, 1.5, 0, 0.16, 3, 0.43, milk)
      add(s * 0.58, 1.68, 0.19, 0.06, 1.8, 0.06, milk)
      for (let i = 0; i < 3; i++) add(s * (0.12 + 0.13 * i), 1.4, 0.17, 0.05, 1.06, 0.05, milk)
    }
    for (const y of [0.17, 0.65, 2.67, 2.91]) add(0, y, 0.14, 1.62, 0.067, 0.11, milk)
    ball(-0.68, 1.09, 0.21, 0.15, gold)
  } else if (id === 530) {
    for (let i = 0; i < 4; i++) add(0, (i + 1) * 0.25 - 0.044, 0.375 - 0.25 * i, 1, 0.09, 0.262, col, 'wood')
    for (const s of [-1, 1]) add(s * 0.33, 0.438, 0, 0.084, 0.136, 1.32, col, 'plain', Math.PI / 4)
  } else if (id === 1414 || id === 1375) {
    for (let i = 0; i < 4; i++) add(0.25 * i - 0.375, 0.943, 0, 0.237, 0.114, 1, col, 'wood')
    for (const s of [-1, 1]) add(0, 0.836, s * 0.33, 1, 0.1, 0.108, lightcol(col, 0.83))
  } else if (id === 1384 || id === 1628) {
    const quay = id === 1384
    for (const x of [-0.46, 0.46]) {
      disk(x, 0.45, 0, 0.095, 0.9, col)
      disk(x, 0.88, 0, 0.138, 0.079, quay ? metal : col)
      if (!quay) ball(x, 0.96, 0, 0.112, col)
    }
    for (let i = 0; i < 11; i++) {
      const x = (i - 5) * 0.087
      add(
        x,
        quay ? 0.53 + x * x * 0.85 : 0.77 - x * x * 0.8,
        0,
        0.106,
        quay ? 0.046 : 0.067,
        0.055,
        quay ? metal : col,
      )
    }
    if (!quay) add(0, 0.24, 0, 1, 0.07, 0.07, col)
  } else if (id === 1410) {
    add(0, 0.49, -0.14, 0.98, 0.37, 0.61, '#e3dfcf')
    add(0, 0.65, -0.14, 1, 0.093, 0.67, milk)
    for (let i = 0; i < 5; i++) {
      const x = 0.177 * (i - 2)
      form('bud', x, 0.74, i % 2 ? -0.19 : 0.02, 0.35, 0.19, 0.44, i % 2 ? green : '#54a36f')
      ball(x, 0.87, i % 2 ? -0.15 : -0.01, 0.214, '#fff8d5')
      if (i === 3) form('blade', x, 0.47, 0.203, 0.11, 0.4, 0.08, green)
    }
  } else if (id === 2070) {
    add(0, 0.5, -0.4, 0.16, 1, 0.15, col)
    add(0, 0.9, 0, 0.16, 0.15, 1, col)
    add(0, 0.5, 0, 0.156, 0.136, 1.17, col, 'plain', -Math.PI / 4)
  } else if (id === 664) {
    add(0, 0.5, 0, 0.26, 1, 0.26, col)
    for (const h of [0.025, 0.975]) add(0, h, 0, 0.29, 0.05, 0.29, col)
  } else if (id === 1322 || id === 1323) {
    const k = id === 1323 ? 2 : 1
    for (let i = 0; i < 3; i++) {
      const x = i * 0.28 - 0.28
      form(
        'bud',
        x * k,
        k * (i === 1 ? 0.43 : 0.26),
        k * (i % 2 ? 0.12 : -0.12),
        k * 0.63,
        k * (i === 1 ? 1.03 : 0.68),
        k * 0.83,
        lightcol(col, 0.85 + i * 0.09),
        i,
        -0.41 + i * 0.34,
      )
    }
  } else if (id === 1404) {
    add(0, 0.5, 0, 0.116, 1, 0.83, col, 'wood')
    for (const y of [0.13, 0.87]) add(0, y, 0, 0.18, 0.1, 0.85, milk)
  } else if (id === 2085) {
    add(0, 0.089, 0.378, 1, 0.178, 0.244, col)
    add(0.378, 0.089, 0, 0.244, 0.178, 1, col)
  } else if (id === 1416) {
    form('bud', 0, 0.22, 0, 2, 0.46, 0.95, col)
    form('bud', 0, 0.33, 0, 1.86, 0.31, 0.86, '#edb46f')
    form('bud', 0, 0.39, 0, 1.76, 0.23, 0.77, '#83543f')
    for (const x of [-0.52, 0.52]) add(x, 0.5, 0, 0.2, 0.08, 0.72, '#e4a95d')
    tilt(0.46)
    add(0, 0.57, 0, 1.77, 0.06, 0.075, '#e8b364')
  } else if (id === 1374) {
    for (const x of [-0.32, 0.32]) add(x, 0.46, 0, 0.096, 0.94, 0.103, col, 'wood', -0.28)
    add(0, 0.59, 0.14, 0.85, 0.69, 0.11, col, 'wood', -0.28)
    add(0, 0.59, 0.184, 0.71, 0.54, 0.103, '#fff1c8', 'plain', -0.28)
    add(0, 0.945, 0.065, 0.97, 0.105, 0.34, '#b03c32')
    for (let k = 0; k < 4; k++)
      add(0, 0.71 - k * 0.089, 0.212 + k * 0.028, 0.46 - k * 0.033, 0.021, 0.018, metal)
  } else if (id === 443) {
    for (let i = 0; i < 20; i++)
      ball(
        0.37 * Math.sin((i * Math.PI) / 10),
        1 + 0.37 * Math.cos((i * Math.PI) / 10),
        -0.43,
        0.24,
        i % 5 < 2 ? col : milk,
      )
  } else if (id === 2078) {
    disk(0, 0.49, 0, 0.87, 0.95, col)
    for (let y of [0.15, 0.49, 0.84]) disk(0, y, 0, 0.92, 0.092, metal)
    disk(0, 0.96, 0, 0.72, 0.05, '#c5935b')
  } else if (id === 1425) {
    add(0, 0.48, 0, 0.95, 0.96, 0.95, col, 'wood')
    for (const x of [-0.4, 0.4]) add(x, 0.48, 0, 0.084, 0.98, 1, '#af7b4d')
  } else if (id === 1813) {
    add(0, 0.71, 0, 2.56, 0.18, 0.87, col, 'wood')
    for (let x of [-0.93, 0.93])
      for (let z of [-0.34, 0.34]) add(x, 0.35, z, 0.66, 0.14, 0.66, col, 'disc', Math.PI / 2)
    for (let i = 0; i < 12; i++) {
      const x = 0.21 * (i - 5.5)
      form('bud', x, 0.864, 0, 0.4, 0.21, 0.75, green)
      ball(x, 1.08, i % 2 ? 0.18 : -0.18, 0.29, i % 3 ? '#ff99af' : '#fff8db')
    }
  } else if (id === 1378) {
    for (let x of [-1.21, 1.21]) add(x, 1.4, 0, 0.31, 2.8, 0.4, metal)
    for (let i = 0; i < 16; i++) {
      const a = (Math.PI * i) / 8
      add(0, 1.49 + 1.25 * Math.cos(a), 1.01 * Math.sin(a), 2, 0.14, 0.4, col, 'wood', a)
    }
  } else if (id === 1379) {
    disk(0, 1.5, 0, 0.16, 3, milk)
    ball(0, 3, 0, 0.37, '#cc4a3b')
    for (let i = 0; i < 3; i++)
      for (let j = 1; j <= 6; j++) {
        const a = (i * 2 * Math.PI) / 3
        ball(j * 0.14 * Math.sin(a), 3 + j * 0.14 * Math.cos(a), 0.17, 0.2, j === 6 ? '#b63c2c' : milk)
      }
  } else if (id === 1396) {
    disk(0, 1.5, 0, 0.18, 3, col)
    for (let i = 0; i < 2; i++) add(0, 2.3 + i * 0.4, 0, 0.99, 0.1, 0.12, metal)
  } else {
    disk(0, 0.5, 0, 0.58, 1, col)
    disk(0, 0.85, 0, 0.83, 0.18, col)
  }
}
