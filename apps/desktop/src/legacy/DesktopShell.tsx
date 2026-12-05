import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import './desktop-shell.css';

export type DeskItem = { key: string; label: string; icon: LucideIcon; disabled?: boolean };

export function DesktopShell({ name, context, items, selected, onSelect, children }: {
  name: string;
  context: string;
  items: DeskItem[];
  selected: string;
  onSelect: (key: string) => void;
  children: ReactNode;
}) {
  return <section className="dashboard desktop-shell">
    <aside className="desktop-rail">
      <div className="desktop-identity">
        <span className="desktop-mark"><img src="/brand/mark-light.svg" alt="" /></span>
        <div><strong>{name}</strong><small>{context}</small></div>
      </div>
      <nav aria-label="Workspace navigation">
        {items.map(({ key, label, icon: Icon, disabled }) => <button key={key} type="button"
          aria-current={selected === key ? 'page' : undefined} onClick={() => onSelect(key)} disabled={disabled}>
          <Icon size={17} /><span>{label}</span>
        </button>)}
      </nav>
    </aside>
    <div className="desktop-content">{children}</div>
  </section>;
}
