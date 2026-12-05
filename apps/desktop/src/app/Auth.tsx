import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { previewEnabled } from './flags';
import { ArrowLeft, FlaskConical, KeyRound, LaptopMinimal, LockKeyhole, ShieldCheck } from 'lucide-react';
import { errorMessage, liveApi, type LiveMember } from '../liveApi';
import { previewMembers } from './data';
import { useSession } from './session';
import { useSettings, type Member } from './store';
import { Button, cx } from './ui';

/** Converts the Worker's member record into the app's member shape. */
function fromLive(m: LiveMember): Member {
  return { id: m.id, name: m.name, role: m.role, email: '', title: m.role === 'Staff' ? 'Staff' : m.role };
}

function GoogleMark() {
  return <svg width="16" height="16" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>;
}

function AuthLayout({ children }: { children: ReactNode }) {
  return <div className="auth" data-tauri-drag-region>
    <div className="auth-drag" data-tauri-drag-region />
    <section className="auth-panel">
      <div className="auth-brand"><img src="/brand/mark.svg" alt="" className="logo-light" /><img src="/brand/mark-light.svg" alt="" className="logo-dark" /><span>AscelStack <b>One</b></span></div>
      <div className="auth-body">{children}</div>
      <p className="auth-foot"><LockKeyhole size={12} /> Founders and invited staff only · Public registration is disabled</p>
    </section>
    <aside className="auth-aside" aria-hidden="true">
      <div className="aside-inner">
        <p className="eyebrow-sm">ASCELSTACK ONE</p>
        <h2>Run the whole company from one calm, offline-ready workspace.</h2>
        <ul>
          <li><ShieldCheck size={14} />Device-bound access, approved by a founder</li>
          <li><KeyRound size={14} />Google sign-in through Clerk in your system browser</li>
          <li><LaptopMinimal size={14} />Encrypted local data with durable cloud sync</li>
        </ul>
        <div className="aside-preview">
          <div className="ap-row"><span>Revenue · Dec</span><b>₹10.86 L</b><em>+6.1%</em></div>
          <div className="ap-bars">{[38, 52, 45, 70, 61, 84, 77, 92, 80, 100, 88, 96].map((h, i) => <i key={i} style={{ height: h + '%' }} />)}</div>
          <div className="ap-row"><span>Pending approvals</span><b>5</b></div>
        </div>
      </div>
    </aside>
  </div>;
}

