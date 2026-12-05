import { create } from 'zustand';
import { previewEnabled } from './flags';
import type { Member, Session } from './store';

type SessionStore = {
  session: Session | null;
  signOut: () => void;
  locked: boolean;
  start: (session: Session, signOut: () => void) => void;
  end: () => void;
  setLocked: (locked: boolean) => void;
  /** Development preview only — switches the previewed account. Never available in release builds. */
  previewAs: (member: Member) => void;
};

export const useSession = create<SessionStore>()((set, get) => ({
  session: null,
  signOut: () => undefined,
  locked: false,
  start: (session, signOut) => set({ session, signOut, locked: false }),
  end: () => set({ session: null, locked: false }),
  setLocked: (locked) => set({ locked }),
  previewAs: (member) => {
    if (!previewEnabled) return;
    const s = get().session;
    if (s?.source !== 'preview') return;
    sessionStorage.setItem('ascelstack.preview.member', member.id);
    set({ session: { member, source: 'preview' } });
  },
}));

export function useMember() {
  return useSession((s) => s.session!.member);
}

export const useIsLive = () => useSession((s) => s.session?.source === 'live');
