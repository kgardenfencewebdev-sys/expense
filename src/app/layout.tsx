import type { Metadata } from 'next';
import './globals.css';
import { LanguageProvider } from '@/components/LanguageProvider';
import { getCurrentUser } from '@/lib/auth';

export const metadata: Metadata = {
  title: 'สแกนบิล จดค่าใช้จ่าย · Scan & Track Expenses',
  description: 'บันทึกค่าใช้จ่ายง่ายๆ แค่สแกนบิล',
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return (
    <html lang={user?.locale ?? 'th'}>
      <head>
        <link
          href="https://fonts.googleapis.com/css2?family=Sarabun:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <LanguageProvider initial={(user?.locale as 'th' | 'en') ?? 'th'}>
          {children}
        </LanguageProvider>
      </body>
    </html>
  );
}
