/** Granularity of the P&L summary. Echoed by the backend as a PascalCase string. */
export type PnlGranularity = 'Day' | 'Week' | 'Month' | 'Total'

/** Dimension the summary rows are grouped by. */
export type PnlGroupBy = 'Product' | 'Channel' | 'None'

/** Document completeness scope of a read request. */
export type PnlCompleteness =
  | 'all'
  | 'final'
  | 'provisional'
  | 'complete'
  | 'overdue'
  | 'closedWithException'

/** Most severe completeness state among the lines of a group. */
export type PnlCompletenessState = 'Complete' | 'Provisional' | 'Overdue' | 'ClosedWithException'

/** Metric a product ranking is ordered by. */
export type PnlRankingSortBy =
  | 'margin'
  | 'contributionMarginPercent'
  | 'revenue'
  | 'netRevenue'
  | 'quantitySold'
  | 'quantityOrdered'

/** Whether a ranking accepts rows whose cost coverage is partial. */
export type PnlRankingCoverage = 'any' | 'complete'

/** Money of one foreign currency the report currency kept out of the totals. */
export interface PnlCurrencyExclusion {
  currency: string
  lines: number
  revenueAmount: number
}

/**
 * One summary row. Component amounts are signed (expense negative) and `null` means "not
 * reported", never zero. Every `*WithMargin*` figure describes the lines whose cost is known.
 */
export interface PnlSummaryRow {
  productId: string | null
  sku: string | null
  rank: number | null
  channelId: string | null
  isUnlinkedProduct: boolean
  periodStart: string
  periodEnd: string
  isPartial: boolean
  lines: number
  revenueAmount: number | null
  commissionAmount: number | null
  acquiringAmount: number | null
  deliveryFeeAmount: number | null
  refundAmount: number | null
  compensationAmount: number | null
  penaltyAmount: number | null
  netRevenueAmount: number | null
  productionCostAmount: number | null
  estimatedTax: number | null
  margin: number | null
  marginFromSalesAmount: number | null
  marginWithoutSaleAmount: number | null
  taxAdjustedMargin: number | null
  contributionMarginPercent: number | null
  returnOnSoldCostPercent: number | null
  quantityOrdered: number
  quantitySold: number
  revenueWithMarginAmount: number
  productionCostWithMarginAmount: number
  netRevenueWithMarginAmount: number
  netRevenueWithoutCostAmount: number
  revenueWithoutCostAmount: number
  isMarginComplete: boolean
  isTaxAdjustedMarginComplete: boolean
  provisionalRevenueAmount: number
  overdueLines: number
  overdueRevenueAmount: number
  closedWithExceptionRevenueAmount: number
  completenessState: PnlCompletenessState
}

export interface PnlSummaryResponse {
  rows: PnlSummaryRow[]
  currency: string
  groupBy: PnlGroupBy
  excludedByCurrency: number
  excludedCurrencies: PnlCurrencyExclusion[]
}

export interface PnlProductRankingResponse {
  rows: PnlSummaryRow[]
  rankedRows: number
  totalRows: number
  currency: string
  excludedByCurrency: number
  excludedCurrencies: PnlCurrencyExclusion[]
  sortBy: PnlRankingSortBy
  descending: boolean
  take: number
}

export interface PnlFeedChannelFreshness {
  channelId: string
  lastJobRunId: string
  lastBatchAt: string
  lastChangeAt: string | null
  lastBatchAppended: number
  lastBatchDuplicates: number
  lastBatchFailed: number
}

export interface PnlFeedFreshnessResponse {
  asOf: string
  channels: PnlFeedChannelFreshness[]
}

/** Metric of the overview strip. */
export type PnlOverviewKpiKey = 'Revenue' | 'NetRevenue' | 'Sold' | 'AverageCheck' | 'Buyout'

