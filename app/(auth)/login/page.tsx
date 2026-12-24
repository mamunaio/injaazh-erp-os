'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { loginUser, verifyTwoFactorLogin } from '@/app/actions/authActions';
import AuthShell from '@/components/auth/AuthShell';
import CodeField from '@/components/auth/CodeField';
import { EmailField, FormError, PasswordField, SubmitButton } from '@/components/auth/fields';
import { notify } from '@/lib/notify';

const OFFLINE = 'The server could not be reached. Check your connection and try again.';

export default function LoginPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [remember, setRemember] = useState(true);
  /** Set once the password is right and the account also asks for a code. */
  const [tempToken, setTempToken] = useState('');
  const [code, setCode] = useState('');

  const open = (message: string) => {
    notify.login(message);
    // Stays busy on purpose: the dashboard is on its way.
    router.push('/dashboard');
  };

  const fail = (message: string) => {
    setError(message);
    setBusy(false);
  };

  const signIn = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    const result = await loginUser(formData).catch(() => null);
    if (!result) return fail(OFFLINE);
    if ('requires2FA' in result && result.requires2FA) {
      setTempToken(result.tempToken);
      return setBusy(false);
    }
    if (!result.success) return fail(result.message || 'Login failed');
    open(result.message || 'Welcome back!');
  };

  const verify = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (code.length !== 6) return setError('Enter all 6 digits of the code');
    setBusy(true);
    setError('');
    const result = await verifyTwoFactorLogin(tempToken, code, remember).catch(() => null);
    if (!result) return fail(OFFLINE);
    if (!result.success) return fail(result.message || 'Invalid 2FA code');
    open(result.message || 'Login successful');
  };

  const startOver = () => {
    setTempToken('');
    setCode('');
    setError('');
  };

  if (tempToken) {
    return (
      <AuthShell
        title="Enter your code"
        note="Open your authenticator app and type the 6-digit code for Injaazh. It changes every 30 seconds."
        footer={<button type="button" onClick={startOver} className="min-h-11 font-semibold text-brand-ink hover:underline">Sign in with another account</button>}
      >
        <form onSubmit={verify} className="space-y-5" noValidate>
          <FormError>{error}</FormError>
          <CodeField value={code} onChange={(v) => { setCode(v); setError(''); }} invalid={!!error} />
          <SubmitButton busy={busy} busyLabel="Checking the code">Verify and sign in</SubmitButton>
        </form>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Sign in"
      note="Use your work email and password."
      footer="No account yet? Ask your administrator to create one for you."
    >
      <form onSubmit={signIn} className="space-y-5">
        <FormError>{error}</FormError>
        <EmailField />
        <PasswordField
          autoComplete="current-password"
          aside={<Link href="/forgot-password" className="text-xs font-semibold text-brand-ink hover:underline">Forgot password?</Link>}
        />
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-xs text-primary">
          <input type="checkbox" name="rememberMe" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="h-5 w-5 shrink-0" />
          Keep me signed in for 30 days
        </label>
        <SubmitButton busy={busy} busyLabel="Signing in">Sign in</SubmitButton>
      </form>
    </AuthShell>
  );
}
