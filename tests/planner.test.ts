import test from 'node:test'
import assert from 'node:assert/strict'
import { account, book } from '../src/book'
import {
  create,
  pattern,
  stamp,
  transform,
  overlap,
  maps,
  natural,
  get,
  switchBaseline,
  space,
} from '../src/world'
import { list, catalog, size } from '../src/catalog'
import { checkProject } from '../src/store'
test('seven maps contain independent surface data at full reference resolution', () => {
  assert.equal(maps.length, 7)
  assert.equal(new Set(maps.map((m) => m.grid)).size, 7)
  for (const [i, m] of maps.entries()) {
    assert.equal(m.grid.length, m.n * m.n)
    assert.ok(m.grid.includes('G'))
    const p = create(i)
    checkProject(p)
    assert.equal(p.spaces.world.width, m.n * 8)
    assert.deepEqual(get(p.spaces.world, i, 8, 8), natural(i, 8, 8))
    assert.equal(book(p).total, 0)
  }
})
test('recipes and rotated dimensions use item IDs', () => {
  assert.ok(list.length >= 110)
  assert.deepEqual(size(1324, 1), [1, 1, 2])
  assert.deepEqual(size(2057, 0), [1, 2, 1])
  const { raw, bill } = account({ 1046: 126, 2663: 1 }, { 1046: 16 })
  assert.equal(bill[0].times, 11)
  assert.equal(raw['木材'], 22)
  assert.equal(raw['纸'], 6)
  assert.equal(account({ 1046: 11 }, {}).raw['木材'], 4)
  assert.equal(account({ 1046: 11 }, { 1046: 11 }).bill[0].short, 0)
})
test('template bounds and 3D conflicts after rotations and mirrors', () => {
  for (let i = 0; i < 3; i++)
    for (let r = 0; r < 4; r++)
      for (const m of [true, false]) {
        const p = create(4),
          s = p.spaces.world
        stamp(s, i, 25, 45, r, m)
        const a = s.plan.items
        assert.ok(a.length > 200)
        assert.ok(a.every((b) => b.x >= 25 && b.z >= 45 && catalog[b.id]))
        for (let j = 0; j < a.length; j++)
          assert.ok(!a.slice(0, j).some((v) => overlap(v, a[j])), 'overlap ' + JSON.stringify(a[j]))
        assert.ok(book(p).pages.length > 4)
      }
  const bs = pattern(0).blocks
  assert.deepEqual(transform(bs, 24, 20, 4, false), bs)
})
test('confirmed topography is kept apart from estimated changes and initial terrain', () => {
  const p = create(0),
    s = p.spaces.world
  s.base.ground['150,65'] = { id: 1002, h: 1, check: true }
  s.plan.ground['150,65'] = { id: 1001, h: 4 }
  s.plan.ground['150,66'] = { id: 1002, h: -3 }
  assert.equal(get(s, 0, 150, 65, '初始').h, 0)
  assert.equal(get(s, 0, 150, 65, '现状').h, 1)
  const g = book(p)
  assert.equal(g.dig, 0)
  assert.equal(g.pending, 3)
  assert.equal(g.fill, 3)
  assert.equal(g.bill.find((v) => v.id === 1001)?.count, 3)
})
test('existing objects, removals, kits and their rooms', () => {
  const p = create(0),
    s = p.spaces.world
  switchBaseline(s, (l) => l.items.push({ x: 140, z: 60, y: 0, r: 1, id: 1544 }))
  assert.equal(book(p).total, 0)
  s.plan.items.pop()
  assert.equal(book(p).remove[1544], 1)
  s.plan.items.push({ id: -3, x: 141, y: 0, z: 70, r: 0, uid: 'a' })
  p.spaces['a:0'] = space(9, 9, 1, 1)
  p.spaces['a:0'].plan.items.push({ x: 0, z: 0, id: 1046, r: 0, y: 0 })
  assert.equal(book(p).total, 2)
  assert.equal(book(p).raw['木材'], 22)
})
test('warnings detect exits and stairs, demo starts without collisions', () => {
  const p = create(0, true)
  assert.equal(book(p).issues.length, 0)
  const s = p.spaces.world
  s.plan.items.push({ x: 148, z: 68, id: 1042, y: 1, r: 0 }, { x: 148, z: 69, id: 1042, y: 2, r: 0 })
  assert.ok(book(p).issues.some((i) => i.reason.includes('门口')))
  assert.ok(book(p).issues.some((i) => i.reason.includes('净空')))
  const wrong = structuredClone(p)
  wrong.spaces.world.plan.items[0].id = 999999
  assert.throws(() => checkProject(wrong))
  checkProject(JSON.parse(JSON.stringify(p)))
})

test('checks each grid position under a building, including a far-corner collision', () => {
  const p = create(0),
    s = p.spaces.world
  s.base.ground['150,65'] = { id: 1002, h: 0, check: true }
  s.plan.items.push(
    { x: 154, z: 68, id: 1046, y: 0, r: 0 },
    { x: 150, z: 65, id: -3, y: 0, r: 0, uid: 'home' },
  )
  const report = book(p)
  assert.equal(report.unverified, 19)
  assert.equal(report.issues.filter((i) => i.reason.includes('摆放重叠')).length, 1)
  s.plan.ground['154,68'] = { id: 1002, h: 2 }
  assert.equal(book(p).issues.filter((i) => i.reason.includes('被地形遮挡')).length, 2)
})

test('imported Z-up surfaces preserve gaps, layers, and elevation in the construction guide', () => {
  const p = create(0)
  const s = (p.spaces.world = space(2, 2, 0, 0))
  s.initial = {
    format: 'xyz-v1',
    datum: 38,
    rows: ['2600200000', '3b15d6e04d'],
    materials: {
      2: { name: '普通土', id: 1001 },
      349: { name: '海水', id: 0 },
      77: { name: '空岛的崖岩', id: 1007 },
    },
  }
  checkProject(JSON.parse(JSON.stringify(p)))
  assert.equal(get(s, 0, 1, 0).missing, true)
  assert.deepEqual(get(s, 0, 0, 1), { id: 0, h: 59, sourceName: '海水' })
  assert.equal(get(s, 0, 1, 1).h, 110)
  s.base.ground['0,0'] = { id: 1001, h: 39, check: true }
  s.plan.ground['0,0'] = { id: 1002, h: 41 }
  assert.equal(get(s, 0, 0, 0, '初始').h, 38)
  assert.equal(get(s, 0, 0, 0, '现状').h, 39)
  assert.equal(get(s, 0, 0, 0).h, 41)
  assert.equal(book(p).fill, 2)
  assert.deepEqual(book(p).pages.map((page) => page.title), ['地基与铺装 · Z 39', '地基与铺装 · Z 40'])
  for (const row of ['26002', 'ff00200000', '010ff00000', '0000200000', 'xx00200000']) {
    s.initial.rows[0] = row
    assert.throws(() => checkProject(p))
  }
})
