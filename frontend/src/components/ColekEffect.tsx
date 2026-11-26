import React from 'react';
import { BellRing } from 'lucide-react';
import { Language } from '../types';
import { TRANSLATIONS } from '../i18n';

interface ColekWrapperProps {
  isDicolek: boolean;
  lastColekInfo: { sender: string; target: string } | null;
  lang: Language;
  children: React.ReactNode;
}

export const ColekEffectWrapper: React.FC<ColekWrapperProps> = ({
  isDicolek,
  lastColekInfo,
  lang,
  children,
}) => {
  const t = TRANSLATIONS[lang];
  return (
    <div
      className={`relative flex-1 flex flex-col min-w-0 min-h-0 ${
        isDicolek ? 'animate-colek' : ''
      }`}
    >
      {isDicolek && lastColekInfo && (
        <div
          role="status"
          aria-live="assertive"
          className="absolute top-12 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 px-3.5 py-1.5 bg-amber-500 text-white text-xs font-semibold rounded-md shadow-sm pointer-events-none whitespace-nowrap"
        >
          <BellRing className="w-3.5 h-3.5 shrink-0" />
          <span>{t.colekSentBanner.replace('{target}', lastColekInfo.target)}</span>
        </div>
      )}
      {children}
    </div>
  );
};

interface ColekButtonProps {
  onColek: () => void;
  disabled?: boolean;
  cooldownSec?: number;
  targetName: string;
  lang: Language;
}

export const ColekButton: React.FC<ColekButtonProps> = ({
  onColek,
  disabled = false,
  cooldownSec = 0,
  targetName,
  lang,
}) => {
  const t = TRANSLATIONS[lang];
  return (
    <button
      type="button"
      onClick={onColek}
      disabled={disabled || cooldownSec > 0}
      title={t.colekTitle.replace('{target}', targetName)}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-amber-600 ${
        cooldownSec > 0
          ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-700 cursor-not-allowed'
          : 'bg-amber-50 dark:bg-amber-950/60 text-amber-800 dark:text-amber-200 border-amber-300 dark:border-amber-700 hover:bg-amber-100 dark:hover:bg-amber-900/60 active:bg-amber-200'
      }`}
    >
      <BellRing className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
      <span>{cooldownSec > 0 ? `COLEK (${cooldownSec}s)` : 'COLEK!'}</span>
    </button>
  );
};
