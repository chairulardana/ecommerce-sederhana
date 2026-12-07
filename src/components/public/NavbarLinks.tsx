'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

const NAV_ITEMS = [
  { label: 'Beranda', href: '/' },
  { label: 'Promo', href: '/promo' },
  { label: 'Katalog Produk', href: '/katalogproduk' },
]

export function NavbarLinks() {
  const pathname = usePathname()

  return (
    <nav
      aria-label="Navigasi utama"
      className="flex items-center justify-center gap-1 sm:gap-2 shrink-0"
    >
      {NAV_ITEMS.map((item) => {
        const isActive =
          item.href === '/'
            ? pathname === '/'
            : pathname === item.href || pathname.startsWith(`${item.href}/`)

        return (
          <Link
            key={item.href}
            href={item.href}
            className={`px-2.5 sm:px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors ${
              isActive
                ? 'bg-teal-500/15 text-teal-300 border border-teal-500/40 font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-slate-800/80 border border-transparent'
            }`}
          >
            {item.label}
          </Link>
        )
      })}
    </nav>
  )
}