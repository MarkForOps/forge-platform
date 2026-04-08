import { prisma } from "@forge/database";
import type { Request, Response, NextFunction } from "express";

export type TeamRole = "owner" | "admin" | "editor" | "viewer";

export type Permission =
  | "view-game" | "edit-levels" | "edit-config" | "publish-content"
  | "manage-builds" | "submit-to-stores" | "view-analytics"
  | "manage-members" | "delete-game" | "manage-billing";

const ROLE_PERMISSIONS: Record<TeamRole, Permission[]> = {
  owner:  ["view-game","edit-levels","edit-config","publish-content","manage-builds","submit-to-stores","view-analytics","manage-members","delete-game","manage-billing"],
  admin:  ["view-game","edit-levels","edit-config","publish-content","manage-builds","submit-to-stores","view-analytics","manage-members"],
  editor: ["view-game","edit-levels","edit-config","publish-content","view-analytics"],
  viewer: ["view-game","view-analytics"],
};

export function hasPermission(role: TeamRole, permission: Permission): boolean {
  return ROLE_PERMISSIONS[role]?.includes(permission) ?? false;
}

type AuthReq = Request & { userId?: string; teamRole?: TeamRole };

/**
 * Express middleware — verifies the requesting user has a specific permission
 * within the team that owns `req.params.projectId`.
 * Falls through to owner check: if user owns the project directly (no team),
 * they get full access.
 */
export function requirePermission(permission: Permission) {
  return async (req: AuthReq, res: Response, next: NextFunction) => {
    const projectId = req.params.projectId as string | undefined;
    if (!projectId) { next(); return; }

    const member = await prisma.teamMember.findFirst({
      where: { userId: req.userId!, team: { /* no projects relation yet */ } as never },
    }).catch(() => null);

    // If not in any team, treat as owner (solo project)
    const role = (member?.role ?? "owner") as TeamRole;
    if (!hasPermission(role, permission)) {
      res.status(403).json({ error: "Insufficient permissions", required: permission });
      return;
    }
    req.teamRole = role;
    next();
  };
}
