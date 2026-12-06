import crypto from "crypto";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || crypto.randomUUID();

export interface AuthTokenPayload {
  id: string;
  role?: string;
}

export function signJwt(payload: AuthTokenPayload): string {
  return jwt.sign(payload, JWT_SECRET);
}

export function verifyJwt(token: string): AuthTokenPayload | null {
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (!decoded || typeof decoded !== "object" || typeof (decoded as any).id !== "string") {
      return null;
    }
    return {
      id: (decoded as any).id,
      role: typeof (decoded as any).role === "string" ? (decoded as any).role : undefined,
    };
  } catch {
    return null;
  }
}
