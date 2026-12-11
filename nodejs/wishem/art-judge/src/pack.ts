export interface JudgePack {
  model: string
  samples: number
  pairRounds: number
  floors: { paletteShare: number }
  thresholds: { outlineLightness: number; outlineCoverage: number; contrast: number; largestShare: number }
  weights: Record<'palette' | 'grid' | 'size' | 'scale' | 'outline' | 'contrast' | 'silhouette' | 'light', number>
}
