import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { catalog, list } from '../src/catalog'
import { create, get, pos, stamp, space, maps, templates, type Project, type Block } from '../src/world'
import { checkProject } from '../src/store'
import { book } from '../src/book'
import { checkDesign, flagObjects, geology, unpackVolume, type Original, type Line } from '../src/design/data'
import { survey, surface, findSites, footprint } from '../src/design/siting'
import { habitats, habitatDraft, evidence, recommend, influence, choices } from '../src/design/ecology'
import {
  doors,
  inspectHome,
  pathfind,
  walkGrid,
  threshold,
  styles,
  restyle,
  connected,
  facilityCheck,
  linePoints,
} from '../src/design/town'
import { suggestions } from '../src/design/models'

function fixture(i = 0, variant = '') {
  const slug = maps[i].slug
  return JSON.parse(
    readFileSync('pokopia-assets/maps/' + slug + '/' + slug + variant + '.json', 'utf8'),
  ) as Project
}
const box = { x: 2, z: 2, w: 6, d: 6, name: '' }
const flag: Original = { x: 3, z: 3, y: 0, r: 0, id: 710, variant: 12, name: '蜜汁苹果树' }
const block = (id: number, x = 3, z = 3, y = 0): Block => ({ x, z, y, id, r: 0 })

test('six terrain pairs support siting and the best site uses the same elevation offsets as the stamp', () => {
  for (let map = 0; map < 6; map++) {
    const p = fixture(map),
      s = p.spaces.world
    checkProject(p)
    checkProject(fixture(map, '-solid'))
    const a = surface(s, map, false)
    for (const [id] of templates.entries()) {
      const [best] = findSites(a, id)
      assert.ok(best)
      const f = footprint(id, best.r),
        v = survey(a, f, best)
      assert.deepEqual(v.errors, [])
      assert.equal(v.dig, best.dig)
      assert.equal(v.fill, best.fill)
      if (!id && !map) {
        assert.deepEqual(
          [best.x, best.z, best.r, best.base, v.dig, v.fill, v.old],
          [128, 110, 1, 37, 70, 79, 497],
        )
        assert.equal(survey(a, f, best, 'corner').base, 38)
        assert.equal(survey(a, f, best, 36).base, 36)
      }
      const copy = structuredClone(s)
      stamp(copy, id, best.x, best.z, best.r, false, v.base)
      for (const [k, g] of Object.entries(copy.plan.ground)) {
        const [x, z] = k.split(',').map(Number)
        assert.equal(g.h - get(s, map, x, z).h, v.delta[x - best.x + (z - best.z) * f.w])
      }
    }
  }
})
test('site restrictions survive water overrides, mirroring, rotation and region limits', () => {
  const s = space(45, 37, 0, 0)
  const t = footprint(0, 1, true)
  assert.deepEqual([t.w, t.d], [20, 24])
  const at = { x: 1, z: 1 }
  flagObjects(s, [flag], '保留')
  s.plan.ground['4,2'] = { h: 0, id: 0 }
  s.plan.ground['4,3'] = { h: 0, id: 0, sourceName: '熔岩' }
  s.plan.items.push(block(1326, 6, 7))
  const a = surface(s, 0, true, [flag], false)
  const v = survey(a, t, at, 'fit', true)
  assert.ok(v.errors.some((x) => x.includes('保留')))
  assert.ok(v.errors.some((x) => x.includes('熔岩')))
  assert.ok(v.errors.some((x) => x.includes('物件')))
  assert.ok(!v.errors.some((x) => x.includes('流体')))
  assert.ok(survey(a, t, { x: 33, z: 33 }).counts[6])
  assert.ok(survey(a, t, at, 128).counts[7])
  assert.deepEqual(findSites(a, 0, true, box), [])
  assert.equal(survey(a, t, at).objects, 1)
  flagObjects(s, [flag], '拆除')
  assert.equal(survey(surface(s, 0, true, [flag]), t, at).objects, 0)
})
test('volume runs are half-open and gaps are distinct from missing columns', () => {
  const v = unpackVolume(
    3,
    { 301: ['海水', 0, true] },
    Buffer.from([1, 0, 1, 0, 29, 59, 45, 1]).toString('base64'),
  )
  const s = space(3, 3, 1, 1)
  assert.equal(geology(v, s, 1, 1, 29)?.[0], '海水')
  assert.equal(geology(v, s, 1, 1, 58)?.[0], '海水')
  assert.equal(geology(v, s, 1, 1, 59), null)
  assert.equal(geology(v, s, 0, 1, 29), undefined)
  assert.throws(() => unpackVolume(3, {}, 'QQ=='))
})
test('local stratigraphy matches every known initial surface cell when available', (t) => {
  let count = 0
  for (let i = 0; i < 6; i++) {
    const path = 'pokopia-assets/maps/' + maps[i].slug + '/volume.js'
    if (!existsSync(path)) continue
    const s = fixture(i).spaces.world
    const [slug, palette, runs] = JSON.parse(
      readFileSync(path, 'utf8').trim().slice('window.terrainData('.length, -1),
    )
    assert.equal(slug, maps[i].slug)
    const v = unpackVolume(s.width, palette, runs)
    for (const n of v.columns.keys()) {
      const x = n % s.width,
        z = Math.floor(n / s.width),
        g = get(s, i, x, z, '初始')
      assert.equal(geology(v, s, x, z, g.h - 1)?.[0], g.sourceName)
      count++
    }
  }
  if (!count) t.skip('No optional local volumes')
  else t.diagnostic(count + ' surface cells compared')
})
test('habitat helper keeps known quantities, prompts on uncertain counts and reuses only adjacent plants', () => {
  assert.equal(habitats.length, 257)
  assert.equal(habitats.filter((h) => h.items.every((v) => v.count)).length, 236)
  assert.ok(habitats.flatMap((h) => h.items.flatMap(choices)).every((id) => catalog[id]))
  const s = space(12, 12, 4, 4)
  const draft = (id = 3) => habitatDraft(s, 0, true, box, habitats.find((h) => h.id === id)!, [], [])
  assert.equal(draft().blocks.length, 4)
  assert.ok(draft(4).unresolved)
  s.plan.items.push(block(1201, 2, 2), block(1201, 7, 7))
  const a = draft()
  assert.equal(a.parts[0].have, 1)
  assert.equal(a.blocks.length, 3)
  s.plan.items.push(...a.blocks)
  assert.equal(draft().blocks.length, 0)
  s.plan.ground['1,2'] = { h: 0, id: 0, sourceName: '海水' }
  const info = evidence(s, 0, true, box, [flag])
  assert.ok(info.clues.has('树荫'))
  assert.ok(recommend(habitats.find((h) => h.id === 43)!, info) > recommend(habitats[2], info))
  flagObjects(s, [flag], '拆除')
  assert.ok(!evidence(s, 0, true, box, [flag]).clues.has('树荫'))
  const tiny = space(2, 2, 0, 0)
  tiny.plan.ground['1,1'] = { h: 4, id: 1002 }
  assert.ok(habitatDraft(tiny, 0, true, { ...box, x: 0, z: 0, w: 2, d: 2 }, habitats[2], [], []).unresolved)
})
test('environment layers vary by distance, temperature source, shade and room', () => {
  const s = space(10, 10, 2, 2)
  s.plan.items.push(block(1521), block(1298), block(1409, 4, 3, 3))
  s.plan.ground['3,3'] = { h: 0, id: 0 }
  const result = influence(s, 0, true, '亮度', 2).result
  assert.ok(result[33] > result[32] && result[34] < 0)
  assert.equal(result[36], 0)
  assert.ok(influence(s, 0, true, '温度', 2).result[33] < 0)
  assert.ok(influence(s, 0, true, '湿润度', 2).result[32] > 0)
  assert.equal(influence(space(10, 10, 2, 2), -1, false, '湿润度', 2).result[32], 0)
})
test('houses check door orientation, enclosure, distinct furniture, kits and size', () => {
  const p = create(0, true),
    s = p.spaces.world
  const [door] = doors(s)
  assert.deepEqual(threshold(door), { x: 148, z: 68 })
  const home = inspectHome(p, 'world', door, false)
  assert.equal(home.area.size, 28)
  assert.deepEqual(home.issues, [])
  assert.ok(inspectHome(p, 'world', door, false, true).opening.length)
  s.plan.items = s.plan.items.filter((b) => catalog[b.id].cat !== '家具')
  assert.ok(inspectHome(p, 'world', door, true).issues.some((t) => t.includes('3 种')))
  assert.ok(inspectHome(p, 'world', undefined, false).issues.length)
  assert.ok(inspectHome(p, 'world', block(-1), true).issues.some((t) => t.includes('中型')))
  const kit = { ...block(-3), uid: 'room' }
  p.spaces['room:0'] = space(8, 8, 4, 4)
  p.spaces['room:0'].plan.items.push(block(1326), block(1328), block(1328), block(1340))
  assert.equal(inspectHome(p, 'world', kit, true).kinds.length, 3)
})
test('walk routing finds a detour before suggesting stairs, bridges or obstacle clearance', () => {
  const s = space(5, 3, 0, 0),
    start = { x: 0, z: 1 },
    end = { x: 4, z: 1 }
  const route = () => pathfind(walkGrid(s, 0, true), start, end)
  s.plan.ground['2,1'] = { id: 1007, h: 5 }
  assert.equal(route().points.length, 7)
  assert.deepEqual(route().repairs, [])
  for (let z = 0; z < 3; z++) s.plan.ground[pos(2, z)] = { id: 1007, h: 5 }
  assert.ok(route().repairs[0].reason.includes('台阶'))
  for (let z = 0; z < 3; z++) s.plan.ground[pos(2, z)] = { id: 0, h: 0 }
  assert.equal(route().repairs[0].reason, '架桥')
  s.plan.items.push(block(1046, 2, 1))
  assert.equal(route().repairs.length, 0)
  flagObjects(
    s,
    [0, 1, 2].map((z) => ({ ...flag, x: 2, z })),
    '保留',
  )
  assert.ok(route().error)
  assert.equal(
    pathfind(walkGrid(space(2, 2, 0, 0), 0, true), { x: 1, z: 0 }, { x: 0, z: 1 }).points.length,
    3,
  )
})
test('lines connect only at the same height and type, and warn about missing facilities', () => {
  const line: Line = {
    kind: '电力',
    points: [
      { x: 1, z: 3, y: 0 },
      { x: 6, z: 3, y: 0 },
    ],
  }
  const other: Line = {
    kind: '电力',
    points: [
      { x: 3, z: 1, y: 0 },
      { x: 3, z: 6, y: 0 },
    ],
  }
  const s = space(10, 10, 5, 5)
  assert.equal(linePoints(line).length, 6)
  assert.deepEqual(
    [
      ...connected(
        [
          line,
          other,
          { ...other, kind: '铁轨' },
          { ...line, points: line.points.map((p) => ({ ...p, y: 1 })) },
        ],
        0,
      ),
    ],
    [0, 1],
  )
  assert.ok(facilityCheck(s, 0, true, [line]).warnings.length)
  s.plan.items.push(block(1379))
  assert.deepEqual(facilityCheck(s, 0, true, [line]).warnings, [])
  assert.ok(facilityCheck(s, 0, true, [{ ...other, kind: '缆车' }]).warnings.length)
  assert.doesNotThrow(() => facilityCheck(s, 0, true, [{ kind: '缆车', points: [other.points[0]] }]))
})
test('style previews are non-mutating, retain heights and skip protected items', () => {
  const s = space(12, 12, 4, 4)
  s.plan.items.push(block(1409), block(1409, 4, 3), block(1328, 5, 3), block(1100, 6, 4))
  s.plan.ground['4,3'] = { id: 1046, h: 4 }
  flagObjects(s, [flag], '保留')
  const copy = structuredClone(s),
    draft = restyle(s, box, styles[2])
  assert.deepEqual(s, copy)
  assert.equal(draft.skipped, 1)
  assert.equal(draft.layer.items[0].id, 1409)
  assert.equal(draft.layer.items[1].id, 454)
  assert.deepEqual(draft.layer.ground['4,3'], { id: 1154, h: 4 })
  assert.equal(catalog[draft.layer.items[2].id].kind, 'chair')
})
test('backup validation and handbook distinguish markers from confirmed quantities and keep media local', () => {
  const p = create(0),
    s = p.spaces.world
  assert.equal(new Set(list.map(i => i.id)).size, list.length)
  assert.ok(list.some(i => i.proxy))
  for (const id of [1378, 1379, 1381, 1302, 1635, 1849]) assert.ok(catalog[id] && !catalog[id].proxy)
  assert.ok(list.filter(i => i.proxy).every(i => !i.needs && !i.yield))
  assert.ok(Object.keys(suggestions).every((i) => catalog[+i]))
  checkProject(p)
  s.design = {
    voxels: [
      { x: 2, z: 3, y: 20, id: -1 },
      { x: 3, z: 3, y: 20, id: -1 },
    ],
    finishes: { 1326: { model: '3ee7ff52', scale: 1, turn: 2 } },
    lines: [
      {
        kind: '电梯',
        points: [
          { x: 8, z: 4, y: 5 },
          { x: 8, z: 4, y: 10 },
        ],
      },
    ],
  }
  flagObjects(s, [flag], '拆除')
  checkProject(JSON.parse(JSON.stringify(p)))
  const g = book(p)
  assert.equal(g.notes.length, 3)
  assert.ok(g.notes.some((t) => t.includes('挖空 × 2') && t.includes('Y 21')))
  assert.ok(!JSON.stringify(g).includes('3ee7ff52'))
  assert.deepEqual([g.total, g.dig, g.fill, g.pending], [0, 0, 0, 0])
  s.design.voxels![0].y = 500
  assert.throws(() => checkProject(p))
  s.design.voxels = []
  s.design.finishes![1326].model = '../private'
  assert.ok(!checkDesign(s))
  delete s.design.finishes
  s.design.lines![0].points[0].x = -1
  assert.throws(() => checkProject(p))
})
