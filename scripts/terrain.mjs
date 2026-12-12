import fs from 'node:fs'
import { PNG } from 'pngjs'
const meta = [
  ['witheredwastelands', 30],
  ['bleakbeach', 34],
  ['rockyridges', 34],
  ['sparklingskylands', 44],
  ['palettetown', 48],
  ['bubblybasin', 34],
  ['cloud', 46],
]
const hex = (p) => p.toString(16).padStart(6, '0')
const round = (n) => Math.floor(n / 24) * 24 + 12
const rgb = (p) => [p >> 16, (p >> 8) & 255, p & 255]
const norm = (p) =>
  rgb(p)
    .map(round)
    .reduce((a, b) => a * 256 + b)
const freq = (m) => [...m.entries()].sort((a, b) => b[1] - a[1])
const result = []
for (const [i, [slug, n]] of meta.entries()) {
  if (process.argv[2] && i != Number(process.argv[2])) continue
  let w = 2048,
    h = w,
    tiles = []
  if (i < 6) {
    for (let j = 0; j < 64; j++) {
      let f = '.cache/' + slug + '-' + (j % 8) + '-' + (j >> 3) + '.png'
      if (fs.existsSync(f)) tiles.push(PNG.sync.read(fs.readFileSync(f)).data)
    }
    if (tiles.length < 64) {
      console.log(slug, tiles.length)
      continue
    }
  } else {
    const { execFileSync } = await import('node:child_process')
    tiles = [
      execFileSync(
        'ffmpeg',
        [
          '-v',
          'error',
          '-i',
          process.env.CLOUD || '.cache/934341b277a69415c02efa28b5d5fbdd.png',
          '-f',
          'rawvideo',
          '-pix_fmt',
          'rgba',
          '-',
        ],
        { maxBuffer: 16e6 },
      ),
    ]
    w = 710
    h = 710
  }
  function pixel(x, y) {
    x = Math.floor(x)
    y = Math.floor(y)
    if (x < 0 || x >= w || y < 0 || y >= h) return 0
    const t = i < 6 ? tiles[(y >> 8) * 8 + (x >> 8)] : tiles[0]
    const k = 4 * (i < 6 ? (y & 255) * 256 + (x & 255) : y * w + x)
    return (t[k] << 16) + (t[k + 1] << 8) + t[k + 2]
  }
  function edges(horizontal) {
    const diff = []
    for (let a = 1; a < (horizontal ? w : h); a++) {
      let sum = 0
      for (let b = 0; b < (horizontal ? h : w); b += 4) {
        const z = horizontal ? pixel(a, b) : pixel(b, a),
          p = horizontal ? pixel(a - 1, b) : pixel(b, a - 1)
        sum += rgb(z).reduce((v, c, d) => v + Math.abs(c - rgb(p)[d]), 0)
      }
      diff.push([a, sum])
    }
    return diff
      .sort((a, b) => b[1] - a[1])
      .slice(0, 36)
      .map((p) => p[0])
  }
  if (process.argv[2]) console.log('edges', edges(true).join(','), edges(false).join(','))
  const sample = (x, y, r) => {
    const set = new Map()
    for (let dz = -r; dz <= r; dz += 2)
      for (let dx = -r; dx <= r; dx += 2) {
        const c = norm(pixel(x + dx, y + dz))
        set.set(c, (set.get(c) || 0) + 1)
      }
    return freq(set)[0][0]
  }
  let freqMap = new Map(),
    cells = []
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const color = sample(((x + 0.5) * w) / n, ((y + 0.5) * h) / n, Math.floor((h / n) * 0.36))
      freqMap.set(color, (freqMap.get(color) || 0) + 1)
      cells.push(color)
    }
  const cs = freq(freqMap)
  console.log(
    slug,
    cs
      .slice(0, 20)
      .map(([c, k], j) => j.toString(36) + '=' + hex(c) + ':' + k)
      .join(' '),
  )
  if (process.argv[2])
    for (let y = 0; y < n; y++)
      console.log(
        cells
          .slice(n * y, n * (y + 1))
          .map((c) => cs.findIndex((q) => q[0] == c).toString(36)[0])
          .join(''),
      )
  // Classify broad surface zones. One observed map sample covers a group of blocks.
  const keys = [
    {
      G: '9ce484 9ccc84',
      W: '249ce4 3cb4e4',
      X: '2484e4 ccb4cc e4e4e4',
      R: '9c9c9c 848484',
      D: 'fcb46c',
      S: 'e4cc9c',
      P: '545454 6c6c6c 6c543c 543c3c',
    },
    {
      W: '249ce4 6cb4e4',
      G: 'b4e454 b4cc54',
      S: 'e4cc9c',
      X: '2484e4 ccb4cc e4e4e4',
      P: '6c6c6c b49c9c 6c543c 6c5454 546c6c',
      D: 'b49c84 fcb46c',
    },
    {
      R: '6c6c6c 848484 9c9c9c',
      X: 'ccb4cc',
      G: '3cb424 3cb40c 3c9c0c',
      P: '545454 24243c 3c3c3c',
      D: 'fcb46c',
    },
    {
      X: 'fcfcfc e4e4e4 e4cce4',
      G: '6cb49c 3cb424 3cb40c b4e454',
      P: '545454 6c6c6c',
      D: 'fcb46c b49c84',
      R: '9c9c9c 848484',
      W: '6cb4e4',
    },
    {
      W: '249ce4 6cb4e4',
      X: '2484e4 ccb4cc',
      G: '9ce484 cccc6c',
      D: 'cc9c54 fcb46c',
      R: '9c9c9c',
      P: '545454',
      S: 'e4cc9c',
    },
    {
      B: '6c9ccc 9cb4b4 9cb4cc 5484b4 5484cc 9c9cb4 8484b4',
      W: '3c9ccc 3cb4cc',
      X: '3c6cb4',
      G: 'b4e454',
      P: '545454',
      S: 'e4cc9c',
    },
    {
      W: '54b4e4 84b4e4 6cb4cc',
      X: '549ce4',
      G: 'cce46c b4e484 b4e46c cccc84 6cb43c',
      S: 'e4cc84 e4cc9c e4ccb4',
      D: 'ccb46c ccb484',
      R: '6c6c6c',
      B: '84b4b4 84ccb4',
    },
  ][i]
  const zone = (c) => Object.keys(keys).find((k) => keys[k].split(' ').includes(hex(c))) || '?'
  const grid = cells.map(zone)
  // Locate a reference point from the cluster of red cartographic marks, not a footprint.
  const sites = []
  for (let z = 0; z < h; z += 2)
    for (let x = 0; x < w; x += 2) {
      const v = pixel(x, z)
      if (v >> 16 < 213 || ((v >> 8) & 255) > 115 || (v & 255) > 88) continue
      let site = sites.find((s) => Math.hypot(s.x / s.total - x, s.z / s.total - z) < w * 0.038)
      if (!site) {
        site = { x: 0, z: 0, total: 0 }
        sites.push(site)
      }
      site.x += x
      site.z += z
      site.total++
    }
  const markers = sites
    .sort((a, b) => b.total - a.total)
    .slice(0, 3)
    .map((a) => [a.total, Math.round((a.x / a.total / w) * n * 8), Math.round((a.z / a.total / h) * n * 8)])
  console.log('markers', slug, JSON.stringify(markers))
  const center = markers[0]?.[0] >= 300 ? markers[0].slice(1) : null
  result.push({ slug, n, center, grid: grid.join('') })
}
if (!process.argv[2]) {
  if (result.length !== 7) throw Error('Incomplete tile data')
  fs.writeFileSync('src/terrain.json', JSON.stringify(result, null, 1) + '\n')
}
