import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'UMKM Store',
  description: 'Katalog produk & manajemen toko',
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  )
}