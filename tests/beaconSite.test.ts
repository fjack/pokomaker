import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'
import {
  createBeaconSite,
  mapPoint,
  onSite,
  siteBounds,
  siteCSV,
  siteWork,
  summarizeSite,
  trialFill,
  works,
} from '../src/beaconSite'
import { book } from '../src/book'
import { size } from '../src/catalog'
import { unpackVolume, type Original } from '../src/design/data'
import { authored, Columns, offset } from '../src/landscape/columns'
import { arrangement, estimate } from '../src/landscape/layout'
import { checkProject } from '../src/store'
import { createBeacon, get, type InitialTerrain } from '../src/world'

const dir = 'pokopia-assets/maps/bleakbeach/'
const read = (name: string) => readFileSync(dir + name, 'utf8')
const initial = (name: string): InitialTerrain => JSON.parse(read(name + '.json')).spaces.world.initial
const surface = initial('bleakbeach'),
  solid = initial('bleakbeach-solid')
const volume = (() => {
  if (!existsSync(dir + 'volume.js')) return
  const [, palette, runs] = JSON.parse(read('volume.js').trim().slice('window.terrainData('.length, -1))
  return unpackVolume(272, palette, runs)
})()
const site = () => createBeaconSite(surface, solid, volume)

test('the initial quay stays intact and all 2072 anchors turn from diagram to map space', () => {
  const p = site()
  checkProject(p)
  const s = p.spaces.world
  assert.equal(p.map, 1)
  assert.equal(s.initial, surface)
  assert.deepEqual(s.base, { items: [], ground: {} })
  assert.deepEqual(s.origin, mapPoint(4, 14))
  assert.deepEqual(s.origin, { x: 46, z: 124 })
  assert.equal(get(s, 1, 46, 124, '初始').sourceName, '砖块地板')
  assert.deepEqual(mapPoint(13, 3), { x: 35, z: 115 })
  assert.deepEqual(siteBounds, { x: 21, z: 103, w: 33, d: 31 })
  assert.equal(siteWork(s, 35, 115).tower, true)
  const old = createBeacon().spaces.world
  assert.equal(s.plan.items.length, 2072)
  const transformed = old.plan.items.map((b) => {
    const [width] = size(b.id, b.r)
    const pt = mapPoint(b.x - old.beacon!.x + width - 1, b.z - old.beacon!.z)
    return { ...b, ...pt, r: (b.r + 3) % 4, y: b.id === 1416 ? 32 : 32 + b.y }
  })
  assert.deepEqual(s.plan.items, transformed)
  const door = s.plan.items.find((b) => b.id === 1522)!
  assert.deepEqual([door.x, door.z, door.y, door.r], [43, 126, 33, 3])
  assert.equal(s.plan.ground['52,119'], undefined)
  assert.equal(Object.keys(s.plan.ground).length, 756)
  assert.throws(() => createBeaconSite(solid, surface))
})

test('earthwork counts solid blocks and distinguishes water, old walls, ground and missing data', () => {
  const p = site(),
    s = p.spaces.world
  const cells = works(s),
    all = summarizeSite(cells)
  assert.deepEqual(all, {
    totals: {
      sea: { area: 201, quantity: 519 },
      raise: { area: 6, quantity: 10 },
      dig: { area: 6, quantity: 16 },
      wall: { area: 2, quantity: volume ? 5 : 6 },
      dry: { area: 3, quantity: 0 },
      flat: { area: 136, quantity: 0 },
      unknown: { area: 402, quantity: 0 },
    },
    submerged: 479,
    soundings: 0,
    withoutSurface: 400,
    area: 756,
  })
  const base = cells.filter((c) => c.foundation)
  assert.equal(base.length, 207)
  assert.deepEqual(summarizeSite(base).totals.sea, { area: 63, quantity: 117 })
  assert.equal(base.filter((c) => c.kind === 'unknown').length, 82)
  assert.equal(base.filter((c) => c.tower && c.kind === 'unknown').length, 42)
  assert.deepEqual(
    cells.filter((c) => c.kind === 'dig').map((a) => [a.x, a.z, a.amount]),
    [
      [42, 120, -3],
      [43, 120, -3],
      [42, 121, -3],
      [43, 121, -3],
      [42, 122, -2],
      [43, 122, -2],
    ],
  )
  assert.equal(siteWork(s, 38, 122).amount, 1)
  assert.equal(siteWork(s, 38, 119).kind, 'dry')
  assert.equal(siteWork(s, 38, 107).amount, 7)
  assert.equal(siteWork(s, 38, 105).amount, undefined)
  assert.equal(siteWork(s, 35, 115).amount, undefined)
  assert.equal(siteWork(s, 48, 132).gap, volume ? 1 : 0)
  const est = estimate(s, 1, { ...siteBounds, name: '码头' })
  assert.deepEqual([est.dig, est.fill, est.unknown], [volume ? 21 : 22, 529, 402])
  const guide = book(p)
  assert.deepEqual(guide.earthwork, all)
  assert.deepEqual(
    guide.issues.map((e) => e.reason),
    ['原址有 402 格缺少地表或海床标高，详见「填挖图」'],
  )
  const noVolume = createBeaconSite(surface, solid).spaces.world
  assert.equal(noVolume.beaconSite!.gaps, undefined)
  assert.equal(siteWork(noVolume, 48, 132).amount, -3)
})

