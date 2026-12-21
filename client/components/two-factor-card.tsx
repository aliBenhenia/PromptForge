"use client";

import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { errorMessage } from '@/lib/api';
import { authService } from '@/services/auth-service';

export function TwoFactorCard() {
  const { toast } = useToast();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [setup, setSetup] = useState<{ secret: string; qrCode: string } | null>(null);
  const [asking, setAsking] = useState(false);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    authService.get2FAStatus().then((s) => setEnabled(s.is2FAEnabled)).catch(() => setEnabled(false));
  }, []);

  const run = async (action: () => Promise<void>) => {
    setBusy(true);
    try {
      await action();
    } catch (error) {
      toast({ variant: 'destructive', title: 'Error', description: errorMessage(error, 'Could not update two-factor authentication.') });
    } finally {
      setBusy(false);
    }
  };

  const start = () => run(async () => {
    if (!enabled) setSetup(await authService.setup2FA());
    setCode('');
    setAsking(true);
  });

  const confirm = () => run(async () => {
    const result = await authService.toggle2FA(!enabled, code);
    setEnabled(result.is2FAEnabled);
    setAsking(false);
    setSetup(null);
    toast({ title: 'Success', description: `Two-factor authentication is now ${result.is2FAEnabled ? 'on' : 'off'}.` });
  });

  return (
    <div className="bg-muted/50 p-4 rounded-md">
      <h3 className="font-medium mb-2">Two-Factor Authentication</h3>
      <p className="text-sm text-muted-foreground mb-4">
        Ask for a code from an authenticator app, such as Google Authenticator, each time you sign in.
      </p>
      {!asking ? (
        <Button variant="outline" onClick={start} disabled={busy || enabled === null}>
          {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {enabled ? 'Disable 2FA' : 'Enable 2FA'}
        </Button>
      ) : (
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); confirm(); }}>
          {setup && (
            <div className="space-y-3 text-sm">
              <p>1. Scan this QR code with your authenticator app.</p>
              <img src={setup.qrCode} alt="QR code for your authenticator app" width={220} height={220} className="rounded-md" />
              <p className="text-muted-foreground">
                Or type this key: <code className="break-all text-foreground">{setup.secret}</code>
              </p>
              <p>2. Enter the 6-digit code from the app.</p>
            </div>
          )}
          <Input
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="123456"
            aria-label="6-digit code"
            className="max-w-[160px] tracking-widest text-center"
          />
          <div className="flex gap-2">
            <Button type="submit" disabled={busy || code.length !== 6}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {enabled ? 'Turn off 2FA' : 'Turn on 2FA'}
            </Button>
            <Button type="button" variant="ghost" onClick={() => { setAsking(false); setSetup(null); }}>Cancel</Button>
          </div>
        </form>
      )}
    </div>
  );
}
