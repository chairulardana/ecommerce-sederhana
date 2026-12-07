'use client'

import React, { useState } from 'react'
import { useRouter } from 'next/navigation'
import Swal from 'sweetalert2'
import { loginAdminAction } from '@/app/(admin)/admin/actions'

export function AdminLoginForm() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrorMsg(null)
    setLoading(true)

    try {
      const result = await loginAdminAction(email, password)

      if (!result.ok) {
        const msg = result.message || 'Gagal login.'
        setErrorMsg(msg)
        setLoading(false)

        if (msg === 'akun anda sedang online di device lain') {
          await Swal.fire({
            icon: 'warning',
            title: 'Sesi Sedang Aktif',
            text: msg,
            confirmButtonText: 'Mengerti',
            background: '#0f172a',
            color: '#f8fafc',
            confirmButtonColor: '#00BAA8',
          })
        } else {
          await Swal.fire({
            icon: 'error',
            title: 'Login Gagal',
            text: msg,
            confirmButtonText: 'Tutup',
            background: '#0f172a',
            color: '#f8fafc',
            confirmButtonColor: '#00BAA8',
          })
        }
        return
      }

      await Swal.fire({
        icon: 'success',
        title: 'Berhasil Masuk',
        text: 'Sesi admin aktif di perangkat ini.',
        timer: 1100,
        showConfirmButton: false,
        background: '#0f172a',
        color: '#f8fafc',
      })

      router.replace('/admin')
      router.refresh()
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Koneksi ke server gagal saat login.'
      setErrorMsg(msg)
      setLoading(false)

      await Swal.fire({
        icon: 'error',
        title: 'Terjadi Kesalahan',
        text: msg,
        confirmButtonText: 'Tutup',
        background: '#0f172a',
        color: '#f8fafc',
        confirmButtonColor: '#00BAA8',
      })
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-6 space-y-6">
        <div>
          <span className="text-xs font-mono text-teal-400 uppercase tracking-wider">
            Admin Access
          </span>
          <h1 className="text-2xl font-bold text-white mt-1">Login Admin</h1>
          <p className="text-xs text-slate-400 mt-1" />
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs rounded-xl px-4 py-3 break-words"
          >
            {errorMsg}
          </div>
        )}

        <form onSubmit={handleSubmit} suppressHydrationWarning className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Email
            </label>
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="superadmin@gmail.com"
              suppressHydrationWarning
              className="w-full bg-slate-950 border border-slate-800 focus:border-teal-500 rounded-xl px-3.5 py-2.5 text-sm text-white outline-none transition-colors"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Password
            </label>
            <div className="relative">
              <input
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                suppressHydrationWarning
                className="w-full bg-slate-950 border border-slate-800 focus:border-teal-500 rounded-xl pl-3.5 pr-11 py-2.5 text-sm text-white outline-none transition-colors"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={
                  showPassword ? 'Sembunyikan password' : 'Lihat password'
                }
                title={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                suppressHydrationWarning
                className="absolute inset-y-0 right-0 px-3 flex items-center text-slate-400 hover:text-teal-400 transition-colors cursor-pointer"
              >
                {showPassword ? (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-4 h-4"
                  >
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <path d="M14.12 14.12a3 3 0 1 1-4.24-4.24" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                ) : (
                  <svg
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="w-4 h-4"
                  >
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                )}
              </button>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            suppressHydrationWarning
            className="w-full bg-teal-500 hover:bg-teal-400 disabled:opacity-50 text-slate-950 font-semibold py-2.5 rounded-xl text-sm transition-colors cursor-pointer"
          >
            {loading ? 'Memeriksa sesi...' : 'Masuk'}
          </button>
        </form>
      </div>
    </div>
  )
}