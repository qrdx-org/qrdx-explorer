'use client'

import { useState } from 'react'
import { Tag } from 'lucide-react'
import { Menu, PillButton } from '@/components/motion'
import { setPrivateName, usePrivateName } from '@/lib/kept'

/** A name for an address that only this browser knows. It shows wherever the address does. */
export function PrivateName({ address }: { address: string }) {
  const name = usePrivateName(address)
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const save = (value: string) => {
    setPrivateName(address, value)
    setOpen(false)
  }
  return (
    <Menu
      align="end"
      label="A private name"
      className="w-72 p-3.5"
      open={open}
      onOpenChange={(o) => {
        setOpen(o)
        if (o) setText(name ?? '')
      }}
      trigger={
        <button type="button" className="press inline-flex h-9 items-center gap-2 rounded-full border border-foreground/15 px-4 text-[13px] font-medium hover:border-foreground/40">
          <Tag className="h-3.5 w-3.5" /> {name ? 'Rename' : 'Name it'}
        </button>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save(text)
        }}
      >
        <label className="block text-[13px] font-medium" htmlFor="private-name">
          Your name for it
        </label>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">Shown in place of the address, in this browser only. Nobody else sees it.</p>
        <input id="private-name" autoFocus value={text} maxLength={40} onChange={(e) => setText(e.target.value)} placeholder="Savings" className="field mt-3 h-10 w-full px-3 text-sm" />
        <div className="mt-3 flex justify-end gap-2">
          {name && (
            <PillButton variant="outline" className="h-8 px-3.5 text-xs" onClick={() => save('')}>
              Remove
            </PillButton>
          )}
          <button type="submit" disabled={!text.trim() || text.trim() === name} className="press h-8 rounded-full bg-primary px-4 text-xs font-medium text-primary-foreground disabled:opacity-40">
            Save
          </button>
        </div>
      </form>
    </Menu>
  )
}
