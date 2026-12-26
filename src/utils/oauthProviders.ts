export type OAuthProviderId = 'google' | 'yandex'

export interface OAuthProviderConfig {
  readonly id: OAuthProviderId
  readonly displayName: string
  readonly genitiveName: string
  readonly callbackPath: string
}

export const OAUTH_PROVIDERS: Record<OAuthProviderId, OAuthProviderConfig> = {
  google: {
    id: 'google',
    displayName: 'Google',
    genitiveName: 'Google',
    callbackPath: '/auth/google/callback',
  },
  yandex: {
    id: 'yandex',
    displayName: 'Яндекс',
    genitiveName: 'Яндекса',
    callbackPath: '/auth/yandex/callback',
  },
}

export function resolveOAuthProvider(value: unknown): OAuthProviderConfig {
  const config: OAuthProviderConfig | undefined = OAUTH_PROVIDERS[value as OAuthProviderId]

  if (!config) {
    throw new Error(`Неизвестный OAuth-провайдер в meta маршрута: ${String(value)}`)
  }

  return config
}
