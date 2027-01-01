/**
 * NON-PRODUCTION RBAC GUARD STUB (web/src/lib/auth.ts).
 *
 * WARNING: Client-side role selection is for local demo/UX gating ONLY.
 * Replace with a real server-side IdP (e.g., Auth.js, Better Auth, Clerk, or SSO)
 * and enforce RBAC inside API routes before any public/multi-user deployment.
 */

export type UserRole = "Viewer" | "Analyst" | "Admin";

export interface RoleCapabilities {
  canViewProd: boolean;
  canSwitchQaMode: boolean;
  canExportExcel: boolean;
  canEditVerificationStage: boolean;
  description: string;
}

export const ROLE_CAPABILITIES: Record<UserRole, RoleCapabilities> = {
  Viewer: {
    canViewProd: true,
    canSwitchQaMode: false,
    canExportExcel: true,
    canEditVerificationStage: false,
    description: "Read-only access to published PROD benchmarks and Excel export.",
  },
  Analyst: {
    canViewProd: true,
    canSwitchQaMode: true,
    canExportExcel: true,
    canEditVerificationStage: false,
    description: "Can inspect QA staging/dummy data and run bid sanity comparisons.",
  },
  Admin: {
    canViewProd: true,
    canSwitchQaMode: true,
    canExportExcel: true,
    canEditVerificationStage: true,
    description: "Full stub capability (approval/promotion requires real server IdP).",
  },
};

export const ROLES: UserRole[] = ["Viewer", "Analyst", "Admin"];
