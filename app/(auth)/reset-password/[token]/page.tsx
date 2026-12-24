'use client';

import React, { use, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import toast from 'react-hot-toast';
import { resetPassword } from '@/app/actions/authActions';
import AuthShell from '@/components/auth/AuthShell';
import { FormError, PasswordField, SubmitButton } from '@/components/auth/fields';

const STRENGTH = [
  { label: 'Too short, use at least 8 characters', bar: 'bg-rose-600 dark:bg-rose-400' },
  { label: 'Weak', bar: 'bg-rose-600 dark:bg-rose-400' },
  { label: 'Fair', bar: 'bg-amber-500' },
  { label: 'Good', bar: 'bg-brand-ink' },
  { label: 'Strong', bar: 'bg-brand-ink' },
];

/** 0 to 4: long enough, then a capital letter, a digit and a sign. */
function strengthOf(password: string) {
  if (password.length < 8) return 0;
  return 1 + [/[A-Z]/, /[0-9]/, /[^A-Za-z0-9]/].filter((rule) => rule.test(password)).length;
}

export default function ResetPasswordPage({ params }: { params: Promise<{ token: string }> }) {
  const router = useRouter();
  const { token } = use(params);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [password, setPassword] = useState('');
  const strength = strengthOf(password);

  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    const result = await resetPassword(formData, token).catch(() => null);
    if (result?.success) {
      toast.success(result.message || 'Password reset successful!');
      return router.push('/login');
    }
    setBusy(false);
    setError(result?.message || 'The password could not be saved. Check your connection and try again.');
  };

  return (
    <AuthShell
      title="Set a new password"
      note="You will be signed out on your other devices."
      footer={
        <Link href="/login" className="inline-flex min-h-11 items-center gap-2 font-semibold text-brand-ink hover:underline">
          <ArrowLeft className="h-4 w-4" /> Back to sign in
        </Link>
      }
    >
      <form onSubmit={submit} className="space-y-5">
        <FormError>{error}</FormError>
        <PasswordField label="New password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)}>
          <div className="mt-2.5 grid grid-cols-4 gap-1.5" aria-hidden="true">
            {[1, 2, 3, 4].map((step) => (
              <span key={step} className={`h-1.5 rounded-full ${password && step <= Math.max(strength, 1) ? STRENGTH[strength].bar : 'bg-surface-elevated'}`} />
            ))}
          </div>
          <p aria-live="polite" className="mt-1.5 text-xs text-secondary">
            {password ? STRENGTH[strength].label : 'At least 8 characters. Capitals, digits and signs make it stronger.'}
          </p>
        </PasswordField>
        <PasswordField label="Repeat the new password" name="confirmPassword" autoComplete="new-password" />
        <SubmitButton busy={busy} busyLabel="Saving">Save the new password</SubmitButton>
      </form>
    </AuthShell>
  );
}
