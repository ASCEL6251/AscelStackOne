// Single-user local edition (Cargo feature `local-workspace`). Kept as-is from the foundation slice;
// its stylesheet is only loaded in this lazily imported chunk so it never affects the main app.
import { useState } from 'react';
import './styles.css';
import './live.css';
import { LocalWorkspace } from './LocalWorkspace';

export default function LocalEdition() {
  const [working, setWorking] = useState(false);
  return <div className={working ? 'app workspace-app' : 'app'}>
    <LocalWorkspace showcase={null} onWorkingChange={setWorking} />
  </div>;
}
