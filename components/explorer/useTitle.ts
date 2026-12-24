'use client'

import { useEffect } from 'react'

/** Names the browser tab after what is open, so a row of them can be told apart. */
export function useTitle(title: string | null | undefined) {
  useEffect(() => {
    if (!title) return
    const before = document.title
    document.title = `${title} · QRDX Explorer`
    return () => {
      document.title = before
    }
  }, [title])
}
