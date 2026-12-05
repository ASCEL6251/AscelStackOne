import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { LiveRole } from '../liveApi';

export type Role = LiveRole;
export type ThemeMode = 'light' | 'dark' | 'system';
export type Accent = 'steel' | 'ink' | 'teal' | 'violet' | 'amber' | 'rose';
export type Density = 'compact' | 'comfortable';
export type Radius = 'sharp' | 'default' | 'round';
export type DateStyle = 'dd-mmm-yyyy' | 'yyyy-mm-dd' | 'dd/mm/yyyy';
export type ChromeStyle = 'auto' | 'macos' | 'windows';

export type Member = { id: string; name: string; email: string; role: Role; title: string };
export type Session = { member: Member; source: 'live' | 'preview' };

export type NotificationPrefs = {
  desktop: boolean; sound: boolean; approvals: boolean; leads: boolean;
  payments: boolean; tasks: boolean; backups: boolean; sync: boolean; announcements: boolean;
};

export type Settings = {
  theme: ThemeMode;
  accent: Accent;
  density: Density;
  fontSize: 12 | 13 | 14 | 15;
  radius: Radius;
  reduceMotion: boolean;
  chrome: ChromeStyle;
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  sidebarCounts: boolean;
  sidebarGroups: boolean;
  hiddenModules: string[];
  pinned: string[];
  landing: string;
  restoreLastPage: boolean;
  dateStyle: DateStyle;
  currency: 'INR' | 'USD';
  weekStart: 'monday' | 'sunday';
  tableStripes: boolean;
  chartGrid: boolean;
  lockMinutes: number;
  syncMinutes: number;
  syncOnMetered: boolean;
  openAtLogin: boolean;
  startMinimized: boolean;
  trayIcon: boolean;
  notifications: NotificationPrefs;
};

export const defaultSettings: Settings = {
  theme: 'system', accent: 'steel', density: 'compact', fontSize: 13, radius: 'default', reduceMotion: false,
  chrome: 'auto', sidebarCollapsed: false, sidebarWidth: 248, sidebarCounts: true, sidebarGroups: true,
  hiddenModules: [], pinned: ['crm', 'quotations', 'approvals'], landing: 'home', restoreLastPage: true,
  dateStyle: 'dd-mmm-yyyy', currency: 'INR', weekStart: 'monday', tableStripes: false, chartGrid: true,
  lockMinutes: 10, syncMinutes: 5, syncOnMetered: true, openAtLogin: false, startMinimized: false, trayIcon: true,
  notifications: { desktop: true, sound: false, approvals: true, leads: true, payments: true, tasks: true, backups: true, sync: true, announcements: true },
};

type SettingsStore = Settings & {
  lastPage: string;
  set: (patch: Partial<Settings>) => void;
  setNotify: (patch: Partial<NotificationPrefs>) => void;
  togglePin: (key: string) => void;
  toggleHidden: (key: string) => void;
  reset: () => void;
  setLastPage: (page: string) => void;
};

export const useSettings = create<SettingsStore>()(persist((set) => ({
  ...defaultSettings,
  lastPage: 'home',
  set: (patch) => set(patch),
  setNotify: (patch) => set((s) => ({ notifications: { ...s.notifications, ...patch } })),
  togglePin: (key) => set((s) => ({ pinned: s.pinned.includes(key) ? s.pinned.filter((k) => k !== key) : [...s.pinned, key] })),
  toggleHidden: (key) => set((s) => ({ hiddenModules: s.hiddenModules.includes(key) ? s.hiddenModules.filter((k) => k !== key) : [...s.hiddenModules, key] })),
  reset: () => set({ ...defaultSettings }),
  setLastPage: (lastPage) => set({ lastPage }),
}), { name: 'ascelstack.settings', version: 1 }));

export type Route = { page: string; param?: string };

type NavStore = {
  route: Route;
  back: Route[];
  forward: Route[];
  palette: boolean;
  notifications: boolean;
  online: boolean;
  go: (page: string, param?: string) => void;
  goBack: () => void;
  goForward: () => void;
  setPalette: (open: boolean) => void;
  setNotifications: (open: boolean) => void;
  setOnline: (online: boolean) => void;
};

export const useNav = create<NavStore>()((set, get) => ({
  route: { page: 'home' },
  back: [],
  forward: [],
  palette: false,
  notifications: false,
  online: true,
  go: (page, param) => {
    const { route, back } = get();
    if (route.page === page && route.param === param) return;
    set({ route: { page, param }, back: [...back.slice(-40), route], forward: [], palette: false });
    useSettings.getState().setLastPage(page);
  },
  goBack: () => {
    const { back, route, forward } = get();
    const prev = back[back.length - 1];
    if (prev) set({ route: prev, back: back.slice(0, -1), forward: [route, ...forward] });
  },
  goForward: () => {
    const { back, route, forward } = get();
    const next = forward[0];
    if (next) set({ route: next, back: [...back, route], forward: forward.slice(1) });
  },
  setPalette: (palette) => set({ palette }),
  setNotifications: (notifications) => set({ notifications }),
  setOnline: (online) => set({ online }),
}));

export function useResolvedTheme(): 'light' | 'dark' {
  const theme = useSettings((s) => s.theme);
  if (theme !== 'system') return theme;
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

export const isFounder = (role: Role) => role !== 'Staff';
