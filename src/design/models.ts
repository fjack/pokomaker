import * as T from 'three'
import { size, catalog } from '../catalog'
import type { Block } from '../world'
import type { Finish } from './data'

// Candidates from a visual comparison of the local icons and the static meshes.
// Authored plan items use only the user's explicit per-space choices.
export const suggestions: Record<number, string> = {
  1326: '3ee7ff52',
  1328: '6dd8b06d',
  1330: '7aa15f93',
  1332: '00ccb80d',
  1340: 'cbba51ed',
  1388: '001b56c3',
  1409: '216fdf65',
  1514: '00a4d87c',
  1521: 'fcc3bd0e',
  1622: '884da2e1',
  1703: '2e9b3293',
  1833: '9b111d23',
  1985: '329cb834',
  2048: 'b93fb990',
  2050: '21963c3a',
  2051: '869e8e3f',
  2088: '47814d2e',
  2101: '5662d22d',
  2533: '9f16b1cf',
  3381: '0bc2f53d',
  449: 'cded3387',
  464: '359fbbcc',
  465: '75ad2def',
  466: 'ff8e0bbb',
  765: 'ef0e5c84',
}
type Model = { meshes: T.Mesh[]; center: T.Vector3; box: T.Vector3 }
async function readModel(id: string) {
  const [{ GLTFLoader }, res] = await Promise.all([
    import('three/examples/jsm/loaders/GLTFLoader.js'),
    fetch('/api/design/model/' + id),
  ])
  if (!res.ok) throw Error('缺少本地模型')
  const manager = new T.LoadingManager()
  manager.setURLModifier((url) => {
    if (!url.startsWith('blob:') && !url.startsWith('data:')) throw Error('只支持内嵌贴图')
    return url
  })
  const { scene } = await new GLTFLoader(manager).parseAsync(await res.arrayBuffer(), '')
  scene.updateMatrixWorld()
  const meshes: T.Mesh[] = []
  scene.traverse((o) => {
    if (o instanceof T.Mesh) meshes.push(o)
  })
  const bbox = new T.Box3().setFromObject(scene)
  if (bbox.isEmpty() || !meshes.length) throw Error('空模型')
  const center = bbox.getCenter(new T.Vector3())
  center.y = bbox.min.y
  return { meshes, center, box: bbox.getSize(new T.Vector3()) }
}
function disposeModel(model: Model) {
  const disposed = new Set<T.Material>()
  for (const mesh of model.meshes) {
    mesh.geometry.dispose()
    for (const mat of [mesh.material].flat()) {
      if (disposed.has(mat)) continue
      for (const v of Object.values(mat))
        if (v instanceof T.Texture) {
          v.dispose()
          v.image?.close?.()
        }
      mat.dispose()
      disposed.add(mat)
    }
  }
}
export class LocalModels {
  private loaded = new Map<string, Model>()
  private requested = new Set<string>()
  private dead = false
  private update = 0
  has(id: string) {
    return this.loaded.has(id)
  }
  draw<B extends Block>(
    group: T.Group,
    blocks: B[],
    finishes: Record<number, Finish>,
    refresh: () => void,
    place?: (b: B) => T.Matrix4,
  ) {
    const ready = new Map<number, B[]>(),
      fallback: B[] = []
    for (const b of blocks) {
      const id = finishes[b.id]?.model
      if (id && this.loaded.has(id)) {
        const set = ready.get(b.id) ?? []
        set.push(b)
        ready.set(b.id, set)
        continue
      }
      fallback.push(b)
      if (!id || this.requested.has(id) || !/^[0-9a-f]{8}$/.test(id)) continue
      this.requested.add(id)
      readModel(id)
        .then((model) => {
          if (this.dead) return disposeModel(model)
          this.loaded.set(id, model)
          if (!this.update)
            this.update = requestAnimationFrame(() => {
              this.update = 0
              refresh()
            })
        })
        .catch(() => console.warn('本地模型不可用，已保留基础外观', id))
    }
    for (const [id, items] of ready) {
      const f = finishes[id],
        { meshes, box, center } = this.loaded.get(f.model)!
      let transform = place
      if (!transform) {
        const [w, h, d] = size(id, f.turn)
        // Sloped tiles overlap the next course vertically. Fitting their entire
        // bounding box into a cube otherwise leaves open seams along every edge.
        const roof = catalog[id].kind === 'roof'
        const ratio =
          f.scale * (roof ? Math.min(w / box.x, d / box.z) : Math.min(w / box.x, h / box.y, d / box.z))
        const fit = new T.Matrix4()
          .makeScale(ratio, ratio, ratio)
          .multiply(new T.Matrix4().makeTranslation(-center.x, -center.y, -center.z))
        transform = (b: B) => {
          const [u, , v] = size(id, b.r)
          return new T.Matrix4()
            .makeTranslation(b.x + u / 2, b.y, b.z + v / 2)
            .multiply(new T.Matrix4().makeRotationY((-(b.r + f.turn) * Math.PI) / 2))
            .multiply(fit)
        }
      }
      for (const mesh of meshes) {
        const batch = new T.InstancedMesh(mesh.geometry, mesh.material, items.length)
        batch.userData.targets = items
        batch.castShadow = batch.receiveShadow = true
        for (const [i, b] of items.entries()) {
          const matrix = transform(b).multiply(mesh.matrixWorld)
          batch.setMatrixAt(i, matrix)
        }
        group.add(batch)
      }
    }
    return fallback
  }
  dispose() {
    this.dead = true
    cancelAnimationFrame(this.update)
    this.loaded.forEach(disposeModel)
    this.loaded.clear()
  }
}
