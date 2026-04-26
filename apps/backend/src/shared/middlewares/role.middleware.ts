import { Request, Response, NextFunction } from "express";

export function requireRole(...roles: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.currentUser) {
      return res.status(401).json({ detail: "Not authenticated" });
    }
    if (!roles.includes(req.currentUser.role)) {
      return res.status(403).json({ detail: "Insufficient permissions" });
    }
    next();
  };
}
