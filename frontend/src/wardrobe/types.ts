import type { Metadata } from '../api/dashboard'

export const garments = [
  'T-shirt', 'Shirt', 'Long-sleeved top', 'Thermal innerwear', 'Sweater', 'Fleece',
  'Sweatshirt', 'Hoodie', 'Jacket', 'Wind-resistant jacket', 'Coat', 'Trousers',
  'Thermal leggings', 'Cap', 'Scarf', 'Gloves', 'Socks', 'Shoes',
] as const
export type Garment = typeof garments[number]
export type Choice = 'Confirmed' | 'Not wearing' | 'Cannot determine'
export type Outfit = Partial<Record<Garment, Choice>>
export interface ClothingRecommendationRequest {
  city: string
  at: string
  forecast: boolean
  freshness: Metadata['freshness']
  temperatureC?: number
  feelsLike?: number | null
  wind?: number | null
  humidity?: number | null
  laterC?: number
  extraWarmth: boolean
  warnings: { title: string; start: string; end: string }[]
}
export interface Layer {
  group: 'Base layer' | 'Insulating layer' | 'Outer layer' | 'Head and neck' | 'Hands and feet' | 'Lower body'
  garment: Garment
  alternatives: Garment[]
  name: string
  reason: string
  optional: boolean
}
export interface ClothingRecommendationResponse {
  conditions: ClothingRecommendationRequest
  layers: Layer[]
  reasons: string[]
}
export interface GarmentDetection {
  garment: Garment | 'Unknown'
  confidence?: number
  uncertain?: boolean
}
export interface ClothingScanResult {
  source: 'demo' | 'model'
  detections: GarmentDetection[]
}
export interface ClothingRecognitionProvider {
  prepare(): Promise<void>
  analyze(image: Blob): Promise<ClothingScanResult>
}
export interface OutfitComparisonResult {
  confirmed: Garment[]
  additions: Layer[]
  optional: Layer[]
  unknown: Layer[]
}
