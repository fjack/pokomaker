import { createBeaconSite } from './beaconSite'
import { extras } from './design/data'
import { create } from './world'
import { local, checkProject } from './store'

export async function loadBeaconSite() {
  const [surface, solid] = await Promise.all([local('terrain/1/surface'), local('terrain/1/solid')])
  const test = create(1)
  test.spaces.world.initial = solid
  checkProject(test)
  test.spaces.world.initial = surface
  checkProject(test)
  // The two shipped surface maps suffice for fill. The optional full column
  // data also identifies air pockets in the derelict building.
  const [source, props] = await Promise.all([
    extras(test.spaces.world, 1, 'volume').catch(() => undefined),
    extras(test.spaces.world, 1, 'objects').catch(() => undefined),
  ])
  const p = createBeaconSite(
    surface,
    solid,
    source && 'columns' in source ? source : undefined,
    props && 'all' in props ? props.all : undefined,
  )
  checkProject(p)
  return p
}
