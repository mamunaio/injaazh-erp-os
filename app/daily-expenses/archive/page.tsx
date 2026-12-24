import { Metadata } from 'next';
import DailyExpensesClient from '../DailyExpensesClient';
import { getDailyExpenses } from '@/app/actions/dailyExpenseActions';
import { getPersonalLoans } from '@/app/actions/loanActions';
import { getCurrentUser } from '@/app/actions/authActions';
import { redirect } from 'next/navigation';

export const metadata: Metadata = {
  title: 'Expense Archive & History | Injaazh ERP',
  description: 'Historical archive of operational expenses older than 7 days',
};

export const dynamic = 'force-dynamic';

export default async function DailyExpensesArchivePage() {
  const result = await getCurrentUser();
  const dbUser = result.success ? result.data : null;
  
  if (!dbUser || dbUser.role !== 'owner') {
    redirect('/dashboard');
  }

  const [expenses, loansRes] = await Promise.all([getDailyExpenses(), getPersonalLoans()]);
  const loans = loansRes.success ? loansRes.data : [];

  return (
    <DailyExpensesClient 
      initialExpenses={expenses} 
      initialLoans={loans} 
      defaultTab="archive" 
    />
  );
}
