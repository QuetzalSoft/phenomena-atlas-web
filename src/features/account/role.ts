import type { components } from "@quetzalsoft/phenomena-atlas-contract";

export type Role = components["schemas"]["Role"];

const roleOrder = { user: 0, analyst: 1, admin: 2 } satisfies Record<Role, number>;

/** Whether `role` is `minimum` or a role above it. */
export function roleAtLeast(role: Role, minimum: Role): boolean {
  return roleOrder[role] >= roleOrder[minimum];
}

/**
 * Lowest to highest. Each role can do everything the roles before it can. Keyed by the
 * contract's Role, so a role added there does not compile until it is placed here and
 * described in the Roles messages (docs/roles.md in the system repository defines them).
 */
export const roles = (Object.keys(roleOrder) as Role[]).sort((a, b) => roleOrder[a] - roleOrder[b]);
