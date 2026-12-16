export const Permission = {
  EditTenantSettings: 'tenant:edit',
  ManageMembers: 'members:manage',
  CreateTenant: 'tenant:create',
  ViewTenant: 'tenant:view',
  ManageProducts: 'products:manage',
  ViewProducts: 'products:view',
} as const

export type PermissionType = typeof Permission[keyof typeof Permission]

/**
 * Role names matching backend Role enum.
 */
export enum Role {
  Administrator = 'Administrator',
  Manager = 'Manager',
  ReadOnly = 'ReadOnly',
}

/**
 * Maps roles to their permissions. Single source of truth for role checks:
 * both the session store and usePermissions read this table.
 */
const rolePermissions: Record<string, Set<PermissionType>> = {
  [Role.Administrator]: new Set([
    Permission.EditTenantSettings,
    Permission.ManageMembers,
    Permission.CreateTenant,
    Permission.ViewTenant,
    Permission.ManageProducts,
    Permission.ViewProducts,
  ]),
  [Role.Manager]: new Set([
    Permission.ViewTenant,
    Permission.ManageProducts,
    Permission.ViewProducts,
  ]),
  [Role.ReadOnly]: new Set([
    Permission.ViewTenant,
    Permission.ViewProducts,
  ]),
}

export function roleHasPermission(role: string | null | undefined, permission: PermissionType): boolean {
  if (!role) {
    return false
  }

  return rolePermissions[role]?.has(permission) ?? false
}
