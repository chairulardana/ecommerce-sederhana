'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import Swal from 'sweetalert2'
import { logoutAdminAction } from '@/app/(admin)/admin/logout/actions'

export function LogoutButton() {
  const router = useRouter()
  const [loading, setLoading] = useState(false)

  async function handleLogout() {
    const confirm = await Swal.fire({
      icon: 'question',
      title: 'Keluar dari Sesi Admin?',
      text: 'Sesi aktif di perangkat ini akan dihapus dan akun bisa login di perangkat lain.',
      showCancelButton: true,
      confirmButtonText: 'Ya, Logout',
      cancelButtonText: 'Batal',
      background: '#0f172a',
      color: '#f8fafc',
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#334155',
    })

    if (!confirm.isConfirmed) return

    setLoading(true)
    await logoutAdminAction()
    router.replace('/admin/login')
    router.refresh()
  }

  return (
    <button
      type="button"
      onClick={handleLogout}
      disabled={loading}
      suppressHydrationWarning
      className="bg-slate-900 hover:bg-rose-500/10 text-slate-300 hover:text-rose-300 border border-slate-800 hover:border-rose-500/30 disabled:opacity-50 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer"
    >
      {loading ? 'Keluar...' : 'Logout'}
    </button>
  )
}