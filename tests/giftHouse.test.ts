import test from 'node:test'
import assert from 'node:assert/strict'
import { book, totals } from '../src/book'
import { catalog, festive, size } from '../src/catalog'
import { footprint, survey, surface } from '../src/design/siting'
import { giftHouse } from '../src/giftHouse'
import { checkProject } from '../src/store'
import { create, createGiftHouse, pattern, stamp, templates, transform } from '../src/world'

const index = templates.indexOf(giftHouse)
test('gift house has a continuous shopfront opening, aligned steps and no proxy items', () => {
  const { tiles, blocks } = pattern(index)
  assert.equal(tiles.length, 29 * 19)
  const occupied = new Map<string, number>()
  for (const b of blocks) {
    assert.ok(!catalog[b.id].proxy && (!b.tint || catalog[b.id].paint))
    const [w, h, d] = size(b.id, b.r)
    for (let x = b.x; x < b.x + w; x++)
      for (let z = b.z; z < b.z + d; z++)
        for (let y = b.y; y < b.y + h; y++) {
          const k = [x, z, y].join(',')
          assert.ok(!occupied.has(k), k)
          occupied.set(k, b.id)
        }
  }
  const at = (x: number, z: number, y: number) => occupied.get([x, z, y].join(','))
  for (let x = 12; x <= 18; x++) {
    assert.equal(at(x, 12, 0), 1105)
    for (let y = 1; y <= 4; y++) assert.equal(at(x, 12, y), undefined)
    assert.equal(at(x, 12, 5), 1042)
  }
  assert.equal(at(4, 9, 0), 1405)
  assert.equal(at(5, 9, 1), 2057)
  assert.equal(at(7, 5, 6), 1046)
  for (let i = 0; i < 5; i++) {
    assert.equal(at(7, 10 - i, i + 1), 1405)
    for (const j of [2, 3]) assert.equal(at(7, 10 - i, i + j), undefined)
  }
  assert.equal(at(16, 9, 1), 466)
  assert.equal(at(16, 9, 2), 1830)
  assert.equal(at(14, 7, 2), 1723)
})

test('all eight gift house orientations fit the plot, including the top two bow tips', () => {
  for (let r = 0; r < 4; r++)
    for (const mirror of [true, false]) {
      const p = create(4, false, true)
      const s = p.spaces.world
      const f = footprint(index, r, mirror)
      assert.equal(f.max, 18)
      const a = surface(s, p.map, true)
      assert.equal(survey(a, f, s.origin, 111).counts[7], 1)
      assert.ok(!survey(a, f, s.origin, 110).errors.length)
      stamp(s, index, s.origin.x, s.origin.z, r, mirror, 110)
      assert.equal(s.plan.items.filter((b) => b.y === 127 && b.id === 1977).length, 2)
      for (const b of s.plan.items) {
        const [w, , d] = size(b.id, b.r)
        assert.ok(b.x >= s.origin.x && b.x + w <= s.origin.x + f.w)
        assert.ok(b.z >= s.origin.z && b.z + d <= s.origin.z + f.d)
      }
      assert.deepEqual(book(p).issues, [])
      checkProject(p)
    }
  const { blocks } = pattern(index)
  assert.deepEqual(transform(blocks, 29, 19, 4, false), blocks)
})

test('gift example round-trips and separates dye variants without duplicating material costs', () => {
  const p = JSON.parse(JSON.stringify(createGiftHouse()))
  checkProject(p)
  const g = book(p)
  assert.deepEqual(g.issues, [])
  assert.equal(g.unverified, 29 * 19)
  assert.equal(g.total, pattern(index).blocks.length + 370)
  assert.equal(g.pages.flatMap((page) => page.items).length, g.total)
  assert.equal(g.bill.find((b) => b.id === 1977)?.times, 5)
  assert.deepEqual(g.colors[1977], { [festive.green]: 16, [festive.red]: 24, '#e59c36': 2 })
  const beds = totals(g.pages.flatMap((p) => p.items)).filter((v) => v.id === 1326)
  assert.equal(beds.length, 2)
  assert.ok(beds.every((b) => b.count === 1))
})
