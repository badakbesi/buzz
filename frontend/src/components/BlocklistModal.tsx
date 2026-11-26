import React, { useState, useEffect } from 'react';
import { ShieldAlert, Unlock, VolumeX, Volume2, X, Ban, UserX } from 'lucide-react';
import { Contact, Language } from '../types';
import { TRANSLATIONS } from '../i18n';

interface BlocklistModalProps {
  isOpen: boolean;
  contacts: Contact[];
  lang: Language;
  onClose: () => void;
  onUnblockPermanent: (contactId: string) => void;
  onUnignoreSession: (contactId: string) => void;
  onBlockByHandle: (handle: string) => void;
}

export const BlocklistModal: React.FC<BlocklistModalProps> = ({
  isOpen,
  contacts,
  lang,
  onClose,
  onUnblockPermanent,
  onUnignoreSession,
  onBlockByHandle,
}) => {
  const t = TRANSLATIONS[lang];
  const [newBlockHandle, setNewBlockHandle] = useState('');

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const permanentlyBlocked = contacts.filter((c) => c.isBlocked);
  const sessionIgnored = contacts.filter((c) => c.isIgnored && !c.isBlocked);

  const handleAddBlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBlockHandle.trim()) return;
    onBlockByHandle(newBlockHandle.trim());
    setNewBlockHandle('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 select-none"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="blocklist-modal-title"
        className="w-full max-w-lg bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-lg shadow-xl overflow-hidden flex flex-col max-h-[85vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-[#F8FAFC] dark:bg-slate-950 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#0284C7] dark:text-sky-400" />
            <h2
              id="blocklist-modal-title"
              className="text-xs font-bold text-[#0F172A] dark:text-slate-100"
            >
              {t.blocklistModalTitle}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="p-1 rounded text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {/* Quick Block by Handle Form */}
          <form onSubmit={handleAddBlock} className="flex items-center gap-2">
            <input
              type="text"
              value={newBlockHandle}
              onChange={(e) => setNewBlockHandle(e.target.value)}
              placeholder={t.blockHandlePlaceholder}
              className="flex-1 px-3 py-1.5 text-xs font-mono bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-[#0F172A] dark:text-slate-100 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7]"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md cursor-pointer whitespace-nowrap"
            >
              <Ban className="w-3.5 h-3.5" />
              <span>{t.blockPermanentBtn}</span>
            </button>
          </form>

          {/* Section 1: Permanent Blocklist */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-1.5">
                <UserX className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
                <span>
                  {t.permanentBlocklistHeader} ({permanentlyBlocked.length})
                </span>
              </span>
              <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                {t.permanentBlocklistDesc}
              </span>
            </div>

            {permanentlyBlocked.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-[#E2E8F0] dark:border-slate-800 rounded-lg overflow-hidden">
                {permanentlyBlocked.map((user) => (
                  <div
                    key={user.id}
                    className="p-2.5 bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        style={{
                          backgroundColor: user.pastelBg,
                          color: user.pastelText,
                          borderColor: user.pastelBorder,
                        }}
                        className="w-8 h-8 rounded border flex items-center justify-center font-bold text-xs shrink-0"
                      >
                        {user.avatarInitials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold font-mono text-[#0F172A] dark:text-slate-100 truncate">
                          @{user.username}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                          {t.blockedOnDate} {user.blockedAt || '14 Nov 2026'}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onUnblockPermanent(user.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-[#0284C7] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 border border-sky-200 dark:border-sky-800 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Unlock className="w-3 h-3" />
                      <span>{t.unblockBtn}</span>
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3 bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-xs text-[#64748B] dark:text-slate-400 text-center">
                {t.noPermanentBlocked}
              </div>
            )}
          </div>

          {/* Section 2: Session Ignored */}
          <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-1.5">
                <VolumeX className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>
                  {t.sessionIgnoredHeader} ({sessionIgnored.length})
                </span>
              </span>
              <span className="text-[11px] text-[#64748B] dark:text-slate-400">
                {t.sessionIgnoredDesc}
              </span>
            </div>

            {sessionIgnored.length > 0 ? (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-[#E2E8F0] dark:border-slate-800 rounded-lg overflow-hidden">
                {sessionIgnored.map((user) => (
                  <div
                    key={user.id}
                    className="p-2.5 bg-white dark:bg-slate-900 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        style={{
                          backgroundColor: user.pastelBg,
                          color: user.pastelText,
                          borderColor: user.pastelBorder,
                        }}
                        className="w-8 h-8 rounded border flex items-center justify-center font-bold text-xs shrink-0"
                      >
                        {user.avatarInitials}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold font-mono text-[#0F172A] dark:text-slate-100 truncate">
                          @{user.username}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                          {t.sessionIgnoredStatus}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onUnignoreSession(user.id)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 hover:bg-emerald-100 border border-emerald-200 dark:border-emerald-800 rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Volume2 className="w-3 h-3" />
                      <span>{t.restoreSessionBtn}</span>
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <div className="p-3 bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md text-xs text-[#64748B] dark:text-slate-400 text-center">
                {t.noSessionIgnored}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-[#F8FAFC] dark:bg-slate-950 border-t border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between text-[11px] text-[#64748B] dark:text-slate-400 shrink-0">
          <span>{t.blocklistFooterTip}</span>
          <button
            type="button"
            onClick={onClose}
            className="px-3 py-1 text-xs font-semibold text-[#0F172A] dark:text-slate-100 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 rounded hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            {t.done}
          </button>
        </div>
      </div>
    </div>
  );
};