/* ───────────── Live: Clerk Google sign-in via Worker + Supabase (device handoff) ───────────── */
export function LiveAuth({ children, onPreview }: { children: ReactNode; onPreview?: () => void }) {
  const session = useSession((s) => s.session);
  const [label, setLabel] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [approval, setApproval] = useState(false);
  const [notice, setNotice] = useState('');
  const cancelled = useRef(false);
  const browserApproved = useRef(false);

  function startSession(member: LiveMember) {
    useSession.getState().start({ member: fromLive(member), source: 'live' }, () => void signOut());
  }

  useEffect(() => {
    let mounted = true;
    liveApi.member().then(({ member }) => { if (mounted && !cancelled.current) startSession(member); }).catch(() => undefined);
    return () => { mounted = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll the browser handoff until approved and the device is enrolled.
  useEffect(() => {
    if (!code) return;
    let active = true;
    let timeout: ReturnType<typeof setTimeout>;
    async function poll() {
      try {
        if (!browserApproved.current) {
          const result = await liveApi.poll();
          if (!active || cancelled.current) return;
          setApproval(result.status === 'approval_required');
          if (result.status === 'ready') browserApproved.current = true;
        }
        if (browserApproved.current) {
          const { member } = await liveApi.member();
          if (!active || cancelled.current) return;
          setCode(''); setNotice(''); startSession(member);
          return;
        }
        setNotice('');
      } catch (error) {
        if (!active || cancelled.current) return;
        setNotice(errorMessage(error));
        if (['expired', 'permission_denied', 'sign_in_required'].includes(String(error))) { setCode(''); return; }
        if (error === 'rate_limited') { timeout = setTimeout(poll, 60_000); return; }
      }
      if (active) timeout = setTimeout(poll, 5000);
    }
    timeout = setTimeout(poll, 2000);
    return () => { active = false; clearTimeout(timeout); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  // While signed in: revalidate membership/device every minute; end session on idle beyond the lock window.
  useEffect(() => {
    if (!session) return;
    let active = true;
    let lastActive = Date.now();
    const idleLimit = () => Math.min(10, useSettings.getState().lockMinutes) * 60_000;
    const lockIfIdle = () => {
      if (!active || Date.now() - lastActive < idleLimit()) return false;
      cancelled.current = true;
      useSession.getState().end();
      setNotice('Workspace locked after inactivity. Sign in again to continue.');
      void liveApi.signOut().catch(() => undefined);
      return true;
    };
    const mark = () => { if (!lockIfIdle()) lastActive = Date.now(); };
    window.addEventListener('pointerdown', mark); window.addEventListener('keydown', mark); window.addEventListener('focus', lockIfIdle);
    const interval = setInterval(() => {
      if (lockIfIdle()) return;
      liveApi.member().then(({ member }) => {
        const cur = useSession.getState().session?.member;
        if (active && cur && (cur.id !== member.id || cur.role !== member.role || cur.name !== member.name)) startSession(member);
      }).catch((error) => {
        if (active && error === 'sign_in_required') { useSession.getState().end(); setNotice(errorMessage('sign_in_required')); }
      });
    }, 60_000);
    return () => { active = false; clearInterval(interval); window.removeEventListener('pointerdown', mark); window.removeEventListener('keydown', mark); window.removeEventListener('focus', lockIfIdle); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session?.member.id]);

  async function begin(event: FormEvent) {
    event.preventDefault();
    setBusy(true); setNotice(''); setApproval(false);
    cancelled.current = false; browserApproved.current = false;
    try {
      const result = await liveApi.begin(label.trim());
      if (!cancelled.current) setCode(result.code);
    } catch (error) { setNotice(errorMessage(error)); } finally { setBusy(false); }
  }

  async function signOut() {
    cancelled.current = true;
    useSession.getState().end();
    setCode(''); setNotice('');
    try { await liveApi.signOut(); } catch (error) { setNotice(errorMessage(error)); }
  }

  if (session) return <>{children}</>;

  return <AuthLayout>
    <h1>Sign in to AscelStack One</h1>
    {code ? <div className="challenge">
      <p className="muted" role="status">{approval
        ? 'Signed in. A founder must approve this device before it can open the workspace. This screen continues automatically.'
        : 'Your browser opened Google sign-in. Confirm this code matches the one shown in the browser, then approve.'}</p>
      <code className="code">{code}</code>
      <div className={cx('steps', approval && 'two')}><span className="done">Browser opened</span><span className={approval ? 'done' : 'now'}>Google account verified</span><span className={approval ? 'now' : ''}>Device approved</span></div>
      <Button onClick={() => void signOut()}>Cancel sign-in</Button>
    </div> : <form onSubmit={begin} className="auth-form">
      <p className="muted">Use your invited Google account. Sign-in opens in your system browser and hands back a one-time session to this device.</p>
      <label className="field-row"><span className="field-label">Device name</span>
        <input className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="e.g. Office MacBook" maxLength={80} required disabled={busy} /></label>
      <Button variant="primary" className="btn-google" type="submit" disabled={busy || !label.trim()}><GoogleMark />{busy ? 'Opening browser…' : 'Continue with Google'}</Button>
      <p className="hint"><ShieldCheck size={12} /> New devices need approval from a founder.</p>
    </form>}
    {notice && <p className="auth-notice" role="alert">{notice}</p>}
    {previewEnabled && onPreview && !code && <div className="dev-box">
      <p><FlaskConical size={13} /> <b>Preview build</b> — sample data, not connected to the server.</p>
      <Button onClick={onPreview}>Open with a sample account</Button>
    </div>}
  </AuthLayout>;
}

/* ───────────── Browser preview (Vite dev) ───────────── */
const previewKey = 'ascelstack.preview.member';

export function PreviewAuth({ children, onBack }: { children: ReactNode; onBack?: () => void }) {
  const session = useSession((s) => s.session);
  const [step, setStep] = useState<'start' | 'choose'>(onBack ? 'choose' : 'start');
  const [chosen, setChosen] = useState(previewMembers[0].id);

  function enter(member: Member) {
    sessionStorage.setItem(previewKey, member.id);
    useSession.getState().start({ member, source: 'preview' }, () => { sessionStorage.removeItem(previewKey); useSession.getState().end(); if (onBack) onBack(); else setStep('start'); });
  }

  useEffect(() => {
    if (!previewEnabled) return;
    const saved = previewMembers.find((m) => m.id === sessionStorage.getItem(previewKey));
    if (saved && !useSession.getState().session) enter(saved);
  }, []);

  if (session) return <>{children}</>;

  return <AuthLayout>
    {step === 'start' ? <>
      <h1>Sign in to AscelStack One</h1>
      <p className="muted">Use your invited Google account. Sign-in opens in your system browser and hands back a one-time session to this device.</p>
      <div className="auth-form">
        <label className="field-row"><span className="field-label">Device name</span><input className="input" defaultValue="Preview browser" disabled /></label>
        <Button variant="primary" className="btn-google" disabled title="Google sign-in runs in the desktop app"><GoogleMark />Continue with Google</Button>
        <p className="hint"><LaptopMinimal size={12} /> Google sign-in is available in the AscelStack One desktop app.</p>
      </div>
      {previewEnabled && <div className="dev-box">
        <p><FlaskConical size={13} /> <b>Development preview only</b> — not included in release builds.</p>
        <Button onClick={() => setStep('choose')}>Open with a sample account</Button>
      </div>}
    </> : <>
      <button className="link back" onClick={() => onBack ? onBack() : setStep('start')}><ArrowLeft size={13} /> Back</button>
      <h1>Choose a preview account</h1>
      <p className="muted">Sample founders and staff with realistic mock data. Switch any time from the sidebar.</p>
      <div className="role-grid" role="radiogroup" aria-label="Preview account">
        {previewMembers.map((m) => <button key={m.id} role="radio" aria-checked={chosen === m.id} className={cx('role-card', chosen === m.id && 'on')} onClick={() => setChosen(m.id)} onDoubleClick={() => enter(m)}>
          <b>{m.role}</b><span>{m.name}</span><small>{m.title}</small>
        </button>)}
      </div>
      <Button variant="primary" onClick={() => enter(previewMembers.find((m) => m.id === chosen)!)}>Open workspace</Button>
    </>}
  </AuthLayout>;
}
