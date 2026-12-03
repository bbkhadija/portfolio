export function shouldShowMaintenance(enabled: boolean, pathname: string): boolean {
  const isAdminRoute = pathname === "/admin" || pathname.startsWith("/admin/");
  const isPasswordRecoveryRoute = pathname === "/reinitialiser-mot-de-passe";
  return enabled && !isAdminRoute && !isPasswordRecoveryRoute;
}