test('trial totals never become measurements and measured heights survive import', () => {
  const p = site(),
    s = p.spaces.world
  const before = JSON.stringify(s)
  const cells = works(s)
  const base = cells.filter((c) => c.foundation)
  assert.equal(
    cells.reduce((n, c) => n + trialFill(c, 3), 0),
    2022,
  )
  assert.equal(
    base.reduce((n, c) => n + trialFill(c, 3), 0),
    246,
  )
  const rows = siteCSV(cells).split('\r\n')
  assert.equal(rows.length, 757)
  assert.deepEqual(
    rows
      .find((r) => r.startsWith('35,115,'))!
      .split(',')
      .slice(7, 14),
    ['', '32', '待测', '', '', '', ''],
  )
  assert.equal(JSON.stringify(s), before)
  s.beaconSite!.soundings = { '35,115': 29 }
  const copy = JSON.parse(JSON.stringify(p))
  checkProject(copy)
  const stats = summarizeSite(works(copy.spaces.world))
  assert.equal(stats.totals.sea.quantity, 522)
  assert.equal(stats.totals.unknown.area, 401)
  assert.equal(stats.soundings, 1)
  assert.equal(get(s, 1, 35, 115, '初始').missing, true)
  assert.equal(siteWork(s, 35, 115).amount, 3)
  s.beaconSite!.soundings = { '35,115': 128 }
  assert.throws(() => checkProject(p))
  s.beaconSite!.soundings = { '54,105': 16 }
  assert.throws(() => checkProject(p))
  assert.equal(onSite(s, 54, 105), false)
  s.beaconSite!.soundings = {}
  s.beaconSite!.gaps = { '48,132': [33, 33] }
  assert.throws(() => checkProject(p))
})

test('3D fills the submerged span, drains dry trenches and leaves non-project sea alone', () => {
  const s = site().spaces.world
  const before = new Columns(s, '初始', volume, 128)
  const after = new Columns(s, '规划', volume, 128)
  for (const c of works(s)) {
    const col = after.at(c.x, c.z)!
    assert.equal(col.high, c.target)
    assert.equal(col.data[offset + c.target - 1], authored(s.plan.ground[c.k].id))
    if (c.kind === 'sea')
      for (let z = c.bed!; z < c.target; z++)
        assert.equal(col.data[offset + z], authored(s.plan.ground[c.k].id))
  }
  assert.equal(before.at(42, 122)!.high, 32)
  assert.equal(after.at(42, 122)!.high, 29)
  assert.deepEqual(after.at(52, 119), before.at(52, 119))
  const obj: Original = { x: 47, z: 131, y: 34, id: 1409, r: 2, name: '斜斜屋顶砖', variant: 176 }
  const near = { ...obj, x: 46, z: 132 }
  const marked = createBeaconSite(surface, solid, volume, [obj, near]).spaces.world
  assert.deepEqual(arrangement(marked, '初始', [obj, near]), [obj, near])
  assert.deepEqual(arrangement(marked, '规划', [obj, near]), [near])
})
