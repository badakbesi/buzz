import React, { useEffect, useRef } from 'react';
import {
  MessageSquare,
  AtSign,
  UserPlus,
  VolumeX,
  Volume2,
  Ban,
  MapPin,
  Terminal,
  UserCheck,
  Unlock,
} from 'lucide-react';
import { Contact, Language } from '../types';
import { getPresenceDotColor, getPresenceLabel } from './ChatTabs';
import { TRANSLATIONS, translateGroup } from '../i18n';

interface UserPopoverProps {
  contact: Contact;
  position: { x: number; y: number };
  lang: Language;
  onClose: () => void;
  onStartPrivateChat: (contact: Contact) => void;
  onMentionUser: (username: string) => void;
  onAddToContacts: (contact: Contact) => void;
  onViewProfile: (contact: Contact) => void;
  onToggleIgnoreSession: (contactId: string) => void;
  onToggleBlockPermanent: (contactId: string) => void;
}

export const UserPopover: React.FC<UserPopoverProps> = ({
  contact,
  position,
  lang,
  onClose,
  onStartPrivateChat,
  onMentionUser,
  onAddToContacts,
  onViewProfile,
  onToggleIgnoreSession,
  onToggleBlockPermanent,
}) => {
  const t = TRANSLATIONS[lang];
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [onClose]);

  const safeLeft =
    typeof window !== 'undefined'
      ? Math.min(Math.max(12, position.x), window.innerWidth - 280)
      : position.x;
  const safeTop =
    typeof window !== 'undefined'
      ? Math.min(Math.max(12, position.y), window.innerHeight - 360)
      : position.y;

  return (
    <div
      ref={popoverRef}
      style={{ left: `${safeLeft}px`, top: `${safeTop}px` }}
      role="dialog"
      aria-label={`@${contact.username}`}
      className="fixed z-50 w-[268px] bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-lg shadow-lg p-3.5 text-[#0F172A] dark:text-slate-100 select-none"
    >
      {/* Header info */}
      <div className="flex items-start gap-2.5 pb-2.5 border-b border-slate-100 dark:border-slate-800">
        <div className="relative shrink-0">
          <div
            style={{
              backgroundColor: contact.pastelBg,
              color: contact.pastelText,
              borderColor: contact.pastelBorder,
            }}
            className="w-9 h-9 rounded-md border flex items-center justify-center font-bold text-xs"
          >
            {contact.avatarInitials}
          </div>
          <span
            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${getPresenceDotColor(
              contact.status
            )}`}
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-bold font-mono text-[#0F172A] dark:text-slate-100 truncate">
              @{contact.username}
            </p>
            <span className="text-[11px] font-mono text-[#64748B] dark:text-slate-400 shrink-0">
              {contact.pingMs > 0 ? `${contact.pingMs}ms` : 'off'}
            </span>
          </div>
          <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
            {contact.displayName}
          </p>
          <p className="text-[11px] text-[#0F172A] dark:text-slate-200 mt-0.5">
            {getPresenceLabel(contact.status, lang)} · {translateGroup(contact.group, lang)}
          </p>
        </div>
      </div>

      {/* Status message & technical metadata */}
      <div className="py-2 border-b border-slate-100 dark:border-slate-800 space-y-1">
        <p className="text-xs text-[#0F172A] dark:text-slate-200 italic line-clamp-2">
          "{contact.statusMessage}"
        </p>
        {contact.personalNote && (
          <p className="text-[11px] text-[#0284C7] dark:text-sky-400 truncate">
            📌 {contact.personalNote}
          </p>
        )}
        <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-slate-400">
          <MapPin className="w-3 h-3 shrink-0 text-slate-400" />
          <span className="truncate">
            {contact.cityTag} · {contact.interestTag}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-[11px] text-[#64748B] dark:text-slate-400">
          <Terminal className="w-3 h-3 shrink-0 text-slate-400" />
          <span className="truncate font-mono text-[10px]">{contact.clientInfo}</span>
        </div>
      </div>

      {/* 5 Action Buttons */}
      <div className="pt-2.5 flex flex-col gap-1.5">
        {contact.id !== 'me' ? (
          <>
            {/* 1. Kirim Pesan Pribadi (PM) */}
            <button
              type="button"
              onClick={() => {
                onStartPrivateChat(contact);
                onClose();
              }}
              disabled={contact.isBlocked}
              className={`w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                contact.isBlocked
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                  : 'bg-[#0284C7] hover:bg-[#0369A1] text-white'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span>{t.sendPmBtn}</span>
            </button>

            {/* 2. Sebut (@Mention) */}
            <button
              type="button"
              onClick={() => {
                onMentionUser(contact.username);
                onClose();
              }}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] dark:text-slate-200 bg-[#F8FAFC] dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-[#E2E8F0] dark:border-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              <AtSign className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0" />
              <span>{t.mentionUserBtn.replace('{user}', contact.username)}</span>
            </button>

            {/* 3. Tambah ke Kontak / Lihat WHOIS */}
            <button
              type="button"
              onClick={() => {
                if (!contact.isFriend) {
                  onAddToContacts(contact);
                } else {
                  onViewProfile(contact);
                }
                onClose();
              }}
              className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] dark:text-slate-200 bg-[#F8FAFC] dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 border border-[#E2E8F0] dark:border-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
            >
              {contact.isFriend ? (
                <>
                  <UserCheck className="w-3.5 h-3.5 text-[#10B981] shrink-0" />
                  <span>
                    {t.inContactsWhois.replace('{group}', translateGroup(contact.group, lang))}
                  </span>
                </>
              ) : (
                <>
                  <UserPlus className="w-3.5 h-3.5 text-[#0284C7] dark:text-sky-400 shrink-0" />
                  <span>{t.addToContactsBtn}</span>
                </>
              )}
            </button>

            {/* 4. Senyapkan Sesi Ini (Ignore) */}
            <button
              type="button"
              onClick={() => {
                onToggleIgnoreSession(contact.id);
                onClose();
              }}
              className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                contact.isIgnored
                  ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100'
                  : 'bg-[#F8FAFC] dark:bg-slate-800 text-amber-800 dark:text-amber-300 border-[#E2E8F0] dark:border-slate-700 hover:bg-amber-50 dark:hover:bg-amber-950/40'
              }`}
            >
              {contact.isIgnored ? (
                <>
                  <Volume2 className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.unignoreSessionBtn}</span>
                </>
              ) : (
                <>
                  <VolumeX className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.ignoreSessionBtn}</span>
                </>
              )}
            </button>

            {/* 5. Blokir Permanen */}
            <button
              type="button"
              onClick={() => {
                onToggleBlockPermanent(contact.id);
                onClose();
              }}
              className={`w-full flex items-center justify-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                contact.isBlocked
                  ? 'bg-sky-50 dark:bg-sky-950/60 text-[#0284C7] dark:text-sky-300 border-sky-200 dark:border-sky-800 hover:bg-sky-100'
                  : 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 border-[#E2E8F0] dark:border-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40'
              }`}
            >
              {contact.isBlocked ? (
                <>
                  <Unlock className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.unblockPermanentBtn}</span>
                </>
              ) : (
                <>
                  <Ban className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.blockPermanentBtn}</span>
                </>
              )}
            </button>
          </>
        ) : (
          <button
            type="button"
            onClick={() => {
              onViewProfile(contact);
              onClose();
            }}
            className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] dark:text-slate-200 bg-[#F8FAFC] dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 border border-[#E2E8F0] dark:border-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <UserCheck className="w-3.5 h-3.5 shrink-0" />
            <span>{t.viewMyWhoisBtn}</span>
          </button>
        )}
      </div>
    </div>
  );
};
