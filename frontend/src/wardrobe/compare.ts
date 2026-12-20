import { garments, type ClothingRecommendationResponse, type Outfit, type OutfitComparisonResult } from './types'

export function compare(outfit: Outfit, advice: ClothingRecommendationResponse): OutfitComparisonResult {
  const result: OutfitComparisonResult = {
    confirmed: garments.filter(g => outfit[g] === 'Confirmed'), additions: [], optional: [], unknown: [],
  }
  for (const layer of advice.layers) {
    const choices = [layer.garment, ...layer.alternatives]
    if (choices.some(g => outfit[g] === 'Confirmed')) continue
    if (!choices.every(g => outfit[g] === 'Not wearing')) result.unknown.push(layer)
    else if (layer.optional) result.optional.push(layer)
    else result.additions.push(layer)
  }
  return result
}
