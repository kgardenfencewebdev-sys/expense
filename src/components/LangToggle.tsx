'use client';

import { useI18n } from './LanguageProvider';

export function LangToggle() {
  const { locale, setLocale } = useI18n();
  return (
    <div className="inline-flex overflow-hidden rounded-lg border border-slate-300 text-xs font-semibold">
      <button
        onClick={() => setLocale('th')}
        className={locale === 'th' ? 'bg-brand-500 px-3 py-1.5 text-white' : 'bg-white px-3 py-1.5 text-slate-600'}
      >
        ไทย
      </button>
      <button
        onClick={() => setLocale('en')}
        className={locale === 'en' ? 'bg-brand-500 px-3 py-1.5 text-white' : 'bg-white px-3 py-1.5 text-slate-600'}
      >
        EN
      </button>
    </div>
  );
}
