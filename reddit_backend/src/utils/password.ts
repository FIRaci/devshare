import argon2 from "argon2";

export async function hashPassword(plain: string): Promise<string> {
  return argon2.hash(plain, { type: argon2.argon2id });
}

export async function verifyPassword(plain: string, hashed: string): Promise<boolean> {
  try {
    return await argon2.verify(hashed, plain);
  } catch {
    return false;
  }
}
