import { useRef, useState } from 'react';
import { LoginGate } from './components/LoginGate';
import { InvoiceWorkspace } from './components/InvoiceWorkspace';
import { AuthMode } from './utils/security';

export default function App() {
  const [authMode, setAuthMode] = useState<AuthMode>('locked');
  const [autoLockMinutes, setAutoLockMinutes] = useState(15);
  const [lockReason, setLockReason] = useState<string | undefined>(undefined);
  const ownerTokenRef = useRef<string | null>(null);

  const handleAuthenticated = (
    mode: Exclude<AuthMode, 'locked'>,
    ownerToken?: string,
    idleMinutes = 15
  ) => {
    setLockReason(undefined);
    if (mode === 'owner' && ownerToken) {
      ownerTokenRef.current = ownerToken;
      setAutoLockMinutes(idleMinutes);
      setAuthMode('owner');
    } else {
      ownerTokenRef.current = null;
      setAuthMode('demo');
    }
  };

  const handleLockStudio = (reason?: string) => {
    ownerTokenRef.current = null;
    setLockReason(reason);
    setAuthMode('locked');
  };

  if (authMode === 'locked') {
    return <LoginGate onAuthenticated={handleAuthenticated} lockReason={lockReason} />;
  }

  return (
    <InvoiceWorkspace
      authMode={authMode}
      ownerToken={ownerTokenRef.current}
      initialAutoLockMinutes={autoLockMinutes}
      onLockStudio={handleLockStudio}
    />
  );
}