/** Remark the overview raises about the period. */
export type PnlOverviewAttentionCode = 'Overdue' | 'WithoutCost' | 'Unlinked' | 'Loss' | 'Currency'

/**
 * One metric of the overview with its movement against the comparison range. The backend already
 * reduced it to the change a reader cares about: a percent for money and units, points for a share.
 */
export interface PnlOverviewKpi {
  key: PnlOverviewKpiKey
  value: number | null
  previousValue: number | null
  deltaPercent: number | null
  deltaPoints: number | null
}

/** Margin of the period with the coverage and tax figures that qualify it. */
export interface PnlOverviewMargin {
  amount: number | null
  previousAmount: number | null
  deltaPercent: number | null
  contributionMarginPercent: number | null
  returnOnSoldCostPercent: number | null
  coveragePercent: number | null
  previousCoveragePercent: number | null
  isComplete: boolean
  hasTaxProfile: boolean
  estimatedTaxAmount: number | null
  taxAdjustedMarginAmount: number | null
  isTaxAdjustedComplete: boolean
}

/** Kind of tax in the tenant's profile. */
export type PnlTaxKind = 'UsnIncome' | 'Vat'

/** One tax line of the period: the rate, the base and the estimated amount. */
export interface PnlOverviewTaxLine {
  kind: PnlTaxKind
  ratePercent: number
  baseAmount: number | null
  amount: number | null
}

/** Estimated taxes of the period split by kind and rate. */
export interface PnlOverviewTaxes {
  hasTaxProfile: boolean
  isComplete: boolean
  coveragePercent: number | null
  lines: PnlOverviewTaxLine[]
  totalTaxAmount: number | null
}

/** Profit left after the periodic expenses and every estimated tax of the period. */
export interface PnlOverviewNetProfit {
  amount: number | null
  marginPercent: number | null
  isComplete: boolean
}

export interface PnlOverviewChannel {
  channelId: string | null
  lines: number
  revenueAmount: number | null
  netRevenueAmount: number | null
  deductionsAmount: number | null
  deductionsPercent: number | null
  margin: number | null
  contributionMarginPercent: number | null
  isMarginComplete: boolean
  sharePercent: number
}

export interface PnlOverviewAttention {
  code: PnlOverviewAttentionCode
  count: number
  amount: number | null
}

export interface PnlOverviewExpenseCategory {
  categoryId: string
  name: string
  amount: number
  /** Amount in the comparison range; null when no comparison range was requested. */
  previousAmount: number | null
}

/** Visual role of a P&L statement row. */
export type PnlStatementRowKind = 'Group' | 'Detail' | 'Total' | 'Result'

/** Effect of the row change on profit. */
export type PnlStatementRowEffect = 'Neutral' | 'Favourable' | 'Unfavourable'

/** One row of the management P&L statement with its share and comparison. */
export interface PnlStatementRow {
  key: string
  kind: PnlStatementRowKind
  parentKey: string | null
  /** Category name for a periodic expense row; null for fixed rows. */
  name: string | null
  /** Signed amount as the statement displays it: expenses are negative. */
  amount: number | null
  shareOfRevenue: number | null
  previousAmount: number | null
  /** Change of the row magnitude: a growing expense reports a positive delta. */
  deltaAmount: number | null
  deltaPercent: number | null
  effect: PnlStatementRowEffect
}

export interface PnlStatementView {
  rows: PnlStatementRow[]
}

export interface PnlOverviewPeriodExpenses {
  totalAmount: number
  previousTotalAmount: number | null
  deltaPercent: number | null
  categories: PnlOverviewExpenseCategory[]
  operatingProfitAmount: number | null
  previousOperatingProfitAmount: number | null
  operatingProfitDeltaPercent: number | null
}

/** Last day one channel's financial reports cover within the requested scope. */
export interface PnlCoverageChannel {
  channelId: string
  coveredThrough: string
}

/** A day the period still expects data for, with the channels that do not cover it yet. */
export interface PnlCoverageDay {
  date: string
  channelIds: string[]
}

