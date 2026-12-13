<script setup lang="ts">
import { ref, onMounted, computed } from 'vue'
import { X, EllipsisVertical, Mail } from 'lucide-vue-next'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AlertDialogRoot,
  AlertDialogPortal,
} from 'reka-ui'
import {
  AlertDialogOverlay,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogAction,
  AlertDialogCancel,
} from '@/components/ui/alert-dialog'
import {
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogOverlay,
  DialogPortal,
  DialogRoot,
  DialogTitle,
} from '@/components/ui/dialog'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Label } from '@/components/ui/label'
import { tenantApi, type TenantMemberInfo, type PendingInvitationInfo } from '@/services/api/endpoints/tenant'
import { toast } from 'vue-sonner'

const emit = defineEmits<{
  refresh: []
}>()

const members = ref<TenantMemberInfo[]>([])
const pendingInvitations = ref<PendingInvitationInfo[]>([])
const isLoading = ref<boolean>(false)

const changeRoleDialog = ref<boolean>(false)
const selectedMember = ref<TenantMemberInfo | null>(null)
const newRole = ref<string>('')
const isUpdatingRole = ref<boolean>(false)

const removeDialog = ref<boolean>(false)
const memberToRemove = ref<TenantMemberInfo | null>(null)
const isRemoving = ref<boolean>(false)

const revokeDialog = ref<boolean>(false)
const invitationToRevoke = ref<PendingInvitationInfo | null>(null)
const isRevoking = ref<boolean>(false)

const allRows = computed(() => {
  const memberRows = members.value.map(m => ({
    type: 'member' as const,
    email: m.email,
    displayName: m.displayName,
    role: m.role,
    initials: m.displayName ? initialsFromName(m.displayName) : initialsFromEmail(m.email),
    data: m,
  }))

  const invitationRows = pendingInvitations.value.map(i => ({
    type: 'invitation' as const,
    email: i.email,
    displayName: undefined,
    role: i.role,
    initials: initialsFromEmail(i.email),
    data: i,
  }))

  return [...memberRows, ...invitationRows]
})

const loadMembers = async (): Promise<void> => {
  isLoading.value = true

  try {
    const response = await tenantApi.getTenantMembers()
    members.value = response.members
    pendingInvitations.value = response.pendingInvitations
  } catch (error: unknown) {
    const apiError = error as { response?: { data?: { message?: string } } }
    const message: string = apiError.response?.data?.message ?? 'Не удалось загрузить список пользователей'
    toast.error(message)
  } finally {
    isLoading.value = false
  }
}

onMounted(() => {
  void loadMembers()
})

defineExpose({
  refresh: loadMembers,
})

const getRoleLabel = (role: string): string => {
  switch (role) {
    case 'Administrator':
      return 'Администратор'
    case 'Manager':
      return 'Менеджер'
    case 'ReadOnly':
      return 'Только чтение'
    default:
      return role
  }
}

const initialsFromName = (name: string): string => {
  const parts: string[] = name.trim().split(/\s+/).filter(Boolean)
  const first: string = parts[0]?.[0] ?? ''
  const second: string = parts[1]?.[0] ?? ''

  return (first + second).toUpperCase()
}

const initialsFromEmail = (email: string): string =>
  (email.split('@')[0] ?? '').slice(0, 2).toUpperCase()

const openChangeRoleDialog = (member: TenantMemberInfo): void => {
  selectedMember.value = member
  newRole.value = member.role
  changeRoleDialog.value = true
}

const handleChangeRole = async (): Promise<void> => {
  if (!selectedMember.value || !newRole.value) {
    return
  }

  isUpdatingRole.value = true

  try {
    await tenantApi.updateMemberRole(selectedMember.value.userId, newRole.value)
    toast.success('Роль пользователя изменена')
    await loadMembers()
    changeRoleDialog.value = false
    emit('refresh')
  } catch (error: unknown) {
    const apiError = error as { response?: { data?: { message?: string } } }
    const message: string = apiError.response?.data?.message ?? 'Не удалось изменить роль пользователя'
    toast.error(message)
  } finally {
    isUpdatingRole.value = false
  }
}

const handleChangeRoleOpenChange = (open: boolean): void => {
  changeRoleDialog.value = open
  if (!open) {
    selectedMember.value = null
    newRole.value = ''
  }
}

