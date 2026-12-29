import type { NextFunction, Request, Response } from "express";
import { db } from "./db";
import { verifyJwt } from "./utils/jwt";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      userRole?: string;
    }
  }
}

export async function authMiddleware(req: Request, res: Response, next: NextFunction): Promise<void> {
  const auth = req.headers.authorization;
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    const payload = verifyJwt(auth.slice(7).trim());
    if (payload) {
      try {
        const existing = await db.user.findUnique({
          where: { id: payload.id },
          select: { id: true, role: true },
        });
        if (!existing) {
          res.status(401).json({ error: "Your account no longer exists. Please sign in again." });
          return;
        }
        req.userId = existing.id;
        req.userRole = existing.role;
      } catch {
        req.userId = payload.id;
        req.userRole = payload.role;
      }
    }
  }
  next();
}
