'use client'

import React, { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  promptBuyerNameAndLocation,
  type BuyerOrderDetails,
} from '@/lib/order-prompt'

export interface PublicProduct {
  id: string
  name: string
  price: number
  description: string | null
  stock?: number | null
  is_available?: boolean | null
  image_url: string | null
  is_active: boolean
}

interface CartItem {
  product: PublicProduct
  qty: number
}

type CatalogFilter = 'all' | 'available' | 'unavailable'

const WHATSAPP_NUMBER = '6285167764204' 

function formatRupiah(amount: number): string {
  return `Rp ${Number(amount || 0).toLocaleString('id-ID')}`
}

function isAvailable(product: PublicProduct): boolean {
  const stock = Number(product.stock ?? 1)
  const flag = product.is_available ?? true
  return Boolean(flag) && stock > 0
}

function buildWhatsAppUrl(items: CartItem[], buyer: BuyerOrderDetails): string {
  const total = items.reduce(
    (acc, cur) => acc + cur.product.price * cur.qty,
    0
  )

  const lines = [
    'Halo kak, saya mau pesan produk berikut:',
    '',
    `Nama: ${buyer.customerName}`,
    `Lokasi: ${buyer.customerLocation}`,
    '',
    ...items.map((item, index) => {
      const subtotal = item.product.price * item.qty
      return `${index + 1}. ${item.product.name} (${item.qty}x) - ${formatRupiah(
        subtotal
      )}`
    }),
    '',
    `Total: ${formatRupiah(total)}`,
    'Mohon info ketersediaan & ongkirnya ya kak.',
  ]

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    lines.join('\n')
  )}`
}

export function CatalogClient({
  initialProducts,
}: {
  initialProducts: PublicProduct[]
}) {
  const [products, setProducts] = useState<PublicProduct[]>(initialProducts)
  const [filter, setFilter] = useState<CatalogFilter>('all')
  const [search, setSearch] = useState('')
  const [cart, setCart] = useState<CartItem[]>([])
  const [cartOpen, setCartOpen] = useState(false)
  const [toastMsg, setToastMsg] = useState<string | null>(null)
  const [ordering, setOrdering] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    const channel = supabase
      .channel('public-catalog-realtime')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        (payload) => {
          if (payload.eventType === 'INSERT' && payload.new) {
            const row = payload.new as PublicProduct
            if (row.is_active) {
              setProducts((prev) =>
                prev.some((p) => p.id === row.id)
                  ? prev.map((p) => (p.id === row.id ? row : p))
                  : [row, ...prev]
              )
            }
          }
          if (payload.eventType === 'UPDATE' && payload.new) {
            const row = payload.new as PublicProduct
            setProducts((prev) =>
              row.is_active
                ? prev.some((p) => p.id === row.id)
                  ? prev.map((p) => (p.id === row.id ? row : p))
                  : [row, ...prev]
                : prev.filter((p) => p.id !== row.id)
            )
          }
          if (payload.eventType === 'DELETE' && payload.old) {
            const deletedId = (payload.old as { id?: string }).id
            if (deletedId) {
              setProducts((prev) => prev.filter((p) => p.id !== deletedId))
            }
          }
        }
      )
      .subscribe()

    return () => {
      void supabase.removeChannel(channel)
    }
  }, [])

  function showToast(text: string) {
    setToastMsg(text)
    window.setTimeout(() => {
      setToastMsg((prev) => (prev === text ? null : prev))
    }, 1800)
  }

  function handleAddToCart(product: PublicProduct) {
    if (!isAvailable(product)) return
    const maxStock = Math.max(1, Number(product.stock ?? 99))

    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id)
      if (existing) {
        const nextQty = Math.min(maxStock, existing.qty + 1)
        return prev.map((c) =>
          c.product.id === product.id ? { ...c, qty: nextQty } : c
        )
      }
      return [...prev, { product, qty: 1 }]
    })

    showToast(`"${product.name}" masuk ke keranjang`)
  }

  async function handleBuyNow(product: PublicProduct) {
    if (!isAvailable(product) || ordering) return
    setOrdering(true)
    try {
      const buyer = await promptBuyerNameAndLocation()
      if (!buyer) return

      const url = buildWhatsAppUrl([{ product, qty: 1 }], buyer)
      window.open(url, '_blank', 'noopener,noreferrer')
    } finally {
      setOrdering(false)
    }
  }

  async function handleCartCheckout() {
    if (cart.length === 0 || ordering) return
    setOrdering(true)
    try {
      const buyer = await promptBuyerNameAndLocation()
      if (!buyer) return

      const url = buildWhatsAppUrl(cart, buyer)
      window.open(url, '_blank', 'noopener,noreferrer')
    } finally {
      setOrdering(false)
    }
  }

  function handleUpdateQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item
          const maxStock = Math.max(1, Number(item.product.stock ?? 99))
          const nextQty = item.qty + delta
          if (nextQty <= 0) return null
          return { ...item, qty: Math.min(maxStock, nextQty) }
        })
        .filter((x): x is CartItem => x !== null)
    )
  }

  function handleRemoveFromCart(productId: string) {
    setCart((prev) => prev.filter((item) => item.product.id !== productId))
  }

  const totalCartItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  )

  const totalCartPrice = useMemo(
    () => cart.reduce((sum, item) => sum + item.product.price * item.qty, 0),
    [cart]
  )

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return products.filter((p) => {
      const available = isAvailable(p)
      const matchFilter =
        filter === 'all'
          ? true
          : filter === 'available'
          ? available
          : !available
      const matchName = q ? p.name.toLowerCase().includes(q) : true
      return matchFilter && matchName
    })
  }, [products, filter, search])

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <header className="sticky top-0 z-40 bg-slate-950/90 backdrop-blur-md border-b border-slate-800">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-[11px] font-mono uppercase tracking-wider text-teal-400">
              Katalog Produk
            </span>
            <h1 className="text-base sm:text-lg font-bold text-white truncate">
              Katalog UMKM
            </h1>
          </div>

          <button
            type="button"
            onClick={() => setCartOpen(true)}
            aria-label="Buka keranjang"
            className="relative inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white border border-slate-700 transition-colors cursor-pointer shrink-0"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="w-5 h-5 text-teal-400"
            >
              <circle cx="8" cy="21" r="1" />
              <circle cx="19" cy="21" r="1" />
              <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
            </svg>
            <span className="text-xs font-semibold hidden sm:inline">
              Keranjang
            </span>
            <span className="inline-flex items-center justify-center min-w-5 h-5 px-1.5 rounded-full text-[11px] font-mono font-bold bg-teal-500 text-slate-950">
              {totalCartItems}
            </span>
          </button>
        </div>
      </header>

      {toastMsg && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 border border-teal-500/40 text-teal-300 text-xs font-medium px-4 py-2.5 rounded-xl shadow-lg">
          {toastMsg}
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-900 border border-slate-800 rounded-2xl p-4">
          <div className="inline-flex flex-wrap items-center gap-1.5 bg-slate-950 p-1 rounded-xl border border-slate-800 text-xs">
            <button
              type="button"
              onClick={() => setFilter('all')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                filter === 'all'
                  ? 'bg-teal-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Semua ({products.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('available')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                filter === 'available'
                  ? 'bg-emerald-500 text-slate-950 font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Stock Tersedia
            </button>
            <button
              type="button"
              onClick={() => setFilter('unavailable')}
              className={`px-3 py-1.5 rounded-lg font-medium transition-colors cursor-pointer ${
                filter === 'unavailable'
                  ? 'bg-rose-500 text-white font-semibold'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              Stock Tidak Tersedia
            </button>
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama produk..."
            className="w-full sm:w-64 px-3.5 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500"
          />
        </div>

        {filteredProducts.length === 0 ? (
          <div className="border border-dashed border-slate-800 rounded-2xl p-10 text-center text-slate-400 text-sm bg-slate-900/50">
            Tidak ada produk yang cocok dengan filter atau pencarian.
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredProducts.map((product) => {
              const available = isAvailable(product)
              const stockNum = Math.max(0, Number(product.stock ?? 0))

              return (
                <article
                  key={product.id}
                  className="bg-slate-900 border border-slate-800 rounded-2xl p-4 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-3">
                    <div className="relative h-48 w-full rounded-xl bg-slate-950 border border-slate-800 overflow-hidden flex items-center justify-center">
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <span className="text-xs text-slate-500 font-mono">
                          Tanpa gambar
                        </span>
                      )}

                      <span
                        className={`absolute top-2.5 left-2.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border backdrop-blur-xs ${
                          available
                            ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                            : 'bg-rose-500/20 text-rose-300 border-rose-500/30'
                        }`}
                      >
                        {available ? 'Stock Tersedia' : 'Stock Tidak Tersedia'}
                      </span>
                    </div>

                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h2 className="text-base font-semibold text-white line-clamp-1">
                          {product.name}
                        </h2>
                        <span className="text-xs font-mono text-slate-400 shrink-0">
                          Stok: {stockNum}
                        </span>
                      </div>

                      <p className="text-teal-400 font-mono font-bold text-base mt-1">
                        {formatRupiah(product.price)}
                      </p>

                      {product.description && (
                        <p className="text-xs text-slate-400 mt-1.5 line-clamp-2">
                          {product.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 pt-2 border-t border-slate-800/80">
                    <button
                      type="button"
                      disabled={!available}
                      onClick={() => handleAddToCart(product)}
                      aria-label={`Tambah ${product.name} ke keranjang`}
                      title={
                        available
                          ? 'Tambah ke keranjang'
                          : 'Stock tidak tersedia'
                      }
                      className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-teal-400 border border-slate-700 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                    >
                      <svg
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        className="w-5 h-5"
                      >
                        <circle cx="8" cy="21" r="1" />
                        <circle cx="19" cy="21" r="1" />
                        <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
                      </svg>
                    </button>

                    <button
                      type="button"
                      disabled={!available || ordering}
                      onClick={() => void handleBuyNow(product)}
                      className="flex-1 py-2.5 px-3.5 rounded-xl text-xs sm:text-sm font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed text-center"
                    >
                      {available ? 'Pesan Sekarang' : 'Stok Habis'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </main>

      {cartOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-slate-950/80 backdrop-blur-xs">
          <div className="w-full max-w-md bg-slate-900 border-l border-slate-800 h-full flex flex-col justify-between p-5">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
              <div>
                <h2 className="text-base font-bold text-white">
                  Keranjang Belanja
                </h2>
                <p className="text-xs text-slate-400">
                  {totalCartItems} item dipilih
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                className="text-slate-400 hover:text-white px-2.5 py-1 rounded-lg cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {cart.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center text-slate-400 text-sm py-12">
                  Keranjang masih kosong. Klik icon keranjang pada produk untuk
                  menambahkan.
                </div>
              ) : (
                cart.map((item) => (
                  <div
                    key={item.product.id}
                    className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex items-center gap-3"
                  >
                    {item.product.image_url ? (
                      <img
                        src={item.product.image_url}
                        alt={item.product.name}
                        className="w-14 h-14 rounded-lg object-cover border border-slate-800 shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-lg bg-slate-900 border border-slate-800 flex items-center justify-center text-[10px] font-mono text-slate-500 shrink-0">
                        NO IMG
                      </div>
                    )}

                    <div className="min-w-0 flex-1">
                      <h3 className="text-sm font-semibold text-white truncate">
                        {item.product.name}
                      </h3>
                      <p className="text-xs font-mono text-teal-400 mt-0.5">
                        {formatRupiah(item.product.price * item.qty)}
                      </p>

                      <div className="flex items-center gap-2 mt-2">
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.product.id, -1)}
                          className="w-6 h-6 rounded-md bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                        >
                          -
                        </button>
                        <span className="text-xs font-mono text-slate-200 px-1">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.product.id, 1)}
                          className="w-6 h-6 rounded-md bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveFromCart(item.product.id)}
                          className="ml-auto text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer"
                        >
                          Hapus
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="border-t border-slate-800 pt-4 space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-400">Total Pesanan</span>
                <span className="font-mono font-bold text-base text-teal-400">
                  {formatRupiah(totalCartPrice)}
                </span>
              </div>

              <button
                type="button"
                disabled={cart.length === 0 || ordering}
                onClick={() => void handleCartCheckout()}
                className={`block w-full py-3 px-4 rounded-xl text-center text-sm font-semibold transition-colors ${
                  cart.length > 0 && !ordering
                    ? 'bg-teal-500 hover:bg-teal-400 text-slate-950 cursor-pointer'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                {ordering ? 'Membuka Form...' : 'Pesan Sekarang via WhatsApp'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}