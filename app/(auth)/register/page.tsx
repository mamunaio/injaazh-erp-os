import { redirect } from 'next/navigation';

// Public self-registration is disabled; accounts are created by an administrator.
export default function RegisterPage() {
  redirect('/login');
}
