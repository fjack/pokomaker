import { catalog, size } from '../catalog'
import { get, inBounds, water, pos, type Block, type Pt, type Space, type Zone, type Project } from '../world'
import { inArea, protectedAt, type Line, type Cell3, key3 } from './data'

export const cardinal = [
  [0, 1],
  [-1, 0],
  [0, -1],
  [1, 0],
]
export function doors(s: Space) {
  return s.plan.items.filter((b) => ['door', 'kit'].includes(catalog[b.id].kind))
}
export function threshold(b: Block, inside = false) {
  const [w, , d] = size(b.id, b.r)
  const [dx, dz] = cardinal[b.r]
  return {
    x: b.x + (dx === 0 ? Math.floor(w / 2) : dx < 0 ? -1 : w) - (inside ? 2 * dx : 0),
    z: b.z + (dz === 0 ? Math.floor(d / 2) : dz < 0 ? -1 : d) - (inside ? 2 * dz : 0),
  }
}
export function cellsOf(b: Block, visit: (x: number, z: number) => void) {
  const [w, , d] = size(b.id, b.r)
  for (let z = b.z; z < b.z + d; z++) for (let x = b.x; x < b.x + w; x++) visit(x, z)
}
export function inspectHome(p: Project, room: string, b: Block | undefined, large: boolean, reverse = false) {
  const s = p.spaces[room],
    a = new Set<string>(),
    walls = new Set<string>(),
    issues: string[] = []
  const opening: Pt[] = []
  let leak: Pt | undefined
  let furniture: Block[] = []
  if (b && catalog[b.id].kit) {
    const rooms = Object.entries(p.spaces).filter(([k]) => b.uid && k.startsWith(b.uid + ':'))
    if (b.id === -1 && large) issues.push('叶子小窝只适合中型及以下住客')
    if (!rooms.length) issues.push('套组内尚无可检查的室内记录')
    furniture = rooms.flatMap(([, v]) => v.plan.items)
    cellsOf(b, (x, z) => a.add(pos(x, z)))
  } else if (b) {
    for (const v of s.plan.items) {
      const k = catalog[v.id]
      if (
        v.y <= b.y &&
        v.y + size(v.id)[1] > b.y &&
        (k.cat === '方块' || (k.cat === '建筑' && !['stair', 'ladder', 'roof', 'ridge'].includes(k.kind)))
      )
        cellsOf(v, (x, z) => walls.add(pos(x, z)))
    }
    const q = [threshold(b, !reverse)]
    const previous = new Map<string, Pt>()
    if (walls.has(pos(q[0].x, q[0].z))) issues.push('门内紧邻墙体，试试切换内外侧')
    for (let j = 0; j < q.length; j++) {
      const { x, z } = q[j],
        k = pos(x, z)
      if (walls.has(k) || a.has(k)) continue
      if (
        !inBounds(s, x, z) ||
        x === 0 ||
        z === 0 ||
        x === s.width - 1 ||
        z === s.depth - 1 ||
        a.size >= 1024
      ) {
        leak = q[j]
        break
      }
      a.add(k)
      for (const [dx, dz] of cardinal) {
        const other = pos(x + dx, z + dz)
        if (!a.has(other) && !previous.has(other)) {
          previous.set(other, q[j])
          q.push({ x: x + dx, z: z + dz })
        }
      }
    }
    if (leak) {
      for (let v: Pt | undefined = leak; v; v = previous.get(pos(v.x, v.z))) opening.push(v)
      issues.push('围墙未闭合或范围超过 1024 格，请检查门内外朝向和开口')
      a.clear()
    }
    furniture = s.plan.items.filter((f) => f.y >= b.y && f.y < b.y + 4 && a.has(pos(f.x, f.z)))
  } else if (room !== 'world') {
    furniture = s.plan.items
  } else issues.push('请先放置一扇门或建筑套组')
  if (b) {
    const entry = threshold(b, reverse && !catalog[b.id].kit)
    const g = get(s, room === 'world' ? p.map : -1, entry.x, entry.z, '规划', p.blank)
    const blocked = s.plan.items.some((v) => {
      const [w, h, d] = size(v.id, v.r)
      return (
        v !== b &&
        catalog[v.id].kind !== 'door' &&
        v.y < b.y + 2 &&
        v.y + h > b.y &&
        entry.x >= v.x &&
        entry.x < v.x + w &&
        entry.z >= v.z &&
        entry.z < v.z + d
      )
    })
    if (!inBounds(s, entry.x, entry.z) || g.h > b.y || water(g.id) || g.missing || blocked)
      issues.push('门外被挡、临水或高度待查')
  }
  const kinds = new Set(furniture.filter((f) => catalog[f.id].cat === '家具').map((f) => f.id))
  if (kinds.size < 3) issues.push('还需 ' + (3 - kinds.size) + ' 种不同家具')
  const rest = [...kinds].filter((i) => ['chair', 'bench', 'bed'].includes(catalog[i].kind))
  if (large && rest.length && !rest.some((i) => size(i)[0] * size(i)[2] > 1))
    issues.push('大型住客需核实床椅规格，现有休息家具均为单格')
  if (large && !rest.length) issues.push('请预留适合大型住客的床椅')
  return { area: a, issues, kinds: [...kinds], leak, opening }
}

