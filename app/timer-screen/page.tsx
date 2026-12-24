import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/app/actions/authActions';
import ScreenWindow from './ScreenWindow';

export const metadata = { title: 'Screenshots | Injaazh ERP' };

/** The small window that holds the shared screen while the work timer runs. */
export default async function TimerScreenPage() {
  const res = await getCurrentUser();
  if (!res.success || !res.data) redirect('/login');
  if (res.data.role === 'viewer') redirect('/dashboard');
  return <ScreenWindow />;
}
