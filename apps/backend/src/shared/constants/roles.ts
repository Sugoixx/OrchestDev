export const ROLES = {
  ADMIN: "admin",
  DIRECTION: "direction",
  EDUCATOR: "educator",
  PARENT: "parent",
} as const;

export const STAFF_ROLES = [ROLES.ADMIN, ROLES.DIRECTION, ROLES.EDUCATOR];
export const MANAGEMENT_ROLES = [ROLES.ADMIN, ROLES.DIRECTION];
