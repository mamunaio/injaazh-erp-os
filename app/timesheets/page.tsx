import { getCurrentUser } from '@/app/actions/authActions';
import { getTimeLogs, getTimesheetKPIs, getProjectRatesAndList } from '@/app/actions/timesheetActions';
import { redirect } from 'next/navigation';
import { pictureStore } from '@/lib/workTimer/pictureStore';
import TimesheetsClient from './TimesheetsClient';

export const metadata = {
  title: 'Timesheets | Injaazh ERP OS',
  description: 'Track, review, and manage your logged hours.',
};

export default async function TimesheetsPage() {
  const userRes = await getCurrentUser();
  if (!userRes.success || !userRes.data) {
    redirect('/login');
  }

  const [logsRes, kpisRes, projectRatesRes] = await Promise.all([
    getTimeLogs(),
    getTimesheetKPIs(),
    getProjectRatesAndList(),
  ]);

  return (
    <TimesheetsClient 
      screenshots={!!pictureStore()}
      user={userRes.data} 
      initialLogs={logsRes.success ? logsRes.data : []} 
      initialKpis={kpisRes.success ? kpisRes.data : null} 
      initialProjectRates={projectRatesRes.success ? projectRatesRes.data : { projects: [], rates: {} }}
    />
  );
}
