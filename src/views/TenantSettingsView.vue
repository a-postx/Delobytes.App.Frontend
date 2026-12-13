<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import type { ComputedRef } from 'vue'
import { UserPlus } from 'lucide-vue-next'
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
import { CopyButton } from '@/components/ui/copy-button'
import CreateTenantDialog from '@/components/features/CreateTenantDialog.vue'
import LegalEntitySettingsCard from '@/components/features/LegalEntitySettingsCard.vue'
import TaxProfileCard from '@/components/features/TaxProfileCard.vue'
import TenantRegionSettingsCard from '@/components/features/TenantRegionSettingsCard.vue'
import TenantMemberAccessDialog from '@/components/features/TenantMemberAccessDialog.vue'
import TenantMembersTable from '@/components/features/TenantMembersTable.vue'
import { useCurrentUser } from '@/composables/useCurrentUser'
import { usePermissions } from '@/composables/usePermissions'
import { tenantApi } from '@/services/api'
import { toast } from 'vue-sonner'

const { currentUser, fetchCurrentUser } = useCurrentUser()
const {
  canEditTenantSettings,
  canManageMembers,
  canCreateTenant,
} = usePermissions()

const membersTableRef = ref<InstanceType<typeof TenantMembersTable> | null>(null)

onMounted(async () => {
  if (!currentUser.value) {
    await fetchCurrentUser()
  }
})

const tenantId = computed(() => currentUser.value?.tenantId ?? '')

const localTenantName = ref<string>('')
const isUpdating = ref<boolean>(false)
const initialName = ref<string>('')

watch(
  () => currentUser.value,
  (user: any) => {
    if (user?.tenantName) {
      localTenantName.value = user.tenantName
      initialName.value = user.tenantName
    }
  },
  { immediate: true }
)

const isNameDirty: ComputedRef<boolean> = computed<boolean>(() => {
  const trimmedName: string = localTenantName.value.trim()

  return trimmedName.length > 0 && trimmedName !== initialName.value
})

const handleSave = async (): Promise<void> => {
  if (!canEditTenantSettings.value || !isNameDirty.value) {
    return
  }

  const trimmedName: string = localTenantName.value.trim()

  isUpdating.value = true

  try {
    await tenantApi.updateTenantName(trimmedName)
    initialName.value = trimmedName
    localTenantName.value = trimmedName

    if (currentUser.value) {
      currentUser.value.tenantName = trimmedName
    }

    toast.success('Имя пространства успешно изменено')
  } catch (error: unknown) {
    const apiError = error as { response?: { data?: { message?: string } } }
    const message: string = apiError.response?.data?.message ?? 'Не удалось изменить имя пространства'
    toast.error(message)
    localTenantName.value = initialName.value
  } finally {
    isUpdating.value = false
  }
}

const handleInvitationCreated = (): void => {
  membersTableRef.value?.refresh()
}

const handleMembersRefresh = (): void => {
  membersTableRef.value?.refresh()
}
</script>

<template>
  <div class="flex flex-col gap-6 p-6">
    <div class="flex flex-col gap-2">
      <h1 class="text-xl font-bold">
        Настройки пространства
      </h1>
      <p class="text-muted-foreground">
        Дайте вашему пространству понятное имя, чтобы другие пользователи могли удобно переключаться между ними.
      </p>
    </div>

    <Card>
      <CardHeader class="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
        <div class="min-w-0 space-y-1.5">
          <CardTitle class="text-lg">
            Главное
          </CardTitle>
          <CardDescription>Название и идентификатор пространства.</CardDescription>
        </div>
        <div
          v-if="canEditTenantSettings"
          class="flex w-full justify-end sm:w-auto"
        >
          <Button
            :disabled="!isNameDirty || isUpdating"
            @click="handleSave"
          >
            <Spinner
              v-if="isUpdating"
              size="sm"
              class="mr-2"
            />
            Сохранить
          </Button>
        </div>
      </CardHeader>
      <CardContent class="space-y-4">
        <div class="space-y-2">
          <Label for="tenant-name">Имя</Label>
          <Input
            id="tenant-name"
            v-model="localTenantName"
            placeholder="Имя пространства"
            :disabled="!canEditTenantSettings"
            :readonly="!canEditTenantSettings"
            :class="{ 'cursor-not-allowed opacity-60': !canEditTenantSettings }"
          />
          <p
            v-if="!canEditTenantSettings"
            class="text-xs text-muted-foreground"
          >
            Только администраторы могут изменять имя
          </p>
        </div>
        <div class="space-y-2">
          <Label for="tenant-id">Идентификатор пространства</Label>
          <div class="relative">
            <Input
              id="tenant-id"
              :model-value="tenantId"
              placeholder="ID пространства"
              readonly
              class="pr-10 select-text cursor-text"
            />
            <div class="absolute right-1 top-1/2 -translate-y-1/2">
              <CopyButton
                :value="tenantId"
                tooltip-text="Копировать ID"
              />
            </div>
          </div>
        </div>
      </CardContent>
    </Card>

    <TenantRegionSettingsCard />

    <LegalEntitySettingsCard />

    <TaxProfileCard />

    <Card v-if="canManageMembers">
      <CardHeader class="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
        <div class="min-w-0 space-y-1.5">
          <CardTitle class="text-lg">
            Доступы
          </CardTitle>
          <CardDescription>
            Управляйте пользователями и их ролями в этом пространстве
          </CardDescription>
        </div>
        <div class="flex w-full justify-end sm:w-auto">
          <TenantMemberAccessDialog @invitation-created="handleInvitationCreated">
            <template #trigger>
              <Button class="gap-2">
                <UserPlus class="size-4" />
                Пригласить пользователя
              </Button>
            </template>
          </TenantMemberAccessDialog>
        </div>
      </CardHeader>
      <CardContent class="px-3 pt-4">
        <TenantMembersTable
          ref="membersTableRef"
          @refresh="handleMembersRefresh"
        />
      </CardContent>
    </Card>

    <Card v-if="canCreateTenant">
      <CardHeader class="flex flex-row flex-wrap items-start justify-between gap-4 space-y-0">
        <div class="min-w-0 space-y-1.5">
          <CardTitle class="text-lg">
            Новое пространство
          </CardTitle>
          <CardDescription>
            Вы можете создать дополнительное рабочее пространство.
          </CardDescription>
        </div>
        <div class="flex w-full justify-end sm:w-auto">
          <CreateTenantDialog />
        </div>
      </CardHeader>
    </Card>
  </div>
</template>
