export function isSchedulingEnabled(tenant: {
  schedulingEnabled: boolean;
}): boolean {
  return tenant.schedulingEnabled;
}
