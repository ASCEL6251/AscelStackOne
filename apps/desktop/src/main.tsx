import { StrictMode, Suspense, lazy, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { invoke, isTauri } from '@tauri-apps/api/core';
import '@fontsource-variable/inter';
import './app/app.css';
import { AppShell } from './app/Shell';
import { LiveAuth, PreviewAuth } from './app/Auth';
import { useResolvedTheme, useSettings } from './app/store';
import { previewEnabled } from './app/flags';

const LocalEdition = lazy(() => import('./legacy/LocalEdition'));

/** Applies every appearance preference from Settings to the document root — instant, no reload. */
function useAppearance() {
  const s = useSettings();
  const resolved = useResolvedTheme();
  const [, force] = useState(0);
  useEffect(() => {
    if (s.theme !== 'system') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const on = () => force((n) => n + 1);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [s.theme]);
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = resolved;
    root.dataset.resolved = resolved;
    root.dataset.accent = s.accent;
    root.dataset.density = s.density;
    root.dataset.radius = s.radius;
    root.dataset.stripes = String(s.tableStripes);
    root.dataset.motion = s.reduceMotion ? 'reduce' : 'full';
    root.style.fontSize = s.fontSize + 'px';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', resolved === 'dark' ? '#16171a' : '#ffffff');
  }, [resolved, s.accent, s.density, s.radius, s.fontSize, s.tableStripes, s.reduceMotion]);
}

function App() {
  useAppearance();
  const [mode, setMode] = useState<'detecting' | 'local' | 'live' | 'preview'>(isTauri() ? 'detecting' : 'preview');
  useEffect(() => {
    if (!isTauri()) return;
    invoke<boolean>('local_available').catch(() => false).then((local) => setMode(local ? 'local' : 'live'));
  }, []);
  if (mode === 'detecting') return null;
  if (mode === 'local') return <Suspense fallback={null}><LocalEdition /></Suspense>;
  if (mode === 'live') return <LiveAuth onPreview={previewEnabled ? () => setMode('preview') : undefined}><AppShell /></LiveAuth>;
  return <PreviewAuth onBack={isTauri() ? () => setMode('live') : undefined}><AppShell /></PreviewAuth>;
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
