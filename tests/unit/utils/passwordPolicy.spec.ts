import { describe, it, expect } from 'vitest'
import { getPasswordViolation } from '@/utils/passwordPolicy'

describe('getPasswordViolation', () => {
  it.each([
    'StrongPass12',
    'StrongPass123!',
    'ПарольНадёжный1',
  ])('возвращает null для подходящего пароля %s', (password) => {
    expect(getPasswordViolation(password)).toBeNull()
  })

  it.each([
    ['', 'Введите пароль.'],
    ['   ', 'Введите пароль.'],
    ['StrongPas1!', 'Пароль должен содержать не менее 12 символов.'],
    ['strongpass123', 'Пароль должен содержать хотя бы одну заглавную букву.'],
    ['STRONGPASS123', 'Пароль должен содержать хотя бы одну строчную букву.'],
    ['StrongPassword!', 'Пароль должен содержать хотя бы одну цифру.'],
    ['Password1234', 'Пароль слишком распространён. Выберите другой.'],
  ])('отклоняет %s с сообщением %s', (password, expectedMessage) => {
    expect(getPasswordViolation(password)).toBe(expectedMessage)
  })

  it('отклоняет пароль длиннее 72 байт в UTF-8', () => {
    expect(getPasswordViolation(`Аа1${'а'.repeat(34)}`)).toBe(
      'Пароль не должен превышать 72 байт.',
    )
  })

  it('отклоняет 73 ASCII-символа', () => {
    expect(getPasswordViolation(`Aa1${'x'.repeat(70)}`)).toBe(
      'Пароль не должен превышать 72 байт.',
    )
  })
})
