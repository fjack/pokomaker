import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { space, maps, get } from '../src/world'
import {
  flagObjects,
  footprint,
  protectedAt,
  unpackVolume,
  type Original,
  type Volume,
} from '../src/design/data'
import { arrangement, estimate } from '../src/landscape/layout'
import { swatch } from '../src/landscape/colors'
import { Columns, offset, authored, changedChunks } from '../src/landscape/columns'
import { buildTerrain } from '../src/landscape/mesh'
import type { SurfaceAtlas } from '../src/landscape/atlas'
import type { Mesh } from 'three'
const rock: Original = { x: 2, z: 2, y: 6, id: 404, r: 2, variant: 122, name: '石头' }
const center: Original = { x: 4, z: 10, y: 6, id: 99, r: 0, variant: 2690, name: '荒野的宝可梦中心套组' }
const volume: Volume = {
  palette: { 81: ['枯萎的草原草皮', 1002, false], 2: ['普通土', 1001, false], 349: ['海水', 0, true] },
  columns: new Map([[0, [0, 2, 2, 4, 5, 2, 5, 6, 81, 6, 8, 349]]]),
}
function fixture() {
  const s = space(16, 16, 4, 10)
  s.initial = {
    format: 'xyz-v1',
    rows: Array(16).fill('06051'.repeat(16)),
    datum: 6,
    materials: { 81: { name: '枯萎的草原草皮', id: 1002 } },
  }
  return s
}
test('disjoint layers, solid mode, cut heights and authored edits do not mutate originals', () => {
  const s = fixture()
  const sample = (solid: boolean, cut = 128, stage: '初始' | '规划' | '现状' = '初始') =>
    Array.from(new Columns(s, stage, { ...volume, solid }, cut).at(0, 0)!.data.slice(offset, offset + 9))
  assert.deepEqual(sample(false), [2, 2, 0, 0, 2, 81, 349, 349, 0])
  assert.deepEqual(sample(true), [2, 2, 0, 0, 2, 81, 0, 0, 0])
  assert.deepEqual(sample(false, 4), [2, 2, 0, 0, 0, 0, 0, 0, 0])
  s.plan.ground['0,0'] = { ...get(s, 0, 0, 0), h: 7 }
  s.design = {
    voxels: [
      { x: 0, z: 0, y: 1, id: -1 },
      { x: 0, z: 0, y: 3, id: 0 },
    ],
  }
  assert.deepEqual(sample(true, 128, '规划'), [2, 0, 0, authored(0), 2, 81, 81, 0, 0])
  assert.deepEqual(sample(true, 128, '现状'), sample(true))
  assert.equal(new Columns(s, '初始', undefined, 128).at(0, 0)?.high, 6)
  assert.notEqual(swatch(1002, '草原草皮'), swatch(1002, '枯萎的草原草皮'))
})
test('only exterior faces are emitted with outward normals, also at chunk boundaries', () => {
  const s = fixture()
  s.width = 32
  const cols = new Columns(
    s,
    '初始',
    {
      palette: volume.palette,
      columns: new Map([
        [15, [1, 2, 2]],
        [16, [1, 2, 2]],
      ]),
    },
    128,
  )
  const atlas = { coords: () => [0, 0] } as unknown as SurfaceAtlas
  for (const cx of [0, 1]) {
    const group = buildTerrain(cx, 0, cols, atlas, new Set(), false)
    const g = (group.children[0] as Mesh).geometry
    assert.equal(g.index?.count, (5 + 3) * 6)
    const p = g.getAttribute('position'),
      n = g.getAttribute('normal')
    for (let i = 0; i < p.count; i++) {
      const dot =
        (p.getX(i) - (15.5 + cx)) * n.getX(i) + (p.getY(i) - 1.5) * n.getY(i) + (p.getZ(i) - 0.5) * n.getZ(i)
      assert.ok(dot > 0.4)
      assert.notEqual(n.getX(i), cx ? -1 : 1)
    }
  }
})
test('rotated multi-cell landmarks and plan-only removal or protection', () => {
  const s = fixture(),
    all = [rock, center]
  assert.deepEqual(footprint(center), { x: 4, z: 5, w: 8, d: 6, h: 3 })
  assert.deepEqual(footprint({ ...center, r: 1, x: 87, z: 88 }), { x: 82, z: 81, w: 6, d: 8, h: 3 })
  assert.deepEqual(arrangement(s, '初始', all, true), [center])
  flagObjects(s, [center], '保留')
  assert.equal(protectedAt(s).size, 48)
  assert.ok(protectedAt(s).has('11,5'))
  flagObjects(s, [rock], '拆除')
  assert.deepEqual(arrangement(s, '初始', all), all)
  assert.deepEqual(arrangement(s, '现状', all), all)
  assert.deepEqual(arrangement(s, '规划', all), [center])
  flagObjects(s, [rock], '保留')
  assert.deepEqual(arrangement(s, '初始', all, true), all)
  flagObjects(s, [center])
  s.plan.items.push({ x: 11, z: 5, y: 6, r: 0, id: 1002 })
  assert.deepEqual(arrangement(s, '规划', all), [rock])
  assert.equal(s.base.items.length, 0)
})
test('area estimates separate original removal from planned material usage', () => {
  const s = fixture()
  flagObjects(s, [rock], '拆除')
  s.plan.ground['1,1'] = { id: 1001, h: 9 }
  s.plan.ground['2,2'] = { id: 1002, h: 4 }
  s.plan.ground['6,1'] = { id: 1007, h: 10 }
  s.plan.items.push({ x: 1, z: 2, y: 6, id: 679, r: 0 })
  const a = estimate(s, 0, { name: '地块', x: 1, z: 1, w: 2, d: 2 }, [center, rock])
  assert.deepEqual([a.count, a.remove, a.dig, a.fill, a.items], [1, 1, 2, 3, 1])
  assert.deepEqual(
    a.bill.map((b) => [b.id, b.count]),
    [
      [1001, 3],
      [679, 1],
      [1002, 1],
    ],
  )
})
test('rendered columns agree with the raw code and elevation for both local variants', (t) => {
  let count = 0
  for (const [i, { slug }] of maps.slice(0, 6).entries()) {
    const dir = 'pokopia-assets/maps/' + slug + '/'
    if (!existsSync(dir + 'volume.js')) continue
    const [, palette, runs] = JSON.parse(
      readFileSync(dir + 'volume.js', 'utf8')
        .trim()
        .slice('window.terrainData('.length, -1),
    )
    for (const solid of [false, true]) {
      const s = JSON.parse(readFileSync(dir + slug + (solid ? '-solid' : '') + '.json', 'utf8')).spaces.world
      const cols = new Columns(s, '初始', { ...unpackVolume(s.width, palette, runs), solid }, 128)
      for (let z = 0; z < s.depth; z++)
        for (let x = 0; x < s.width; x++) {
          const v = cols.at(x, z)!,
            expected = get(s, i, x, z, '初始')
          if (expected.missing) {
            assert.equal(v.low, v.high)
            continue
          }
          assert.equal(v.high, expected.h)
          assert.equal(
            v.data[v.high - 1 + offset],
            parseInt(s.initial.rows[z].slice(x * 5 + 2, x * 5 + 5), 16),
          )
          count++
        }
    }
  }
  if (!count) t.skip('No optional volumes')
  else t.diagnostic(count + ' top elevations and raw material IDs checked')
})

test('terrain rebuilds are localized across edits and project stage transitions', () => {
  const a = fixture(),
    b = structuredClone(a)
  b.plan.items.push({ x: 2, y: 6, z: 2, id: 679, r: 0 })
  assert.equal(changedChunks(a, '初始', b, '规划').size, 0)
  b.plan.ground['15,8'] = { id: 1002, h: 7 }
  assert.deepEqual(changedChunks(a, '初始', b, '规划'), new Set(['0,0', '1,0']))
  b.design = { voxels: [{ x: 8, z: 16, y: 3, id: -1 }] }
  assert.deepEqual(changedChunks(b, '规划', a, '现状'), new Set(['0,0', '1,0', '0,1']))
})
