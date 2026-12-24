import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/app/actions/authActions';
import TeamTimeClient from './TeamTimeClient';

export const metadata = { title: 'Team time | Injaazh ERP OS' };

export default async function TeamTimePage() {
  const res = await getCurrentUser();
  if (!res.success || !res.data) redirect('/login');
  if (res.data.role !== 'owner') redirect('/timesheets');
  return <TeamTimeClient />;
}
