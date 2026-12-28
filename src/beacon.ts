import type { Block } from './world'
import { beaconInterior } from './beaconInterior'

export const beacon = {
  name: '海角灯塔餐厅',
  style: '暗沉沉海边',
  w: 31,
  d: 33,
  info: '双山墙 · 玻璃灯室 · 折返外梯 · 自助餐厅',
}
// The reusable stamp stops at the quay. The complete example extends
// into the surrounding water and adds the outer rocks and dinghy.
export const beaconLot = { ...beacon, w: 25, d: 27, info: '双山墙 · 玻璃灯室 · 外梯与堤岸（不含外海）' }
export function compactBeacon() {
  const { tiles, blocks } = beaconPattern()
  const crop = (a: Block[]) =>
    a
      .filter((b) => b.x >= 2 && b.x < 2 + beaconLot.w && b.z >= 4 && b.z < 4 + beaconLot.d)
      .map((b) => ({ ...b, x: b.x - 2, z: b.z - 4 }))
  return { tiles: crop(tiles), blocks: crop(blocks) }
}
export const shore = { left: -5, back: -11, u: 8, v: 7 }
export const marine = {
  blue: '#91acd0',
  wine: '#982c42',
  white: '#f8f4ea',
  clay: '#886352',
  dark: '#855539',
  mint: '#e0e6d6',
  grey: '#c8ccd4',
  cream: '#ece3cb',
}
export const inTower = (u: number, v: number) => u >= 10 && u <= 16 && v >= 0 && v <= 6
// Local plan coordinates follow the two in-video diagrams at 03:17 and 23:08.
// U runs right, V runs toward the viewer. The first marked brick is (4,14).
export function inHall(u: number, v: number) {
  return (
    inTower(u, v) || (u >= 0 && u <= 14 && v >= 2 && v <= 11) || (u >= 4 && u <= 14 && v >= 12 && v <= 14)
  )
}
export function foundation(u: number, v: number) {
  if (!inHall(u, v)) return 0
  if (inHall(u - 1, v) && inHall(u + 1, v) && inHall(u, v - 1) && inHall(u, v + 1)) {
    // Both re-entrant corners have a brick under the meeting walls.
    if (u === 4 && v === 11) return 1105
    if (u === 10 && v === 2) return 1105
    if (u === 14 && v === 6) return 1076
    return 1046
  }
  return inTower(u, v) && (v < 2 || u > 14) ? 1076 : 1105
}
const range = (x: number, a: number, b: number) => x >= a && x <= b
const rim = (x: number, z: number, r: number) => Math.max(Math.abs(x), Math.abs(z)) === r
export function beaconPattern() {
  const { blue, wine, white, clay, dark, mint, grey, cream } = marine
  const blocks: Block[] = [],
    tiles: Block[] = []
  function put(x: number, z: number, y: number, id: number, r = 0, tint?: string) {
    blocks.push({ x: x - shore.left, z: z - shore.back, y, id, r, tint })
  }
  const wall = (x: number, z: number, y: number) => put(x, z, y, 1106, 0, blue)
  const lime = (x: number, z: number, y: number) => put(x, z, y, 1100, 0, mint)
  const windowAt = (x: number, z: number, y: number, r = 0) => put(x, z, y, 1859, r, white)
  const pane = (x: number, z: number, y: number, r = 0, diagonal = false) =>
    put(x, z, y, diagonal ? 666 : 1858, r, white)
  const scale = (x: number, z: number, y: number, r: number, id = 454, tint = wine) =>
    put(x, z, y, id, r, tint)
  const rail = (x: number, z: number, y: number, r = 0) => put(x, z, y, 1628, r, white)
  const ovenPit = (x: number, z: number) => range(x, 6, 9) && z === 6
  const wheelPit = (x: number, z: number) => range(x, 6, 8) && range(z, 10, 11)
  // Dark floor and the two distinct foundation colours. Four boards are
  // temporarily installed in the video, then exchanged for recessed ovens.
  for (let x = 0; x < 17; x++)
    for (let z = 0; z < 15; z++) {
      const id = foundation(x, z)
      if (!id) continue
      if (!ovenPit(x, z)) put(x, z, 0, id, 0, id === 1105 ? clay : id === 1046 ? dark : undefined)
      if (id === 1046) continue
      for (let y = 1; y <= 4; y++) {
        if (id === 1076) {
          if (z === 0 && range(x, 12, 15) && range(y, 2, 3)) pane(x, z, y, 2)
          else if (!(x === 16 && range(z, 3, 5) && y === 3)) lime(x, z, y)
          continue
        }
        if (z === 11 && x <= 3 && range(x, 1, 2) && y <= 3) {
          if (x === 1 && y === 1) put(1, 11, 1, 1522, 0, cream)
          continue
        }
        if (z === 14 && range(y, 2, 3)) {
          if (range(x, 5, 6) || range(x, 12, 13)) {
            pane(x, z, y)
            continue
          }
          if (range(x, 8, 10)) continue
        }
        if (x === 0 && [4, 5, 8, 9].includes(z) && range(y, 2, 3)) {
          if (y === 2) windowAt(x, z, y, 1)
          continue
        }
        if (x === 14 && range(z, 8, 9) && y < 3) continue // Drinks station, from inside.
        if (x === 14 && [9, 10, 12, 13].includes(z) && y >= 3) {
          if (y === 3) windowAt(x, z, y, 3)
          continue
        }
        wall(x, z, y)
      }
    }
  put(6, 10, -3, 1378)
  // The corner footprint closes into a square above the restaurant.
  for (let x = 10; x <= 16; x++)
    for (let z = 0; z <= 6; z++) {
      if (!rim(x - 13, z - 3, 3)) continue
      const corner = x !== 13 && z !== 3 && Math.abs(x - 13) === 3 && Math.abs(z - 3) === 3
      for (let y = 1; y <= 12; y++) {
        if (y < 5 && foundation(x, z) !== 1046) continue
        if (y <= 5 && ((x === 10 && z >= 3) || (z === 6 && x < 14))) continue
        if (corner && y >= 5) {
          put(x, z, y, 664, x === 10 ? (z === 0 ? 2 : 1) : z === 0 ? 3 : 0, white)
          continue
        }
        const face = x === 13 || z === 3
        if (face && (y === 10 || y === 11 || y === 6 || y === 7) && !(y <= 7 && (x === 10 || z === 6))) {
          if (y === 6 || y === 10) windowAt(x, z, y, x === 13 ? 0 : 1)
        } else lime(x, z, y)
      }
    }
  for (let x = 11; x <= 15; x++)
    for (let z = 1; z <= 5; z++) {
      lime(x, z, 6)
      lime(x, z, 13)
      lime(x, z, 19)
    }
  for (const [x, z] of [
    [11, 3],
    [15, 3],
    [13, 1],
    [13, 5],
  ]) {
    for (const y of [10, 11]) put(x, z, y, 1053, 0, cream)
    if (x === 15 || z === 1) put(x, z, 7, 1053, 0, cream)
  }
  // Ceiling and attic gables. Keep the rear chimney and loft window voids.
  for (let x = 0; x <= 14; x++)
    for (let z = 2; z <= 14; z++) {
      if (!inHall(x, z) || inTower(x, z)) continue
      const hX = 5 + Math.min(z - 1, 12 - z),
        hZ = 5 + 6 - Math.abs(x - 9)
      const yRoof = Math.max(z <= 12 ? hX : 0, x >= 4 && z >= 7 ? hZ : 0)
      for (let y = 5; y < yRoof; y++) {
        if (z === 14 && x === 9 && (y === 7 || y === 8)) {
          if (y === 7) windowAt(9, 14, 7)
          continue
        }
        if (x === 0 && range(z, 6, 7) && (y === 6 || y === 7)) {
          if (y === 6) windowAt(0, z, 6, 1)
          continue
        }
        if (foundation(x, z) === 1105) wall(x, z, y)
        else if (y === 6) put(x, z, y, 1100, 0, cream)
      }
    }
  // Two orthogonal ridges. Follow the higher slope at their intersection
  // and use concave tiles on the valleys instead of stacking both roofs.
  for (let x = -1; x <= 15; x++)
    for (let z = 1; z <= 15; z++) {
      if (inTower(x, z)) continue
      const a = z <= 12 ? Math.min(z - 1, 12 - z) : -1
      const b = x >= 3 && z >= 7 ? 6 - Math.abs(x - 9) : -1
      if (Math.max(a, b) < 0) continue
      if (range(x, 0, 3) && range(z, 8, 10)) continue
      if (range(x, 1, 2) && z === 1) continue
      if (a === b) scale(x, z, 5 + a, x < 9 ? 1 : 0, 456)
      else if (a > b) scale(x, z, 5 + a, z <= 6 ? 2 : 0)
      else scale(x, z, 5 + b, x === 9 ? 0 : x < 9 ? 1 : 3, x === 9 ? 453 : 454)
    }
  // Left dormer, with a recessed pair of sash windows and a projecting sill.
  for (let x = 0; x <= 3; x++) {
    put(x, 10, 7, 1730, 0, white)
    for (let y = 8; y <= 9; y++) {
      if (x === 0 || x === 3) put(x, 10, y, 664, x === 0 ? 1 : 0, white)
      else if (y === 8) windowAt(x, 10, 8)
      for (let z = 8; z <= 9; z++) if (x === 3 && y < z + 1) wall(x, z, y)
    }
    scale(x, 10, 10, 0)
    scale(x, 9, 10, 0, 453)
    scale(x, 8, 10, 0, 453)
  }
  for (let x = 1; x <= 2; x++) put(x, 11, 8, 1410)
  // Back chimney has a real two-block bread oven facing away from the street.
  for (let x = 1; x <= 2; x++)
    for (let z = 0; z <= 1; z++) {
      for (let y = 0; y < 12; y++) {
        if (x === 1 && z === 0 && y >= 10) {
          if (y === 10) put(x, z, 10, 1302, 2)
          continue
        }
        put(x, z, y, 1105, 0, clay)
      }
      put(x, z, 12, 2085, x === 1 ? (z === 0 ? 2 : 1) : z === 0 ? 3 : 0, cream)
    }
  // Bay window and its curved hood. The adjacent two pairs stay flat.
  for (let x = 7; x <= 11; x++) {
    put(x, 15, 1, 1730, 0, white)
    scale(x, 15, 4, 0, 457)
  }
  for (let y = 2; y <= 3; y++) {
    pane(8, 15, y, 1, true)
    pane(9, 15, y)
    pane(10, 15, y, 0, true)
  }
  for (let x = 8; x <= 10; x++) scale(x, 16, 4, 0, 457)
  for (let x of [5, 6, 12, 13]) {
    put(x, 15, 1, 1410)
    put(x, 15, 4, 1391, 0, white)
  }
  for (let z of [4, 5, 8, 9, 6, 7]) {
    const high = range(z, 6, 7)
    put(-1, z, high ? 5 : 1, 1410, 1)
    put(-1, z, high ? 8 : 4, high ? 457 : 1391, 1, high ? wine : white)
  }
  for (let z of [9, 10, 12, 13]) put(15, z, 2, 1410, 3)
  put(8, 15, 7, 1404, 1, white)
  put(10, 15, 7, 1404, 3, white)
  put(9, 15, 6, 1410)
  for (let x of [1, 2]) put(x, 12, 0, 530, 0, white)
  put(3, 12, 3, 2105, 0, white)
  put(3, 12, 1, 443, 0, wine)
  for (const [x, z, y, r] of [
    [0, 12, 3, 0],
    [3, 13, 3, 1],
    [14, 15, 3, 0],
    [13, 15, 5, 0],
    [12, 15, 6, 0],
    [17, 3, 9, 3],
    [14, 7, 11, 0],
    [9, 2, 11, 1],
  ])
    put(x, z, y, 1557, r)
  // Three courses of white middle bricks with clipped corners, a solid
  // plaster lid and a dry service space directly below the lantern floor.
  for (let i = -4; i <= 4; i++)
    for (let j = -4; j <= 4; j++) {
      const x = 13 + i,
        z = 3 + j,
        k = Math.abs(i) + Math.abs(j)
      if (k === 8) continue
      if (rim(i, j, 4)) {
        if (k <= 6 && k % 2 === 0) put(x, z, 12, 2070, i === -4 ? 1 : i === 4 ? 3 : j === -4 ? 2 : 0, white)
        for (let y = 13; y <= 15; y++) put(x, z, y, 1108, 0, white)
        if (!(j === -4 && (i === 0 || i === -1))) rail(x, z, 16, Math.abs(i) === 4 ? 1 : 0)
      } else {
        if (rim(i, j, 3)) for (let y = 13; y <= 14; y++) lime(x, z, y)
        lime(x, z, 15)
      }
    }
  for (let y = 16; y <= 18; y++) {
    for (let t = -1; t <= 1; t++) {
      pane(13 + t, 6, y)
      pane(10, 3 + t, y, 1)
      pane(16, 3 + t, y, 3)
      if (t === 1 || y === 18) pane(13 + t, 0, y, 2)
      else if (y === 16) put(13 + t, 0, 16, 2060, 2)
    }
    for (let r = 0; r < 4; r++)
      for (let i = 0; i < 2; i++) {
        const x = 2 + i,
          z = 3 - i
        pane(13 + [x, -z, -x, z][r], 3 + [z, x, -z, -x][r], y, r, true)
      }
  }
  // Scalloped white eaves, then three successively narrower hip rings.
  for (let i = -3; i <= 3; i++)
    for (let j = -3; j <= 3; j++) {
      const n = Math.max(Math.abs(i), Math.abs(j))
      if (!n) continue
      const diag = Math.abs(i) === Math.abs(j)
      const r = diag
        ? i > 0
          ? j > 0
            ? 0
            : 3
          : j > 0
            ? 1
            : 2
        : Math.abs(i) > Math.abs(j)
          ? i > 0
            ? 3
            : 1
          : j > 0
            ? 0
            : 2
      if (n === 3) scale(13 + i, 3 + j, 19, r, 457, grey)
      scale(13 + i, 3 + j, 23 - n, r, diag ? 455 : 454, grey)
    }
  lime(13, 3, 22)
  put(13, 3, 23, 1913, 0, white)
  rail(13, 3, 24)
  // Five flights, two steps wide, two rises each. +Z is the front.
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      const step = (x: number, z: number, y: number, r: number) => put(x, z, y, 530, r, white)
      const land = (x: number, z: number, y: number) => put(x, z, y, 1414, 0, white)
      step(4 + i, -3 + j, 6 + j, 2)
      land(4 + i, -1 + j, 7)
      step(6 + j, -1 + i, 8 + j, 1)
      land(8 + i, -1 + j, 9)
      step(8 + i, -2 - j, 10 + j, 0)
      land(8 + i, -5 + j, 11)
      step(10 + j, -5 + i, 12 + j, 1)
      land(12 + i, -5 + j, 13)
      step(12 + i, -3 + j, 14 + j, 2)
    }
  for (const [x, z, bottom, top] of [
    [3, -1, 5, 8],
    [3, 0, 5, 8],
    [8, 1, 6, 10],
    [7, -5, 6, 12],
    [7, -4, 6, 12],
    [8, -6, 11, 12],
    [9, -6, 11, 12],
    [12, -6, 6, 14],
    [13, -6, 13, 14],
    [14, -4, 4, 14],
    [14, -5, 4, 14],
  ]) {
    for (let y = bottom; y < top; y++) put(x, z, y, 664, 0, white)
    rail(x, z, top, x === 3 || x === 7 || x === 14 ? 1 : 0)
  }
  for (const [x, z, y, r] of [
    [3, -2, 7, 1],
    [3, -3, 6, 1],
    [7, -3, 11, 1],
    [7, -2, 10, 1],
    [10, -6, 12, 2],
    [11, -6, 13, 2],
    [14, -3, 14, 3],
    [14, -2, 15, 3],
  ]) {
    rail(x, z, y + 1, r)
    put(x, z, y, 2070, r, white)
  }
  coast(put, tiles, ovenPit, wheelPit)
  beaconInterior(put, 16)
  return { tiles, blocks }
}

