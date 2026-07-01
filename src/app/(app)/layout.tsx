import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { AppShell } from '@/components/AppShell';
import { CategoryProvider } from '@/components/CategoryProvider';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return (
    <CategoryProvider>
      <AppShell user={user}>{children}</AppShell>
    </CategoryProvider>
  );
}
