<script setup lang="ts">
import { computed, onMounted, reactive, shallowRef } from 'vue'
import type { ComputedRef, ShallowRef } from 'vue'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Button } from '@/components/ui/button'
import { Spinner } from '@/components/ui/spinner'
import { usePermissions } from '@/composables/usePermissions'
import { useTenantMoney } from '@/composables/useTenantMoney'
import { tenantLegalEntityApi } from '@/services/api'
import type { UpdateTenantLegalEntityRequest } from '@/services/api'
import { extractErrorMessage, toApiError } from '@/services/api/errors'
import { describeFailure } from '@/composables/useApiFailureCopy'
import type { ApiError } from '@/types/errors'
import ErrorState from '@/components/feedback/ErrorState.vue'
import { toast } from 'vue-sonner'

interface LegalEntityForm {
  legalName: string
  inn: string
  kpp: string
  ogrn: string
  ogrnip: string
  legalAddress: string
}

const { canEditTenantSettings } = usePermissions()
const { currency, currencySymbol } = useTenantMoney()

const isLoading = shallowRef<boolean>(true)
const isSaving = shallowRef<boolean>(false)

/**
 * Ошибка загрузки реквизитов. Отдельное состояние, а не тихий catch: пустые поля
 * выглядят как «реквизиты не заполнены», и пользователь может затереть реальные
 * данные, сохранив пустую форму поверх недоступного ответа.
 */
const loadError = shallowRef<string>('')

const createEmptyForm = (): LegalEntityForm => ({
  legalName: '',
  inn: '',
  kpp: '',
  ogrn: '',
  ogrnip: '',
  legalAddress: '',
})

const form = reactive<LegalEntityForm>(createEmptyForm())

/**
 * Значения на момент последней загрузки или сохранения: кнопка сохранения активна
 * только когда форма от них отличается.
 */
const savedSnapshot: ShallowRef<string> = shallowRef<string>('')

const normalizeOptionalText = (value: string): string | null => {
  const normalized: string = value.trim()

  return normalized === '' ? null : normalized
}

const isIndividualInn: ComputedRef<boolean> = computed<boolean>(
  () => form.inn.trim().length === 12,
)

const buildPayload = (): UpdateTenantLegalEntityRequest => {
  const individual: boolean = isIndividualInn.value

  return {
    legalName: normalizeOptionalText(form.legalName),
    inn: normalizeOptionalText(form.inn),
    kpp: individual ? null : normalizeOptionalText(form.kpp),
    ogrn: individual ? null : normalizeOptionalText(form.ogrn),
    ogrnip: individual ? normalizeOptionalText(form.ogrnip) : null,
    legalAddress: normalizeOptionalText(form.legalAddress),
  }
}

const isDirty: ComputedRef<boolean> = computed<boolean>(
  () => JSON.stringify(buildPayload()) !== savedSnapshot.value,
)

const validateForm = (): string | null => {
  const legalName: string | null = normalizeOptionalText(form.legalName)

  if (!legalName) {
    return 'Укажите юридическое наименование'
  }

  const inn: string | null = normalizeOptionalText(form.inn)

  if (!inn || !/^\d{10}$|^\d{12}$/.test(inn)) {
    return 'ИНН должен состоять из 10 или 12 цифр'
  }

  if (!normalizeOptionalText(form.legalAddress)) {
    return 'Укажите юридический адрес'
  }

  if (inn.length === 12) {
    if (!/^\d{15}$/.test(form.ogrnip.trim())) {
      return 'ОГРНИП должен состоять из 15 цифр'
    }
  } else {
    if (!/^\d{9}$/.test(form.kpp.trim())) {
      return 'КПП должен состоять из 9 цифр'
    }
    if (!/^\d{13}$/.test(form.ogrn.trim())) {
      return 'ОГРН должен состоять из 13 цифр'
    }
  }

  return null
}

const applyResponse = (data: {
  legalName: string | null
  inn: string | null
  kpp: string | null
  ogrn: string | null
  ogrnip: string | null
  legalAddress: string | null
}): void => {
  form.legalName = data.legalName ?? ''
  form.inn = data.inn ?? ''
  form.kpp = data.kpp ?? ''
  form.ogrn = data.ogrn ?? ''
  form.ogrnip = data.ogrnip ?? ''
  form.legalAddress = data.legalAddress ?? ''
}

const loadLegalEntity = async (): Promise<void> => {
  isLoading.value = true
  loadError.value = ''

  try {
    const data = await tenantLegalEntityApi.get()
    applyResponse(data)
    savedSnapshot.value = JSON.stringify(buildPayload())
  } catch (error: unknown) {
    const failure: ApiError = toApiError(error, 'Не удалось загрузить реквизиты организации')
    loadError.value = describeFailure(failure, 'Не удалось загрузить реквизиты организации').title
  } finally {
    isLoading.value = false
  }
}

onMounted(loadLegalEntity)

