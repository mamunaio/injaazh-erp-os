import Link from 'next/link';
import AuthShell from '@/components/auth/AuthShell';
import { primaryButton } from '@/components/ui/page';

export default function WelcomeClient() {
  return (
    <AuthShell title="Injaazh ERP" note="Leads, projects, clients and money in one place." footer="No account yet? Ask your administrator to create one for you.">
      <Link href="/login" className={`${primaryButton} w-full`}>Sign in</Link>
    </AuthShell>
  );
}
