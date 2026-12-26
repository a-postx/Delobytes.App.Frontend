/**
 * Политика паролей — зеркало серверных правил
 * (Delobytes.App.Backend.Identity.Application.Commands.PasswordValidationRules).
 * Константы, порядок проверок и сообщения должны совпадать с бэкендом.
 */
export const PASSWORD_MIN_LENGTH = 12
export const PASSWORD_MAX_BYTES = 72

export const PASSWORD_HINT =
  'Не менее 12 символов, заглавная и строчная буквы, цифра. Максимум 72 байта.'

const COMMON_PASSWORDS: readonly string[] = [
  'password1234',
  'password123!',
  'password12345',
  'password123456',
  'qwerty123456',
  'qwerty1234567',
  '123456789012',
  '1234567890123',
  '1q2w3e4r5t6y',
  '1q2w3e4r5t6y7u',
  'qazwsx123456',
  'letmein12345',
  'welcome12345',
  'admin1234567',
  'administrator1',
  'q1w2e3r4t5y6',
  '112233445566',
  'aaaaaa111111',
  'abc123abc123',
  'iloveyou1234',
]

const encoder = new TextEncoder()

/**
 * Возвращает первое нарушение политики паролей или null, если пароль подходит.
 *
 * @param password Проверяемый пароль.
 */
export function getPasswordViolation(password: string): string | null {
  if (!password.trim()) {
    return 'Введите пароль.'
  }

  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Пароль должен содержать не менее ${PASSWORD_MIN_LENGTH} символов.`
  }

  if (encoder.encode(password).length > PASSWORD_MAX_BYTES) {
    return `Пароль не должен превышать ${PASSWORD_MAX_BYTES} байт.`
  }

  if (!/\p{Lu}/u.test(password)) {
    return 'Пароль должен содержать хотя бы одну заглавную букву.'
  }

  if (!/\p{Ll}/u.test(password)) {
    return 'Пароль должен содержать хотя бы одну строчную букву.'
  }

  if (!/\p{Nd}/u.test(password)) {
    return 'Пароль должен содержать хотя бы одну цифру.'
  }

  if (COMMON_PASSWORDS.includes(password.toLowerCase())) {
    return 'Пароль слишком распространён. Выберите другой.'
  }

  return null
}
