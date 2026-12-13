import { describe, expect, it } from 'vitest'
import { overlayVariantClass } from '@/components/ui/overlay'

describe('overlay variants', () => {
  it('maps every intent to its own background class', () => {
    expect(overlayVariantClass).toEqual({
      form: 'overlay-form',
      confirm: 'overlay-confirm',
      critical: 'overlay-critical',
    })
  })
})
