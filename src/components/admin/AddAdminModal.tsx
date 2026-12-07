'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import Swal from 'sweetalert2'
import { createAdminAccountAction } from '@/app/(admin)/admin/actions'

export function AddAdminModal() {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)

    const res = await createAdminAccountAction({
      fullName,
      email,
      password,
    })

    setLoading(false)

    if (!res.ok) {
      await Swal.fire({
        icon: 'error',
        title: 'Gagal Menambah Admin',
        text: res.message,
        background: '#0f172a',
        color: '#f8fafc',
        confirmButtonColor: '#00BAA8',
      })
      return
    }

    await Swal.fire({
      icon: 'success',
      title: 'Admin Berhasil Dibuat',
      text: res.message,
      timer: 1400,
      showConfirmButton: false,
      background: '#0f172a',
      color: '#f8fafc',
    })

    setFullName('')
    setEmail('')
    setPassword('')
    setOpen(false)
    router.refresh()
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="bg-slate-900 hover:bg-slate-800 text-teal-400 border border-teal-500/30 font-semibold px-4 py-2.5 rounded-xl text-sm transition-colors cursor-pointer"
      >
        + Tambah Admin
      </button>

      {open && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <span className="text-xs font-mono text-teal-400 uppercase tracking-wider">
                  Superadmin Only
                </span>
                <h2 className="text-xl font-bold text-white mt-0.5">
                  Tambah Admin Baru
                </h2>
                <p className="text-xs text-slate-400 mt-1">
                  Akun baru dibuat dengan role <span className="text-slate-200 font-mono">admin</span>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="text-slate-400 hover:text-white text-sm px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Nama
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Nama lengkap admin"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-teal-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@contoh.com"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-teal-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-teal-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors"
                />
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="bg-slate-800 hover:bg-slate-700 text-slate-300 px-4 py-2 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-semibold px-4 py-2 rounded-xl text-sm transition-colors cursor-pointer"
                >
                  {loading ? 'Menyimpan...' : 'Simpan Admin'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  )
}