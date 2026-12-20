import type { ClothingRecognitionProvider, ClothingScanResult, GarmentDetection } from './types'
import { garments } from './types'

export const demoProvider: ClothingRecognitionProvider = {
  async prepare() { await import('../data/wardrobeDemo') },
  async analyze() { return (await import('../data/wardrobeDemo')).sampleScan },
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
