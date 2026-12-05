import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import {
  Activity, BadgeIndianRupee, Banknote, BarChart3, Bell, Briefcase, Building2, CalendarCheck, CheckCheck, Cloud, Code2, Contact, Crown,
  FileSignature, FileText, FolderOpen, Gauge, Globe, HardDriveDownload, Home, KanbanSquare, LayoutDashboard, Megaphone, PackageSearch,
  ReceiptText, RefreshCw, Settings, ShieldCheck, TrendingUp, UserRound, Users, Wallet, type LucideIcon,
} from 'lucide-react';
import type { Role } from './store';

type Access = 'all' | 'founders' | Role[];
export type Module = {
  key: string; label: string; icon: LucideIcon; group: string; access: Access; hidden?: boolean; count?: number;
  keywords?: string; page: LazyExoticComponent<ComponentType<{ param?: string }>>;
};

const L = <M extends Record<string, unknown>>(loader: () => Promise<M>, name: keyof M) =>
  lazy(async () => ({ default: (await loader())[name] as ComponentType<{ param?: string }> }));

const dash = () => import('./pages/Dashboards');
const sales = () => import('./pages/Sales');
const docs = () => import('./pages/Documents');
const work = () => import('./pages/Work');
const fin = () => import('./pages/Finance');
const people = () => import('./pages/People');
const site = () => import('./pages/Website');
const sys = () => import('./pages/System');

export const groups = ['Workspace', 'Founder dashboards', 'Sales', 'Work', 'Finance', 'People', 'Growth', 'System'] as const;

