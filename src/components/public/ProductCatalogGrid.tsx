'use client'

import React, { useEffect, useMemo, useRef, useState } from 'react'
import { useCart, type CartProduct } from '@/components/public/CartProvider'
import {
  promptBuyerNameAndLocation,
  type BuyerOrderDetails,
} from '@/lib/order-prompt'

export interface CatalogProductItem extends CartProduct {
  description: string | null
  category?: string | null
  is_active: boolean
}

const WHATSAPP_NUMBER = '6285167764204' // Ganti dengan nomor WA toko (format 62...)
const PAGE_SIZE = 6

function formatRupiah(amount: number): string {
  return `Rp ${Number(amount || 0).toLocaleString('id-ID')}`
}

function isProductAvailable(product: CatalogProductItem): boolean {
  const stock = Number(product.stock ?? 1)
  const flag = product.is_available ?? true
  return Boolean(flag) && stock > 0
}

function buildDirectWhatsAppUrl(
  product: CatalogProductItem,
  buyer: BuyerOrderDetails
): string {
  const text = [
    'Halo kak, saya mau pesan produk berikut:',
    `Nama: ${buyer.customerName}`,
    `Lokasi: ${buyer.customerLocation}`,
    `- ${product.name} (1x) - ${formatRupiah(product.price)}`,
    'Mohon info ketersediaan & ongkirnya ya kak.',
  ].join('\n')

  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`
}

export function ProductCatalogGrid({
  products,
}: {
  products: CatalogProductItem[]
}) {
  const { addToCart, searchQuery } = useCart()
  const [selectedCategory, setSelectedCategory] = useState<string>('all')
  const [currentPage, setCurrentPage] = useState<number>(1)
  const [poppingId, setPoppingId] = useState<string | null>(null)
  const [orderingId, setOrderingId] = useState<string | null>(null)
  const gridScrollRef = useRef<HTMLDivElement | null>(null)

  const categories = useMemo(() => {
    const unique = new Map<string, string>()
    for (const product of products) {
      const raw = (product.category ?? '').trim()
      if (!raw) continue
      const key = raw.toLowerCase()
      if (!unique.has(key)) {
        unique.set(key, raw)
      }
    }
    return Array.from(unique.values())
  }, [products])

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()

    return products.filter((product) => {
      const productCat = (product.category ?? '').trim().toLowerCase()
      const matchesCategory =
        selectedCategory === 'all' ||
        productCat === selectedCategory.toLowerCase()

      const matchesSearch = !q
        ? true
        : product.name.toLowerCase().includes(q) || productCat.includes(q)

      return matchesCategory && matchesSearch
    })
  }, [products, searchQuery, selectedCategory])

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE))
  const safePage = Math.min(currentPage, totalPages)
  const startIndex = (safePage - 1) * PAGE_SIZE
  const paginatedProducts = filteredProducts.slice(
    startIndex,
    startIndex + PAGE_SIZE
  )

  useEffect(() => {
    setCurrentPage(1)
    if (gridScrollRef.current) {
      gridScrollRef.current.scrollTop = 0
    }
  }, [selectedCategory, searchQuery])

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages)
    }
  }, [currentPage, totalPages])

  function handlePageChange(nextPage: number) {
    const clamped = Math.min(Math.max(1, nextPage), totalPages)
    setCurrentPage(clamped)
    if (gridScrollRef.current) {
      gridScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  function handleClickCartIcon(product: CatalogProductItem) {
    if (!isProductAvailable(product)) return
    addToCart(product, 1)
    setPoppingId(product.id)
    window.setTimeout(() => {
      setPoppingId((prev) => (prev === product.id ? null : prev))
    }, 550)
  }

  async function handleBuyNow(product: CatalogProductItem) {
    if (!isProductAvailable(product) || orderingId) return
    setOrderingId(product.id)
    try {
      const buyer = await promptBuyerNameAndLocation()
      if (!buyer) return

      window.open(
        buildDirectWhatsAppUrl(product, buyer),
        '_blank',
        'noopener,noreferrer'
      )
    } finally {
      setOrderingId(null)
    }
  }

  return (
    <div className="w-full flex flex-col gap-4">
      {/* Kategori tetap di atas */}
      {categories.length > 0 && (
        <div className="w-full flex items-center justify-center shrink-0">
          <div className="max-w-full bg-slate-900/95 border border-slate-800 rounded-2xl p-1.5 flex items-center justify-center gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                selectedCategory === 'all'
                  ? 'bg-teal-500 text-slate-950'
                  : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
              }`}
            >
              Semua
            </button>

            {categories.map((cat) => {
              const active =
                selectedCategory.toLowerCase() === cat.toLowerCase()

              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCategory(cat)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-teal-500 text-slate-950'
                      : 'bg-slate-950 text-slate-300 hover:text-white border border-slate-800'
                  }`}
                >
                  {cat}
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* Tinggi tetap supaya meski 1 item di halaman terakhir, pagination tidak naik */}
      <div
        ref={gridScrollRef}
        className="w-full h-[62dvh] sm:h-[65dvh] lg:h-[68dvh] overflow-y-auto overscroll-contain pr-0.5 sm:pr-1 rounded-2xl content-start"
      >
        {filteredProducts.length === 0 ? (
          <div className="w-full h-full rounded-2xl border border-dashed border-slate-800 p-10 flex items-center justify-center text-center text-slate-400 text-sm bg-slate-900/50">
            {searchQuery.trim()
              ? `Produk "${searchQuery}" tidak ditemukan${
                  selectedCategory !== 'all'
                    ? ` di kategori "${selectedCategory}"`
                    : ''
                }.`
              : `Belum ada produk di kategori "${selectedCategory}".`}
          </div>
        ) : (
          <div className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3.5 items-start">
            {paginatedProducts.map((product) => {
              const available = isProductAvailable(product)
              const stockNum = Math.max(0, Number(product.stock ?? 0))
              const isPopping = poppingId === product.id
              const isOrdering = orderingId === product.id

              return (
                <article
                  key={product.id}
                  className="bg-slate-900 border border-slate-800 hover:border-slate-700 rounded-xl p-2.5 sm:p-3 flex flex-col justify-between gap-2.5 transition-colors min-w-0"
                >
                  <div className="space-y-2 min-w-0">
                    <div className="relative aspect-square w-full rounded-lg bg-slate-950 border border-slate-800 overflow-hidden">
                      {product.image_url ? (
                        <img
                          src={product.image_url}
                          alt={product.name}
                          className={`w-full h-full object-cover transition-transform ${
                            !available ? 'scale-105 brightness-50' : ''
                          }`}
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center text-[11px] text-slate-500 font-mono">
                          Tanpa gambar
                        </div>
                      )}

                      {!available && (
                        <div className="absolute inset-0 bg-slate-950/60 backdrop-blur-[1px] flex items-center justify-center p-2 pointer-events-none">
                          <span className="px-3 py-1.5 rounded-lg text-xs sm:text-sm font-extrabold uppercase tracking-wider bg-rose-600/90 text-white border border-rose-400/50 shadow-lg text-center">
                            Stock Habis
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1 min-w-0">
                      <div className="flex items-start justify-between gap-1.5 min-w-0">
                        <h2 className="text-xs sm:text-sm font-semibold text-white line-clamp-1">
                          {product.name}
                        </h2>
                        <span className="text-[10px] font-mono text-slate-400 shrink-0">
                          x{stockNum}
                        </span>
                      </div>

                      <p className="text-teal-400 font-mono font-bold text-xs sm:text-sm truncate">
                        {formatRupiah(product.price)}
                      </p>

                      {product.description && (
                        <p className="text-[11px] text-slate-400 line-clamp-1">
                          {product.description}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 pt-2 border-t border-slate-800/80 min-w-0">
                    <div className="relative shrink-0">
                      {isPopping && (
                        <span className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 px-1.5 py-0.5 rounded-md bg-teal-400 text-slate-950 font-mono font-extrabold text-[10px] shadow-md animate-bounce">
                          +1
                        </span>
                      )}

                      <button
                        type="button"
                        disabled={!available}
                        onClick={() => handleClickCartIcon(product)}
                        aria-label={`Masukkan ${product.name} ke keranjang`}
                        title={
                          available ? 'Masukkan ke keranjang' : 'Stok habis'
                        }
                        className={`p-2 rounded-lg border transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed active:scale-75 ${
                          isPopping
                            ? 'bg-emerald-500/25 text-emerald-300 border-emerald-400 scale-110 -rotate-12'
                            : 'bg-slate-800 hover:bg-slate-700 text-teal-400 border-slate-700'
                        }`}
                      >
                        <svg
                          xmlns="http://www.w3.org/2000/svg"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="w-3.5 h-3.5"
                        >
                          <circle cx="8" cy="21" r="1" />
                          <circle cx="19" cy="21" r="1" />
                          <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
                        </svg>
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={!available || isOrdering}
                      onClick={() => void handleBuyNow(product)}
                      className="flex-1 min-w-0 py-2 px-2 rounded-lg text-[11px] font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed active:scale-95 truncate text-center"
                    >
                      {!available
                        ? 'Habis'
                        : isOrdering
                        ? 'Memproses...'
                        : 'Pesan Sekarang'}
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        )}
      </div>

      {/* Pagination tetap di bawah */}
      {filteredProducts.length > 0 && totalPages > 1 && (
        <nav
          aria-label="Pagination katalog"
          className="w-full pt-1 flex flex-col sm:flex-row items-center justify-between gap-2.5 text-xs text-slate-400 shrink-0"
        >
          <span className="font-mono text-[11px] text-slate-400">
            {startIndex + 1}–
            {Math.min(startIndex + PAGE_SIZE, filteredProducts.length)} dari{' '}
            {filteredProducts.length} produk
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