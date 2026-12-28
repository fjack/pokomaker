import { onSite, siteWork, works, summarizeSite, workLabels, type WorkKind } from './beaconSite'
import { planningNotes } from './design/notes'
import { catalog, paintName, size } from './catalog'
import {
  get,
  inBounds,
  overlap,
  pos,
  nameOf,
  water,
  colorOf,
  type Project,
  type Block,
  type Pt,
} from './world'
export type Note = Pt & { reason: string; space: string }
export type Sheet = {
  vertical?: 'Y' | 'Z'
  id: string
  origin: Pt
  label: string
  space: string
  title: string
  items: Block[]
  step: number
  y: number
}
export type Bill = { id: number; count: number; stock: number; short: number; times: number }
export function account(counts: Record<string, number>, stock: Record<string, number>) {
  const raw: Record<string, number> = {}
  const bill: Bill[] = Object.entries(counts)
    .map(([k, count]) => {
      const id = +k,
        it = catalog[id],
        have = stock[k] || 0
      const short = Math.max(count - have, 0),
        times = it?.yield ? Math.ceil((it.kit ? count : short) / it.yield) : 0
      for (const [s, v] of Object.entries(it?.needs || {})) if (times) raw[s] = (raw[s] || 0) + v * times
      return { id, count, stock: have, short, times }
    })
    .sort((a, b) => b.count - a.count)
  return { raw, bill }
}
const phases = ['场地与拆除', '地基与铺装', '墙体与楼梯', '屋顶与收边', '家具与绿化']
const blockKey = (b: Block) => [b.x, b.y, b.z, b.id, b.r, b.tint || ''].join(',')
export function book(p: Project) {
  const count: Record<number, number> = {},
    colors: Record<number, Record<string, number>> = {},
    remove: Record<number, number> = {},
    sheets: Record<string, Sheet> = {},
    issues: Note[] = []
  let unverified = 0,
    dig = 0,
    fill = 0,
    pending = 0
  for (const [space, s] of Object.entries(p.spaces)) {
    const map = space === 'world' ? p.map : -1
    const ref = (x: number, z: number) => get(s, map, x, z, '现状', !!p.blank)
    const future = (x: number, z: number) => get(s, map, x, z, '规划', !!p.blank)
    const warn = (b: Pt, reason: string) => {
      issues.push({ x: b.x, z: b.z, reason, space })
    }
    function add(b: Block, step: number) {
      const sectorX = Math.floor((b.x - s.origin.x + 24) / 48),
        sectorZ = Math.floor((b.z - s.origin.z + 24) / 48)
      const k = space + '-' + step + '-' + b.y + '-' + sectorX + '-' + sectorZ
      const page = (sheets[k] ??= {
        id: k,
        space,
        step,
        y: b.y,
        items: [],
        vertical: s.initial ? 'Z' : 'Y',
        title: phases[step] + (s.initial ? ' · Z ' : ' · Y ') + b.y,
        label: s.label,
        origin: s.origin,
      })
      page.items.push(b)
    }
    function inc(id: number, n = 1, rm = false) {
      if (catalog[id] && n > 0) {
        const c = rm ? remove : count
        c[id] = (c[id] || 0) + n
      }
    }
    const before = new Set(s.base.items.map(blockKey)),
      after = new Set(s.plan.items.map(blockKey))
    for (const b of s.base.items)
      if (!after.has(blockKey(b))) {
        inc(b.id, 1, true)
        add(b, 0)
      }
    const unchecked = new Set<string>()
    let missingSite = 0
    let firstMissing: Pt | undefined
    for (const [k, a] of Object.entries(s.plan.ground)) {
      const [x, z] = k.split(',').map(Number),
        b = ref(x, z)
      if (b.h === a.h && a.id === b.id) continue
      const verified = map === -1 || b.check
      if (!verified) {
        unchecked.add(k)
        if (onSite(s, x, z)) {
          const amount = siteWork(s, x, z).amount
          if (amount !== undefined) pending += Math.abs(amount)
          else {
            missingSite++
            firstMissing ??= { x, z }
          }
        } else if (!b.missing) pending += Math.abs(a.h - b.h)
        else warn({ x, z }, '缺少初始高程，请实测')
      } else {
        dig += Math.max(0, b.h - a.h)
        fill += Math.max(0, a.h - b.h)
        if (b.id !== a.id || b.h > a.h) inc(b.id, 1, true)
      }
      if (b.id === -11) warn({ x, z }, '参考图边缘，开工前确认可建范围')
      if (a.h < b.h || water(a.id)) add({ x, z, id: a.id, y: a.h, r: 0 }, 0)
      if (!water(a.id)) {
        const n = verified ? Math.max(1, a.h - b.h) : 1
        inc(a.id, n)
        for (let j = 1; j <= n; j++) add({ x, z, id: a.id, y: a.h - j, r: 0 }, 1)
      }
    }
    if (firstMissing) warn(firstMissing, '原址有 ' + missingSite + ' 格缺少地表或海床标高，详见「填挖图」')
    const occupancy = new Map<string, Block[]>(),
      roads = new Map<string, Pt>()
    const at = (x: number, z: number) => occupancy.get(pos(x, z)) || []
    for (const b of s.plan.items) {
      const [w, , d] = size(b.id, b.r)
      let collision = false,
        buried = false
      const changed = !before.has(blockKey(b))
      for (let i = 0; i < w; i++)
        for (let j = 0; j < d; j++) {
          const k = pos(b.x + i, b.z + j),
            group = occupancy.get(k) || []
          if (group.some((v) => overlap(b, v))) collision = true
          if (space === 'world' && changed && !ref(b.x + i, b.z + j).check) unchecked.add(k)
          if (future(b.x + i, b.z + j).h > b.y) buried = true
          group.push(b)
          occupancy.set(k, group)
        }
      if (!inBounds(s, b.x + w - 1, b.z + d - 1) || !inBounds(s, b.x, b.z)) warn(b, '超出区域边界')
      if (collision) warn(b, '摆放重叠 · ' + nameOf(b.id))
      if (buried) warn(b, '被地形遮挡 · ' + nameOf(b.id))
      if (!changed) continue
      const it = catalog[b.id]
      inc(b.id)
      if (b.tint) {
        const group = (colors[b.id] ??= {})
        group[b.tint] = (group[b.tint] ?? 0) + 1
      }
      add(
        b,
        it.cat === '自然' || it.cat === '家具' || it.cat === '壁纸'
          ? 4
          : ['roof', 'ridge'].includes(it.kind)
            ? 3
            : b.y <= future(b.x, b.z).h
              ? 1
              : 2,
      )

      if (it.kit) {
        let uneven = false
        for (let i = 0; i < w; i++)
          for (let j = 0; j < d; j++) {
            const a = future(b.x + i, b.z + j)
            if (a.h !== b.y || water(a.id)) uneven = true
          }
        if (uneven) warn(b, '套组地基高低不平或有水')
      }
    }
    unverified += unchecked.size
    for (const b of s.plan.items) {
      const kind = catalog[b.id].kind
      if (kind === 'door' || kind === 'kit') {
        const [w, , d] = size(b.id, b.r)
        const x = b.x + [Math.floor(w / 2), -1, Math.floor(w / 2), w][b.r],
          z = b.z + [d, Math.floor(d / 2), -1, Math.floor(d / 2)][b.r]
        if (
          !inBounds(s, x, z) ||
          future(x, z).h > b.y ||
          at(x, z).some((v) => v.y < b.y + 2 && v.y + size(v.id)[1] > b.y && catalog[v.id].kind !== 'door')
        )
          warn(b, '门口被遮挡')
      }
      if (kind === 'stair' && at(b.x, b.z).some((v) => v.y > b.y && v.y <= b.y + 2))
        warn(b, '楼梯上方净空不足')
      if (
        b.id === 1201 &&
        s.zones.some(
          (q) => q.name.includes('栖息地') && b.x >= q.x && b.x < q.x + q.w && b.z >= q.z && b.z < q.z + q.d,
        )
      ) {
        const grass = (x: number, z: number) => at(x, z).some((v) => v.id === 1201 && v.y === b.y)
        if (
          ![-1, 1].some((a) =>
            [-1, 1].some((c) => grass(b.x + a, b.z) && grass(b.x, b.z + c) && grass(b.x + a, b.z + c)),
          )
        )
          warn(b, '草丛栖息地建议检查 2 × 2 绿色草')
      }
    }
    for (const [k, c] of Object.entries(s.plan.ground))
      if ([1044, 1119, 695, 1414, 1519].includes(c.id)) {
        const [x, z] = k.split(',').map(Number)
        roads.set(k, { x, z })
      }
    let first = true
    for (const pt of roads.values()) {
      if (!first) warn(pt, '道路与其他铺装分离，确认是否需要连接')
      first = false
      const stack = [pt]
      roads.delete(pos(pt.x, pt.z))
      while (stack.length) {
        const { x, z } = stack.pop()!
        for (const [a, b] of [
          [1, 0],
          [0, 1],
          [-1, 0],
          [0, -1],
        ]) {
          const k = pos(x + a, z + b),
            next = roads.get(k)
          if (next && Math.abs(future(x, z).h - future(next.x, next.z).h) <= 1) {
            stack.push(next)
            roads.delete(k)
          }
        }
      }
    }
  }
  const pages = Object.values(sheets)
    .sort((a, b) => a.step - b.step || a.y - b.y || a.space.localeCompare(b.space))
    .map((page) => {
      let n = 17
      for (const b of page.items) for (const c of blockKey(b)) n = (Math.imul(31, n) + c.charCodeAt(0)) | 0
      return { ...page, id: page.id + '_' + n }
    })
  return {
    ...account(count, p.stock),
    earthwork: p.spaces.world.beaconSite ? summarizeSite(works(p.spaces.world)) : undefined,
    colors,
    notes: Object.entries(p.spaces).flatMap(([room, s]) => planningNotes(s, room)),
    remove,
    pages,
    issues,
    unverified,
    dig,
    fill,
    pending,
    total: Object.values(count).reduce((a, b) => a + b, 0),
  }
}
export type Guide = ReturnType<typeof book> & {
  name: string
  key: string
  map: string
  stock: Record<string, number>
  done: string[]
}
export const delta = (x: number, z: number) =>
  (x === 0 ? '' : (x > 0 ? '东' : '西') + Math.abs(x) + ' 格 ') +
    (z === 0 ? '' : (z > 0 ? '南' : '北') + Math.abs(z) + ' 格') || '原点'
