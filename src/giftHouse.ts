import { festive } from './catalog'
import type { Block } from './world'

export const giftHouse = {
  name: '圣诞礼盒屋',
  style: '冬日小屋',
  w: 29,
  d: 19,
  info: '双层礼盒 · 蝴蝶结 · 壁炉餐厅',
}

// Local coordinates start at the NW corner of the red box. The shopfront faces +Z.
export function giftPattern() {
  const { red, green, white } = festive
  const tiles: Block[] = [],
    blocks: Block[] = []
  const put = (x: number, z: number, y: number, id: number, tint?: string, r = 0) =>
    blocks.push({ x: x + 5, z: z + 4, y, id, r, tint })
  const brick = (x: number, z: number, y: number) => put(x, z, y, 1105, red)
  const ribbon = (x: number, z: number, y: number) => put(x, z, y, 1042, green)
  const tower = (x: number, z: number) => x >= 10 && x <= 18 && z >= -2 && z <= 6
  const house = (x: number, z: number) => (x >= 0 && x <= 14 && z >= 0 && z <= 8) || tower(x, z)

  // Join the two boxes below the loft. No internal walls across the dining room.
  for (let z = -4; z < giftHouse.d - 4; z++)
    for (let x = -5; x < giftHouse.w - 5; x++) {
      const inside = house(x, z)
      tiles.push({ x: x + 5, z: z + 4, y: 0, id: inside ? 1001 : 1136, r: 0 })
      if (!inside) continue
      const tall = tower(x, z)
      const outer = !house(x - 1, z) || !house(x + 1, z) || !house(x, z - 1) || !house(x, z + 1)
      const top = tall ? 13 : 9
      for (let y = 0; y <= top; y++) {
        const wall = outer || (tall && y > 6 && (x === 10 || z === 6))
        if (!wall) {
          if (y === 0 || (y === 6 && !(x === 2 && z >= 2 && z <= 4))) put(x, z, y, 1046)
          else if (y === top) {
            if (tall && (x === 14 || z === 2)) brick(x, z, y)
            else if (!tall && x === 5) ribbon(x, z, y)
            else put(x, z, y, 1136)
          }
          continue
        }
        if (x === 0 && z === 5 && y >= 1 && y <= 2) {
          if (y === 1) put(x, z, y, 2057, undefined, 1)
          continue
        }
        if (z === 8 && x >= 7 && x <= 13 && y >= 1 && y <= 4) continue
        if (x === 10 && z === 2 && (y === 7 || y === 8)) continue
        const backWindow = (z === 0 && [3, 7, 8].includes(x)) || (z === -2 && [12, 16].includes(x))
        if (backWindow && [2, 3, 7, 8].includes(y)) {
          if (y === 2 || y === 7) put(x, z, y, 1859)
          continue
        }
        if (tall) {
          if (x === 14 || z === 2 || y === 9) brick(x, z, y)
          else put(x, z, y, 1100, white)
        } else if (x === 5 || y === 5) ribbon(x, z, y)
        else brick(x, z, y)
      }
    }

  // Slopes point down towards the knot. Each triangle has a full block core.
  function wing(cx: number, z: number, bottom: number, length: number, color: string, drop = 0) {
    for (const side of [-1, 1])
      for (let i = 1; i <= length; i++) {
        const x = cx + side * i
        for (let y = bottom - Math.floor((drop * i) / length); y < bottom + i - 1; y++)
          put(x, z, y, color === red ? 1105 : 1042, color)
        put(x, z, bottom + i - 1, 1977, color, side < 0 ? 3 : 1)
      }
  }
  function bow(cx: number, z: number, y: number, length: number) {
    wing(cx, length > 2 ? z - 1 : z, y, length, red)
    put(cx, z, y, 1407, red, 1)
    if (length > 2) {
      wing(cx, z + 1, y, length - 1, red)
      put(cx, z - 1, y, 1977, red, 2)
      put(cx, z + 1, y, 1977, red, 0)
    }
  }
  bow(14, 2, 14, 4)
  wing(5, 9, 6, 4, green, 2)
  wing(5, 11, 5, 3, green, 1)
  for (let y = 1; y <= 5; y++) {
    if (y >= 2) ribbon(4, 9, y)
    ribbon(6, 9, y)
  }
  for (const x of [4, 6]) ribbon(x, 10, 5)
  for (const z of [9, 10, 11]) ribbon(5, z, 5)
  put(5, 9, 6, 1977, green, 2)
  put(5, 10, 6, 1407, green, 1)
  put(5, 11, 6, 1977, green)
  put(5, 12, 5, 2105, '#f7d560')
  for (let x = 10; x <= 14; x++) put(x, 9, 5, 1557)

  // Wrapped parcels are hollow, with continuous bands over the lids.
  function parcel(cx: number, cz: number, base: number, radius: number, color: string) {
    for (let i = -radius; i <= radius; i++)
      for (let j = -radius; j <= radius; j++)
        for (let y = 0; y < 3; y++) {
          if (y < 2 && Math.max(Math.abs(i), Math.abs(j)) < radius) continue
          if (!i || !j) brick(cx + i, cz + j, base + y)
          else put(cx + i, cz + j, base + y, color === white ? 1100 : 1042, color)
        }
    bow(cx, cz, base + 3, radius)
  }
  parcel(6, 5, 10, 2, green)
  parcel(0, 11, 0, 1, white)
  parcel(17, 9, 0, 1, green)

  // Side entry, stairwell and upper bedroom.
  put(-1, 5, 0, 1405, undefined, 1)
  for (let i = 0; i < 5; i++) put(2, 6 - i, 1 + i, 1405)
  for (const x of [1, 3]) for (let z = 2; z <= 4; z++) put(x, z, 7, 679, undefined, 1)
  put(13, 0, 7, 1326, red)
  put(12, 0, 7, 2045)
  put(12, 0, 8, 1330)
  put(16, 3, 7, 2088, undefined, 1)
  put(15, 3, 7, 1328, undefined, 3)
  put(7, 1, 7, 1339)
  put(5, 1, 7, 2051)

  // Hearth and tea table seen through the open seven-cell shopfront.
  put(8, 3, 1, 1723)
  for (const x of [7, 10]) {
    put(x, 3, 1, 2045, red)
    put(x, 3, 2, 1353)
  }
  put(10, 5, 1, 466, red)
  put(10, 7, 1, 1339, undefined, 2)
  put(9, 6, 1, 1328, undefined, 3)
  put(12, 6, 1, 1328, undefined, 1)
  put(11, 5, 2, 1830)
  put(10, 5, 2, 2101)
  for (const x of [7, 8]) {
    put(x, 6, 1, 1187)
    put(x, 6, 2, 1977, '#e59c36', x === 7 ? 1 : 3)
  }
  put(13, 6, 1, 2051)
  put(4, 1, 1, 1326, green)
  put(6, 1, 1, 2045)
  put(6, 1, 2, 1330)
  put(16, 0, 1, 2088)
  put(16, 1, 1, 1328, undefined, 2)
  put(17, 0, 2, 1353)
  // Two stepped banks raise the flanking firs. Leave soil under every trunk.
  for (const [cx, cz] of [
    [-3, 9],
    [21, 10],
  ]) {
    for (let i = -1; i <= 1; i++)
      for (let j = -1; j <= 1; j++) {
        put(cx + i, cz + j, 0, 1136)
        if (!i || !j) put(cx + i, cz + j, 1, 1136)
      }
    put(cx, cz, 2, 1002)
    put(cx, cz, 3, 1229)
    put(cx - 1, cz + 1, 1, 2045, red)
    put(cx + 1, cz, 2, 1353)
    put(cx, cz + 1, 2, 2045, red)
  }
  for (const [x, z] of [
    [-4, 6],
    [-4, 12],
    [-2, 1],
    [1, -3],
    [7, -2],
    [21, 0],
    [22, 6],
    [22, 13],
  ]) {
    tiles[(z + 4) * giftHouse.w + x + 5].id = 1002
    put(x, z, 0, 1229)
  }
  for (const [x, z] of [
    [-2, 7],
    [-2, 12],
    [19, 8],
    [20, 13],
  ])
    put(x, z, 0, 1521)
  return { tiles, blocks }
}
