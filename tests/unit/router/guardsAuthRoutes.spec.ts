import { describe, it, expect, beforeEach, vi } from 'vitest'
import type { NavigationGuardNext, RouteLocationNormalized } from 'vue-router'
import navigationGuard from '@/router/guards'

function callGuard(
  name: string,
  meta: Record<string, unknown> = {},
): NavigationGuardNext {
  const to = { name, meta, fullPath: `/${name}` } as unknown as RouteLocationNormalized
  const from = { name: 'home', meta: {}, fullPath: '/' } as unknown as RouteLocationNormalized
  const next = vi.fn()

  navigationGuard(to, from, next)

  return next
}

describe('гард: публичные экраны подтверждения и сброса пароля', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
  })

  it('пускает вошедшего пользователя на /confirm-email', () => {
    localStorage.setItem('accessToken', 'jwt')

    const next = callGuard('confirm-email', { title: 'Подтверждение адреса' })

    expect(next).toHaveBeenCalledWith()
  })

  it('пускает вошедшего пользователя на /check-email', () => {
    localStorage.setItem('accessToken', 'jwt')

    const next = callGuard('check-email', { title: 'Проверьте почту' })

    expect(next).toHaveBeenCalledWith()
  })

  it('пускает вошедшего пользователя на /reset-password', () => {
    localStorage.setItem('accessToken', 'jwt')

    const next = callGuard('reset-password', { title: 'Новый пароль' })

    expect(next).toHaveBeenCalledWith()
  })

  it('по-прежнему уводит вошедшего пользователя со страницы входа', () => {
    localStorage.setItem('accessToken', 'jwt')

    const next = callGuard('login', { title: 'Вход' })

    expect(next).toHaveBeenCalledWith('/')
  })
})
