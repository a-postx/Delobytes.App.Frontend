export type StatsTone = 'default' | 'positive' | 'negative' | 'warning'

export type StatsDeltaDirection = 'up' | 'down' | 'flat'

export type StatsDeltaTone = 'positive' | 'negative' | 'neutral'

export interface StatsDelta {
  text: string
  direction: StatsDeltaDirection
  tone: StatsDeltaTone
}

export interface StatsStripItem {
  key: string
  label: string
  value: string
  /** Small unit rendered next to the value: `₽`, `шт`, `%`. */
  unit?: string
  caption?: string
  delta?: StatsDelta
  tone?: StatsTone
  /** Short mark of the label, e.g. `неполно` when the period misses a channel's data. */
  badge?: string
  /** Tooltip of the badge: what exactly is missing from the period. */
  badgeHint?: string
}
