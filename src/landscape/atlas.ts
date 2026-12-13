import * as T from 'three'
import { swatches, swatch } from './colors'

// Sample inside the rounded edges of the local isometric block icons. The
// generated atlas is transient and is shared by all chunks in this viewport.
const tile = 64,
  cols = 32
export class SurfaceAtlas {
  private canvas = document.createElement('canvas')
  private ctx = this.canvas.getContext('2d')!
  private loaded = new Set<number>()
  private pending = new Set<number>()
  private dead = false
  private slots = new Map<string, number>()
  texture: T.CanvasTexture
  constructor(private refresh: () => void) {
    this.canvas.width = this.canvas.height = tile * cols
    this.texture = new T.CanvasTexture(this.canvas)
    this.texture.colorSpace = T.SRGBColorSpace
    this.texture.anisotropy = 4
    this.texture.flipY = false
    for (const name of Object.keys(swatches)) {
      const i = this.slots.size * 2
      this.slots.set(name, i)
      for (const side of [false, true]) {
        const n = i + Number(side)
        this.ctx.fillStyle = swatch(0, name, side)
        this.ctx.fillRect((n % cols) * tile, Math.floor(n / cols) * tile, tile, tile)
      }
    }
    this.ctx.fillStyle = 'white'
    this.ctx.fillRect(0, 31 * tile, 32 * tile, tile)
  }
  coords(name: string, side: boolean, icons: Set<number>) {
    const i = this.slots.get(name)
    if (i !== undefined) {
      const id = swatches[name][0]
      if (icons.has(id) && !this.loaded.has(id) && !this.pending.has(id)) {
        this.pending.add(id)
        const img = new Image()
        img.onload = () => {
          if (this.dead) return
          this.project(img, i)
          this.loaded.add(id)
          this.texture.needsUpdate = true
          this.refresh()
        }
        img.src = '/api/design/icon/' + id
      }
    }
    const slot = i === undefined ? 31 * cols : i + Number(side)
    return [(slot % cols) / cols, Math.floor(slot / cols) / cols]
  }
  private project(img: HTMLImageElement, i: number) {
    const source = document.createElement('canvas')
    source.width = source.height = 200
    const g = source.getContext('2d')!
    g.drawImage(img, 0, 0, 200, 200)
    const pixels = g.getImageData(0, 0, 200, 200).data
    for (const side of [false, true]) {
      const n = i + Number(side),
        x = (n % cols) * tile,
        y = Math.floor(n / cols) * tile
      const patch = this.ctx.getImageData(x, y, tile, tile)
      for (let j = 0; j < tile; j++)
        for (let k = 0; k < tile; k++) {
          const u = T.MathUtils.clamp((k - 2) / 59, 0, 1),
            v = T.MathUtils.clamp((j - 2) / 59, 0, 1)
          const px = side ? 64 + 100 * u : 43 + 80 * u + 25 * v + 12 * u * v
          const py = side ? 70 + 94 * v - (6 + 7 * v) * u : 38 - 6 * u + 24 * v
          const p = (Math.round(py) * 200 + Math.round(px)) * 4
          if (pixels[p + 3] < 240) continue
          const dest = (j * tile + k) * 4
          for (let c = 0; c < 3; c++) patch.data[dest + c] = pixels[p + c]
        }
      this.ctx.putImageData(patch, x, y)
    }
  }
  dispose() {
    this.dead = true
    this.texture.dispose()
  }
}
