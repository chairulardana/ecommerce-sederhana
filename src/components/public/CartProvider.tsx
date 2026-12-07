'use client'

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react'
import {
  promptBuyerNameAndLocation,
  type BuyerOrderDetails,
} from '@/lib/order-prompt'

export interface CartProduct {
  id: string
  name: string
  price: number
  image_url: string | null
  stock?: number | null
  is_available?: boolean | null
}

interface CartItem {
  product: CartProduct
  qty: number
}

interface CartContextValue {
  items: CartItem[]
  totalItems: number
  totalPrice: number
  isOpen: boolean
  searchQuery: string
  navbarBump: boolean
  setSearchQuery: (q: string) => void
  openCart: () => void
  closeCart: () => void
  addToCart: (product: CartProduct, qty?: number) => void
  updateQty: (productId: string, delta: number) => void
  removeItem: (productId: string) => void
  clearCart: () => void
}

const WHATSAPP_NUMBER = '6285167764204' // Ganti dengan nomor WA toko (format 62...)
const CART_STORAGE_KEY = 'umkm_public_cart_v1'

const CartContext = createContext<CartContextValue | null>(null)

export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) {
    throw new Error('useCart harus dipakai di dalam CartProvider')
  }
  return ctx
}

function formatRupiah(amount: number): string {
  return `Rp ${Number(amount || 0).toLocaleString('id-ID')}`
}

function readCartFromStorage(): CartItem[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []

    return parsed.filter(
      (entry): entry is CartItem =>
        entry &&
        typeof entry === 'object' &&
        entry.product &&
        typeof entry.product.id === 'string' &&
        typeof entry.product.name === 'string' &&
        typeof entry.product.price === 'number' &&
        typeof entry.qty === 'number' &&
        entry.qty > 0
    )
  } catch {
    return []
  }
}

function writeCartToStorage(items: CartItem[]): void {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items))
  } catch {
    // Abaikan error quota / mode privat WebView
  }
}