const handleSave = async (): Promise<void> => {
  if (!canEditTenantSettings.value || !isDirty.value) {
    return
  }

  const validationError: string | null = validateForm()

  if (validationError) {
    toast.error(validationError)
    return
  }

  isSaving.value = true

  try {
    const payload: UpdateTenantLegalEntityRequest = buildPayload()
    await tenantLegalEntityApi.update(payload)
    savedSnapshot.value = JSON.stringify(payload)
    toast.success('Настройки юридического лица сохранены')
  } catch (error: unknown) {
    toast.error(extractErrorMessage(error, 'Не удалось сохранить настройки'))
  } finally {
    isSaving.value = false
  }
}
</script>

<template>
  <Card>
    <CardHeader class="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
      <div class="min-w-0 space-y-1.5">
        <CardTitle class="text-lg">
          Реквизиты юрлица
        </CardTitle>
        <CardDescription>Реквизиты организации или ИП для выставления счёта</CardDescription>
      </div>
      <div
        v-if="!isLoading && canEditTenantSettings"
        class="flex w-full justify-end sm:w-auto"
      >
        <Button
          :disabled="isSaving || !isDirty"
          @click="handleSave"
        >
          <Spinner
            v-if="isSaving"
            size="sm"
            class="mr-2"
          />
          Сохранить
        </Button>
      </div>
    </CardHeader>
    <CardContent class="space-y-4">
      <div
        v-if="isLoading"
        class="flex justify-center py-6"
      >
        <Spinner size="md" />
      </div>

      <ErrorState
        v-else-if="loadError"
        variant="compact"
        :title="loadError"
        description="Реквизиты не загружены — проверьте подключение и повторите попытку."
        retry-label="Повторить"
        @retry="loadLegalEntity"
      />

      <template v-else>
        <div class="space-y-4">
          <div class="grid gap-x-4 gap-y-3 sm:grid-cols-2">
            <div class="space-y-1.5 sm:col-span-2">
              <Label for="inn">ИНН *</Label>
              <Input
                id="inn"
                v-model="form.inn"
                inputmode="numeric"
                maxlength="12"
                :disabled="!canEditTenantSettings"
                :readonly="!canEditTenantSettings"
                :class="{ 'cursor-not-allowed opacity-60': !canEditTenantSettings }"
              />
            </div>

            <div class="space-y-1.5 sm:col-span-2">
              <Label for="legal-name">Юридическое наименование *</Label>
              <Input
                id="legal-name"
                v-model="form.legalName"
                maxlength="500"
                :disabled="!canEditTenantSettings"
                :readonly="!canEditTenantSettings"
                :class="{ 'cursor-not-allowed opacity-60': !canEditTenantSettings }"
              />
            </div>

            <template v-if="!isIndividualInn">
              <div class="space-y-1.5">
                <Label for="kpp">КПП *</Label>
                <Input
                  id="kpp"
                  v-model="form.kpp"
                  inputmode="numeric"
                  maxlength="9"
                  :disabled="!canEditTenantSettings"
                  :readonly="!canEditTenantSettings"
                  :class="{ 'cursor-not-allowed opacity-60': !canEditTenantSettings }"
                />
              </div>

              <div class="space-y-1.5">
                <Label for="ogrn">ОГРН *</Label>
                <Input
                  id="ogrn"
                  v-model="form.ogrn"
                  inputmode="numeric"
                  maxlength="13"
                  :disabled="!canEditTenantSettings"
                  :readonly="!canEditTenantSettings"
                  :class="{ 'cursor-not-allowed opacity-60': !canEditTenantSettings }"
                />
              </div>
            </template>

            <div
              v-else
              class="space-y-1.5"
            >
              <Label for="ogrnip">ОГРНИП *</Label>
              <Input
                id="ogrnip"
                v-model="form.ogrnip"
                inputmode="numeric"
                maxlength="15"
                :disabled="!canEditTenantSettings"
                :readonly="!canEditTenantSettings"
                :class="{ 'cursor-not-allowed opacity-60': !canEditTenantSettings }"
              />
            </div>

            <div class="space-y-1.5 sm:col-span-2">
              <Label for="legal-address">Юридический адрес *</Label>
              <Input
                id="legal-address"
                v-model="form.legalAddress"
                maxlength="500"
                :disabled="!canEditTenantSettings"
                :readonly="!canEditTenantSettings"
                :class="{ 'cursor-not-allowed opacity-60': !canEditTenantSettings }"
              />
            </div>

          </div>

          <!-- Валюта задаётся на уровне тенанта и здесь только отображается -->
          <div class="space-y-1.5">
            <Label for="currency">Валюта учёта:</Label>
            <p
              id="currency"
              class="text-base font-semibold"
            >
              {{ currency }} ({{ currencySymbol }})
            </p>
          </div>

          <p
            v-if="!canEditTenantSettings"
            class="text-xs text-muted-foreground"
          >
            Только администраторы могут изменять настройки юридического лица.
          </p>
        </div>
      </template>
    </CardContent>
  </Card>
</template>
