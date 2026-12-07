export const PRODUCT_BUCKET = 'product-images'

export type StockStatusFilter = 'all' | 'available' | 'unavailable'

export interface ProductRow {
  id: string
  name: string
  price: number
  description: string | null
  stock: number
  is_available: boolean
  image_url: string | null
  is_active: boolean
  created_at: string
  updated_at?: string | null
}

export interface CreateProductInput {
  name: string
  price: number
  description?: string | null
  stock: number
  isAvailable: boolean
  imageUrl?: string | null
  isActive: boolean
}

export interface UpdateProductInput extends CreateProductInput {
  id: string
}