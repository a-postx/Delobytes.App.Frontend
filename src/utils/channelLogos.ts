/**
 * Логотипы маркетплейсов раздаются из public/connectors: ассеты общие для всех тенантов,
 * поэтому им не место в тенантном S3-хранилище.
 */
const CHANNEL_LOGO_URLS: Record<string, string> = {
  'wildberries': '/connectors/wildberries.svg',
  'ozon': '/connectors/ozon.svg',
  'yandex.kit': '/connectors/yandex-kit.svg',
  'yandex.market': '/connectors/yandex-market.svg',
}

export function channelLogoUrl(templateCode: string | null | undefined): string | null {
  if (!templateCode) {
    return null
  }

  return CHANNEL_LOGO_URLS[templateCode] ?? null
}