const openRemoveDialog = (member: TenantMemberInfo): void => {
  memberToRemove.value = member
  removeDialog.value = true
}

const handleRemoveMember = async (): Promise<void> => {
  if (!memberToRemove.value) {
    return
  }

  isRemoving.value = true

  try {
    await tenantApi.removeMember(memberToRemove.value.userId)
    toast.success('Пользователь удалён из пространства')
    await loadMembers()
    removeDialog.value = false
    emit('refresh')
  } catch (error: unknown) {
    const apiError = error as { response?: { data?: { message?: string } } }
    const message: string = apiError.response?.data?.message ?? 'Не удалось удалить пользователя'
    toast.error(message)
  } finally {
    isRemoving.value = false
  }
}

const handleCopyInvitationLink = async (invitation: PendingInvitationInfo): Promise<void> => {
  const link = `${window.location.origin}/invite?token=${invitation.token}`

  try {
    await navigator.clipboard.writeText(link)
    toast.success('Ссылка скопирована в буфер обмена')
  } catch (err) {
    toast.error('Не удалось скопировать ссылку')
  }
}

const openRevokeDialog = (invitation: PendingInvitationInfo): void => {
  invitationToRevoke.value = invitation
  revokeDialog.value = true
}

const handleRevokeInvitation = async (): Promise<void> => {
  if (!invitationToRevoke.value) {
    return
  }

  isRevoking.value = true

  try {
    await tenantApi.revokeInvitation(invitationToRevoke.value.invitationId)
    toast.success('Приглашение отозвано')
    await loadMembers()
    revokeDialog.value = false
    emit('refresh')
  } catch (error: unknown) {
    const apiError = error as { response?: { data?: { message?: string } } }
    const message: string = apiError.response?.data?.message ?? 'Не удалось отозвать приглашение'
    toast.error(message)
  } finally {
    isRevoking.value = false
  }
}
</script>

