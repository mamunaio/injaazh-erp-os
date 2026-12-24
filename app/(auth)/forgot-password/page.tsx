'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft, MailCheck } from 'lucide-react';
import { requestPasswordReset } from '@/app/actions/authActions';
import AuthShell from '@/components/auth/AuthShell';
import { EmailField, FormError, SubmitButton } from '@/components/auth/fields';

const back = (
  <Link href="/login" className="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-ink hover:underline">
    <ArrowLeft className="h-4 w-4" /> Back to sign in
  </Link>
);

export default function ForgotPasswordPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    const result = await requestPasswordReset(formData).catch(() => null);
    setBusy(false);
    if (result?.success) setSent(true);
    else setError(result?.message || 'The link could not be sent. Check your connection and try again.');
  };

  if (sent) {
    return (
      <AuthShell title="Check your email" footer={back}>
        <div role="status" className="flex items-start gap-4 text-xs text-secondary">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand-ink"><MailCheck className="h-5 w-5" /></span>
          <p>If that email has an account, a link to set a new password is on its way. It works for 1 hour.</p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Forgot your password?" note="Enter your email and we will send you a link to set a new one." footer={back}>
      <form onSubmit={submit} className="space-y-5">
        <FormError>{error}</FormError>
        <EmailField />
        <SubmitButton busy={busy} busyLabel="Sending the link">Send the link</SubmitButton>
      </form>
    </AuthShell>
  );
}
