import { invoke } from '@tauri-apps/api/core';

export type LiveRole = 'CEO' | 'CTO' | 'CFO' | 'COO' | 'CMO' | 'Staff';
export type LiveMember = { id: string; name: string; role: LiveRole };
export type Project = { id: string; name: string; team: string; status: string; due_date: string | null; created_at: string };
export type Device = { id: string; member: string; label: string; platform: 'macos' | 'windows'; status: 'pending' | 'approved' | 'revoked' };
export type ProjectDraft = { id: string; name: string; team: string; dueDate: string | null };
export type Assignment = { id: string; name: string; email: string; active: boolean };
export type DeviceAction = 'approved' | 'revoked';

export const liveApi = {
  begin: (label: string) => invoke<{ code: string }>('live_begin', { label }),
  poll: () => invoke<{ status: 'waiting' | 'approval_required' | 'ready' }>('live_poll'),
  member: () => invoke<{ member: LiveMember }>('live_member'),
  signOut: () => invoke('live_sign_out'),
  projects: (cursor: string | null) => invoke<{ projects: Project[]; nextCursor: string | null }>('live_projects', { cursor }),
  create: (project: ProjectDraft) => invoke<{ project: Project }>('live_create_project', { project }),
  assignments: (projectId: string) => invoke<{ assignments: Assignment[] }>('live_assignments', { projectId }),
  assign: (projectId: string, email: string) => invoke<{ assignment: Assignment }>('live_assign', { projectId, email }),
  unassign: (projectId: string, memberId: string) => invoke('live_unassign', { projectId, memberId }),
  devices: () => invoke<{ devices: Device[] }>('live_devices'),
  updateDevice: (deviceId: string, status: DeviceAction) => invoke('live_set_device', { deviceId, status }),
};

const messages: Record<string, string> = {
  already_signed_in: 'You already have a desktop session.',
  browser_unavailable: 'The system browser could not open. Check your default browser and try again.',
  conflict: 'Someone changed this record a moment ago. The latest version has been loaded — try again.',
  invalid_items: 'Check the line items: quantity, price and GST rate must be valid.',
  quotation_locked: 'Sent or accepted quotations cannot be edited. Create a new revision instead.',
  invoice_locked: 'Issued invoices cannot be edited or deleted. Cancel it and issue a new invoice.',
  invoice_not_issued: 'Payments can only be recorded against issued invoices.',
  expense_locked: 'Expense status changes through the approval center.',
  record_in_use: 'This record is referenced by other records and cannot be deleted.',
  permission_not_allowed: 'That permission cannot be granted to this role.',
  credential_store_unavailable: 'Could not access the operating system’s credential store.',
  expired: 'This sign-in request expired. Start a new request.',
  invalid_input: 'Check the information you entered and try again.',
  local_storage_unavailable: 'Could not open or save the local workspace.',
  local_workspace_closed: 'Open the local workspace before saving.',
  local_workspace_in_use: 'This workspace is open in another AscelStack One window.',
  local_workspace_newer: 'This workspace needs a newer AscelStack One build.',
  network_unavailable: 'The connection to AscelStack One is unavailable. Try again when you are online.',
  not_configured: 'This desktop build needs a configured AscelStack One API.',
  not_found: 'This record is no longer available.',
  permission_denied: 'Your account or device does not have permission for this action.',
  platform_unsupported: 'Device enrollment is available on macOS and Windows.',
  rate_limited: 'Too many requests. Please wait a minute and try again.',
  unknown_staff: 'No active staff member has that email address.',
  sign_in_required: 'Your session ended. Sign in again to continue.',
  service_unavailable: 'AscelStack One could not complete the request. Try again.',
};

export function errorMessage(error: unknown) {
  return (typeof error === 'string' && messages[error]) || messages.service_unavailable;
}
