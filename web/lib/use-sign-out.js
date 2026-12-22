'use client'

// Log out and go to the login page (sidebar, and the account page on a phone)
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { authClient } from '@/lib/auth-client'

/** @returns {{ signOut: () => Promise<void>, signingOut: boolean }} */
export function useSignOut() {
  const router = useRouter()
  const [signingOut, setSigningOut] = useState(false)

  async function signOut() {
    setSigningOut(true)
    await authClient.signOut()
    router.replace('/login')
    router.refresh()
  }
  return { signOut, signingOut }
}
