import { useEffect, useState } from 'react'
import { extras, type Original, type Volume } from '../design/data'
import type { Space } from '../world'

export type Landscape = {
  objects?: { all: Original[]; surface: Original[]; solid: boolean }
  volume?: Volume
  errors: string[]
}
export function useLandscape(s: Space, map: number, project: string) {
  const [data, set] = useState<Landscape & { key: string }>()
  // Space is cloned on each edit. Only replace the fixed data for a new source.
  const key = s.initial ? project + '/' + map : ''
  useEffect(() => {
    if (!key) {
      set(undefined)
      return
    }
    const c = new AbortController()
    const result: Landscape & { key: string } = { key, errors: [] }
    Promise.all(
      (['objects', 'volume'] as const).map(async (kind) => {
        try {
          const value = await extras(s, map, kind, c.signal)
          if ('all' in value) result.objects = value
          else result.volume = value
        } catch (error) {
          if (!c.signal.aborted) result.errors.push(error instanceof Error ? error.message : '本机数据不可用')
        }
      }),
    ).then(() => {
      if (!c.signal.aborted) set(result)
    })
    return () => c.abort()
  }, [key])
  return data?.key === key ? data : undefined
}
