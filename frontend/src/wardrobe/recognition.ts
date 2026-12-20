import type { ClothingRecognitionProvider, ClothingScanResult, GarmentDetection } from './types'
import { garments } from './types'

import { apiFetch, cloud } from '../api/transport'

export function outfitProvider(accountEmail?: string): ClothingRecognitionProvider | undefined {
  if (!cloud || !accountEmail || import.meta.env.VITE_SCANS !== 'true') return
  return {
    async prepare() {},
    async analyze(photo) {
      const bitmap = await createImageBitmap(photo)
      const canvas = document.createElement('canvas')
      try {
        const scale = Math.min(1, 960 / Math.max(bitmap.width, bitmap.height))
        canvas.width = Math.round(bitmap.width * scale)
        canvas.height = Math.round(bitmap.height * scale)
        const ctx = canvas.getContext('2d')
        if (!ctx) throw Error('Canvas unavailable')
        ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      } finally {
        bitmap.close()
      }
      const jpeg = canvas.toDataURL('image/jpeg', 0.8).split(',')[1]
      const result = await apiFetch('/api/outfit', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accountEmail, jpeg, consent: true }),
      })
      if (!result.ok) throw Error('Analysis unavailable')
      return result.json()
    },
  }
}

export function reviewLabel(item: GarmentDetection) {
  const score = item.confidence
  if (item.uncertain || item.garment === 'Unknown' || !garments.includes(item.garment)
    || (score != null && (!Number.isFinite(score) || score < 0.7 || score > 1))) return 'Unknown'
  return item.garment
}

// Future transport supplied by the authenticated API layer. Never enabled by default.
export type RecognitionTransport = (photo: Blob, signal: AbortSignal) => Promise<ClothingScanResult>
export function remoteForOnePhoto(send: RecognitionTransport, photo: Blob,
  consent: () => Promise<boolean>, signal: AbortSignal): ClothingRecognitionProvider {
  let used = false
  return {
    async prepare() {},
    async analyze(image) {
      if (image !== photo || signal.aborted || used) throw Error('Unavailable')
      used = true
      if (!await consent() || signal.aborted) throw Error('No permission')
      return send(image, signal)
    },
  }
}