<template>
  <ul class="flex flex-col">
    <li
      v-if="isLoading"
      class="px-3 py-6 text-center text-sm text-muted-foreground"
    >
      Загрузка...
    </li>
    <li
      v-else-if="allRows.length === 0"
      class="px-3 py-6 text-center text-sm text-muted-foreground"
    >
      Нет пользователей
    </li>
    <li
      v-for="row in allRows"
      v-else
      :key="row.type === 'member' ? row.data.membershipId : row.data.invitationId"
      class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-border px-3 py-2.5 last:border-0"
    >
      <span
        v-if="row.type === 'member'"
        class="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-xs font-semibold text-secondary-foreground"
        aria-hidden="true"
      >
        {{ row.initials }}
      </span>
      <span
        v-else
        class="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
        aria-hidden="true"
      >
        <Mail class="size-4" />
      </span>

      <div class="min-w-0 flex-1">
        <p class="truncate text-sm font-medium">
          {{ row.displayName || row.email }}
        </p>
        <p
          v-if="row.displayName"
          class="truncate text-xs text-muted-foreground"
        >
          {{ row.email }}
        </p>
        <p
          v-else-if="row.type === 'invitation'"
          class="text-xs text-muted-foreground"
        >
          Приглашение отправлено
        </p>
      </div>

      <Badge
        v-if="row.type === 'invitation'"
        variant="warning"
      >
        Приглашён
      </Badge>
      <Badge
        v-else
        variant="secondary"
      >
        {{ getRoleLabel(row.role) }}
      </Badge>

      <DropdownMenu>
        <DropdownMenuTrigger as-child>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Действия"
          >
            <EllipsisVertical class="h-4 w-4" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <template v-if="row.type === 'member'">
            <DropdownMenuItem @click="openChangeRoleDialog(row.data)">
              Изменить роль
            </DropdownMenuItem>
            <DropdownMenuItem
              class="text-destructive"
              @click="openRemoveDialog(row.data)"
            >
              Удалить пользователя
            </DropdownMenuItem>
          </template>
          <template v-else>
            <DropdownMenuItem @click="handleCopyInvitationLink(row.data)">
              Скопировать ссылку-приглашение
            </DropdownMenuItem>
            <DropdownMenuItem
              class="text-destructive"
              @click="openRevokeDialog(row.data)"
            >
              Отозвать приглашение
            </DropdownMenuItem>
          </template>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  </ul>

  <!-- Dialog для изменения роли (не деструктивное действие — нужен обычный Dialog) -->
  <DialogRoot
    :open="changeRoleDialog"
    @update:open="handleChangeRoleOpenChange"
  >
    <DialogPortal>
      <DialogOverlay class="data-[state=open]:animate-overlayShow fixed inset-0 z-30 bg-black/80" />
      <DialogContent
        class="data-[state=open]:animate-contentShow bg-popover text-popover-foreground fixed top-[50%] left-[50%] max-h-[85vh] w-[90vw] max-w-[450px] translate-x-[-50%] translate-y-[-50%] rounded-lg border shadow-lg p-6 focus:outline-none z-[100]"
      >
        <DialogTitle class="text-foreground m-0 text-lg font-semibold">
          Изменить роль
        </DialogTitle>
        <DialogDescription class="text-muted-foreground mt-2 mb-4 text-sm leading-normal">
          Выберите роль пользователя {{ selectedMember?.email }}
        </DialogDescription>

        <div class="py-2">
          <RadioGroup
            v-model="newRole"
            :disabled="isUpdatingRole"
          >
            <div class="flex items-center space-x-2">
              <RadioGroupItem
                id="change-role-admin"
                value="Administrator"
              />
              <Label
                for="change-role-admin"
                class="font-normal cursor-pointer"
              >
                Администратор
              </Label>
            </div>
            <div class="flex items-center space-x-2">
              <RadioGroupItem
                id="change-role-manager"
                value="Manager"
              />
              <Label
                for="change-role-manager"
                class="font-normal cursor-pointer"
              >
                Менеджер
              </Label>
            </div>
            <div class="flex items-center space-x-2">
              <RadioGroupItem
                id="change-role-readonly"
                value="ReadOnly"
              />
              <Label
                for="change-role-readonly"
                class="font-normal cursor-pointer"
              >
                Только чтение
              </Label>
            </div>
          </RadioGroup>
        </div>

        <div class="flex justify-end gap-3 mt-6">
          <DialogClose as-child>
            <Button
              type="button"
              variant="outline"
              :disabled="isUpdatingRole"
            >
              Отмена
            </Button>
          </DialogClose>
          <Button
            type="button"
            :disabled="isUpdatingRole || !newRole"
            @click="handleChangeRole"
          >
            {{ isUpdatingRole ? 'Изменение...' : 'Изменить' }}
          </Button>
        </div>

        <DialogClose
          class="text-muted-foreground hover:text-foreground hover:bg-secondary absolute top-4 right-4 inline-flex h-6 w-6 appearance-none items-center justify-center rounded-xs focus:ring-ring focus:ring-2 focus:outline-none transition-colors"
          aria-label="Close"
        >
          <X class="size-4" />
        </DialogClose>
      </DialogContent>
    </DialogPortal>
  </DialogRoot>

  <AlertDialogRoot
    :open="removeDialog"
    @update:open="removeDialog = $event"
  >
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogContent>
        <AlertDialogTitle>Удалить пользователя</AlertDialogTitle>
        <AlertDialogDescription>
          Вы уверены, что хотите удалить пользователя {{ memberToRemove?.email }} из пространства?
        </AlertDialogDescription>
        <div class="flex justify-end gap-3 mt-6">
          <AlertDialogCancel :disabled="isRemoving">
            Отмена
          </AlertDialogCancel>
          <AlertDialogAction
            :disabled="isRemoving"
            @click="handleRemoveMember"
          >
            {{ isRemoving ? 'Удаление...' : 'Удалить' }}
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>

  <AlertDialogRoot
    :open="revokeDialog"
    @update:open="revokeDialog = $event"
  >
    <AlertDialogPortal>
      <AlertDialogOverlay />
      <AlertDialogContent>
        <AlertDialogTitle>Отозвать приглашение</AlertDialogTitle>
        <AlertDialogDescription>
          Вы уверены, что хотите отозвать приглашение для {{ invitationToRevoke?.email }}?
        </AlertDialogDescription>
        <div class="flex justify-end gap-3 mt-6">
          <AlertDialogCancel :disabled="isRevoking">
            Отмена
          </AlertDialogCancel>
          <AlertDialogAction
            :disabled="isRevoking"
            @click="handleRevokeInvitation"
          >
            {{ isRevoking ? 'Отзыв...' : 'Отозвать' }}
          </AlertDialogAction>
        </div>
      </AlertDialogContent>
    </AlertDialogPortal>
  </AlertDialogRoot>
</template>
