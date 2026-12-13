import { colorOf } from '../world'
import raw from './swatches.json'
export const swatches = raw as unknown as Record<string, [number, string, string]>
const liquids: Record<string, string> = {
  水: '#67ced6',
  泥水: '#b29469',
  海水: '#50bbce',
  温泉: '#a3dbca',
  熔岩: '#fa7430',
}
export function swatch(id: number, name?: string, side = false): string {
  if (!name) return colorOf(id)
  return swatches[name]?.[side ? 2 : 1] ?? liquids[name] ?? colorOf(id)
}