function buildWhatsAppUrl(items: CartItem[], buyer: BuyerOrderDetails): string {
  const total = items.reduce(
    (sum, item) => sum + item.product.price * item.qty,
    0
  )

  const lines = [
    'Halo kak, saya mau pesan produk berikut:',
    '',
    `Nama: ${buyer.customerName}`,
    `Lokasi: ${buyer.customerLocation}`,
    '',
    ...items.map((item, idx) => {
      const subtotal = item.product.price * item.qty
      return `${idx + 1}. ${item.product.name} (${item.qty}x) - ${formatRupiah(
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

export function NavbarSearchInput() {
  const { searchQuery, setSearchQuery } = useCart()

  return (
    <div className="relative flex-1 max-w-[200px] sm:max-w-xs">
      <input
        type="text"
        value={searchQuery}
        onChange={(e) => setSearchQuery(e.target.value)}
        placeholder="Cari produk..."
        className="w-full px-3 py-1.5 pr-7 rounded-xl bg-slate-950 border border-slate-800 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-teal-500 transition-colors"
      />
      {searchQuery && (
        <button
          type="button"
          onClick={() => setSearchQuery('')}
          aria-label="Hapus pencarian"
          className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white text-xs cursor-pointer transition-transform active:scale-75"
        >
          ✕
        </button>
      )}
    </div>
  )
}

export function CartNavbarButton() {
  const { totalItems, openCart, navbarBump } = useCart()
  const [clickedAnim, setClickedAnim] = useState(false)

  function handleClick() {
    setClickedAnim(true)
    window.setTimeout(() => setClickedAnim(false), 240)
    openCart()
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      aria-label="Buka keranjang"
      className={`relative inline-flex items-center justify-center p-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-100 border transition-all duration-200 cursor-pointer shrink-0 active:scale-90 ${
        navbarBump || clickedAnim
          ? 'border-teal-400 scale-105 shadow-md shadow-teal-500/20'
          : 'border-slate-700'
      }`}
    >
      <span className="relative inline-flex items-center justify-center">
        <svg
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={`w-5 h-5 text-teal-400 transition-transform duration-200 ${
            navbarBump || clickedAnim ? '-rotate-12 scale-110' : ''
          }`}
        >
          <circle cx="8" cy="21" r="1" />
          <circle cx="19" cy="21" r="1" />
          <path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12" />
        </svg>

        <span
          className={`absolute -top-2 -right-2.5 inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-mono font-extrabold leading-none text-slate-950 transition-transform duration-200 ${
            navbarBump ? 'scale-125 bg-emerald-400' : 'scale-100 bg-teal-400'
          }`}
        >
          {totalItems}
        </span>
      </span>
    </button>
  )
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([])
  const [hydrated, setHydrated] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const [drawerVisible, setDrawerVisible] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [navbarBump, setNavbarBump] = useState(false)
  const [ordering, setOrdering] = useState(false)

  useEffect(() => {
    setItems(readCartFromStorage())
    setHydrated(true)
  }, [])

  useEffect(() => {
    if (!hydrated) return
    writeCartToStorage(items)
  }, [items, hydrated])

  const triggerNavbarBump = useCallback(() => {
    setNavbarBump(true)
    window.setTimeout(() => {
      setNavbarBump(false)
    }, 320)
  }, [])

  const openCart = useCallback(() => {
    setIsOpen(true)
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setDrawerVisible(true)
      })
    })
  }, [])

  const closeCart = useCallback(() => {
    setDrawerVisible(false)
    window.setTimeout(() => {
      setIsOpen(false)
    }, 220)
  }, [])

  const addToCart = useCallback(
    (product: CartProduct, qty = 1) => {
      const maxStock = Math.max(1, Number(product.stock ?? 99))
      setItems((prev) => {
        const existing = prev.find((i) => i.product.id === product.id)
        if (existing) {
          return prev.map((i) =>
            i.product.id === product.id
              ? { ...i, qty: Math.min(maxStock, i.qty + qty) }
              : i
          )
        }
        return [...prev, { product, qty: Math.min(maxStock, Math.max(1, qty)) }]
      })
      triggerNavbarBump()
    },
    [triggerNavbarBump]
  )

  const updateQty = useCallback((productId: string, delta: number) => {
    setItems((prev) =>
      prev
        .map((item) => {
          if (item.product.id !== productId) return item
          const maxStock = Math.max(1, Number(item.product.stock ?? 99))
          const nextQty = item.qty + delta
          if (nextQty <= 0) return null
          return { ...item, qty: Math.min(maxStock, nextQty) }
        })
        .filter((item): item is CartItem => item !== null)
    )
  }, [])

  const removeItem = useCallback((productId: string) => {
    setItems((prev) => prev.filter((item) => item.product.id !== productId))
  }, [])

  const clearCart = useCallback(() => {
    setItems([])
  }, [])

  async function handleCheckoutWhatsApp() {
    if (items.length === 0 || ordering) return
    setOrdering(true)
    try {
      const buyer = await promptBuyerNameAndLocation()
      if (!buyer) return

      const url = buildWhatsAppUrl(items, buyer)
      window.open(url, '_blank', 'noopener,noreferrer')
    } finally {
      setOrdering(false)
    }
  }

  const totalItems = useMemo(
    () => items.reduce((sum, item) => sum + item.qty, 0),
    [items]
  )

  const totalPrice = useMemo(
    () => items.reduce((sum, item) => sum + item.product.price * item.qty, 0),
    [items]
  )

  return (
    <CartContext.Provider
      value={{
        items,
        totalItems,
        totalPrice,
        isOpen,
        searchQuery,
        navbarBump,
        setSearchQuery,
        openCart,
        closeCart,
        addToCart,
        updateQty,
        removeItem,
        clearCart,
      }}
    >
      {children}

      {isOpen && (
        <div
          onClick={closeCart}
          className={`fixed inset-0 z-50 flex justify-end bg-slate-950/80 backdrop-blur-xs transition-opacity duration-200 ${
            drawerVisible ? 'opacity-100' : 'opacity-0'
          }`}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={`w-full max-w-md bg-slate-900 border-l border-slate-800 h-full flex flex-col justify-between p-5 transition-transform duration-200 ease-out ${
              drawerVisible ? 'translate-x-0' : 'translate-x-full'
            }`}
          >
            <div className="flex items-center justify-between border-b border-slate-800 pb-3.5">
              <div>
                <h2 className="text-base font-bold text-white">
                  Keranjang Belanja
                </h2>
                <p className="text-xs text-slate-400">{totalItems} item dipilih</p>
              </div>
              <button
                type="button"
                onClick={closeCart}
                className="text-slate-400 hover:text-white px-2.5 py-1 rounded-lg cursor-pointer transition-transform active:scale-75"
              >
                ✕
              </button>
            </div>

            <div className="flex-1 overflow-y-auto py-4 space-y-3">
              {items.length === 0 ? (
                <div className="h-full flex items-center justify-center text-center text-slate-400 text-sm py-12">
                  Keranjang masih kosong. Klik icon keranjang pada produk untuk
                  menambahkan.
                </div>
              ) : (
                items.map((item) => (
                  <div
                    key={item.product.id}
                    className="bg-slate-950 border border-slate-800 rounded-xl p-3 flex items-center gap-3 transition-all"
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
                          onClick={() => updateQty(item.product.id, -1)}
                          className="w-6 h-6 rounded-md bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer transition-transform active:scale-75"
                        >
                          -
                        </button>
                        <span className="text-xs font-mono text-slate-200 px-1">
                          {item.qty}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(item.product.id, 1)}
                          className="w-6 h-6 rounded-md bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold cursor-pointer transition-transform active:scale-75"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => removeItem(item.product.id)}
                          className="ml-auto text-[11px] text-rose-400 hover:text-rose-300 cursor-pointer transition-transform active:scale-75"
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
                  {formatRupiah(totalPrice)}
                </span>
              </div>

              <button
                type="button"
                disabled={items.length === 0 || ordering}
                onClick={() => void handleCheckoutWhatsApp()}
                className={`block w-full py-3 px-4 rounded-xl text-center text-sm font-semibold transition-all active:scale-95 ${
                  items.length > 0 && !ordering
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
    </CartContext.Provider>
  )
}