export function walkGrid(s: Space, map: number, blank: boolean) {
  const w = s.width,
    n = w * s.depth,
    h = new Int16Array(n),
    stop = new Uint8Array(n),
    deck = new Int16Array(n).fill(-300)
  for (let i = 0; i < n; i++) {
    const g = get(s, map, i % w, Math.floor(i / w), '规划', blank)
    h[i] = g.h
    if (g.missing || g.id === -11 || g.sourceName === '熔岩') stop[i] = 3
    else if (water(g.id)) stop[i] = 1
  }
  for (const b of s.plan.items) {
    const it = catalog[b.id]
    if (it.kind === 'stair' || it.cat === '方块')
      cellsOf(b, (x, z) => {
        const i = x + z * w
        if (b.y <= h[i] + 2 && b.y >= h[i] && stop[i] !== 3) deck[i] = Math.max(deck[i], b.y + size(b.id)[1])
      })
  }
  for (let i = 0; i < n; i++)
    if (deck[i] > -300) {
      if (stop[i] === 1) stop[i] = 0
      h[i] = deck[i]
    }
  for (const b of s.plan.items) {
    const it = catalog[b.id]
    if (['flower', 'bush', 'door', 'stair', 'ladder', 'paper'].includes(it.kind) || b.id === 1463) continue
    cellsOf(b, (x, z) => {
      const i = x + z * w
      if (stop[i] !== 3 && b.y < h[i] + 2 && b.y + size(b.id)[1] > h[i]) stop[i] = 2
    })
  }
  for (const f of s.design?.flags || []) if (f.action === '保留') stop[f.x + f.z * w] = 3
  return { w, n, h, stop }
}
export type Path = { points: Cell3[]; repairs: (Cell3 & { reason: string })[]; error?: string }
// Find a walkable connection first. Only propose a repair route when none exists.
export function pathfind(grid: ReturnType<typeof walkGrid>, start: Pt, end: Pt): Path {
  const { w, n, h, stop } = grid
  const origin = start.z * w + start.x,
    goal = end.z * w + end.x
  const fail = (error: string) => ({ points: [], repairs: [], error })
  if ([start, end].some((o) => o.x < 0 || o.x >= w || o.z < 0 || o.z >= n / w))
    return fail('起点或终点在地图外')
  if (stop[origin] === 3 || stop[goal] === 3) return fail('端点缺失、受保护或在边界')
  const prev = new Int32Array(n).fill(-2)
  // Lexicographic Dijkstra. Crossing one gap costs more than every normal step.
  const queue: [number, number][] = []
  const push = (i: number, c: number) => {
    let k = queue.length
    while (k && queue[(k - 1) >> 1][0] > c) {
      queue[k] = queue[(k - 1) >> 1]
      k = (k - 1) >> 1
    }
    queue[k] = [c, i]
  }
  push(origin, 0)
  prev[origin] = -1
  const costs = new Float64Array(n).fill(Infinity)
  costs[origin] = 0
  while (queue.length) {
    const [c, i] = queue[0],
      tail = queue.pop()!
    if (i === goal) break
    if (queue.length) {
      let k = 0
      while (2 * k + 1 < queue.length) {
        let j = 2 * k + 1
        if (j + 1 < queue.length && queue[j + 1][0] < queue[j][0]) j++
        if (queue[j][0] >= tail[0]) break
        queue[k] = queue[j]
        k = j
      }
      queue[k] = tail
    }
    if (c !== costs[i]) continue
    for (const j of [i + w, i - w, i + 1, i - 1]) {
      if (
        j < 0 ||
        j >= n ||
        Math.abs((j % w) - (i % w)) + Math.abs(Math.floor(j / w) - Math.floor(i / w)) !== 1 ||
        stop[j] === 3
      )
        continue
      const next = c + 1 + (stop[j] || Math.abs(h[j] - h[i]) > 1 ? n + 1 : 0)
      if (next >= costs[j]) continue
      costs[j] = next
      prev[j] = i
      push(j, next)
    }
  }
  if (prev[goal] === -2) return fail('被未测区域、边界或保留物件隔开')
  const ids: number[] = []
  for (let j = goal; j !== -1; j = prev[j]) ids.push(j)
  const points = ids.reverse().map((j) => ({ x: j % w, z: Math.floor(j / w), y: h[j] }))
  const repairs: Path['repairs'] = []
  ids.forEach((j, i) => {
    const jump = i ? Math.abs(h[j] - h[ids[i - 1]]) : 0
    const reason =
      stop[j] === 2 ? '移开障碍' : stop[j] === 1 ? '架桥' : jump > 1 ? '高差 ' + jump + ' 格，补台阶' : ''
    if (reason) repairs.push({ ...points[i], reason })
  })
  return { points, repairs }
}
export function trace(a: Cell3, b: Cell3): Cell3[] {
  const n = Math.max(Math.abs(a.x - b.x), Math.abs(a.z - b.z), Math.abs(a.y - b.y))
  if (!n) return [a]
  return Array.from({ length: n + 1 }, (_, i) => ({
    x: Math.round(a.x + ((b.x - a.x) * i) / n),
    z: Math.round(a.z + ((b.z - a.z) * i) / n),
    y: Math.round(a.y + ((b.y - a.y) * i) / n),
  }))
}
export function linePoints(l: Line) {
  return l.points.flatMap((p, i) => (i ? trace(l.points[i - 1], p).slice(1) : [p]))
}
export function connected(lines: Line[], start: number) {
  const links = new Map<string, number[]>()
  const keys = lines.map((l, i) => {
    if (l.kind !== lines[start].kind) return []
    const points = linePoints(l).map(key3)
    for (const p of points) {
      const touched = links.get(p) ?? []
      touched.push(i)
      links.set(p, touched)
    }
    return points
  })
  const group = new Set([start])
  for (const i of group)
    for (const p of keys[i]) {
      for (const j of links.get(p) || []) group.add(j)
      links.delete(p)
    }
  return group
}
export function facilityCheck(s: Space, map: number, blank: boolean, lines: Line[]) {
  const warnings: string[] = [],
    linked = new Set<string>()
  for (const l of lines) {
    const pts = linePoints(l)
    const covered = new Set(pts.map(key3))
    const hit = s.plan.items.filter((b) => covered.has(key3(b)))
    for (const b of hit) linked.add(catalog[b.id].name)
    if (l.kind === '电力') {
      for (const b of hit) {
        if (b.id === 1377) warnings.push('火力发电需补充燃料')
        if (b.id === 1378) warnings.push('水力机组需确认水流经过水轮')
      }
    }
    if (l.kind === '铁轨' && pts.some((v, i) => i && Math.abs(v.y - pts[i - 1].y) > 0))
      warnings.push('核实轨道坡度')
    if (l.kind === '缆车' && l.points.length >= 2) {
      const [a, b] = l.points
      const dir = cardinal.findIndex(([x, z]) => Math.sign(b.x - a.x) === x && Math.sign(b.z - a.z) === z)
      if (
        dir < 0 ||
        ![a, b].every((v, i) =>
          hit.some((t) => t.id === 1457 && t.x === v.x && t.z === v.z && t.r === (dir + 2 * i) % 4),
        )
      )
        warnings.push('两端需设置相向的缆车搭乘处')
    }
    if (l.kind === '电梯') {
      if (hit.filter((t) => t.id === 1469).length < 2) warnings.push('电梯需至少两座搭乘处')
      const ladder = new Set(hit.filter((t) => t.id === 1369 || t.id === 1469).map(key3))
      if (pts.some((v) => !ladder.has(key3(v)))) warnings.push('核实电梯之间的梯子是否连续')
    }
    if (pts.some((v) => get(s, map, v.x, v.z, '规划', blank).missing)) warnings.push('经过无固定地表的区域')
  }
  if (lines[0]?.kind === '电力' && ![...linked].some((n) => n.includes('发电机')))
    warnings.push('沿线未标记发电机')
  return { warnings: [...new Set(warnings)], linked: [...linked] }
}

