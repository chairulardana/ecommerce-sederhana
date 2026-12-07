'use client'

import React, { useMemo, useState } from 'react'
import { useCart } from '@/components/public/CartProvider'
import {
  promptBuyerNameAndLocation,
  type BuyerOrderDetails,
} from '@/lib/order-prompt'

export interface CatalogPromoItem {
  id: string
  title: string
  discount_text?: string | null
  description: string | null
  image_url: string | null
  is_active: boolean
}

const WHATSAPP_NUMBER = '6285167764204' 
function buildPromoWhatsAppUrl(
  promo: CatalogPromoItem,
  buyer: BuyerOrderDetails
): string {
  const promoLabel = promo.discount_text?.trim()
    ? `${promo.title} (${promo.discount_text.trim()})`
    : promo.title

  const text = [
    'Halo kak, saya mau ambil promo berikut:',
    `Nama: ${buyer.customerName}`,
    `Lokasi: ${buyer.customerLocation}`,
    `Promo: ${promoLabel}`,
    'Mohon info syarat & ongkirnya ya kak.',
  ].join('\n')

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`
}

export function PromoCatalogGrid({ promos }: { promos: CatalogPromoItem[] }) {
  const { searchQuery } = useCart()
  const [orderingId, setOrderingId] = useState<string | null>(null)

  const filteredPromos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return promos
    return promos.filter(
      (promo) =>
        promo.title.toLowerCase().includes(q) ||
        (promo.discount_text ?? '').toLowerCase().includes(q)
    )
  }, [promos, searchQuery])

  async function handleClaimPromo(promo: CatalogPromoItem) {
    if (orderingId) return
    setOrderingId(promo.id)
    try {
      const buyer = await promptBuyerNameAndLocation()
      if (!buyer) return

      window.open(
        buildPromoWhatsAppUrl(promo, buyer),
        '_blank',
        'noopener,noreferrer'
      )
    } finally {
      setOrderingId(null)
    }
  }

  return (
    <div className="w-full space-y-4">
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-teal-500/20 via-slate-900 to-emerald-500/20 border border-teal-400/40 px-4 py-4 sm:px-6 sm:py-5 text-center shadow-lg shadow-teal-500/10">
        <span className="inline-block px-2.5 py-0.5 rounded-md text-[10px] font-mono font-extrabold uppercase tracking-wider bg-emerald-400 text-slate-950 mb-1.5">
          FLASH DEAL
        </span>
        <h1 className="text-lg sm:text-2xl font-black tracking-tight text-white uppercase">
          PROMO DARDERDOR MANFAATKANNN!
        </h1>
      </div>

      {filteredPromos.length === 0 ? (
        <div className="w-full rounded-2xl border border-dashed border-slate-800 p-10 text-center text-slate-400 text-sm bg-slate-900/50">
          {searchQuery.trim()
            ? `Promo "${searchQuery}" tidak ditemukan.`
            : 'Belum ada promo aktif.'}
        </div>
      ) : (
        <div className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5 items-stretch">
          {filteredPromos.map((promo) => {
            const isOrdering = orderingId === promo.id

            return (
              <article
                key={promo.id}
                className="group bg-slate-900 border border-slate-800 hover:border-teal-400/60 rounded-xl p-2.5 sm:p-3 flex flex-col justify-between gap-2.5 transition-all min-w-0 hover:shadow-md hover:shadow-teal-500/10"
              >
                <div className="space-y-2 min-w-0">
                  <div className="relative aspect-square w-full rounded-lg bg-slate-950 border border-slate-800 overflow-hidden">
                    {promo.image_url ? (
                      <img
                        src={promo.image_url}
                        alt={promo.title}
                        className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-500 font-mono">
                        Tanpa gambar
                      </div>
                    )}

                    <span className="absolute top-1.5 left-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono font-extrabold uppercase bg-emerald-400 text-slate-950 shadow">
                      PROMO
                    </span>

                    {promo.discount_text && (
                      <span className="absolute bottom-1.5 inset-x-1.5 px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-slate-950/90 text-teal-300 border border-teal-400/40 truncate text-center">
                        {promo.discount_text}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 min-w-0">
                    <h2 className="text-xs sm:text-sm font-semibold text-white line-clamp-1">
                      {promo.title}
                    </h2>

                    {promo.description && (
                      <p className="text-[11px] text-slate-400 line-clamp-1">
                        {promo.description}
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-800/80 min-w-0">
                  <button
                    type="button"
                    disabled={isOrdering}
                    onClick={() => void handleClaimPromo(promo)}
                    className="w-full py-2 px-2.5 rounded-lg text-[11px] font-bold bg-gradient-to-r from-teal-400 to-emerald-400 hover:from-teal-300 hover:to-emerald-300 text-slate-950 transition-all duration-150 cursor-pointer disabled:opacity-40 active:scale-95 truncate text-center"
                  >
                    {isOrdering ? 'Memproses...' : 'Ambil Promo'}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      )}
    </div>
  )
}