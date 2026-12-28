import { Matrix4 } from 'three'
import type { Batch } from './art'

// A lid only opens over one of the four soup blocks, even if the blueprint
// is rotated, moved to a new origin, or placed at another elevation.
const soups: Record<number, string> = {
  1013: '#c76550',
  1197: '#c38a4a',
  1038: '#f7df97',
  1078: '#774232',
}

// Stylized planning meshes, all assembled in the same local axes as Batch.draw.
// Each component stays selectable as its own catalog item, even on stacked tables.
export function drawInterior(batch: Batch, id: number, col: string, night: boolean) {
  const add = batch.add.bind(batch),
    form = batch.form.bind(batch)
  const iron = '#363745',
    rim = '#827673',
    gold = '#dfac52',
    oak = '#683d2a'
  const ivory = '#fff0cf',
    milk = '#ede1d5',
    lemon = night ? '#ffda6a' : '#fff1ad'
  const light = night ? 'lit' : 'plain'
  const orb = (x: number, y: number, z: number, w: number, h: number, d: number, c: string) =>
    form('bud', x, y, z, w, h, d, c)
  const disc = (x: number, y: number, z: number, w: number, h: number, c: string) =>
    add(x, y, z, w, h, w, c, 'disc')
  const sides = [-1, 1]
  function legs(dx: number, dz: number, h: number, color: string) {
    for (const a of sides)
      for (const b of sides) {
        add(a * dx, h / 2, b * dz, 0.11, h, 0.11, color)
        add(a * dx, 0.055, b * dz, 0.13, 0.08, 0.13, gold)
      }
  }
  function leaves(y: number, height: number, radius: number, n: number) {
    for (let i = 0; i < n; i++) {
      const angle = i * 2.4
      form(
        'blade',
        radius * Math.sin(angle),
        y,
        radius * Math.cos(angle),
        0.25,
        height * (1 - 0.09 * (i % 3)),
        0.18,
        i % 2 ? '#59a048' : '#8fc75d',
        angle,
        0.58,
      )
    }
  }
  switch (id) {
    case 1589:
    case 1799: {
      const cabin = id === 1589,
        trim = cabin ? gold : oak
      add(0, 1, 0, 0.966, 1.99, 0.18, col, 'wood')
      for (const s of sides) {
        add(0.463 * s, 1, 0, 0.075, 2, 0.23, trim)
        add(0, 1 + 0.96 * s, 0, 0.97, 0.081, 0.23, trim)
        orb(0.322, 0.78, s * 0.167, 0.135, 0.135, 0.168, gold)
        if (cabin) {
          add(0, 1.53, s * 0.115, 0.63, 0.05, 0.426, gold, 'disc', Math.PI / 2)
          add(0, 1.53, s * 0.143, 0.544, 0.04, 0.35, '#23495b', 'disc', Math.PI / 2)
          add(0, 1.53, s * 0.168, 0.275, 0.034, 0.02, ivory)
          add(0.32, 0.67, s * 0.12, 0.11, 0.376, 0.063, gold)
        }
      }
      if (!cabin) {
        const origin = batch.origin.clone()
        for (const side of sides) {
          batch.origin.copy(origin).multiply(new Matrix4().makeTranslation(0, 1, 0))
          batch.origin.multiply(new Matrix4().makeRotationZ(side * 0.42))
          add(0, 0, 0, 0.088, 1.99, 0.22, trim)
        }
        batch.origin.copy(origin)
      }
      break
    }
    case 1730: // Recessed base of the protruding wall
      add(0, 0.25, 0, 1, 0.5, 0.88, col)
      add(0, 0.75, 0, 1, 0.5, 1, col)
      break
    case 1102:
      add(0, 0.5, 0, 0.98, 1, 0.98, col, 'wood')
      break
    case 1053:
      add(0, 0.5, 0, 1, 1, 1, col)
      for (const a of sides) {
        add(a * 0.498, 0.5, 0, 0.02, 0.86, 0.86, lemon, light)
        add(0, 0.5, a * 0.498, 0.86, 0.86, 0.02, lemon, light)
      }
      add(0, 1, 0, 0.86, 0.01, 0.86, lemon, light)
      break
    case 1013:
    case 1038:
    case 1078:
    case 1197:
      add(0, 0.5, 0, 1, 1, 1, col, 'rock')
      if (id === 1197)
        for (let i = 0; i < 6; i++)
          orb(0.3 * Math.cos(i * 1.2), 1, 0.25 * Math.sin(i), 0.17, 0.08, 0.15, i % 2 ? '#72ad69' : '#e8ac57')
      break
    case 1302:
      add(0, 0.55, 0, 0.999, 1.1, 0.999, col, 'brick')
      add(0, 1.34, 0, 0.98, 0.5, 0.94, '#d4ad88', 'brick')
      orb(0, 1.51, 0, 0.95, 0.69, 0.94, '#bd805c')
      add(0, 1.24, 0.48, 0.65, 0.54, 0.05, iron)
      add(0, 1.16, 0.51, 0.43, 0.27, 0.03, '#ff9534', 'lit')
      add(0, 1.85, -0.05, 0.38, 0.29, 0.38, col, 'brick')
      add(0, 1.999, -0.05, 0.23, 0.005, 0.23, iron)
      break
    case 1635: {
      add(0, 0.04, 0, 1, 0.08, 1, iron)
      disc(0, 0.085, 0, 0.87, 0.026, rim)
      // Four open covers in the serving line. The drink machine has a closed cap.
      const b = batch.hit
      const food = b && soups[batch.supports?.get([b.x, b.y - 1, b.z].join(',')) ?? 0]
      if (food) {
        add(0, 0.51, -0.428, 0.88, 0.085, 0.88, iron, 'disc', Math.PI / 2)
        for (const i of [-0.24, 0, 0.24]) {
          add(i, 0.53, -0.38, 0.04, i ? 0.69 : 0.86, 0.024, rim)
          add(0, 0.53 + i, -0.38, i ? 0.69 : 0.86, 0.04, 0.024, rim)
        }
        disc(0, 0.105, 0, 0.77, 0.045, food)
        for (let i = 0; i < 5; i++)
          orb(
            0.18 * Math.sin(i * 2),
            0.14,
            0.21 * Math.cos(i),
            0.16,
            0.08,
            0.15,
            i % 2 ? '#83b05e' : '#f4bf72',
          )
      } else {
        disc(0, 0.11, 0, 0.77, 0.04, iron)
        disc(0, 0.14, 0, 0.36, 0.04, rim)
      }
      break
    }
    case 1472:
      add(0, 0.08, 0, 1, 0.16, 1, col, 'wood')
      for (const side of sides) add(side * 0.45, 0.17, 0, 0.1, 0.04, 1, oak)
      break
    case 618:
      add(0, 0.045, 0, 0.58, 0.09, 0.45, col)
      add(0, 0.093, 0, 0.49, 0.01, 0.37, ivory, light)
      for (const z of [-0.09, 0, 0.09]) add(0, 0.101, z, 0.36, 0.01, 0.03, gold)
      break
    case 663:
      add(0, 0.5, 0, 1, 0.17, 0.17, col, 'wood')
      add(0, 0.49, 0, 0.17, 0.19, 1, col, 'wood')
      break
    case 2079:
      for (let i = 0; i < 5; i++) {
        const y = 0.1 + 0.2 * i
        for (const a of sides) add(i % 2 ? 0 : 0.041 * a, y, i % 2 ? 0.041 * a : 0, 0.036, 0.22, 0.036, iron)
        add(0, y + 0.09, 0, 0.11, 0.03, 0.11, iron)
      }
      break
    case 1209:
      orb(0, 0.41, 0, 0.99, 0.8, 0.99, col)
      leaves(0.47, 0.63, 0.26, 9)
      break
    case 776:
    case 1203:
      for (const side of sides) {
        const n = side > 0 ? 4 : 5
        add(side * 0.16, 0.79, 0, 0.031, 1.52, 0.031, '#5f9b46')
        for (let i = 0; i < n; i++) {
          const t = 0.96 - i * 0.2
          form(
            'blade',
            side * (0.15 + 0.08 * Math.sin(i * 3)),
            t,
            0.1 * Math.cos(i),
            0.27,
            0.35,
            0.2,
            i % 3 ? col : '#6ab555',
            i,
            0.7,
          )
          if (id === 776) orb(side * 0.15, t - 0.12, 0.12, 0.19, 0.19, 0.19, ivory)
        }
      }
      break
    case 1530:
    case 1770:
      disc(0, 0.23, 0, 0.61, 0.46, '#b37847')
      disc(0, 0.43, 0, 0.74, 0.12, '#d69461')
      disc(0, 0.5, 0, 0.55, 0.055, oak)
      if (id === 1530) {
        add(0, 1.08, 0, 0.09, 1.18, 0.09, '#6f8737')
        leaves(1.14, 0.65, 0.19, 6)
        leaves(1.69, 0.58, 0.21, 8)
      } else leaves(0.76, 0.58, 0.22, 9)
      break
    case 1853:
      add(0, 0.16, -0.1, 1, 0.09, 0.68, col, 'wood')
      for (let i = 0; i < 4; i++) {
        const x = (i - 1.5) * 0.223,
          h = 0.28 + (i % 3) * 0.08
        disc(x, 0.2 + h / 2, 0.08, 0.19, h, [ivory, '#a3483e', '#688e68', milk][i])
        disc(x, 0.22 + h, 0.08, 0.14, 0.06, gold)
      }
      break
    case 1325:
      add(0, 0.12, 0, 0.88, 0.24, 0.59, col)
      add(0, 0.35, -0.04, 0.72, 0.3, 0.44, '#e3e2d6', 'plain', -0.23)
      add(0, 0.58, -0.18, 0.57, 0.23, 0.17, iron)
      for (const side of sides) add(0, 0.58, -0.18 + side * 0.09, 0.46, 0.13, 0.02, '#78edec', 'lit')
      break
    case 1849:
      add(0, 0.47, 0, 0.96, 0.84, 0.93, col)
      add(0, 0.12, 0, 1, 0.08, 0.99, gold)
      add(0, 0.67, 0.47, 0.67, 0.19, 0.025, iron)
      add(0, 0.67, 0.49, 0.48, 0.12, 0.022, '#7df4f0', 'lit')
      for (const side of sides) add(side * 0.27, 0.33, 0.48, 0.14, 0.14, 0.065, iron)
      disc(0, 0.93, 0, 0.6, 0.13, gold)
      break
    case 1640:
    case 1639:
      add(0, 0.4, 0, 1, 0.8, 1, col)
      add(0, 0.84, 0, 1, 0.08, 1, '#c4b8ab')
      if (id === 1639) {
        add(0, 0.923, 0, 0.94, 0.088, 0.94, iron)
        disc(0, 0.975, 0, 0.63, 0.05, rim)
        for (const side of sides) add(side * 0.28, 0.63, 0.51, 0.13, 0.13, 0.07, iron)
      } else {
        add(0, 0.893, 0, 0.73, 0.027, 0.7, '#7f979d')
        disc(0, 0.92, 0, 0.16, 0.02, iron)
        const b = batch.hit
        const machine = b && batch.supports?.get([b.x, b.y + 1, b.z].join(',')) === 1849
        if (!machine) {
          add(0, 1.075, -0.37, 0.075, 0.4, 0.075, '#c7cacf')
          add(0, 1.26, -0.22, 0.07, 0.08, 0.35, '#c7cacf')
          add(0, 1.21, -0.06, 0.07, 0.15, 0.07, '#c7cacf')
        }
      }
      break
    case 1301:
      add(0, 0.065, 0, 0.86, 0.13, 0.62, col, 'wood')
      break
    case 1303:
    case 1304:
      disc(0, 0.11, 0, 0.71, 0.21, col)
      if (id === 1303) {
        disc(0, 0.27, 0, 0.71, 0.19, ivory)
        disc(0, 0.4, 0, 0.17, 0.1, oak)
      } else {
        disc(0, 0.222, 0, 0.6, 0.035, ivory)
        add(0.38, 0.15, 0, 0.39, 0.09, 0.11, oak)
      }
      break
    case 1501:
    case 1650:
      legs(0.86, 0.36, 0.85, id === 1501 ? oak : '#abbac4')
      add(0, 0.92, 0, 2, 0.16, 1, col, id === 1501 ? 'wood' : 'plain')
      if (id === 1501)
        for (const side of sides) {
          add(side * 0.925, 1, 0, 0.016, 0.01, 1, gold)
          add(0, 0.88, side * 0.499, 1.95, 0.03, 0.02, gold)
        }
      break
    case 1623:
    case 459:
      legs(0.38, 0.38, 0.82, gold)
      add(0, 0.91, 0, 0.97, 0.18, 0.97, id === 1623 ? col : '#ded3b9')
      if (id === 1623) add(0, 0.26, 0, 0.91, 0.09, 0.9, col)
      else disc(0, 0.999, 0, 0.73, 0.021, '#8dc8c8')
      break
    case 1511:
    case 1654:
      legs(0.78, 0.29, 0.22, oak)
      add(0, 0.28, 0, 1.88, 0.25, 0.91, id === 1511 ? oak : col)
      for (const s of sides) {
        orb(s * 0.415, 0.48, 0, 0.96, 0.29, 0.83, col)
        orb(s * 0.415, 0.76, -0.31, 1.01, 0.65, 0.32, col)
        add(s * 0.9, 0.5, 0, 0.13, 0.41, 0.84, id === 1511 ? oak : col)
        if (id === 1511) {
          add(s * 0.89, 0.7, 0, 0.14, 0.042, 0.87, gold)
          for (let i = 0; i < 4; i++) orb(s * (i + 0.5) * 0.207, 0.78, -0.145, 0.07, 0.085, 0.06, gold)
        }
      }
      break
    case 1510:
      legs(0.84, 0.85, 0.52, oak)
      add(0, 0.41, 0, 1.93, 0.23, 1.92, oak, 'wood')
      add(0, 0.61, 0, 1.87, 0.23, 1.89, ivory)
      add(0, 0.71, 0.24, 1.89, 0.18, 1.38, col)
      add(0, 0.81, 0.64, 1.89, 0.018, 0.069, gold)
      for (const side of sides) orb(side * 0.46, 0.79, -0.68, 0.88, 0.29, 0.48, milk)
      break
    case 1652:
      disc(0, 0.25, 0, 1.97, 0.5, col)
      for (let i = 0; i < 6; i++)
        orb(
          0.73 * Math.cos((i * Math.PI) / 5),
          0.58,
          -0.73 * Math.sin((i * Math.PI) / 5),
          0.5,
          0.62,
          0.5,
          '#a4d8ca',
        )
      for (const i of [-1, 0, 1])
        for (const j of [-1, 0, 1]) orb(i * 0.45, 0.53, j * 0.45, 0.62, 0.31, 0.62, '#f1debc')
      break
    case 1552:
      disc(0, 0.07, 0, 0.63, 0.11, iron)
      disc(0, 0.3, 0, 0.15, 0.38, rim)
      add(0, 0.49, 0, 0.74, 0.15, 0.74, col)
      add(0, 0.79, -0.32, 0.71, 0.55, 0.17, col, 'plain', -0.15)
      add(0, 0.92, -0.32, 0.32, 0.07, 0.25, iron)
      break
    case 1553:
      add(0, 0.5, 0, 0.97, 1, 0.97, col)
      add(0, 0.46, 0.485, 0.84, 0.8, 0.03, '#47516a')
      add(0, 0.1, 0.502, 0.82, 0.05, 0.015, '#7cf8ee', 'lit')
      break
    case 1676:
      add(-0.25, 0.52, -0.16, 1.32, 0.81, 0.15, col)
      add(-0.25, 0.52, -0.08, 1.21, 0.68, 0.02, '#75dfed', 'lit')
      add(-0.25, 0.032, 0.24, 1.05, 0.06, 0.33, '#abb5cb')
      for (let i = 0; i < 7; i++) add(-0.69 + i * 0.145, 0.071, 0.24, 0.04, 0.025, 0.23, '#f3a2db')
      add(0.73, 0.44, 0, 0.48, 0.88, 0.7, col)
      for (const side of sides)
        add(
          0.73,
          0.44 + side * 0.18,
          0.35,
          0.32,
          0.04,
          0.32,
          side > 0 ? '#f294cf' : '#73e6eb',
          'disc',
          Math.PI / 2,
        )
      break
    case 605:
      disc(0, 0.5, 0, 0.19, 1, col)
      disc(0, 0.5, 0, 0.21, 0.61, lemon)
      break
    case 1381:
      disc(0, 0.1, 0, 0.62, 0.15, iron)
      for (const side of sides) add(side * 0.294, 0.32, 0, 0.07, 0.51, 0.08, rim)
      add(0, 0.51, 0, 0.57, 0.64, 0.57, col, 'disc', Math.PI / 2)
      add(0, 0.51, 0.33, 0.49, 0.027, 0.49, lemon, 'disc', Math.PI / 2)
      break
    case 1380:
      for (const i of [-1, 0, 1]) {
        const y = 0.6 + Math.abs(i) * 0.09
        add(i * 0.34, (y + 1) / 2, 0, 0.024, 1 - y, 0.024, iron)
        add(i * 0.34, y, 0, 0.18, 0.19, 0.18, lemon, light)
      }
      break
    case 1346:
    case 651:
      add(0, 0.82, 0, 0.045, 0.35, 0.045, iron)
      disc(0, 0.7, 0, 0.21, 0.13, gold)
      add(0, 0.41, 0, 0.44, 0.47, 0.44, lemon, light)
      if (id === 1346) {
        for (let i = 0; i < 8; i++)
          form(
            'disc',
            Math.sin((i * Math.PI) / 4) * 0.33,
            0.4,
            Math.cos((i * Math.PI) / 4) * 0.33,
            0.032,
            0.5,
            0.032,
            col,
          )
        for (const side of sides) disc(0, 0.39 + side * 0.25, 0, 0.61, 0.045, col)
      }
      break
    case 623:
      disc(0, 0.095, 0, 0.47, 0.15, gold)
      orb(0, 0.39, 0, 0.57, 0.52, 0.59, col)
      for (let i = 0; i < 7; i++)
        form('blade', Math.sin(i) * 0.21, 0.63, Math.cos(i) * 0.21, 0.16, 0.76, 0.14, ivory, i, 0.58)
      break
    case 1566:
    case 1825:
      disc(0, 0.195, 0, 0.34, 0.39, col)
      if (id === 1566) {
        disc(0, 0.4, 0, 0.29, 0.02, oak)
        add(0.22, 0.22, 0, 0.15, 0.18, 0.07, col)
      } else {
        orb(0, 0.48, 0, 0.36, 0.34, 0.36, ivory)
        orb(0.05, 0.61, 0.09, 0.1, 0.13, 0.11, '#c5353a')
      }
      break
    case 2064:
      disc(0, 0.04, 0, 0.87, 0.07, col)
      orb(-0.13, 0.29, 0, 0.46, 0.44, 0.46, ivory)
      disc(-0.13, 0.49, 0, 0.27, 0.069, gold)
      for (const side of sides) disc(0.21, 0.16, side * 0.18, 0.19, 0.17, milk)
      break
    case 1826:
      disc(0, 0.49, 0, 0.047, 0.95, gold)
      for (const y of [0.1, 0.49]) {
        disc(0, y, 0, 0.81, 0.047, ivory)
        for (let i = 0; i < 5; i++)
          disc(
            Math.cos(1.25 * i) * 0.24,
            y + 0.102,
            Math.sin(1.25 * i) * 0.24,
            0.19,
            0.16,
            i % 2 ? col : '#dfb469',
          )
      }
      break
    case 2086:
      add(0, 0.3, 0, 0.87, 0.6, 0.09, col)
      add(0, 0.3, 0.06, 0.76, 0.49, 0.03, '#8fcdda')
      orb(0.14, 0.19, 0.08, 0.44, 0.25, 0.04, '#68925e')
      break
    case 1740:
      add(0, 0.065, 0, 0.92, 0.13, 0.61, col)
      for (const side of sides) add(side * 0.217, 0.148, 0, 0.412, 0.065, 0.58, ivory)
      break
    default:
      add(0, 0.5, 0, 1, 1, 1, col)
  }
}
