import { computed } from 'vue'
import type { ComputedRef } from 'vue'
import { useCurrentUser } from './useCurrentUser'
import { Permission, Role, roleHasPermission } from '@/utils/permissions'
import type { PermissionType } from '@/utils/permissions'

export { Permission, Role } from '@/utils/permissions'
export type { PermissionType } from '@/utils/permissions'

export interface PermissionsComposable {
  isAdministrator: ComputedRef<boolean>
  isManager: ComputedRef<boolean>
  isReadOnly: ComputedRef<boolean>
  isManagerOrHigher: ComputedRef<boolean>
  canEditTenantSettings: ComputedRef<boolean>
  canManageMembers: ComputedRef<boolean>
  canCreateTenant: ComputedRef<boolean>
  canViewTenant: ComputedRef<boolean>
  canManageProducts: ComputedRef<boolean>
  canViewProducts: ComputedRef<boolean>
  hasPermission: (permission: PermissionType) => boolean
  hasAnyPermission: (...permissions: PermissionType[]) => boolean
  hasAllPermissions: (...permissions: PermissionType[]) => boolean
}

/**
 * Composable for checking user permissions based on their role.
 * Centralizes all authorization logic for the frontend.
 */
export function usePermissions(): PermissionsComposable {
  const { currentUser } = useCurrentUser()

  const userRole = computed<string | null>(() => currentUser.value?.role ?? null)

  const isAdministrator = computed<boolean>(() => userRole.value === Role.Administrator)
  const isManager = computed<boolean>(() => userRole.value === Role.Manager)
  const isReadOnly = computed<boolean>(() => userRole.value === Role.ReadOnly)

  const isManagerOrHigher = computed<boolean>(() => 
    [Role.Administrator, Role.Manager].includes(userRole.value as Role)
  )

  const hasPermission = (permission: PermissionType): boolean =>
    roleHasPermission(userRole.value, permission)

  const hasAnyPermission = (...permissions: PermissionType[]): boolean => {
    return permissions.some(hasPermission)
  }

  const hasAllPermissions = (...permissions: PermissionType[]): boolean => {
    return permissions.every(hasPermission)
  }

  const canEditTenantSettings = computed<boolean>(() => 
    hasPermission(Permission.EditTenantSettings)
  )

  const canManageMembers = computed<boolean>(() => 
    hasPermission(Permission.ManageMembers)
  )

  const canCreateTenant = computed<boolean>(() => 
    hasPermission(Permission.CreateTenant)
  )

  const canViewTenant = computed<boolean>(() => 
    hasPermission(Permission.ViewTenant)
  )

  const canManageProducts = computed<boolean>(() => 
    hasPermission(Permission.ManageProducts)
  )

  const canViewProducts = computed<boolean>(() => 
    hasPermission(Permission.ViewProducts)
  )

  return {
    isAdministrator,
    isManager,
    isReadOnly,
    isManagerOrHigher,
    canEditTenantSettings,
    canManageMembers,
    canCreateTenant,
    canViewTenant,
    canManageProducts,
    canViewProducts,
    hasPermission,
    hasAnyPermission,
    hasAllPermissions,
  }
}
