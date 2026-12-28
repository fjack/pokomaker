import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { checkProject } from '../src/store'
import { createBeacon, createGiftHouse } from '../src/world'

for (const [folder, create] of [
  ['beacon', createBeacon],
  ['gift-house', createGiftHouse],
] as const) {
  test(folder + ' backup is importable and matches the built-in example', () => {
    const backup = JSON.parse(readFileSync(`examples/${folder}/${folder}.json`, 'utf8'))
    checkProject(backup)
    // A newly created copy has its own key. Compare the exported JSON representation.
    const expected = JSON.parse(JSON.stringify({ ...create(), key: backup.key }))
    assert.deepEqual(backup, expected)
  })
}
