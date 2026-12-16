import { describe, expect, it } from 'vitest'
import { removeBarcodeRow, stripBarcodeRowKey, toBarcodeRow, toBarcodeRows } from '@/utils/barcodeRows'

describe('barcodeRows', () => {
  it('использует id серверного баркода как стабильный ключ', () => {
    const rows = toBarcodeRows([
      { id: 'barcode-1', value: '4600000000001', type: 'EAN13', isDefault: true },
      { id: 'barcode-2', value: '4600000000002', type: 'EAN13', isDefault: false },
    ])

    expect(rows.map(row => row.key)).toEqual(['barcode-1', 'barcode-2'])
  })

  it('выдаёт разные локальные ключи новым строкам без id', () => {
    const first = toBarcodeRow({ value: '4600000000001', type: 'EAN13', isDefault: false })
    const second = toBarcodeRow({ value: '4600000000002', type: 'EAN13', isDefault: false })

    expect(first.key).toBeTruthy()
    expect(second.key).toBeTruthy()
    expect(first.key).not.toBe(second.key)
  })

  it('сохраняет id при снятии служебного ключа строки', () => {
    const row = toBarcodeRow({ id: 'barcode-1', value: '4600000000001', type: 'EAN13', isDefault: true })

    expect(stripBarcodeRowKey(row)).toEqual({
      id: 'barcode-1',
      value: '4600000000001',
      type: 'EAN13',
      isDefault: true,
    })
  })

  it('не отправляет служебный key новой строки в payload', () => {
    const row = toBarcodeRow({ value: '4600000000001', type: 'EAN13', isDefault: false })

    expect('key' in stripBarcodeRowKey(row)).toBe(false)
  })

  it('удаляет среднюю строку по ключу и сохраняет ключи соседних строк', () => {
    const rows = toBarcodeRows([
      { id: 'barcode-1', value: '4600000000001', type: 'EAN13', isDefault: false },
      { id: 'barcode-2', value: '4600000000002', type: 'EAN13', isDefault: false },
      { id: 'barcode-3', value: '4600000000003', type: 'EAN13', isDefault: false },
    ])

    const remaining = removeBarcodeRow(rows, 'barcode-2')

    expect(remaining.map(row => row.key)).toEqual(['barcode-1', 'barcode-3'])
    expect(remaining[0]).toBe(rows[0])
    expect(remaining[1]).toBe(rows[2])
  })
})