export const styles = [
  {
    name: '暖木田园',
    roof: 1409,
    ridge: 1407,
    wall: 1042,
    floor: 1046,
    chair: 1328,
    table: 1340,
    bed: 1326,
    bench: 1339,
    light: 1521,
  },
  {
    name: '青瓦茶庭',
    roof: 1977,
    ridge: 1975,
    wall: 1100,
    floor: 1152,
    chair: 465,
    table: 466,
    bed: 464,
    bench: 1517,
    light: 1703,
  },
  {
    name: '滨海街区',
    roof: 454,
    ridge: 453,
    wall: 1104,
    floor: 1154,
    chair: 2046,
    table: 2048,
    bed: 1833,
    bench: 2047,
    light: 3381,
  },
]
export function restyle(s: Space, a: Zone, style: (typeof styles)[number]) {
  const keep = protectedAt(s)
  let skipped = 0
  const changes: { from: number; to: number; x: number; z: number }[] = []
  const items = s.plan.items.map((b) => {
    const [w, h, d] = size(b.id, b.r)
    if (!inArea(b, a) || !inArea({ x: b.x + w - 1, z: b.z + d - 1 }, a)) return b
    const kind = catalog[b.id].kind
    const role = [1042, 1100, 1104, 1105, 696, 1135, 1187].includes(b.id)
      ? 'wall'
      : [1046, 1154, 1152, 1059].includes(b.id)
        ? 'floor'
        : kind === 'light' && h === 3
          ? 'light'
          : ['roof', 'ridge', 'chair', 'bench', 'bed', 'table'].includes(kind)
            ? kind
            : null
    if (!role) return b
    const id = style[role as Exclude<keyof typeof style, 'name'>]
    if (id === b.id && !b.tint) return b
    const [u, v, l] = size(id, b.r)
    let locked = false
    cellsOf(b, (x, z) => {
      if (keep.has(pos(x, z))) locked = true
    })
    if (locked || u > w || v !== h || l > d) {
      skipped++
      return b
    }
    changes.push({ from: b.id, to: id, x: b.x, z: b.z })
    return { ...b, id, tint: undefined }
  })
  const ground = { ...s.plan.ground }
  for (const [k, g] of Object.entries(ground)) {
    const [x, z] = k.split(',').map(Number)
    if (
      inArea({ x, z }, a) &&
      !keep.has(k) &&
      [1046, 1154, 1152, 1059].includes(g.id) &&
      g.id !== style.floor
    ) {
      ground[k] = { ...g, id: style.floor }
      changes.push({ from: g.id, to: style.floor, x, z })
    }
  }
  return { layer: { ground, items }, changes, skipped }
}
