import { describe, expect, it } from 'vitest'
import { conceptoLegible } from './formato'

describe('conceptoLegible', () => {
  it('suaviza los conceptos en mayúsculas del banco', () => {
    expect(conceptoLegible('BIZUM DE ANA')).toBe('Bizum de Ana')
    expect(conceptoLegible('E.S. LA RONDA')).toBe('E.S. la Ronda')
    expect(conceptoLegible('CAFÉ ÑAM')).toBe('Café Ñam')
  })
  it('respeta lo que se ha escrito a mano', () => {
    expect(conceptoLegible('Cena con Ana')).toBe('Cena con Ana')
  })
})
