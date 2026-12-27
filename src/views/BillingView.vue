<script setup lang="ts">
import { computed, onMounted, shallowRef } from 'vue'
import type { ComputedRef, ShallowRef } from 'vue'
import { CreditCard, Download, FileText, Wallet } from 'lucide-vue-next'
import { toast } from 'vue-sonner'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useApiCall } from '@/composables/useApiCall'
import { describeFailure, failureMessage } from '@/composables/useApiFailureCopy'
import type { FailureCopy } from '@/composables/useApiFailureCopy'
import { usePermissions } from '@/composables/usePermissions'
import { billingApi } from '@/services/api'
import type {
  BillingDocumentKind,
  BillingInvoice,
  BillingPlanCatalogItem,
  BillingPlanLimits,
  BillingPlanResponse,
  BillingUsageMetric,
  BillingUsageResponse,
} from '@/services/api'
import { toApiError } from '@/services/api/errors'
import type { ApiError } from '@/types/errors'
import {
  formatAmount,
  formatBillingDate,
  formatBillingLimit,
  formatUsageNumber,
  invoiceStatusLabel,
  invoiceStatusVariant,
  subscriptionStatusLabel,
  subscriptionStatusVariant,
} from '@/utils/billing'

interface BillingPageData {
  plan: BillingPlanResponse
  usage: BillingUsageResponse
  plans: BillingPlanCatalogItem[]
  invoices: BillingInvoice[]
}

interface LimitView {
  key: string
  label: string
  value: string
}

interface UsageMetricView {
  key: string
  label: string
  usedText: string
  limitText: string
  isOverLimit: boolean
}

const { isAdministrator } = usePermissions()

const page: ShallowRef<BillingPageData | null> = shallowRef<BillingPageData | null>(null)
const isLoading: ShallowRef<boolean> = shallowRef<boolean>(true)
const loadError: ShallowRef<ApiError | null> = shallowRef<ApiError | null>(null)
const actionInProgress: ShallowRef<boolean> = shallowRef<boolean>(false)

const plan: ComputedRef<BillingPlanResponse | null> = computed<BillingPlanResponse | null>(
  () => page.value?.plan ?? null,
)
const usage: ComputedRef<BillingUsageResponse | null> = computed<BillingUsageResponse | null>(
  () => page.value?.usage ?? null,
)
const plans: ComputedRef<BillingPlanCatalogItem[]> = computed<BillingPlanCatalogItem[]>(
  () => page.value?.plans ?? [],
)
const invoices: ComputedRef<BillingInvoice[]> = computed<BillingInvoice[]>(
  () => page.value?.invoices ?? [],
)

const failureCopy: ComputedRef<FailureCopy | null> = computed<FailureCopy | null>(() => {
  if (!loadError.value) {
    return null
  }

  return describeFailure(loadError.value, 'Не удалось загрузить данные биллинга')
})

const hasOpenInvoice: ComputedRef<boolean> = computed<boolean>(() =>
  invoices.value.some((invoice: BillingInvoice) => invoice.status === 'Issued'),
)

const currentPlanLimits: ComputedRef<LimitView[]> = computed<LimitView[]>(() => {
  const limits: BillingPlanLimits | null = plan.value?.limits ?? null

  if (!limits) {
    return []
  }

  return [
    { key: 'connections', label: 'Подключения', value: formatBillingLimit(limits.maxConnections) },
    { key: 'users', label: 'Пользователи', value: formatBillingLimit(limits.maxUsers) },
    { key: 'skus', label: 'Товары (SKU)', value: formatBillingLimit(limits.maxSkus) },
    { key: 'orders', label: 'Заказы за период', value: formatBillingLimit(limits.maxOrdersPerPeriod) },
    { key: 'parallelism', label: 'Фоновые задачи', value: String(limits.maxBackgroundJobsParallelism) },
  ]
})

