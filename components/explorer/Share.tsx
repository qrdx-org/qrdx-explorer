'use client'

import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { Check, Copy, Link2, QrCode, Share2 } from 'lucide-react'
import { Menu, MenuItem, PillButton } from '@/components/motion'
import { shareUrl } from '@/lib/share'

/** Copies the page's address with its network in it. */
export function CopyLink() {
  const [done, setDone] = useState(false)
  return (
    <PillButton
      variant="outline"
      className="h-9 text-[13px]"
      icon={done ? <Check /> : <Link2 />}
      onClick={() => {
        void navigator.clipboard?.writeText(shareUrl())
        setDone(true)
        setTimeout(() => setDone(false), 1400)
      }}
    >
      {done ? 'Copied' : 'Copy link'}
    </PillButton>
  )
}

/** An address to hand to someone: its code to scan, itself or its page to copy, or the device's own share sheet. */
export function ShareAddress({ address, title }: { address: string; title: string }) {
  const [copied, setCopied] = useState<'address' | 'link' | null>(null)
  const copy = (what: 'address' | 'link') => {
    void navigator.clipboard?.writeText(what === 'address' ? address : shareUrl())
    setCopied(what)
    setTimeout(() => setCopied(null), 1400)
  }
  return (
    <Menu
      align="end"
      label="Share this address"
      className="w-64 p-3"
      trigger={
        <button type="button" className="press inline-flex h-9 items-center gap-2 rounded-full border border-foreground/15 px-4 text-[13px] font-medium hover:border-foreground/40">
          <QrCode className="h-4 w-4" /> Share
        </button>
      }
    >
      <div className="rounded-lg bg-white p-4">
        <QRCodeSVG value={address} size={208} level="M" className="h-auto w-full" />
      </div>
      <p className="mt-2.5 break-all px-1 text-center font-mono text-[10.5px] leading-relaxed text-muted-foreground">{address}</p>
      <div className="mt-2 border-t pt-1.5">
        <MenuItem icon={copied === 'address' ? <Check /> : <Copy />} onClick={() => copy('address')}>
          {copied === 'address' ? 'Copied' : 'Copy the address'}
        </MenuItem>
        <MenuItem icon={copied === 'link' ? <Check /> : <Link2 />} onClick={() => copy('link')}>
          {copied === 'link' ? 'Copied' : 'Copy a link to this page'}
        </MenuItem>
        {typeof navigator !== 'undefined' && 'share' in navigator && (
          <MenuItem icon={<Share2 />} onClick={() => void navigator.share({ title, url: shareUrl() }).catch(() => undefined)}>
            Send it on
          </MenuItem>
        )}
      </div>
    </Menu>
  )
}
