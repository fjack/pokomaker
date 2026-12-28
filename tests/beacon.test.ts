import test from 'node:test'
import assert from 'node:assert/strict'
import { beacon, beaconLot, beaconPattern, foundation, inHall, shore } from '../src/beacon'
import { catalog, size } from '../src/catalog'
import { book } from '../src/book'
import { checkProject } from '../src/store'
import { create, createBeacon, pattern, stamp, templates, transform } from '../src/world'

const { blocks, tiles } = beaconPattern()
const cells = new Map<string, number>()
const at = (u: number, v: number, y: number) => cells.get([u, v, y].join())
for (const b of blocks) {
  const [w, h, d] = size(b.id, b.r)
  for (let x = 0; x < w; x++)
    for (let z = 0; z < d; z++)
      for (let y = 0; y < h; y++) {
        const key = [b.x + x + shore.left, b.z + z + shore.back, b.y + y].join()
        assert.ok(!cells.has(key), 'duplicate ' + key)
        cells.set(key, b.id)
      }
}
test('beacon matches the 17×15 diagram and the four late oven replacements', () => {
  const counts = new Map<number, number>()
  for (let u = 0; u < 17; u++)
    for (let v = 0; v < 15; v++) {
      const i = foundation(u, v)
      if (!i) continue
      counts.set(i, (counts.get(i) || 0) + 1)
      assert.equal(at(u, v, 0), v === 6 && u >= 6 && u <= 9 ? 1302 : i)
    }
  assert.deepEqual(Object.fromEntries(counts), { 1105: 44, 1076: 16, 1046: 147 })
  const walk = [
    [10, 0],
    [0, -8],
    [2, 0],
    [0, -6],
    [-6, 0],
    [0, 2],
    [-10, 0],
    [0, 9],
    [4, 0],
    [0, 3],
  ]
  let x = 4,
    z = 14
  for (const [dx, dz] of walk)
    for (let k = 0; k < Math.abs(dx + dz); k++) {
      x += Math.sign(dx)
      z += Math.sign(dz)
      assert.ok([1076, 1105].includes(at(x, z, 0)!))
    }
  assert.deepEqual([x, z], [4, 14])
  for (const u of [1, 2]) for (let h = 1; h <= 3; h++) assert.equal(at(u, 11, h), 1522)
  for (const u of [5, 6, 12, 13]) for (const h of [2, 3]) assert.equal(at(u, 14, h), 1858)
  assert.deepEqual(
    [8, 9, 10].map((u) => at(u, 15, 2)),
    [666, 1858, 666],
  )
  assert.equal(blocks.filter((b) => b.id === 1381).length, 4)
  assert.equal(blocks.filter((b) => b.id === 1108).length, 28 * 3)
  assert.equal(blocks.filter((b) => b.id === 666 && b.y >= 16).length, 24)
})
test('the indoor routes have two clear cells above the floor, including both kitchen doors', () => {
  function reachable(x: number, z: number, y: number) {
    const seen = new Set([[x, z].join()]),
      todo = [[x, z]]
    for (const [u, v] of todo)
      for (const [dx, dz] of [
        [-1, 0],
        [1, 0],
        [0, -1],
        [0, 1],
      ]) {
        const a = u + dx,
          b = v + dz,
          key = [a, b].join()
        if (seen.has(key) || !inHall(a, b) || !at(a, b, y - 1)) continue
        if (
          [y, y + 1].some((h) => {
            const id = at(a, b, h)
            return id && catalog[id].kind !== 'door'
          })
        )
          continue
        seen.add(key)
        todo.push([a, b])
      }
    return seen
  }
  const dining = reachable(1, 11, 1),
    lantern = reachable(12, 0, 16)
  for (const k of ['2,8', '5,9', '7,8', '12,8', '11,10', '12,3', '14,4', '10,5', '2,6', '12,6', '11,4'])
    assert.ok(dining.has(k), k)
  for (const k of ['13,1', '13,2', '13,3', '14,3', '12,2']) assert.ok(lantern.has(k), k)
})
test('quay leads to the rear stairs, then five flights and four landings reach the glass door', () => {
  const h = (u: number, v: number) => tiles.find((b) => b.x + shore.left === u && b.z + shore.back === v)!.y
  const path = [
    [19, 11],
    [19, 10],
    [19, 9],
    [19, 8],
    [19, 7],
    [19, 6],
    [19, 5],
    [19, 4],
    [19, 3],
    [19, 2],
    [19, 1],
    [19, 0],
    [19, -1],
    [19, -2],
    [18, -2],
    [18, -3],
    [17, -3],
    [17, -4],
    [16, -4],
    [16, -5],
    [16, -6],
    [15, -6],
    [14, -6],
    [13, -6],
    [13, -5],
    [12, -5],
    [11, -5],
    [10, -5],
    [10, -6],
    [9, -6],
    [8, -6],
    [7, -6],
    [6, -6],
    [5, -6],
    [5, -5],
    [5, -4],
  ]
  let prev = 0
  for (const [u, v] of path) {
    const y = h(u, v)
    assert.equal(y, prev, [u, v].join())
    if (at(u, v, y) === 1809) prev++
    assert.equal(at(u, v, prev), undefined, [u, v].join())
    assert.equal(at(u, v, prev + 1), undefined, [u, v].join())
  }
  assert.equal(prev, 6)
  for (const [u, v, dx, dz, base, r] of [
    [4, -3, 0, 1, 6, 2],
    [6, -1, 1, 0, 8, 1],
    [8, -2, 0, -1, 10, 0],
    [10, -5, 1, 0, 12, 1],
    [12, -3, 0, 1, 14, 2],
  ]) {
    for (let i = 0; i <= 3; i++)
      for (const offset of [0, 1]) {
        const x = u + dx * i + Math.abs(dz) * offset,
          z = v + dz * i + Math.abs(dx) * offset,
          y = base + Math.min(i, 1)
        assert.equal(at(x, z, y), i < 2 ? 530 : base === 14 ? (i === 2 ? 1108 : 1100) : 1414)
        if (i < 2)
          assert.equal(
            blocks.find((b) => b.x + shore.left === x && b.z + shore.back === z && b.y === y)!.r,
            r,
          )
        for (const step of [1, 2]) assert.equal(at(x, z, y + step), base === 14 && i === 3 ? 2060 : undefined)
      }
  }
})
test('the full example and all eight reusable stamp orientations pass planner checks', () => {
  const p = JSON.parse(JSON.stringify(createBeacon()))
  checkProject(p)
  const g = book(p)
  assert.deepEqual(g.issues, [])
  assert.equal(g.total, g.pages.filter((v) => v.step > 0).flatMap((v) => v.items).length)
  assert.equal(tiles.length, beacon.w * beacon.d)
  assert.ok(blocks.every((b) => !catalog[b.id].proxy && (!b.tint || catalog[b.id].paint)))
  const index = templates.indexOf(beaconLot)
  assert.equal(pattern(index).tiles.length, beaconLot.w * beaconLot.d)
  for (let r = 0; r < 4; r++)
    for (const mirror of [true, false]) {
      const project = create(1, false, true)
      stamp(project.spaces.world, index, 40, 40, r, mirror, 32)
      checkProject(project)
      assert.deepEqual(book(project).issues, [])
    }
  const flipped = transform(blocks, beacon.w, beacon.d, 0, true)
  assert.deepEqual(transform(flipped, beacon.w, beacon.d, 0, true), blocks)
})
