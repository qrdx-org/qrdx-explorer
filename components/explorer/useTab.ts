'use client'

import { useCallback, useEffect, useState } from 'react'

/** Which part of a page is open, kept in its address (`?tab=`) so a link or the back button returns to it. */
export function useTab<T extends string>(ids: readonly T[], param = 'tab'): [T, (t: T) => void] {
  const [tab, setTab] = useState<T>(ids[0])
  const key = ids.join()
  useEffect(() => {
    const read = () => {
      const t = new URLSearchParams(window.location.search).get(param) as T | null
      setTab(t && (key.split(',') as T[]).includes(t) ? t : (key.split(',')[0] as T))
    }
    read()
    window.addEventListener('popstate', read)
    return () => window.removeEventListener('popstate', read)
  }, [key, param])
  const choose = useCallback(
    (t: T) => {
      setTab(t)
      const url = new URL(window.location.href)
      if (t === key.split(',')[0]) url.searchParams.delete(param)
      else url.searchParams.set(param, t)
      window.history.replaceState(null, '', url)
    },
    [key, param]
  )
  return [tab, choose]
}
