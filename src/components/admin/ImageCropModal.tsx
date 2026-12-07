'use client'

import React, { useEffect, useRef, useState } from 'react'

export type AspectPreset = '4:3' | '16:10' | '1:1' | '4:5' | '16:9'

export interface CroppedImageResult {
  bytes: Uint8Array
  name: string
  type: string
  size: number
  previewUrl: string
}

interface ImageCropModalProps {
  open: boolean
  imageSrc: string | null
  fileName?: string
  /** Rasio ukuran card/tampilan yang tampil ke user (contoh: 4/3, 16/10, atau 1) */
  targetRatio?: number
  targetLabel?: string
  defaultAspect?: AspectPreset
  lockToTarget?: boolean
  onCancel: () => void
  onConfirm: (cropped: CroppedImageResult) => void
}

const ASPECT_RATIOS: Record<AspectPreset, number> = {
  '4:3': 4 / 3,
  '16:10': 16 / 10,
  '1:1': 1,
  '4:5': 4 / 5,
  '16:9': 16 / 9,
}

export function ImageCropModal({
  open,
  imageSrc,
  fileName = 'foto.jpg',
  targetRatio,
  targetLabel,
  defaultAspect = '4:3',
  lockToTarget = true,
  onCancel,
  onConfirm,
}: ImageCropModalProps) {
  const [aspect, setAspect] = useState<AspectPreset>(defaultAspect)
  const [zoom, setZoom] = useState<number>(1)
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 })
  const [naturalSize, setNaturalSize] = useState<{ w: number; h: number }>({
    w: 1,
    h: 1,
  })
  const [dragging, setDragging] = useState(false)
  const [applying, setApplying] = useState(false)

  const dragStartRef = useRef<{ x: number; y: number; ox: number; oy: number }>({
    x: 0,
    y: 0,
    ox: 0,
    oy: 0,
  })
  const frameRef = useRef<HTMLDivElement | null>(null)
  const imgRef = useRef<HTMLImageElement | null>(null)

  const activeRatio =
    targetRatio && targetRatio > 0 ? targetRatio : ASPECT_RATIOS[aspect]

  useEffect(() => {
    if (!open) return
    setAspect(defaultAspect)
    setZoom(1)
    setOffset({ x: 0, y: 0 })
  }, [open, imageSrc, defaultAspect])

  function getFrameSize() {
    const rect = frameRef.current?.getBoundingClientRect()
    return {
      w: rect?.width || 320,
      h: rect?.height || 240,
    }
  }

  function clampOffset(nextX: number, nextY: number, currentZoom: number) {
    const { w: frameW, h: frameH } = getFrameSize()
    const ratio = activeRatio
    const imgRatio = naturalSize.w / naturalSize.h

    let baseW = frameW
    let baseH = frameW / imgRatio
    if (imgRatio > ratio) {
      baseH = frameH
      baseW = frameH * imgRatio
    }

    const scaledW = baseW * currentZoom
    const scaledH = baseH * currentZoom

    const maxOffsetX = Math.max(0, (scaledW - frameW) / 2)
    const maxOffsetY = Math.max(0, (scaledH - frameH) / 2)

    return {
      x: Math.min(maxOffsetX, Math.max(-maxOffsetX, nextX)),
      y: Math.min(maxOffsetY, Math.max(-maxOffsetY, nextY)),
    }
  }

  function handlePointerDown(e: React.PointerEvent<HTMLDivElement>) {
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      ox: offset.x,
      oy: offset.y,
    }
  }

  function handlePointerMove(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return
    const dx = e.clientX - dragStartRef.current.x
    const dy = e.clientY - dragStartRef.current.y
    setOffset(
      clampOffset(dragStartRef.current.ox + dx, dragStartRef.current.oy + dy, zoom)
    )
  }

  function handlePointerUp(e: React.PointerEvent<HTMLDivElement>) {
    if (!dragging) return
    setDragging(false)
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId)
    }
  }

  function handleZoomChange(nextZoom: number) {
    const safeZoom = Math.min(3, Math.max(1, nextZoom))
    setZoom(safeZoom)
    setOffset((prev) => clampOffset(prev.x, prev.y, safeZoom))
  }

  function handleAspectChange(nextAspect: AspectPreset) {
    setAspect(nextAspect)
    setOffset({ x: 0, y: 0 })
    setZoom(1)
  }

  async function handleConfirmCrop() {
    if (!imageSrc || !imgRef.current || applying) return
    setApplying(true)

    try {
      const img = imgRef.current
      const { w: frameW, h: frameH } = getFrameSize()
      const ratio = activeRatio
      const imgRatio = img.naturalWidth / img.naturalHeight

      let baseW = frameW
      let baseH = frameW / imgRatio
      if (imgRatio > ratio) {
        baseH = frameH
        baseW = frameH * imgRatio
      }

      const scaledW = baseW * zoom
      const scaledH = baseH * zoom

      const imgLeftInFrame = (frameW - scaledW) / 2 + offset.x
      const imgTopInFrame = (frameH - scaledH) / 2 + offset.y

      const scaleToNatural = img.naturalWidth / scaledW
      const sx = Math.max(0, (0 - imgLeftInFrame) * scaleToNatural)
      const sy = Math.max(0, (0 - imgTopInFrame) * scaleToNatural)
      const sWidth = Math.min(img.naturalWidth - sx, frameW * scaleToNatural)
      const sHeight = Math.min(img.naturalHeight - sy, frameH * scaleToNatural)

      const outWidth = Math.min(1280, Math.max(400, Math.round(sWidth)))
      const outHeight = Math.round(outWidth / ratio)

      const canvas = document.createElement('canvas')
      canvas.width = outWidth
      canvas.height = outHeight

      const ctx = canvas.getContext('2d')
      if (!ctx) throw new Error('Canvas tidak didukung perangkat.')

      ctx.drawImage(img, sx, sy, sWidth, sHeight, 0, 0, outWidth, outHeight)

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), 'image/jpeg', 0.9)
      )
      if (!blob) throw new Error('Gagal membuat hasil potongan gambar.')

      const arrayBuffer = await blob.arrayBuffer()
      const bytes = new Uint8Array(arrayBuffer)
      const previewUrl = URL.createObjectURL(blob)
      const cleanBase = fileName.replace(/\.[^/.]+$/, '') || 'crop'
      const tag = (targetLabel || aspect).replace(/[^a-zA-Z0-9:-]/g, '')

      onConfirm({
        bytes,
        name: `${cleanBase}-${tag}.jpg`,
        type: 'image/jpeg',
        size: bytes.byteLength,
        previewUrl,
      })
    } finally {
      setApplying(false)
    }
  }

  if (!open || !imageSrc) return null

  const imgRatio = naturalSize.w / naturalSize.h
  const isWiderThanFrame = imgRatio > activeRatio

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-3 sm:p-4 bg-slate-950/90 backdrop-blur-xs">
      <div className="w-full max-w-md bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 space-y-4 max-h-[94dvh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-white">
              Sesuaikan Ukuran Tampilan
            </h3>
            <p className="text-[11px] text-slate-400">
              Bingkai crop mengikuti ukuran foto yang tampil ke user.
            </p>
          </div>
          <button
            type="button"
            onClick={onCancel}
            className="text-slate-400 hover:text-white px-2 py-1 rounded-lg cursor-pointer"
          >
            ✕
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          {lockToTarget && targetRatio ? (
            <span className="px-3 py-1.5 rounded-xl font-mono font-semibold bg-teal-500/15 text-teal-300 border border-teal-500/30">
              Ukuran Tampil: {targetLabel || `${targetRatio.toFixed(2)}:1`}
            </span>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5">
              {(['4:3', '16:10', '1:1', '4:5', '16:9'] as AspectPreset[]).map(
                (preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => handleAspectChange(preset)}
                    className={`px-2.5 py-1 rounded-xl font-mono font-semibold border transition-colors cursor-pointer ${
                      aspect === preset
                        ? 'bg-teal-500 text-slate-950 border-teal-400'
                        : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                    }`}
                  >
                    {preset}
                  </button>
                )
              )}
            </div>
          )}
        </div>

        <div className="flex justify-center">
          <div
            ref={frameRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            style={{ aspectRatio: `${activeRatio}` }}
            className="relative w-full max-w-[340px] bg-slate-950 border-2 border-teal-500/60 rounded-xl overflow-hidden select-none touch-none cursor-grab active:cursor-grabbing"
          >
           <img
              ref={imgRef}
              src={imageSrc}
              alt="Area crop"
              crossOrigin="anonymous"
              draggable={false}
              onLoad={(e) => {
                const el = e.currentTarget
                setNaturalSize({
                  w: el.naturalWidth || 1,
                  h: el.naturalHeight || 1,
                })
                setOffset({ x: 0, y: 0 })
                setZoom(1)
              }}
              style={{
                transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${zoom})`,
                transformOrigin: 'center center',
              }}
              className={`pointer-events-none max-w-none ${
                isWiderThanFrame ? 'h-full w-auto' : 'w-full h-auto'
              } mx-auto my-auto block`}
            />

            <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
              {Array.from({ length: 9 }).map((_, i) => (
                <div key={i} className="border border-white/25" />
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs text-slate-300">
            <span>Zoom</span>
            <span className="font-mono text-teal-400">{zoom.toFixed(1)}x</span>
          </div>
          <input
            type="range"
            min={1}
            max={3}
            step={0.1}
            value={zoom}
            onChange={(e) => handleZoomChange(Number(e.target.value))}
            className="w-full accent-teal-500 cursor-pointer"
          />
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
          <button
            type="button"
            disabled={applying}
            onClick={onCancel}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={applying}
            onClick={() => void handleConfirmCrop()}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-teal-500 hover:bg-teal-400 text-slate-950 cursor-pointer disabled:opacity-50"
          >
            {applying ? 'Memotong...' : 'Terapkan Potongan'}
          </button>
        </div>
      </div>
    </div>
  )
}