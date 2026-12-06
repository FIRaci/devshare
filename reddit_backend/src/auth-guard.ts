import type { NextFunction, Request, Response } from "express";
import { verifyJwt } from "./utils/jwt";

declare global {
  namespace Express {
    interface Request {
      userId?: string;
      userRole?: string;
    }
  }
}

export function authMiddleware(req: Request, _res: Response, next: NextFunction): void {
  const auth = req.headers.authorization;
  if (typeof auth === "string" && auth.startsWith("Bearer ")) {
    const payload = verifyJwt(auth.slice(7).trim());
    if (payload) {
      req.userId = payload.id;
      req.userRole = payload.role;
    }
  }
  next();
}