const usageMetrics: ComputedRef<UsageMetricView[]> = computed<UsageMetricView[]>(() => {
  const current: BillingUsageResponse | null = usage.value

  if (!current) {
    return []
  }

  const metrics: Array<{ key: string; label: string; metric: BillingUsageMetric }> = [
    { key: 'connections', label: 'Подключения', metric: current.connections },
    { key: 'users', label: 'Пользователи', metric: current.users },
    { key: 'skus', label: 'Товары (SKU)', metric: current.skus },
    { key: 'orders', label: 'Заказы за период', metric: current.orders },
  ]

  return metrics.map((item) => ({
    key: item.key,
    label: item.label,
    usedText: formatUsageNumber(item.metric.used),
    limitText: item.metric.limit === null ? '∞' : formatUsageNumber(item.metric.limit),
    isOverLimit: item.metric.isOverLimit,
  }))
})

const hasOverLimit: ComputedRef<boolean> = computed<boolean>(() =>
  usageMetrics.value.some((metric: UsageMetricView) => metric.isOverLimit),
)

const subscriptionPeriodText: ComputedRef<string> = computed<string>(() => {
  const current: BillingPlanResponse | null = plan.value

  if (!current) {
    return ''
  }

  if (current.status === 'Active' && current.periodEnd) {
    return `Оплачено до ${formatBillingDate(current.periodEnd)}`
  }

  if (current.status === 'Expired') {
    return 'Срок действия тарифа истёк'
  }

  if (current.status === 'Suspended') {
    return 'Подписка приостановлена'
  }

  return ''
})

function planPriceText(item: BillingPlanCatalogItem): string {
  const price: string = formatAmount(item.price, item.currency)

  return item.billingPeriodMonths > 1
    ? `${price} за ${item.billingPeriodMonths} мес.`
    : `${price} / мес.`
}

function planLimitsText(limits: BillingPlanLimits): string {
  return [
    `Подключения: ${formatBillingLimit(limits.maxConnections)}`,
    `Пользователи: ${formatBillingLimit(limits.maxUsers)}`,
    `SKU: ${formatBillingLimit(limits.maxSkus)}`,
    `Заказы: ${formatBillingLimit(limits.maxOrdersPerPeriod)}`,
    `Фоновые задачи: ${limits.maxBackgroundJobsParallelism}`,
  ].join(' · ')
}

async function loadPage(): Promise<void> {
  isLoading.value = true
  loadError.value = null

  const call = useApiCall<BillingPageData>({
    fallbackMessage: 'Не удалось загрузить данные биллинга',
    showErrorToast: false,
  })

  const result: BillingPageData | null = await call.executeSafe(async () => {
    const [planResponse, usageResponse, plansResponse, invoicesResponse] = await Promise.all([
      billingApi.getPlan(),
      billingApi.getUsage(),
      billingApi.getPlans(),
      billingApi.getInvoices(),
    ])

    return {
      plan: planResponse,
      usage: usageResponse,
      plans: plansResponse.items,
      invoices: invoicesResponse.items,
    }
  })

  if (result === null) {
    loadError.value = call.error.value
  } else {
    page.value = result
  }

  isLoading.value = false
}

async function runAction(
  action: () => Promise<unknown>,
  successMessage: string,
  fallbackMessage: string,
): Promise<void> {
  if (actionInProgress.value) {
    return
  }

  actionInProgress.value = true

  try {
    await action()
    toast.success(successMessage)
    await loadPage()
  } catch (error: unknown) {
    toast.error(failureMessage(toApiError(error, fallbackMessage)))
  } finally {
    actionInProgress.value = false
  }
}

function handleCreateInvoice(planCode: string): void {
  if (!isAdministrator.value || hasOpenInvoice.value) {
    return
  }

  void runAction(
    () => billingApi.createInvoice(planCode),
    'Счёт выставлен',
    'Не удалось выставить счёт',
  )
}

function handleCancelInvoice(invoiceId: string): void {
  if (!isAdministrator.value) {
    return
  }

  void runAction(
    () => billingApi.cancelInvoice(invoiceId),
    'Счёт отменён',
    'Не удалось отменить счёт',
  )
}

