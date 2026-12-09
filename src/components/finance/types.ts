export type PnlRowTone = 'default' | 'sub' | 'total' | 'result' | 'loss' | 'muted'

export type PnlBarKind = 'total' | 'increase' | 'decrease' | 'untracked' | 'result' | 'loss'

export interface PnlStatementBar {
  offset: number
  width: number
  kind: PnlBarKind
}

export interface PnlStatementRow {
  key?: string
  label: string
  amount: string
  percent?: string
  chip?: string
  tone?: PnlRowTone
  bar?: PnlStatementBar
}

export interface PnlAxisTick {
  position: number
  label: string
}
