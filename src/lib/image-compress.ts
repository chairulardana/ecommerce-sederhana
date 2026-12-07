'use client'

const MAX_FILE_BYTES = 1024 * 1024 // 1 MB
const MAX_DIMENSION = 1600
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|gif|bmp|avif|heic|heif)$/i

function isImageFile(file: File): boolean {
  if (file.type && file.type.startsWith('image/')) {
    return true
  }
  return IMAGE_EXT_REGEX.test(file.name)
}

function loadImageElement(file: File): Promise<{
  source: CanvasImageSource
  width: number
  height: number
  cleanup: () => void
}> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()

    img.onload = () => {
      const width = img.naturalWidth || img.width
      const height = img.naturalHeight || img.height
      if (!width || !height) {
        URL.revokeObjectURL(url)
        reject(new Error('Dimensi gambar tidak valid.'))
        return
      }
      resolve({
        source: img,
        width,
        height,
        cleanup: () => URL.revokeObjectURL(url),
      })
    }

    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Gagal memuat gambar dari file yang dipilih.'))
    }

    img.src = url
  })
}

async function loadImage(file: File): Promise<{
  source: CanvasImageSource
  width: number
  height: number
  cleanup: () => void
}> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        cleanup: () => bitmap.close(),
      }
    } catch {
      // Fallback ke HTMLImageElement bila createImageBitmap gagal (mis. HEIC)
    }
  }

  return loadImageElement(file)
}

function canvasToWebp(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error('Gagal mengonversi gambar ke format WebP.'))
          return
        }
        resolve(blob)
      },
      'image/webp',
      quality
    )
  })
}

export async function compressImageToWebpUnder1MB(file: File): Promise<{
  file: File
  originalSize: number
  compressedSize: number
}> {
  if (!isImageFile(file)) {
    throw new Error('File harus berupa gambar.')
  }

  const originalSize = file.size
  const loaded = await loadImage(file)

  try {
    let width = loaded.width
    let height = loaded.height

    if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
      const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height)
      width = Math.max(1, Math.round(width * ratio))
      height = Math.max(1, Math.round(height * ratio))
    }

    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d')
    if (!ctx) {
      throw new Error('Browser tidak mendukung Canvas 2D.')
    }

    const baseName = file.name.replace(/\.[^/.]+$/, '') || 'product'
    let bestBlob: Blob | null = null

    for (let scaleStep = 0; scaleStep < 4; scaleStep++) {
      const currentW = Math.max(
        1,
        Math.round(width * Math.pow(0.82, scaleStep))
      )
      const currentH = Math.max(
        1,
        Math.round(height * Math.pow(0.82, scaleStep))
      )

      canvas.width = currentW
      canvas.height = currentH
      ctx.clearRect(0, 0, currentW, currentH)
      ctx.drawImage(loaded.source, 0, 0, currentW, currentH)

      for (let q = 0.85; q >= 0.35; q -= 0.1) {
        const blob = await canvasToWebp(canvas, Number(q.toFixed(2)))
        if (!bestBlob || blob.size < bestBlob.size) {
          bestBlob = blob
        }
        if (blob.size < MAX_FILE_BYTES) {
          return {
            file: new File([blob], `${baseName}.webp`, { type: 'image/webp' }),
            originalSize,
            compressedSize: blob.size,
          }
        }
      }
    }

    if (bestBlob && bestBlob.size < MAX_FILE_BYTES) {
      return {
        file: new File([bestBlob], `${baseName}.webp`, { type: 'image/webp' }),
        originalSize,
        compressedSize: bestBlob.size,
      }
    }

    throw new Error(
      'Ukuran gambar masih di atas 1 MB setelah dikompres. Coba pilih foto dengan resolusi lebih kecil.'
    )
  } finally {
    loaded.cleanup()
  }
}