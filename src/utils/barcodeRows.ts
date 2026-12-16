import type { ProductBarcode } from '@/types/products'

export interface BarcodeRow extends ProductBarcode {
  key: string
}

const createBarcodeRowKey = (): string => {
  if (typeof globalThis.crypto?.randomUUID === 'function') {
    return `barcode-${globalThis.crypto.randomUUID()}`
  }
  return `barcode-${Date.now()}-${Math.random().toString(36).slice(2)}`
}

/** Строка редактора баркода со стабильным ключом: id сервера либо локальный ключ новой строки. */
export const toBarcodeRow = (barcode: ProductBarcode): BarcodeRow => ({
  ...barcode,
  key: barcode.id ?? createBarcodeRowKey(),
})

export const toBarcodeRows = (barcodes: ProductBarcode[]): BarcodeRow[] =>
  barcodes.map(toBarcodeRow)

export const removeBarcodeRow = (rows: BarcodeRow[], key: string): BarcodeRow[] =>
  rows.filter(row => row.key !== key)

/** Снимает служебный ключ строки перед отправкой или сравнением с серверными данными. */
export const stripBarcodeRowKey = (row: BarcodeRow): ProductBarcode => {
  const { key: _key, ...barcode } = row
  return barcode
}