// The initial shoreline is not the player's save. The surface is a suggested
// profile; unmeasured submerged fill is deliberately not charged as solid rock.
function coast(
  put: (x: number, z: number, y: number, id: number, r?: number, tint?: string) => void,
  tiles: Block[],
  ovenPit: (x: number, z: number) => boolean,
  wheelPit: (x: number, z: number) => boolean,
) {
  const { white } = marine
  const noise = (x: number, z: number) =>
    Math.sin(x * 18.13 + z * 7.14) * 0.65 + Math.cos(x * 3.17 - z * 9.51) * 0.5
  function ground(x: number, z: number) {
    if (wheelPit(x, z)) return [1076, -3]
    if (ovenPit(x, z)) return [1076, -1]
    if (inHall(x, z)) return [1001, 0]
    // Street by the water. Leave a forecourt at the indented entrance.
    if (z >= 17 && z <= 19 && x <= 16) return [z === 19 ? 1076 : 1196, 0]
    if (range(x, -3, -1) && range(z, 2, 16)) return [x === -3 ? 1076 : 1196, 0]
    if (range(x, 0, 14) && range(z, 11, 16)) return [x === 1 || x === 2 ? 1035 : 1002, 0]
    if (x === -4 && range(z, 15, 19)) return [1196, 0]
    // Series of three flights on the outside quay. Each landing is two
    // blocks above the previous one. The last straight section is 12 x 3.
    if (range(x, 2, 13) && range(z, -7, -5)) return [1196, 6]
    if (range(x, 2, 13) && z === -4) return [1076, 6]
    if (range(x, 14, 15) && range(z, -7, -6)) return [1076, 19 - x]
    if (range(x, 16, 21) && range(z, x - 23, x - 20)) return [1196, 4]
    if (range(x, 17, 18) && range(z, 0, 1)) return [1076, 4]
    if (range(x, 19, 20) && range(z, 1, 2)) return [1076, 4 - z]
    if (range(x, 18, 21) && range(z, 3, 8)) return [x === 18 || x === 21 ? 1076 : 1196, 2]
    if (range(x, 19, 20) && range(z, 9, 10)) return [1076, 10 - z]
    if (range(x, 15, 21) && range(z, 11, 19) && x + z <= 35)
      return [x === 21 || x + z === 35 ? 1076 : 1196, 0]
    if (range(x, 15, 17) && range(z, 7, 10)) return [1002, Math.max(0, Math.min(2, 10 - z))]
    if (range(x, 17, 21) && range(z, 0, 10)) return [1076, z <= 0 ? 4 : z <= 2 ? 4 - z : z < 10 ? 2 : 1]
    if (range(x, 0, 16) && range(z, -3, 1)) {
      if (x >= 11 && x < 16) return [1002, 0]
      if (x <= 2 && z >= 0) return [1002, 0]
      if (x >= 3 && x <= 9 && z >= -1) return [1002, x === 3 ? 5 : 2]
      return [1002, Math.max(0, -z + 1)]
    }
    if (x >= 15 && x <= 20 && z < 0 && z >= -5) return [1076, 4]
    // Broken outline and terraced rocks wrapping the back and right side.
    const a = Math.hypot(Math.max(0, 2 - x, x - 13), Math.max(0, -7 - z, z + 5))
    const b = Math.hypot(Math.max(0, 16 - x, x - 20), Math.max(0, -2 - z, z - 9))
    const h = Math.round(Math.max(6.4 - 1.72 * a, (z < 0 ? 4 : 2.4) - 1.1 * b) + noise(x, z))
    if (h >= -1) return [1007, Math.min(h, 6)]
    return [0, -2]
  }
  for (let x = shore.left; x < shore.left + beacon.w; x++)
    for (let z = shore.back; z < shore.back + beacon.d; z++) {
      const [id, y] = ground(x, z)
      tiles.push({ x: x - shore.left, z: z - shore.back, y, id, r: 0 })
      if (id === 1007 && noise(z, x) > 0.35 && !(x === 14 && z === -4)) put(x, z, y, 1322)
    }
  for (let k = 0; k < 2; k++)
    for (let j = 0; j < 2; j++) {
      put(19 + k, 10 - j, j, 1809, 0, white)
      put(19 + k, 2 - j, 2 + j, 1809, 0, white)
      put(15 - j, -7 + k, 4 + j, 1809, 3, white)
    }
  for (let x = 0; x <= 15; x++) put(x, 19, 0, 1384)
  for (let j = 0; j < 4; j++) put(16 + j, 19 - j, 0, 1384)
  for (let x = 2; x <= 13; x++) put(x, -7, 6, 1384)
  for (let z = 3; z <= 8; z++) put(21, z, 2, 1384, 1)
  put(8, 20, -2, 1416)
  put(0, 15, 0, 1374)
  put(-1, 14, 0, 3381, 0, white)
  put(-1, 11, 0, 2078)
  put(-1, 10, 0, 1425)
  put(11, 16, 0, 1813)
  put(17, 13, 0, 2078)
  put(18, 13, 0, 1425)
  put(19, 13, 0, 3381, 0, white)
  put(17, 0, 4, 1379)
  for (const [x, z] of [
    [0, 12],
    [3, 12],
    [3, 13],
    [0, 13],
    [14, 16],
    [15, 12],
    [15, 14],
    [16, 14],
    [16, 15],
    [16, 16],
    [2, -2],
    [7, -3],
    [10, -3],
    [15, -3],
  ]) {
    const h = ground(x, z)[1]
    put(x, z, h, (x === 0 && z === 12) || (x === 3 && z === 12) ? 2051 : 1201)
  }
  for (const [x, z] of [
    [16, 9],
    [17, 10],
    [0, -2],
    [2, -3],
    [15, -2],
    [16, -3],
  ])
    put(x, z, ground(x, z)[1], 1229)
}
