import { useSettings } from './store';

const inr = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 });
const inrExact = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', minimumFractionDigits: 2 });

/** Format integer paise. Display only — authoritative math stays in integers. */
export function money(paise: number, exact = false) {
  const rupees = Math.trunc(paise / 100);
  const rem = Math.abs(paise % 100);
  if (exact) return inrExact.format(Number(rupees + '.' + String(rem).padStart(2, '0')));
  return inr.format(rupees);
}

export function moneyShort(paise: number) {
  const rupees = paise / 100;
  if (Math.abs(rupees) >= 1_00_00_000) return '₹' + (rupees / 1_00_00_000).toFixed(2) + ' Cr';
  if (Math.abs(rupees) >= 1_00_000) return '₹' + (rupees / 1_00_000).toFixed(1) + ' L';
  if (Math.abs(rupees) >= 1000) return '₹' + (rupees / 1000).toFixed(1) + 'k';
  return '₹' + rupees.toFixed(0);
}

const short = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

export function fmtDate(iso: string) {
  if (!/^\d{4}-\d{2}-\d{2}/.test(iso)) return iso;
  const style = useSettings.getState().dateStyle;
  const [y, m, d] = iso.slice(0, 10).split('-');
  if (style === 'yyyy-mm-dd') return `${y}-${m}-${d}`;
  if (style === 'dd/mm/yyyy') return `${d}/${m}/${y}`;
  return short.format(new Date(iso.slice(0, 10) + 'T00:00:00Z'));
}

/** Percentage of integer amounts, rounded half-up to whole paise. */
export function pct(amount: number, percent: number) {
  return Math.round((amount * percent) / 100);
}

export const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();
