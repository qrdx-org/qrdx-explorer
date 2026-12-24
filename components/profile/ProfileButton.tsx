'use client'

import { useEffect, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { PenLine, UserRoundCheck } from 'lucide-react'
import { ProfileEditor } from '@/components/profile/ProfileEditor'
import type { ProfileKind, PublicProfile } from '@/lib/profiles/claim'
import { profileNetwork } from '@/lib/profiles/client'
import { cn } from '@/lib/utils'
import { useWallet } from '@/lib/wallet/WalletContext'

/**
 * "Claim" / "Edit profile" for an account (its owner) or a token (its creator).
 * Opens itself on ?profile=edit, which the wallet menu links to.
 */
export function ProfileButton({
  kind,
  subject,
  signer,
  label,
  profile,
}: {
  kind: ProfileKind
  subject: string
  signer: string | null
  label: string
  profile: PublicProfile | null | undefined
}) {
  const w = useWallet()
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const [open, setOpen] = useState(false)

  // Wait for the profile, so the editor opens on what is published (or nothing).
  useEffect(() => {
    if (params.get('profile') === 'edit' && signer && profile !== undefined) {
      setOpen(true)
      router.replace(pathname, { scroll: false })
    }
  }, [params, signer, profile, router, pathname])

  if (!signer || profile === undefined || !profileNetwork()) return null
  const mine = w.owns(signer)
  // Strangers see nothing on a claimed profile; only the owner can change it.
  if (profile && !mine) return (open && <ProfileEditor open={open} onOpenChange={setOpen} kind={kind} subject={subject} signer={signer} label={label} current={profile} />) || null

  const text = mine ? (profile ? 'Edit profile' : 'Add a profile') : kind === 'account' ? 'Is it yours?' : 'Did you make it?'
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        data-testid="profile-button"
        className={cn('press inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13px] font-medium', mine && !profile ? 'bg-primary text-primary-foreground' : 'border border-foreground/15 hover:border-foreground/40')}
      >
        {profile ? <PenLine className="h-3.5 w-3.5" /> : <UserRoundCheck className="h-3.5 w-3.5" />}
        {text}
      </button>
      <ProfileEditor open={open} onOpenChange={setOpen} kind={kind} subject={subject} signer={signer} label={label} current={profile} />
    </>
  )
}