function handleDownloadDocument(invoice: BillingInvoice, kind: BillingDocumentKind): void {
  void (async () => {
    try {
      const html: string = await billingApi.getInvoiceDocument(invoice.id, kind)
      const blob: Blob = new Blob([html], { type: 'text/html;charset=utf-8' })
      const url: string = URL.createObjectURL(blob)
      const link: HTMLAnchorElement = document.createElement('a')
      link.href = url
      link.download = `${kind}-${invoice.number}.html`
      document.body.appendChild(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
    } catch (error: unknown) {
      toast.error(failureMessage(toApiError(error, 'Не удалось получить документ')))
    }
  })()
}

onMounted(() => {
  void loadPage()
})
</script>

<template>
  <div
    class="flex flex-col gap-6 p-6"
    data-testid="billing-view"
  >
    <div class="flex flex-col gap-1">
      <h1 class="flex items-center gap-2 text-xl font-bold">
        <CreditCard class="size-5 text-primary" />
        Биллинг и тариф
      </h1>
      <p class="text-sm text-muted-foreground">
        Текущий тариф, использование лимитов и счета на оплату.
      </p>
    </div>

    <div
      v-if="isLoading"
      class="flex flex-col gap-4"
    >
      <div
        v-for="n in 3"
        :key="n"
        class="rounded-xl border border-border bg-card p-6"
      >
        <Skeleton class="mb-3 h-5 w-1/4" />
        <Skeleton class="mb-2 h-4 w-2/3" />
        <Skeleton class="h-4 w-1/2" />
      </div>
    </div>

    <ErrorState
      v-else-if="failureCopy"
      variant="embedded"
      :title="failureCopy.title"
      :description="failureCopy.description"
      retry-label="Повторить"
      @retry="loadPage"
    />

    <template v-else-if="plan && usage">
      <div
        v-if="!plan.hasServiceAccess"
        data-testid="subscription-inactive-banner"
        class="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive"
      >
        Доступ к сервису приостановлен. Выберите тариф и оплатите счёт, чтобы возобновить импорты и приглашения пользователей.
      </div>

      <Card data-testid="current-plan-card">
        <CardHeader class="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
          <div class="space-y-1.5">
            <CardTitle class="text-lg">
              Текущий тариф
            </CardTitle>
            <CardDescription>
              {{ plan.planName }} · {{ plan.planCode }}
            </CardDescription>
          </div>
          <Badge
            :variant="subscriptionStatusVariant(plan.status)"
            data-testid="subscription-status"
          >
            {{ subscriptionStatusLabel(plan.status) }}
          </Badge>
        </CardHeader>
        <CardContent class="space-y-4">
          <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
            <span class="font-medium">
              {{ plan.price > 0 ? `${formatAmount(plan.price, plan.currency)} / мес.` : 'Бесплатный тариф без ограничения по времени' }}
            </span>
            <span
              v-if="subscriptionPeriodText"
              class="text-muted-foreground"
            >
              {{ subscriptionPeriodText }}
            </span>
          </div>

          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div
              v-for="limit in currentPlanLimits"
              :key="limit.key"
              class="rounded-lg border border-border px-3 py-2"
            >
              <div class="text-xs text-muted-foreground">
                {{ limit.label }}
              </div>
              <div class="text-sm font-medium">
                {{ limit.value }}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card data-testid="usage-card">
        <CardHeader>
          <CardTitle class="text-lg">
            Использование за период
          </CardTitle>
          <CardDescription>
            {{ formatBillingDate(usage.periodStart) }} — {{ formatBillingDate(usage.periodEnd) }}
          </CardDescription>
        </CardHeader>
        <CardContent class="space-y-4">
          <div class="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div
              v-for="metric in usageMetrics"
              :key="metric.key"
              class="usage-metric rounded-lg border border-border px-3 py-2"
            >
              <div class="flex items-center justify-between gap-2">
                <span class="text-xs text-muted-foreground">{{ metric.label }}</span>
                <Badge
                  v-if="metric.isOverLimit"
                  variant="destructive"
                  data-testid="over-limit-badge"
                >
                  Превышен
                </Badge>
              </div>
              <div class="mt-1 text-sm font-medium">
                {{ metric.usedText }} / {{ metric.limitText }}
              </div>
            </div>
          </div>
          <div
            v-if="hasOverLimit"
            data-testid="over-limit-warning"
            class="rounded-lg border border-badge-warning-foreground/30 bg-badge-warning/20 px-3 py-2 text-xs text-foreground"
          >
            Превышение объёмов зафиксировано. Работа сервиса не останавливается, но если превышение сохранится, мы свяжемся с вами по условиям тарифа.
          </div>
        </CardContent>
      </Card>

      <Card data-testid="plans-card">
        <CardHeader>
          <CardTitle class="text-lg">
            Тарифы
          </CardTitle>
          <CardDescription>
            Оплата по безналичному расчёту: выставляете счёт, после подтверждения оплаты тариф активируется.
          </CardDescription>
        </CardHeader>
        <CardContent class="space-y-4">
          <p
            v-if="plans.length === 0"
            class="text-sm text-muted-foreground"
          >
            Нет доступных тарифов для покупки.
          </p>
          <div
            v-else
            class="grid grid-cols-1 gap-4 lg:grid-cols-2"
          >
            <div
              v-for="item in plans"
              :key="item.code"
              class="plan-card flex flex-col gap-3 rounded-lg border border-border p-4"
            >
              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="font-medium">{{ item.name }}</span>
                  <span class="text-sm font-semibold">{{ planPriceText(item) }}</span>
                </div>
                <p
                  v-if="item.description"
                  class="text-sm text-muted-foreground"
                >
                  {{ item.description }}
                </p>
                <p class="text-xs text-muted-foreground">
                  {{ planLimitsText(item.limits) }}
                </p>
              </div>
              <div
                v-if="isAdministrator"
                class="mt-auto flex flex-col gap-1"
              >
                <Button
                  size="sm"
                  :disabled="hasOpenInvoice || actionInProgress"
                  data-testid="create-invoice-button"
                  @click="handleCreateInvoice(item.code)"
                >
                  <Wallet />
                  Выставить счёт
                </Button>
                <span
                  v-if="hasOpenInvoice"
                  class="text-xs text-muted-foreground"
                >
                  Сначала оплатите или отмените открытый счёт.
                </span>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card data-testid="invoices-card">
        <CardHeader>
          <CardTitle class="text-lg">
            Счета
          </CardTitle>
          <CardDescription>
            Скачайте счёт для оплаты. Акт доступен после подтверждения оплаты.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <p
            v-if="invoices.length === 0"
            class="text-sm text-muted-foreground"
          >
            Счетов пока нет.
          </p>
          <Table v-else>
            <TableHeader>
              <TableRow>
                <TableHead>Номер</TableHead>
                <TableHead>Тариф</TableHead>
                <TableHead>Сумма</TableHead>
                <TableHead>Статус</TableHead>
                <TableHead>Выставлен</TableHead>
                <TableHead>Срок оплаты</TableHead>
                <TableHead>Действия</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              <TableRow
                v-for="invoice in invoices"
                :key="invoice.id"
                class="invoice-row"
              >
                <TableCell class="font-medium">
                  {{ invoice.number }}
                </TableCell>
                <TableCell>
                  {{ invoice.planName }}
                </TableCell>
                <TableCell>
                  {{ formatAmount(invoice.amount, invoice.currency) }}
                </TableCell>
                <TableCell>
                  <Badge :variant="invoiceStatusVariant(invoice.status)">
                    {{ invoiceStatusLabel(invoice.status) }}
                  </Badge>
                  <Badge
                    v-if="invoice.isOverdue"
                    variant="destructive"
                    class="ml-1"
                  >
                    Просрочен
                  </Badge>
                </TableCell>
                <TableCell>
                  {{ formatBillingDate(invoice.issuedAt) }}
                </TableCell>
                <TableCell>
                  {{ formatBillingDate(invoice.dueAt) }}
                </TableCell>
                <TableCell>
                  <div class="flex flex-wrap items-center gap-1">
                    <Button
                      variant="outline"
                      size="xs"
                      data-testid="download-invoice-button"
                      @click="handleDownloadDocument(invoice, 'invoice')"
                    >
                      <Download />
                      Счёт
                    </Button>
                    <Button
                      v-if="invoice.status === 'Paid'"
                      variant="outline"
                      size="xs"
                      data-testid="download-act-button"
                      @click="handleDownloadDocument(invoice, 'act')"
                    >
                      <FileText />
                      Акт
                    </Button>
                    <Button
                      v-if="isAdministrator && invoice.status === 'Issued'"
                      variant="destructive"
                      size="xs"
                      :disabled="actionInProgress"
                      data-testid="cancel-invoice-button"
                      @click="handleCancelInvoice(invoice.id)"
                    >
                      Отменить
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </template>
  </div>
</template>