const variant = (b: Pick<Block, 'id' | 'tint'>) => b.id + (b.tint || '')
export function totals(items: Block[]) {
  const groups = new Map<string, { id: number; tint?: string; count: number }>()
  for (const b of items) {
    const key = variant(b)
    const group = groups.get(key)
    if (group) group.count++
    else groups.set(key, { id: b.id, tint: b.tint, count: 1 })
  }
  return [...groups.values()].sort((a, b) => a.id - b.id)
}
export function sheetCanvas(page: Sheet, legend = false) {
  const c = document.createElement('canvas'),
    g = c.getContext('2d')!,
    items = page.items
  let x = Infinity,
    z = Infinity,
    r = -Infinity,
    t = -Infinity
  for (const b of items) {
    const [w, , d] = catalog[b.id] ? size(b.id, b.r) : [1, 1, 1]
    x = Math.min(x, b.x)
    z = Math.min(z, b.z)
    r = Math.max(r, b.x + w)
    t = Math.max(t, b.z + d)
  }
  const k = Math.max(3, Math.min(54, Math.floor(2400 / Math.max(r - x, t - z))))
  c.width = Math.max(720, (r - x) * k + 140)
  const entries = totals(items)
  c.height = (t - z) * k + 168 + (legend ? 32 * Math.ceil(entries.length / 3) + 45 : 0)
  g.fillStyle = '#fff'
  g.fillRect(0, 0, c.width, c.height)
  g.fillStyle = '#25443e'
  g.font = 'bold 24px sans-serif'
  g.fillText(
    page.title + '　·　' + page.label + ' (' + page.origin.x + ', ' + page.origin.z + ')',
    32,
    42,
    c.width - 50,
  )
  g.font = '18px sans-serif'
  g.fillText(
    '左上角距' + page.label + ' · ' + delta(x - page.origin.x, z - page.origin.z) + '   /   北 ↑',
    32,
    76,
  )
  g.translate(70, 125)
  const labels = new Map(entries.map((b, i) => [variant(b), i + 1]))
  for (const b of items) {
    const [w, , d] = catalog[b.id] ? size(b.id, b.r) : [1, 1, 1]
    const a = (b.x - x) * k,
      v = (b.z - z) * k
    g.fillStyle = b.tint || colorOf(b.id)
    g.fillRect(a, v, w * k, d * k)
    if (k >= 15) {
      g.textAlign = 'center'
      g.font = 'bold ' + Math.min(18, k * 0.47) + 'px sans-serif'
      const txt =
        String(labels.get(variant(b))) +
        (['建筑', '家具', '套组'].includes(catalog[b.id]?.cat) ? '↓←↑→'[b.r] : '')
      g.lineWidth = 3
      g.strokeStyle = '#ffffffb8'
      g.strokeText(txt, a + (w * k) / 2, v + (d * k) / 2 + 5)
      g.fillStyle = '#143832'
      g.fillText(txt, a + (w * k) / 2, v + (d * k) / 2 + 5)
    }
  }
  g.lineWidth = 1
  g.textAlign = 'center'
  g.font = '15px sans-serif'
  g.fillStyle = '#506e64'
  for (let j = 0; j <= r - x; j++) {
    g.strokeStyle = j % 5 ? '#163d3228' : '#163d3288'
    g.beginPath()
    g.moveTo(j * k, 0)
    g.lineTo(j * k, (t - z) * k)
    g.stroke()
    if (j < r - x && j % Math.ceil(31 / k) === 0) g.fillText('' + (x + j), j * k + k / 2, -12)
  }
  for (let j = 0; j <= t - z; j++) {
    g.strokeStyle = j % 5 ? '#163d3228' : '#163d3288'
    g.beginPath()
    g.moveTo(0, j * k)
    g.lineTo((r - x) * k, j * k)
    g.stroke()
    if (j < t - z && j % Math.ceil(20 / k) === 0) g.fillText('' + (z + j), -28, j * k + k / 2 + 4)
  }
  if (legend) {
    g.resetTransform()
    g.textAlign = 'left'
    g.font = '18px sans-serif'
    entries.forEach(({ id, tint, count }, i) => {
      const a = 35 + ((i % 3) * (c.width - 60)) / 3,
        v = (t - z) * k + 194 + 32 * Math.floor(i / 3)
      g.fillStyle = tint || colorOf(id)
      g.fillRect(a, v - 16, 18, 18)
      g.fillStyle = '#253c36'
      const text = nameOf(id) + (tint ? ' · ' + paintName(tint) : '')
      g.fillText(i + 1 + '. ' + text + ' × ' + count, a + 25, v, (c.width - 75) / 3 - 24)
    })
  }
  return c
}
export function save(name: string, content: string | Blob, type = 'application/json') {
  const link = document.createElement('a')
  link.download = name
  link.href = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type }) : content)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10000)
}
export function csv(g: Guide) {
  const rows = [
    [
      '物品编号',
      '名称',
      '类型',
      '计划',
      '已有',
      '缺口',
      '制作批数',
      '配方（每批）',
      '特长与工期',
      '其中需染色',
    ],
    ...g.bill.map((b) => {
      const it = catalog[b.id]
      return [
        b.id < 0 ? '套组' : b.id,
        it.name,
        it.proxy ? '规划占位' : it.cat,
        b.count,
        b.stock,
        b.short,
        b.times,
        Object.entries(it.needs || {})
          .map(([k, v]) => k + '×' + v)
          .join(' / '),
        it.kit || '',
        Object.entries(g.colors[b.id] || {})
          .map(([color, n]) => paintName(color) + '×' + n)
          .join(' / '),
      ]
    }),
    [],
    ['原料', '总计', '已有', '需备'],
    ...Object.entries(g.raw).map(([k, v]) => [k, v, g.stock[k] || 0, Math.max(0, v - (g.stock[k] || 0))]),
    [],
    ['场地', '挖方', '填方', '待测高差'],
    ['格', g.dig, g.fill, g.pending],
    [],
    ...(g.earthwork
      ? [
          ['西岸码头初始图估算', '平面格数', '方块数'],
          ...Object.entries(g.earthwork.totals).map(([kind, t]) => [
            workLabels[kind as WorkKind],
            t.area,
            kind === 'unknown' ? '' : t.quantity,
          ]),
          [],
        ]
      : []),
    ['拆除物', '个数'],
    ...Object.entries(g.remove).map(([k, v]) => [nameOf(+k), v]),
    [],
    ['规划标记（待核）'],
    ...g.notes.map((t) => [t]),
  ]
  save(
    g.name + '-备料.csv',
    '\uFEFF' +
      rows
        .map((row) =>
          row
            .map((value) => {
              if (typeof value !== 'string') return value
              const safe = /^\s*[=+@-]/.test(value) ? "'" + value : value
              return /[",\r\n]/.test(safe) ? '"' + safe.replaceAll('"', '""') + '"' : safe
            })
            .join(','),
        )
        .join('\r\n'),
    'text/csv;charset=utf-8',
  )
}
