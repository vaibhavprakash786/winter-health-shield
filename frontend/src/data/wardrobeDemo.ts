import type { ClothingScanResult } from '../wardrobe/types'

export const sampleScan: ClothingScanResult = {
  source: 'demo',
  detections: [{ garment: 'Jacket' }, { garment: 'Trousers' }, { garment: 'Unknown', uncertain: true }],
}
