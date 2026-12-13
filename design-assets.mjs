// Local opt-in assets. Only serve names enumerated from the expected directories,
// never expose a free-form path or send these assets through the phone server.
import fs from 'node:fs/promises'
import path from 'node:path'
import { createHash } from 'node:crypto'

export function designAssets(root, maps) {
  const dir = path.join(root, 'pokopia-assets')
  const listing = async (folder) => fs.readdir(path.join(dir, folder)).catch(() => [])
  let cache
  async function library() {
    const icons = new Map()
    for (const file of await listing('named')) {
      const m = /^(\d+)_.*\.png$/u.exec(file)
      if (m) icons.set(+m[1], path.join('named', file))
    }
    for (const file of await listing('planner')) {
      const m = /^(-\d+)_.*\.png$/u.exec(file)
      if (m) icons.set(+m[1], path.join('planner', file))
    }
    const previews = new Set(await listing('previews'))
    const models = (await listing('models'))
      .filter((f) => /^[0-9a-f]{8}\.glb$/.test(f) && previews.has(f.slice(0, 8) + '.webp'))
      .map((f) => f.slice(0, 8))
      .sort()
    return { icons, models }
  }
  return async (route, res, answer) => {
    res.setHeader('Cross-Origin-Resource-Policy', 'same-origin')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    const miss = () => answer(res, { error: '本机未提供这份参考资料' }, 404)
    try {
      const match = /^\/api\/design\/(objects|volume)\/([0-5])$/.exec(route)
      if (match) {
        const slug = maps[+match[2]].slug,
          folder = path.join(dir, 'maps', slug)
        const read = (file) => fs.readFile(path.join(folder, file), 'utf8')
        const fingerprints = await Promise.all(
          ['', '-solid'].map(async (suffix) => {
            const src = await read(slug + suffix + '.json').catch(() => null)
            if (!src) return null
            return createHash('sha256')
              .update(JSON.parse(src).spaces.world.initial.rows.join(''))
              .digest('hex')
          }),
        )
        if (match[1] === 'volume') {
          const raw = (await read('volume.js')).trim()
          const prefix = 'window.terrainData('
          if (!raw.startsWith(prefix) || !raw.endsWith(')')) return miss()
          const [name, palette, runs] = JSON.parse(raw.slice(prefix.length, -1))
          if (name !== slug) return miss()
          return answer(res, { fingerprints, palette, runs })
        }
        const seen = new Set(),
          objects = []
        for (const row of (await read('objects.csv')).trim().split(/\r?\n/).slice(1)) {
          const [, , x, z, y, rot, variant, id, name] = row.split(',')
          const key = [x, z, y, variant, rot].join(',')
          if (!seen.has(key))
            objects.push({
              x: +x,
              z: +z,
              y: +y,
              id: +id,
              name: name || '物件 ' + id,
              variant: +variant,
              r: +rot,
            })
          seen.add(key)
        }
        return answer(res, { fingerprints, objects })
      }
      const { icons, models } = await (cache ??= library())
      if (route === '/api/design/library') return answer(res, { icons: [...icons.keys()], models })
      const file = /^\/api\/design\/(icon|model|preview)\/(-?\d{1,4}|[a-f0-9]{8})$/.exec(route)
      if (!file) return miss()
      const [, kind, key] = file
      const local =
        kind === 'icon'
          ? icons.get(+key)
          : models.includes(key)
            ? kind === 'preview'
              ? 'previews/' + key + '.webp'
              : 'models/' + key + '.glb'
            : null
      if (!local) return miss()
      const target = path.join(dir, local)
      if ((await fs.realpath(target)) !== target) return miss()
      const bytes = await fs.readFile(target)
      res.writeHead(200, {
        'Content-Type': { icon: 'image/png', model: 'model/gltf-binary', preview: 'image/webp' }[kind],
        'Cache-Control': 'private, max-age=3600',
      })
      res.end(bytes)
    } catch {
      return miss()
    }
  }
}
