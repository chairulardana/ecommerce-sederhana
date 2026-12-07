'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LogoutButton } from '@/components/admin/LogoutButton'

interface AdminSidebarProps {
  role: string
  displayName: string
  email?: string
}

type ThemeMode = 'dark' | 'light'

const THEME_STORAGE_KEY = 'admin_ui_theme'

export function AdminSidebar({
  role,
  displayName,
}: AdminSidebarProps) {
  const pathname = usePathname()
  const [mobileOpen, setMobileOpen] = useState(false)
  const [theme, setTheme] = useState<ThemeMode>('dark')

  useEffect(() => {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY)
    const initial: ThemeMode = saved === 'light' ? 'light' : 'dark'
    setTheme(initial)
    document.documentElement.setAttribute('data-theme', initial)
  }, [])

  useEffect(() => {
    setMobileOpen(false)
  }, [pathname])

  function handleToggleTheme() {
    const next: ThemeMode = theme === 'dark' ? 'light' : 'dark'
    setTheme(next)
    window.localStorage.setItem(THEME_STORAGE_KEY, next)
    document.documentElement.setAttribute('data-theme', next)
  }

  const isLight = theme === 'light'

  const navItems = [
    {
      label: 'Manajemen Produk',
      href: '/admin',
      show: true,
    },
    {
      label: 'Kelola Promo',
      href: '/admin/promo',
      show: true,
    },
    {
      label: 'Kelola Admin',
      href: '/admin/admins',
      show: role === 'superadmin',
    },
  ].filter((item) => item.show)

  const themeToggleButton = (
    <button
      type="button"
      onClick={handleToggleTheme}
      suppressHydrationWarning
      aria-label={isLight ? 'Ganti ke mode gelap' : 'Ganti ke mode terang'}
      title={isLight ? 'Mode Terang (Klik untuk Gelap)' : 'Mode Gelap (Klik untuk Terang)'}
      className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer ${
        isLight
          ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
          : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
      }`}
    >
      <span>{isLight ? '☀️' : '🌙'}</span>
      <span className="font-mono text-[11px] uppercase">
        {isLight ? 'Light' : 'Dark'}
      </span>
    </button>
  )

  const sidebarBody = (
    <div
      suppressHydrationWarning
      className={`flex flex-col h-full border-r transition-colors ${
        isLight
          ? 'bg-white border-slate-200 text-slate-900'
          : 'bg-slate-900 border-slate-800 text-slate-100'
      }`}
    >
      {/* Header Sidebar: ADMIN DASHBOARD -> NAMA -> ROLE + Toggle di samping */}
      <div
        className={`p-4 border-b shrink-0 flex items-center justify-between gap-2 ${
          isLight ? 'border-slate-200' : 'border-slate-800'
        }`}
      >
        <div className="min-w-0">
          <span
            className={`text-[10px] font-mono uppercase tracking-wider block ${
              isLight ? 'text-teal-600' : 'text-teal-400'
            }`}
          >
            ADMIN DASHBOARD
          </span>
          <p
            className={`text-base font-bold truncate mt-0.5 ${
              isLight ? 'text-slate-900' : 'text-white'
            }`}
          >
            {displayName}
          </p>
          <span
            className={`text-[11px] font-mono uppercase block mt-0.5 ${
              isLight ? 'text-slate-500' : 'text-slate-400'
            }`}
          >
            {role}
          </span>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {themeToggleButton}
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            suppressHydrationWarning
            aria-label="Tutup menu"
            className={`lg:hidden p-2 rounded-lg transition-colors cursor-pointer ${
              isLight
                ? 'text-slate-500 hover:text-slate-900 hover:bg-slate-100'
                : 'text-slate-400 hover:text-white hover:bg-slate-800'
            }`}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Menu Navigasi */}
      <nav className="flex-1 min-h-0 overflow-y-auto p-3 space-y-1.5">
        {navItems.map((item) => {
          const isActive =
            item.href === '/admin'
              ? pathname === '/admin'
              : pathname.startsWith(item.href)

          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                isActive
                  ? isLight
                    ? 'bg-teal-500/15 text-teal-700 border border-teal-500/30'
                    : 'bg-teal-500/15 text-teal-300 border border-teal-500/30'
                  : isLight
                  ? 'text-slate-700 hover:bg-slate-100 hover:text-slate-950'
                  : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
              }`}
            >
              <span>{item.label}</span>
              {item.href === '/admin/admins' && (
                <span
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                    isLight
                      ? 'bg-slate-100 text-teal-700 border-slate-200'
                      : 'bg-slate-800 text-teal-400 border-slate-700'
                  }`}
                >
                  SUPER
                </span>
              )}
            </Link>
          )
        })}
      </nav>

      {/* Footer Tombol Logout (selalu nempel di bawah) */}
      <div
        className={`p-3.5 border-t shrink-0 ${
          isLight
            ? 'border-slate-200 bg-slate-50'
            : 'border-slate-800 bg-slate-950/50'
        }`}
      >
        <div className="w-full [&>button]:w-full [&>button]:justify-center">
          <LogoutButton />
        </div>
      </div>
    </div>
  )

  return (
    <>
      {/* Topbar Mobile */}
      <div
        suppressHydrationWarning
        className={`lg:hidden sticky top-0 z-30 flex items-center justify-between gap-2 px-4 py-3 backdrop-blur border-b ${
          isLight
            ? 'bg-white/95 border-slate-200 text-slate-900'
            : 'bg-slate-900/95 border-slate-800 text-slate-100'
        }`}
      >
        <div className="min-w-0">
          <span
            className={`text-[10px] font-mono uppercase tracking-wider block ${
              isLight ? 'text-teal-600' : 'text-teal-400'
            }`}
          >
            ADMIN DASHBOARD
          </span>
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-sm font-bold truncate">{displayName}</span>
            <span
              className={`text-[10px] font-mono uppercase shrink-0 ${
                isLight ? 'text-slate-500' : 'text-slate-400'
              }`}
            >
              {role}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {themeToggleButton}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            suppressHydrationWarning
            aria-label="Buka menu"
            className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
              isLight
                ? 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
            }`}
          >
            ☰ Menu
          </button>
        </div>
      </div>

      {/* Drawer Mobile */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-slate-950/75 backdrop-blur-xs"
          />
          <aside className="relative z-10 w-72 max-w-[82vw] h-dvh">
            {sidebarBody}
          </aside>
        </div>
      )}

      {/* Sidebar Desktop */}
      <aside className="hidden lg:block w-64 shrink-0">
        <div className="sticky top-0 h-dvh">{sidebarBody}</div>
      </aside>
    </>
  )
}