import React from 'react'
import {
  CartNavbarButton,
  CartProvider,
  NavbarSearchInput,
} from '@/components/public/CartProvider'
import { NavbarLinks } from '@/components/public/NavbarLinks'

export default function PublicLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <CartProvider>
      <div className="min-h-screen w-full bg-slate-950 text-slate-100 flex flex-col">
        <header className="fixed top-0 inset-x-0 z-40 w-full border-b border-slate-800 bg-slate-900/95 backdrop-blur">
          <div className="w-full px-3 sm:px-5 h-14 flex items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] md:items-center gap-2 sm:gap-4 min-w-0">
            <span className="text-sm sm:text-base font-bold tracking-tight text-teal-400 shrink-0 justify-self-start">
              NAMA USAHA
            </span>

            <div className="hidden md:flex items-center justify-center justify-self-center min-w-0">
              <NavbarLinks />
            </div>

            <div className="flex items-center justify-end gap-2 shrink-0 justify-self-end">
              <NavbarSearchInput />
              <CartNavbarButton />
            </div>
          </div>

          <div className="md:hidden border-t border-slate-800/80 bg-slate-950/90 px-3 py-1.5 flex items-center justify-center overflow-x-auto">
            <NavbarLinks />
          </div>
        </header>

        <main className="flex-1 w-full pt-24 md:pt-14 px-2.5 sm:px-4 pb-4 min-w-0">
          <div className="py-3 sm:py-4">{children}</div>
        </main>
      </div>
    </CartProvider>
  )
}