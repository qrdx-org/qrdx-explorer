'use client'

import { useEffect, useState } from 'react'
import { isStaleBuild, reloadForStaleBuild, resetSavedState } from '@/lib/recovery'

/**
 * What a crashed page shows instead of Next's bare "Application error": the error itself
 * (on a phone there is no console to check), and ways out that do not need the browser's
 * data cleared. Plain markup only: whatever crashed may be one of the site's own parts.
 */
export function ErrorRecovery({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const [busy, setBusy] = useState(false)
  const stale = isStaleBuild(error)

  useEffect(() => {
    console.error(error)
    if (stale) reloadForStaleBuild()
  }, [error, stale])

  const resetAndReload = async () => {
    setBusy(true)
    await resetSavedState()
    window.location.reload()
  }

  return (
    <div className="mx-auto flex min-h-[70vh] max-w-[560px] flex-col justify-center px-4 py-20">
      <p className="flex items-center gap-3 font-mono text-[10.5px] uppercase tracking-[0.16em] text-muted-foreground">
        <span aria-hidden className="h-px w-6 bg-foreground" /> {stale ? 'New version' : 'Error'}
      </p>
      <h1 className="mt-5 text-[clamp(2rem,6vw,2.75rem)] font-medium leading-[1.05] tracking-[-0.035em]">
        {stale ? (
          <>
            The explorer was <span className="serif">updated</span>
          </>
        ) : (
          <>
            This page <span className="serif">broke</span>
          </>
        )}
      </h1>
      <p className="mt-4 text-[15px] leading-relaxed text-muted-foreground">
        {stale
          ? 'This page still had the previous version. Reloading loads the new one.'
          : 'Try again first. If it keeps happening, reset what the explorer saved in this browser: the network you picked, a linked wallet, and your starred and named entries. Nothing on the chain changes.'}
      </p>
      <pre className="mt-6 max-h-40 w-full overflow-auto whitespace-pre-wrap break-words rounded-xl border bg-card p-4 font-mono text-[11.5px] leading-relaxed text-muted-foreground">
        {error.message || String(error)}
        {error.digest ? `\nDigest: ${error.digest}` : ''}
      </pre>
      <div className="mt-6 flex flex-wrap gap-2.5">
        <button type="button" onClick={() => (stale ? window.location.reload() : reset())} className="press h-11 rounded-full bg-primary px-6 text-sm font-medium text-primary-foreground">
          {stale ? 'Reload' : 'Try again'}
        </button>
        <button type="button" onClick={() => void resetAndReload()} disabled={busy} className="press h-11 rounded-full border border-foreground/15 px-6 text-sm font-medium transition-colors hover:border-foreground/40 disabled:opacity-50">
          {busy ? 'Resetting…' : 'Reset saved settings'}
        </button>
        <a href="/" className="press inline-flex h-11 items-center rounded-full px-4 text-sm text-muted-foreground transition-colors hover:text-foreground">
          Start page
        </a>
      </div>
    </div>
  )
}
