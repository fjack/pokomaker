// Derive swatches and local icon references only. Asset pixels stay in pokopia-assets.
import fs from 'node:fs'
import { PNG } from 'pngjs'
const root = 'pokopia-assets/'
const names = new Map()
for (const f of fs.readdirSync(root + 'named').sort()) {
  const label = f.slice(5, -4)
  if (!names.has(label)) names.set(label, f)
}
const raw = {}
for (const { slug } of JSON.parse(fs.readFileSync('src/terrain.json')).slice(0, 6)) {
  const src = fs.readFileSync(root + 'maps/' + slug + '/volume.js', 'utf8').trim()
  const [, palette] = JSON.parse(src.slice('window.terrainData('.length, -1))
  Object.assign(raw, palette)
}
const colors = {}
for (const [name] of Object.values(raw)) {
  const file = names.get(name)
  if (!file || colors[name]) continue
  const { width, height, data } = PNG.sync.read(fs.readFileSync(root + 'named/' + file))
  const sample = (x, z) => {
    const rgb = [0, 0, 0]
    let count = 0
    for (let i = -7; i <= 7; i++)
      for (let j = -30; j <= 30; j++) {
        const n = (Math.floor(((z + i) * height) / 200) * width + Math.floor(((x + j) * width) / 200)) * 4
        if (data[n + 3] < 240) continue
        count++
        for (let c = 0; c < 3; c++) rgb[c] += data[n + c]
      }
    return count > 300
      ? '#' +
          rgb
            .map((v) =>
              Math.round(v / count)
                .toString(16)
                .padStart(2, '0'),
            )
            .join('')
      : undefined
  }
  const top = sample(98, 48),
    side = sample(110, 120)
  if (top && side) colors[name] = [parseInt(file), top, side]
}
fs.writeFileSync(
  'src/landscape/swatches.json',
  '{\n' +
    Object.entries(colors)
      .map(([k, v]) => JSON.stringify(k) + ': ' + JSON.stringify(v))
      .join(',\n') +
    '\n}\n',
)
