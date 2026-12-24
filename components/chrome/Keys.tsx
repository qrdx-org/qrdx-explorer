'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { PAGES } from '@/lib/nav'

export const OPEN_KEYS = 'qrdx-explorer:keys'
export const openKeys = () => window.dispatchEvent(new Event(OPEN_KEYS))

const typing = (e: Event) => e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName))
const onScreen = (el: HTMLElement) => el.offsetParent !== null

/**
 * Moving around by keyboard and by whole rows. Any element marked `data-row="/path"` opens when clicked
 * anywhere on it (a link inside still goes its own way); J and K step through the rows of the page and
 * Enter opens the one marked. G then a letter goes to a page, and ? lists all of it.
 */
export function Keys() {
  const router = useRouter()
  const [open, setOpen] = useState(false)

  useEffect(() => {
    let g = 0
    const show = () => setOpen(true)
    // A row that leads to another site opens beside this one.
    const go = (href: string, aside = false) => (aside || /^https?:/.test(href) ? window.open(href, '_blank', 'noopener') : router.push(href))
    const rows = () => [...document.querySelectorAll<HTMLElement>('main [data-row]')].filter(onScreen)
    const step = (by: number) => {
      const all = rows()
      if (!all.length) return
      const at = all.findIndex((r) => r.hasAttribute('data-at'))
      const next = all[at < 0 ? (by > 0 ? 0 : all.length - 1) : Math.min(all.length - 1, Math.max(0, at + by))]
      all[at]?.removeAttribute('data-at')
      next.setAttribute('data-at', '')
      next.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || typing(e) || document.querySelector('[role=dialog]')) return
      if (g && Date.now() - g < 1200) {
        g = 0
        const page = e.key === 'h' ? { href: '/' } : PAGES.find((p) => p.key === e.key)
        if (page) {
          e.preventDefault()
          router.push(page.href)
        }
        return
      }
      if (e.key === 'g') g = Date.now()
      else if (e.key === '?') setOpen(true)
      else if (e.key === 'j' || e.key === 'k') step(e.key === 'j' ? 1 : -1)
      else if (e.key === 'Enter' && document.activeElement === document.body) {
        const row = rows().find((r) => r.hasAttribute('data-at'))
        if (row) go(row.dataset.row!)
      }
    }
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || (e.type === 'auxclick' && e.button !== 1)) return
      const el = e.target instanceof Element ? e.target : null
      const row = el?.closest<HTMLElement>('[data-row]')
      if (!row?.dataset.row || el!.closest('a, button, input, label, select, textarea')) return
      // Selecting an amount to copy it is not a wish to leave.
      if (window.getSelection()?.isCollapsed === false) return
      go(row.dataset.row, e.metaKey || e.ctrlKey || e.button === 1)
    }
    window.addEventListener(OPEN_KEYS, show)
    window.addEventListener('keydown', onKey)
    document.addEventListener('click', onClick)
    document.addEventListener('auxclick', onClick)
    return () => {
      window.removeEventListener(OPEN_KEYS, show)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('click', onClick)
      document.removeEventListener('auxclick', onClick)
    }
  }, [router])

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-w-xl gap-0 p-0" aria-describedby={undefined}>
        <DialogTitle className="border-b px-5 py-4 text-[15px] font-medium tracking-tight">Keyboard</DialogTitle>
        <div className="grid gap-x-8 p-5 sm:grid-cols-2">
          <div>
            <Label>Anywhere</Label>
            <Line keys={['/']} text="Search" />
            <Line keys={['J']} text="Next row" />
            <Line keys={['K']} text="Previous row" />
            <Line keys={['↵']} text="Open the marked row" />
            <Line keys={['?']} text="This list" />
            <Label className="mt-5">On a block</Label>
            <Line keys={['←']} text="The block before" />
            <Line keys={['→']} text="The block after" />
          </div>
          <div className="mt-5 sm:mt-0">
            <Label>Go to</Label>
            <Line keys={['G', 'H']} text="Home" />
            {PAGES.map((p) => (
              <Line key={p.href} keys={['G', p.key.toUpperCase()]} text={p.label} />
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

const Label = ({ children, className = '' }: { children: React.ReactNode; className?: string }) => <p className={`mb-1 font-mono text-[10.5px] uppercase tracking-[0.12em] text-muted-foreground ${className}`}>{children}</p>
function Line({ keys, text }: { keys: string[]; text: string }) {
  return (
    <div className="flex items-center justify-between border-b border-foreground/[0.07] py-1.5 text-[13px] last:border-b-0">
      {text}
      <span className="flex gap-1">
        {keys.map((k) => (
          <kbd key={k} className="min-w-6 rounded-md border border-foreground/15 px-1.5 py-0.5 text-center font-mono text-[11px] text-muted-foreground">
            {k}
          </kbd>
        ))}
      </span>
    </div>
  )
}
