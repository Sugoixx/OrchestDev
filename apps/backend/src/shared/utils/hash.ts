/**
 * ⚠️  CENTRALIZED FILE — ID Prefixing & Password Hashing
 * 
 * Source unique pour convention d'ID préfixage (user_, child_, inv_, etc.)
 * Utilisé PARTOUT pour DB queries et conventions
 * Modification = impact ALL lookups et conventions
 */

import bcryptjs from 'bcryptjs';

export async function hashPassword(password: string): Promise<string> {
  return bcryptjs.hash(password, 10);
}

export function verifyPassword(password: string, hash: string): boolean {
  return bcryptjs.compareSync(password, hash);
}