export const modules: Module[] = [
  { key: 'home', label: 'Executive workspace', icon: Home, group: 'Workspace', access: 'founders', page: L(dash, 'ExecutiveWorkspace'), keywords: 'home dashboard' },
  { key: 'my-work', label: 'My workspace', icon: Home, group: 'Workspace', access: ['Staff'], page: L(dash, 'StaffWorkspace'), keywords: 'home dashboard staff' },
  { key: 'overview', label: 'Company overview', icon: Building2, group: 'Workspace', access: 'founders', page: L(dash, 'CompanyOverview') },
  { key: 'ceo', label: 'CEO', icon: Crown, group: 'Founder dashboards', access: 'founders', page: L(dash, 'CeoDashboard'), keywords: 'strategy chief executive' },
  { key: 'cto', label: 'CTO', icon: Code2, group: 'Founder dashboards', access: 'founders', page: L(dash, 'CtoDashboard'), keywords: 'technology engineering deployments' },
  { key: 'cfo', label: 'CFO', icon: Wallet, group: 'Founder dashboards', access: 'founders', page: L(dash, 'CfoDashboard'), keywords: 'finance cash flow' },
  { key: 'coo', label: 'COO', icon: Gauge, group: 'Founder dashboards', access: 'founders', page: L(dash, 'CooDashboard'), keywords: 'operations kpi' },
  { key: 'cmo', label: 'CMO', icon: Megaphone, group: 'Founder dashboards', access: 'founders', page: L(dash, 'CmoDashboard'), keywords: 'marketing campaigns' },
  { key: 'crm', label: 'CRM & leads', icon: Contact, group: 'Sales', access: 'all', count: 14, page: L(sales, 'Crm'), keywords: 'pipeline leads sales' },
  { key: 'customers', label: 'Customers', icon: Users, group: 'Sales', access: 'all', page: L(sales, 'Customers') },
  { key: 'catalogue', label: 'Service catalogue', icon: PackageSearch, group: 'Sales', access: 'all', page: L(sales, 'Catalogue'), keywords: 'pricing services' },
  { key: 'quotations', label: 'Quotations', icon: FileText, group: 'Sales', access: 'all', count: 2, page: L(docs, 'Quotations'), keywords: 'quote estimate' },
  { key: 'quote-builder', label: 'Quotation builder', icon: FileText, group: 'Sales', access: 'all', hidden: true, page: L(docs, 'QuoteBuilder'), keywords: 'new quotation' },
  { key: 'quote-pdf', label: 'Quotation PDF preview', icon: FileText, group: 'Sales', access: 'all', hidden: true, page: L(docs, 'QuotePdf') },
  { key: 'agreements', label: 'Agreements', icon: FileSignature, group: 'Sales', access: 'all', page: L(docs, 'Agreements'), keywords: 'contract' },
  { key: 'agreement-builder', label: 'Agreement builder', icon: FileSignature, group: 'Sales', access: 'all', hidden: true, page: L(docs, 'AgreementBuilder'), keywords: 'new agreement contract' },
  { key: 'agreement-pdf', label: 'Agreement PDF preview', icon: FileSignature, group: 'Sales', access: 'all', hidden: true, page: L(docs, 'AgreementPdf') },
  { key: 'projects', label: 'Projects & tasks', icon: Briefcase, group: 'Work', access: 'all', page: L(work, 'Projects') },
  { key: 'kanban', label: 'Kanban board', icon: KanbanSquare, group: 'Work', access: 'all', page: L(work, 'Kanban'), keywords: 'tasks board' },
  { key: 'documents', label: 'Documents', icon: FolderOpen, group: 'Work', access: 'all', page: L(work, 'Documents'), keywords: 'files' },
  { key: 'finance', label: 'Financial management', icon: BarChart3, group: 'Finance', access: 'founders', page: L(fin, 'Finance'), keywords: 'ledger expenses p&l cash flow' },
  { key: 'invoices', label: 'Invoices & payments', icon: ReceiptText, group: 'Finance', access: 'all', page: L(fin, 'Invoices'), keywords: 'billing cashfree' },
  { key: 'payroll', label: 'Payroll & payslips', icon: Banknote, group: 'Finance', access: 'all', page: L(fin, 'Payroll'), keywords: 'salary' },
  { key: 'staff', label: 'Staff management', icon: UserRound, group: 'People', access: 'founders', page: L(people, 'StaffManagement'), keywords: 'employees invite hr' },
  { key: 'attendance', label: 'Attendance', icon: CalendarCheck, group: 'People', access: 'all', page: L(people, 'Attendance'), keywords: 'check-in leave' },
  { key: 'announcements', label: 'Announcements', icon: Bell, group: 'People', access: 'all', page: L(people, 'Announcements') },
  { key: 'approvals', label: 'Approval center', icon: CheckCheck, group: 'People', access: 'all', count: 5, page: L(people, 'Approvals') },
  { key: 'marketing', label: 'Marketing analytics', icon: TrendingUp, group: 'Growth', access: 'founders', page: L(people, 'Marketing'), keywords: 'campaigns meta ads seo' },
  { key: 'website', label: 'Website', icon: Globe, group: 'Growth', access: 'founders', page: L(site, 'Website'), keywords: 'ascelstack.com site pages blog posts cms publish' },
  { key: 'sync', label: 'Sync center', icon: RefreshCw, group: 'System', access: 'all', count: 3, page: L(sys, 'SyncCenter'), keywords: 'offline conflicts' },
  { key: 'backup', label: 'Backup & storage', icon: HardDriveDownload, group: 'System', access: 'founders', page: L(sys, 'Backup'), keywords: 'restore drive r2' },
  { key: 'security', label: 'Security & devices', icon: ShieldCheck, group: 'System', access: 'all', page: L(sys, 'Security'), keywords: 'devices audit login history' },
  { key: 'settings', label: 'Settings', icon: Settings, group: 'System', access: 'all', hidden: true, page: L(sys, 'SettingsPage'), keywords: 'preferences theme appearance customize' },
  { key: 'profile', label: 'Profile', icon: UserRound, group: 'System', access: 'all', hidden: true, page: L(sys, 'Profile'), keywords: 'account' },
];

export const moduleIcons = { Activity, BadgeIndianRupee, Cloud, LayoutDashboard };

export function canAccess(m: Module, role: Role) {
  if (m.access === 'all') return true;
  if (m.access === 'founders') return role !== 'Staff';
  return m.access.includes(role);
}

export const byKey = (key: string) => modules.find((m) => m.key === key);
export const homeFor = (role: Role) => role === 'Staff' ? 'my-work' : 'home';
