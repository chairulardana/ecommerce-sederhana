'use client'

import React, { useCallback, useEffect, useRef, useState } from 'react'
import Swal from 'sweetalert2'
import { createClient } from '@/lib/supabase/client'
import {
  deleteAdminAccountAction,
  getAdminAccountsAction,
  toggleAdminActiveAction,
  type AdminAccountRow,
} from '@/app/(admin)/admin/actions'

interface AdminListClientProps {
  initialAdmins: AdminAccountRow[]
  currentUserId: string
}

const ONLINE_WINDOW_MS = 2 * 60 * 1000
const FALLBACK_POLL_MS = 20_000
const PAGE_SIZE = 5

function isAccountOnline(row: AdminAccountRow, nowMs: number): boolean {
  if (
    nowMs <= 0 ||
    !row.is_active ||
    !row.active_session_id ||
    !row.last_seen_at
  ) {
    return false
  }
  const lastSeenMs = new Date(row.last_seen_at).getTime()
  return Number.isFinite(lastSeenMs) && nowMs - lastSeenMs < ONLINE_WINDOW_MS
}

export function AdminListClient({
  initialAdmins,
  currentUserId,
}: AdminListClientProps) {
  const [admins, setAdmins] = useState<AdminAccountRow[]>(initialAdmins)
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [loadingId, setLoadingId] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [nowTick, setNowTick] = useState<number>(0)
  const mobileListRef = useRef<HTMLDivElement | null>(null)
  const desktopTableRef = useRef<HTMLDivElement | null>(null)

  const totalPages = Math.max(1, Math.ceil(admins.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const startIndex = (safePage - 1) * PAGE_SIZE
  const paginatedAdmins = admins.slice(startIndex, startIndex + PAGE_SIZE)

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages)
    }
  }, [currentPage, totalPages])

  function handlePageChange(nextPage: number) {
    const clamped = Math.min(Math.max(1, nextPage), totalPages)
    setCurrentPage(clamped)
    mobileListRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
    desktopTableRef.current?.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const refreshAdmins = useCallback(async (showSpinner = false) => {
    if (showSpinner) setSyncing(true)
    try {
      const res = await getAdminAccountsAction()
      if (res.ok) {
        setAdmins(res.data)
        setNowTick(Date.now())
      }
    } finally {
      if (showSpinner) setSyncing(false)
    }
  }, [])

  useEffect(() => {
    setNowTick(Date.now())
    const clockId = window.setInterval(() => {
      setNowTick(Date.now())
    }, 15_000)

    return () => window.clearInterval(clockId)
  }, [])

  useEffect(() => {
    const supabase = createClient()

    const channel = supabase
      .channel('admin-accounts-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'admin_accounts' },
        (payload) => {
          setNowTick(Date.now())

          if (payload.eventType === 'INSERT' && payload.new) {
            const inserted = payload.new as AdminAccountRow
            setAdmins((prev) =>
              prev.some((item) => item.id === inserted.id)
                ? prev.map((item) =>
                    item.id === inserted.id ? { ...item, ...inserted } : item
                  )
                : [inserted, ...prev]
            )
          }

          if (payload.eventType === 'UPDATE' && payload.new) {
            const updated = payload.new as AdminAccountRow
            setAdmins((prev) =>
              prev.map((item) =>
                item.id === updated.id ? { ...item, ...updated } : item
              )
            )
          }

          if (payload.eventType === 'DELETE' && payload.old) {
            const deletedId = (payload.old as { id?: string }).id
            if (deletedId) {
              setAdmins((prev) => prev.filter((item) => item.id !== deletedId))
            }
          }
        }
      )
      .subscribe()

    const pollId = window.setInterval(() => {
      void refreshAdmins(false)
    }, FALLBACK_POLL_MS)

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void refreshAdmins(false)
      }
    }

    document.addEventListener('visibilitychange', handleVisibility)

    return () => {
      window.clearInterval(pollId)
      document.removeEventListener('visibilitychange', handleVisibility)
      void supabase.removeChannel(channel)
    }
  }, [refreshAdmins])

  async function handleToggleActive(row: AdminAccountRow) {
    const nextActive = !row.is_active
    setLoadingId(row.id)

    try {
      const res = await toggleAdminActiveAction(row.id, nextActive)
      if (!res.ok) {
        await Swal.fire({
          icon: 'error',
          title: 'Gagal Mengubah Status',
          text: res.message || 'Terjadi kesalahan.',
          background: '#0f172a',
          color: '#f8fafc',
          confirmButtonColor: '#00BAA8',
        })
        return
      }

      setAdmins((prev) =>
        prev.map((item) =>
          item.id === row.id
            ? {
                ...item,
                is_active: nextActive,
                active_session_id: nextActive ? item.active_session_id : null,
              }
            : item
        )
      )

      await Swal.fire({
        icon: 'success',
        title: 'Berhasil',
        text: res.message,
        timer: 1000,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      })
    } finally {
      setLoadingId(null)
    }
  }

  async function handleDeleteAdmin(row: AdminAccountRow) {
    if (row.id === currentUserId) return

    const confirm = await Swal.fire({
      icon: 'warning',
      title: 'Hapus Akun Admin?',
      html: `Akun <strong>${row.full_name || row.email}</strong> (${row.email}) akan dihapus permanen.`,
      showCancelButton: true,
      confirmButtonText: 'Ya, Hapus',
      cancelButtonText: 'Batal',
      background: '#0f172a',
      color: '#f8fafc',
      confirmButtonColor: '#e11d48',
      cancelButtonColor: '#334155',
    })

    if (!confirm.isConfirmed) return

    setLoadingId(row.id)
    try {
      const res = await deleteAdminAccountAction(row.id)
      if (!res.ok) {
        await Swal.fire({
          icon: 'error',
          title: 'Gagal Menghapus',
          text: res.message || 'Terjadi kesalahan.',
          background: '#0f172a',
          color: '#f8fafc',
          confirmButtonColor: '#00BAA8',
        })
        return
      }

      setAdmins((prev) => prev.filter((item) => item.id !== row.id))

      await Swal.fire({
        icon: 'success',
        title: 'Terhapus',
        text: res.message,
        timer: 1100,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      })
    } finally {
      setLoadingId(null)
    }
  }

  return (
    <div className="w-full max-w-full h-full min-h-0 flex flex-col overflow-hidden bg-slate-900 border border-slate-800 rounded-2xl">
      <div className="p-4 border-b border-slate-800 flex items-center justify-between gap-2 min-w-0 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <h2 className="text-sm sm:text-base font-semibold text-white truncate">
            Daftar Akun Admin
          </h2>
        </div>

        <button
          type="button"
          onClick={() => void refreshAdmins(true)}
          disabled={syncing}
          suppressHydrationWarning
          className="shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 transition-colors cursor-pointer disabled:opacity-50"
        >
          {syncing ? 'Menyinkronkan...' : 'Sync Sekarang'}
        </button>
      </div>

      {/* Mobile: Kartu vertikal max 5 item per halaman */}
      <div
        ref={mobileListRef}
        className="md:hidden flex-1 min-h-0 overflow-y-auto overscroll-contain divide-y divide-slate-800/70"
      >
        {paginatedAdmins.length === 0 ? (
          <div className="px-4 py-8 text-center text-sm text-slate-500">
            Belum ada data akun admin.
          </div>
        ) : (
          paginatedAdmins.map((row) => {
            const isOnline = isAccountOnline(row, nowTick)
            const isSelf = row.id === currentUserId

            return (
              <div key={row.id} className="p-4 space-y-3 min-w-0">
                <div className="flex items-start justify-between gap-2 min-w-0">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-sm text-white truncate">
                      {row.full_name || 'Tanpa Nama'}
                    </div>
                    <div className="text-xs text-slate-400 break-all mt-0.5">
                      {row.email}
                    </div>
                  </div>

                  <span
                    className={`shrink-0 inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-medium border ${
                      row.is_active
                        ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                        : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                    }`}
                  >
                    {row.is_active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 text-xs">
                  <span
                    className={`inline-flex px-2 py-0.5 rounded-md font-mono ${
                      row.role === 'superadmin'
                        ? 'bg-teal-500/15 text-teal-300 border border-teal-500/30'
                        : 'bg-slate-800 text-slate-300 border border-slate-700'
                    }`}
                  >
                    {row.role}
                  </span>

                  <span suppressHydrationWarning>
                    {isOnline ? (
                      <span className="text-emerald-400 font-medium">
                        ● Online
                      </span>
                    ) : (
                      <span className="text-slate-500">○ Offline</span>
                    )}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    disabled={loadingId === row.id || isSelf}
                    onClick={() => void handleToggleActive(row)}
                    suppressHydrationWarning
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                      row.is_active
                        ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30'
                        : 'bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border border-teal-500/30'
                    }`}
                  >
                    {loadingId === row.id
                      ? 'Memproses...'
                      : row.is_active
                      ? 'Nonaktifkan'
                      : 'Aktifkan'}
                  </button>

                  <button
                    type="button"
                    disabled={loadingId === row.id || isSelf}
                    onClick={() => void handleDeleteAdmin(row)}
                    suppressHydrationWarning
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Delete
                  </button>
                </div>
              </div>
            )
          })
        )}
      </div>

      {/* Desktop: Tabel max 5 item per halaman */}
      <div
        ref={desktopTableRef}
        className="hidden md:block flex-1 min-h-0 w-full overflow-auto overscroll-contain"
      >
        <table className="w-full text-left text-sm text-slate-300">
          <thead className="sticky top-0 z-10 bg-slate-950 text-xs text-slate-400 uppercase tracking-wider border-b border-slate-800">
            <tr>
              <th className="px-6 py-4">Admin</th>
              <th className="px-6 py-4">Role</th>
              <th className="px-6 py-4">Sesi</th>
              <th className="px-6 py-4">Status Akun</th>
              <th className="px-6 py-4 text-right">Aksi</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {paginatedAdmins.length === 0 ? (
              <tr>
                <td colSpan={5} className="px-6 py-8 text-center text-slate-500">
                  Belum ada data akun admin.
                </td>
              </tr>
            ) : (
              paginatedAdmins.map((row) => {
                const isOnline = isAccountOnline(row, nowTick)
                const isSelf = row.id === currentUserId

                return (
                  <tr
                    key={row.id}
                    className="hover:bg-slate-800/30 transition-colors"
                  >
                    <td className="px-6 py-4">
                      <div className="font-semibold text-white">
                        {row.full_name || 'Tanpa Nama'}
                      </div>
                      <div className="text-xs text-slate-400">{row.email}</div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span
                        className={`inline-flex px-2.5 py-1 rounded-md text-xs font-mono ${
                          row.role === 'superadmin'
                            ? 'bg-teal-500/15 text-teal-300 border border-teal-500/30'
                            : 'bg-slate-800 text-slate-300 border border-slate-700'
                        }`}
                      >
                        {row.role}
                      </span>
                    </td>
                    <td
                      className="px-6 py-4 text-xs whitespace-nowrap"
                      suppressHydrationWarning
                    >
                      {isOnline ? (
                        <span className="text-emerald-400 font-medium">
                          ● Online
                        </span>
                      ) : (
                        <span className="text-slate-500">○ Offline</span>
                      )}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      {row.is_active ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                          Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-rose-500/10 text-rose-400 border border-rose-500/20">
                          Nonaktif
                        </span>
                      )}
                    </td>
                    <td className="px-6 py-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={loadingId === row.id || isSelf}
                          onClick={() => void handleToggleActive(row)}
                          suppressHydrationWarning
                          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                            row.is_active
                              ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-300 border border-amber-500/30'
                              : 'bg-teal-500/15 hover:bg-teal-500/25 text-teal-300 border border-teal-500/30'
                          }`}
                        >
                          {loadingId === row.id
                            ? 'Memproses...'
                            : row.is_active
                            ? 'Nonaktifkan'
                            : 'Aktifkan'}
                        </button>

                        <button
                          type="button"
                          disabled={loadingId === row.id || isSelf}
                          onClick={() => void handleDeleteAdmin(row)}
                          suppressHydrationWarning
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 border border-rose-500/30 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination netap di bawah */}
      {admins.length > 0 && totalPages > 1 && (
        <nav
          aria-label="Pagination daftar admin"
          className="px-4 py-3 border-t border-slate-800 bg-slate-950/50 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-slate-400 shrink-0"
        >
          <span className="font-mono text-[11px] text-slate-400">
            {startIndex + 1}–{Math.min(startIndex + PAGE_SIZE, admins.length)}{' '}
            dari {admins.length} admin
          </span>

          <div className="flex items-center justify-center gap-1.5 flex-wrap">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => handlePageChange(safePage - 1)}
              className="px-3 py-1.5 rounded-xl font-semibold bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Prev
            </button>

            {Array.from({ length: totalPages }, (_, i) => i + 1).map(
              (pageNum) => {
                const isActive = safePage === pageNum
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => handlePageChange(pageNum)}
                    aria-current={isActive ? 'page' : undefined}
                    className={`min-w-9 h-9 px-2.5 rounded-xl font-mono font-bold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-teal-500 text-slate-950 shadow-sm shadow-teal-500/20'
                        : 'bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-800'
                    }`}
                  >
                    {pageNum}
                  </button>
                )
              }
            )}

            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => handlePageChange(safePage + 1)}
              className="px-3 py-1.5 rounded-xl font-semibold bg-slate-900 hover:bg-slate-800 text-slate-200 border border-slate-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Next
            </button>
          </div>
        </nav>
      )}
    </div>
  )
}