'use client'

import { useEffect } from 'react'
import { touchAdminSessionAction } from '@/app/(admin)/admin/login/actions'

export function SessionHeartbeat() {
  useEffect(() => {
    let active = true

    async function verifySession() {
      try {
        const res = await touchAdminSessionAction()
        if (!active || !res.valid) return
      } catch {
        // Abaikan error sementara agar tidak memicu loop render
      }
    }

    const interval = window.setInterval(() => {
      void verifySession()
    }, 60_000)

    return () => {
      active = false
      window.clearInterval(interval)
    }
  }, [])

  return null
}