/** Data coverage of the period: which expected days still wait for a channel's report. */
export interface PnlCoverageResponse {
  from: string
  to: string
  periodDays: number
  uncoveredDays: number
  isComplete: boolean
  coveredThrough: string | null
  channels: PnlCoverageChannel[]
  days: PnlCoverageDay[]
}

/** Whole overview of one period: one request instead of a request per block. */
export interface PnlOverviewResponse {
  from: string
  to: string
  comparisonFrom: string | null
  comparisonTo: string | null
  currency: string
  totals: PnlSummaryRow | null
  previousTotals: PnlSummaryRow | null
  kpis: PnlOverviewKpi[]
  margin: PnlOverviewMargin
  taxes: PnlOverviewTaxes
  netProfit: PnlOverviewNetProfit | null
  channels: PnlOverviewChannel[]
  attention: PnlOverviewAttention[]
  periodExpenses: PnlOverviewPeriodExpenses
  statement: PnlStatementView | null
  productCount: number
  excludedByCurrency: number
  excludedCurrencies: PnlCurrencyExclusion[]
  coverage?: PnlCoverageResponse | null
}

export interface GetPnlOverviewParams {
  channelId?: string
  from: string
  to: string
  compareFrom?: string
  compareTo?: string
  completeness?: PnlCompleteness
}

/** One period column of the P&L matrix. */
export interface PnlPeriodsColumn {
  periodStart: string
  periodEnd: string
  includedFrom: string
  includedTo: string
  isPartial: boolean
}

/** One cell of a matrix row. */
export interface PnlPeriodRowCell {
  amount: number | null
  shareOfRevenue: number | null
}

/** One line of the P&L matrix. */
export interface PnlPeriodMatrixRow {
  key: string
  kind: PnlStatementRowKind
  cells: PnlPeriodRowCell[]
  total: PnlPeriodRowCell
}

/** One point of the matrix chart series. */
export interface PnlPeriodSeriesPoint {
  periodStart: string
  periodEnd: string
  isPartial: boolean
  revenueAmount: number | null
  netRevenueAmount: number | null
  margin: number | null
  expensesAmount: number
  operatingProfitAmount: number | null
  taxAmount: number | null
  netProfitAmount: number | null
}

/** Matrix of the management P&L statement by weeks or months. */
export interface PnlPeriodsResponse {
  from: string
  to: string
  currency: string
  granularity: PnlGranularity
  periods: PnlPeriodsColumn[]
  rows: PnlPeriodMatrixRow[]
  series: PnlPeriodSeriesPoint[]
  excludedByCurrency: number
  excludedCurrencies: PnlCurrencyExclusion[]
}

export interface GetPnlPeriodsParams {
  channelId?: string
  from: string
  to: string
  granularity: 'Week' | 'Month'
}

/** Whole overview page in one repeatable-read snapshot. */
export interface PnlOverviewSnapshotResponse {
  overview: PnlOverviewResponse
  series: PnlSummaryResponse
  rankingTop: PnlProductRankingResponse
  rankingBottom: PnlProductRankingResponse
}

export interface GetPnlOverviewSnapshotParams {
  channelId?: string
  from: string
  to: string
  compareFrom?: string
  compareTo?: string
  granularity: PnlGranularity
  completeness?: PnlCompleteness
  take?: number
  coverage?: PnlRankingCoverage
}

export interface GetPnlSummaryParams {
  channelId?: string
  from?: string
  to?: string
  granularity: PnlGranularity
  groupBy: PnlGroupBy
  completeness?: PnlCompleteness
}

export interface GetPnlProductRankingParams {
  channelId?: string
  from: string
  to: string
  completeness?: PnlCompleteness
  sortBy?: PnlRankingSortBy
  sortDir?: 'asc' | 'desc'
  take?: number
  coverage?: PnlRankingCoverage
}
