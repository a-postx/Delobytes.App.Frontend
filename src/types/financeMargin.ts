/** Bucket size of the margin dynamics series. Echoed by the backend as a PascalCase string. */
export type MarginHorizon = 'Month' | 'Week' | 'Day'

export interface MarginDashboardTax {
  hasTaxProfile: boolean
  estimatedTaxAmount: number | null
  taxAdjustedMarginAmount: number | null
  isComplete: boolean
}

/** Revenue split into the parts of the coverage card; the parts add up to the revenue. */
export interface MarginDashboardStructure {
  revenueAmount: number
  deductionsAmount: number
  deductionsPercent: number
  withoutCostAmount: number
  withoutCostPercent: number
  costAmount: number
  costPercent: number
  marginAmount: number
  marginPercent: number
}

/** Margin of the period with its comparison, coverage, tax layer and revenue structure. */
export interface MarginDashboardMargin {
  amount: number | null
  previousAmount: number | null
  deltaPercent: number | null
  deltaAmount: number | null
  contributionMarginPercent: number | null
  coveragePercent: number | null
  isComplete: boolean
  isPartial: boolean
  tax: MarginDashboardTax
  structure: MarginDashboardStructure
}

/** Channel of the period with its margin, coverage and share of the total margin. */
export interface MarginDashboardChannel {
  channelId: string
  margin: number | null
  contributionMarginPercent: number | null
  coveragePercent: number | null
  isComplete: boolean
  sharePercent: number
}

/** Margin of one channel in one bucket of the dynamics series. */
export interface MarginDashboardChannelPoint {
  channelId: string
  margin: number | null
}

/** One bucket of the dynamics series with the margin of every channel. */
export interface MarginDashboardPoint {
  periodStart: string
  periodEnd: string
  isPartial: boolean
  margin: number | null
  contributionMarginPercent: number | null
  coveragePercent: number | null
  isComplete: boolean
  channels: MarginDashboardChannelPoint[]
}

export interface MarginDashboardSeries {
  horizon: MarginHorizon
  from: string
  to: string
  points: MarginDashboardPoint[]
}

/** Whole margin dashboard of one period: one request instead of a request per block. */
export interface MarginDashboardResponse {
  currency: string
  hasData: boolean
  from: string
  to: string
  comparisonFrom: string | null
  comparisonTo: string | null
  margin: MarginDashboardMargin
  channels: MarginDashboardChannel[]
  series: MarginDashboardSeries
}

export interface GetMarginDashboardParams {
  from: string
  to: string
  compareFrom?: string
  compareTo?: string
  horizon: MarginHorizon
  asOf?: string
}
