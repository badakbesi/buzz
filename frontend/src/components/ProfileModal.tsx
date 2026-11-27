import React, { useEffect } from 'react';
import {
  X,
  MessageSquare,
  Paperclip,
  Ban,
  CheckCircle2,
  Shield,
  Terminal,
  MapPin,
  Activity,
} from 'lucide-react';
import { Contact, PublicRoom, Language } from '../types';
import { getPresenceDotColor, getPresenceLabel } from './ChatTabs';
import { TRANSLATIONS } from '../i18n';

interface ProfileModalProps {
  contact: Contact | null;
  rooms: PublicRoom[];
  lang: Language;
  onClose: () => void;
  onStartPrivateChat: (contact: Contact) => void;
  onSendP2PFile: (contact: Contact) => void;
  onToggleIgnore: (contactId: string) => void;
}

export const ProfileModal: React.FC<ProfileModalProps> = ({
  contact,
  rooms,
  lang,
  onClose,
  onStartPrivateChat,
  onSendP2PFile,
  onToggleIgnore,
}) => {
  const t = TRANSLATIONS[lang];

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    if (contact) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [contact, onClose]);

  if (!contact) return null;

  const joinedRooms = rooms.filter((r) => r.memberIds.includes(contact.id));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-profile-title"
        className="w-full max-w-md bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-lg shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="flex items-center justify-between px-4 py-3 bg-[#F8FAFC] dark:bg-slate-950 border-b border-[#E2E8F0] dark:border-slate-800">
          <span className="text-xs font-mono font-semibold text-[#0F172A] dark:text-slate-100">
            WHOIS @{contact.username}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="p-1 rounded-md text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Main body */}
        <div className="p-5 space-y-4">
          <div className="flex items-start gap-3.5">
            <div className="relative shrink-0">
              <div
                style={{
                  backgroundColor: contact.pastelBg,
                  color: contact.pastelText,
                  borderColor: contact.pastelBorder,
                }}
                className="w-14 h-14 rounded-lg border flex items-center justify-center font-bold text-lg"
              >
                {contact.avatarInitials}
              </div>
              <span
                className={`absolute -bottom-1 -right-1 w-3.5 h-3.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${getPresenceDotColor(
                  contact.status
                )}`}
              />
            </div>

            <div className="min-w-0 flex-1">
              <h2
                id="modal-profile-title"
                className="text-base font-bold text-[#0F172A] dark:text-slate-100 truncate"
              >
                {contact.displayName}
              </h2>
              <div className="flex items-center gap-2 text-xs text-[#64748B] dark:text-slate-400 mt-0.5">
                <span className="font-mono font-semibold text-[#0F172A] dark:text-slate-200">
                  @{contact.username}
                </span>
                <span aria-hidden="true">·</span>
                <span>{getPresenceLabel(contact.status, lang)}</span>
              </div>
              <p className="text-xs text-[#0F172A] dark:text-slate-200 mt-2 bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md px-2.5 py-1.5 italic">
                "{contact.statusMessage}"
              </p>
            </div>
          </div>

          {/* Technical WHOIS info grid */}
          <div className="border-t border-b border-slate-100 dark:border-slate-800 py-3 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-slate-400" />
                {t.clientRuntimeLabel}
              </span>
              <span className="font-mono text-[#0F172A] dark:text-slate-200 text-right truncate max-w-[240px]">
                {contact.clientInfo}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
                <Activity className="w-3.5 h-3.5 text-slate-400" />
                {t.latencyIdleLabel}
              </span>
              <span className="font-mono text-[#0F172A] dark:text-slate-200">
                {contact.status === 'offline'
                  ? `Offline${contact.lastSeen ? ` (${contact.lastSeen})` : ''}`
                  : contact.pingMs > 0
                    ? `${contact.pingMs}ms · Idle ${contact.idleMinutes || 0}m`
                    : `Online · Idle ${contact.idleMinutes || 0}m`}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span className="text-[#64748B] dark:text-slate-400 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-slate-400" />
                {t.cityInterestLabel}
              </span>
              <span className="text-[#0F172A] dark:text-slate-200">
                {contact.cityTag} · {contact.interestTag}
              </span>
            </div>
          </div>

          {/* Active rooms */}
          <div>
            <p className="text-xs font-semibold text-[#0F172A] dark:text-slate-200 mb-2">
              {t.joinedRoomsLabel} ({joinedRooms.length})
            </p>
            {joinedRooms.length > 0 ? (
              <div className="flex flex-wrap gap-2 text-xs">
                {joinedRooms.map((room) => {
                  const isMod = contact.roomRoles?.[room.id] === 'mod';
                  return (
                    <span
                      key={room.id}
                      className="inline-flex items-center gap-1 font-mono text-[#0F172A] dark:text-slate-200 bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 px-2 py-1 rounded"
                    >
                      {isMod && <Shield className="w-3 h-3 text-[#0284C7] dark:text-sky-400" />}
                      <span>{room.name}</span>
                    </span>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-[#64748B] dark:text-slate-400 italic">
                {t.notInAnyRoom}
              </p>
            )}
          </div>

          {/* Actions */}
          {contact.id !== 'me' && (
            <div className="pt-2 flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onStartPrivateChat(contact);
                  onClose();
                }}
                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md bg-[#0284C7] hover:bg-[#0369A1] text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>{t.sendPmBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onSendP2PFile(contact);
                  onClose();
                }}
                className="flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-[#0F172A] dark:text-slate-200 bg-[#F8FAFC] dark:bg-slate-800 hover:bg-slate-200/70 dark:hover:bg-slate-700 border border-[#E2E8F0] dark:border-slate-700 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <Paperclip className="w-3.5 h-3.5" />
                <span>P2P</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  onToggleIgnore(contact.id);
                  onClose();
                }}
                className={`flex items-center justify-center gap-1 px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  contact.isIgnored
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                    : 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 border-[#E2E8F0] dark:border-slate-800 hover:bg-rose-50 dark:hover:bg-rose-950/40'
                }`}
              >
                {contact.isIgnored ? (
                  <>
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{t.unignoreBtn}</span>
                  </>
                ) : (
                  <>
                    <Ban className="w-3.5 h-3.5" />
                    <span>{t.ignoreBtn}</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
