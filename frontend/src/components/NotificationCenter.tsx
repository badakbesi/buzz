import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  X,
  CheckCheck,
  Trash2,
  AtSign,
  MessageSquare,
  Zap,
  Heart,
  UserPlus,
  ArrowLeftRight,
  PhoneMissed,
  Sparkles,
} from 'lucide-react';
import { AppNotification, AppNotificationType, Language, PresenceStatus } from '../types';
import { TRANSLATIONS } from '../i18n';

interface NotificationCenterModalProps {
  isOpen: boolean;
  notifications: AppNotification[];
  userStatus: PresenceStatus;
  dndMuteToast: boolean;
  lang: Language;
  onClose: () => void;
  onSelectNotification: (notif: AppNotification) => void;
  onDismissNotification: (id: string) => void;
  onMarkAllRead: () => void;
  onClearAll: () => void;
  onToggleDndMuteToast: () => void;
  onSimulateIncomingNotification: () => void;
}

export const getNotificationTypeBadge = (type: AppNotificationType) => {
  switch (type) {
    case 'mention':
      return {
        icon: AtSign,
        bg: 'bg-sky-100 dark:bg-sky-950/80 text-[#0284C7] dark:text-sky-300 border-sky-200 dark:border-sky-800',
      };
    case 'colek':
      return {
        icon: Zap,
        bg: 'bg-amber-100 dark:bg-amber-950/80 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
      };
    case 'reaction':
      return {
        icon: Heart,
        bg: 'bg-rose-100 dark:bg-rose-950/80 text-rose-600 dark:text-rose-300 border-rose-200 dark:border-rose-800',
      };
    case 'buddy-request':
      return {
        icon: UserPlus,
        bg: 'bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
      };
    case 'p2p-complete':
      return {
        icon: ArrowLeftRight,
        bg: 'bg-indigo-100 dark:bg-indigo-950/80 text-indigo-700 dark:text-indigo-300 border-indigo-200 dark:border-indigo-800',
      };
    case 'call-missed':
      return {
        icon: PhoneMissed,
        bg: 'bg-rose-100 dark:bg-rose-950/80 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800',
      };
    case 'pm':
    default:
      return {
        icon: MessageSquare,
        bg: 'bg-slate-100 dark:bg-slate-800 text-[#0F172A] dark:text-slate-200 border-slate-200 dark:border-slate-700',
      };
  }
};

export const NotificationCenterModal: React.FC<NotificationCenterModalProps> = ({
  isOpen,
  notifications,
  userStatus,
  dndMuteToast,
  lang,
  onClose,
  onSelectNotification,
  onDismissNotification,
  onMarkAllRead,
  onClearAll,
  onToggleDndMuteToast,
  onSimulateIncomingNotification,
}) => {
  const t = TRANSLATIONS[lang];
  const [filter, setFilter] = useState<'all' | 'unread' | 'mentions'>('all');

  if (!isOpen) return null;

  const unreadCount = notifications.filter((n) => !n.read).length;
  const isDndActive = userStatus === 'busy' || dndMuteToast;

  const filteredList = notifications.filter((n) => {
    if (filter === 'unread') return !n.read;
    if (filter === 'mentions') {
      return n.type === 'mention' || n.type === 'colek' || n.type === 'reaction';
    }
    return true;
  });

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-slate-900/35 dark:bg-black/60 flex items-start justify-center sm:justify-start sm:pl-[298px] pt-12 p-3 select-none"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t.notificationsTitle}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg shadow-xl overflow-hidden flex flex-col max-h-[80vh]"
      >
        {/* Header */}
        <div className="px-3.5 py-2.5 bg-[#F8FAFC] dark:bg-[#0B0F19] border-b border-[#E2E8F0] dark:border-[#1F2937] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Bell className="w-4 h-4 text-[#0284C7] shrink-0" />
            <h2 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
              {t.notificationsTitle}
            </h2>
            {unreadCount > 0 && (
              <span className="px-1.5 py-0.5 text-[10px] font-mono font-bold text-white bg-[#0284C7] rounded-full">
                {unreadCount}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onSimulateIncomingNotification}
              className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded transition-colors cursor-pointer"
            >
              <Sparkles className="w-3 h-3" />
              <span>{t.notifSimulateBtn}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label={t.close}
              className="p-1 rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-200/60 dark:hover:bg-slate-800 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Filter Tabs + Quick Actions */}
        <div className="px-3 py-2 bg-white dark:bg-[#111827] border-b border-[#E2E8F0] dark:border-[#1F2937] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-1">
            {(
              [
                { key: 'all', label: `${t.notifFilterAll} (${notifications.length})` },
                { key: 'unread', label: `${t.notifFilterUnread} (${unreadCount})` },
                { key: 'mentions', label: t.notifFilterMentions },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                  filter === tab.key
                    ? 'bg-[#0284C7] text-white font-semibold'
                    : 'bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] border border-[#E2E8F0] dark:border-[#1F2937]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={onMarkAllRead}
              disabled={unreadCount === 0}
              title={t.notifMarkAllReadBtn}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border transition-colors ${
                unreadCount > 0
                  ? 'bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer'
                  : 'opacity-40 cursor-not-allowed bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#64748B] border-[#E2E8F0] dark:border-[#1F2937]'
              }`}
            >
              <CheckCheck className="w-3 h-3 text-[#0284C7]" />
              <span>{t.notifMarkAllReadBtn}</span>
            </button>

            <button
              type="button"
              onClick={onClearAll}
              disabled={notifications.length === 0}
              title={t.notifClearAllBtn}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[10px] font-medium border transition-colors ${
                notifications.length > 0
                  ? 'bg-[#F8FAFC] dark:bg-[#0B0F19] text-rose-600 dark:text-rose-400 border-[#E2E8F0] dark:border-[#1F2937] hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer'
                  : 'opacity-40 cursor-not-allowed bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#64748B] border-[#E2E8F0] dark:border-[#1F2937]'
              }`}
            >
              <Trash2 className="w-3 h-3" />
              <span>{t.notifClearAllBtn}</span>
            </button>
          </div>
        </div>

        {/* DND / Popup Mute Bar */}
        <div className="px-3.5 py-1.5 bg-[#F8FAFC] dark:bg-[#0B0F19] border-b border-[#E2E8F0] dark:border-[#1F2937] flex items-center justify-between gap-2 text-[11px] shrink-0">
          <span className="text-[#64748B] dark:text-[#94A3B8] truncate">
            {isDndActive ? `🔕 ${t.notifDndActiveNotice}` : `🔔 ${t.notifOpenChatHint}`}
          </span>
          <button
            type="button"
            onClick={onToggleDndMuteToast}
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer shrink-0 ${
              isDndActive
                ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                : 'bg-white dark:bg-[#111827] text-[#64748B] dark:text-[#94A3B8] border-[#E2E8F0] dark:border-[#1F2937]'
            }`}
          >
            {isDndActive ? <BellOff className="w-3 h-3" /> : <Bell className="w-3 h-3" />}
            <span>{t.notifToastMuteToggle}</span>
          </button>
        </div>

        {/* Notification List */}
        <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
          {filteredList.length === 0 ? (
            <div className="py-10 px-4 text-center">
              <Bell className="w-7 h-7 text-slate-300 dark:text-slate-700 mx-auto mb-2" />
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8]">{t.notifEmptyText}</p>
            </div>
          ) : (
            filteredList.map((notif) => {
              const badge = getNotificationTypeBadge(notif.type);
              const BadgeIcon = badge.icon;

              return (
                <div
                  key={notif.id}
                  onClick={() => onSelectNotification(notif)}
                  className={`group flex items-start gap-2.5 p-3 transition-colors cursor-pointer ${
                    notif.read
                      ? 'bg-white dark:bg-[#111827] hover:bg-[#F8FAFC] dark:hover:bg-slate-800/50'
                      : 'bg-sky-50/50 dark:bg-sky-950/25 hover:bg-sky-50 dark:hover:bg-sky-950/40'
                  }`}
                >
                  {/* Avatar + Type Badge */}
                  <div className="relative shrink-0 mt-0.5">
                    <div
                      style={{
                        backgroundColor: notif.pastelBg || '#E0F2FE',
                        color: notif.pastelText || '#0369A1',
                        borderColor: notif.pastelBorder || '#BAE6FD',
                      }}
                      className="w-8 h-8 rounded-md border flex items-center justify-center font-bold text-xs"
                    >
                      {notif.avatarInitials || 'NC'}
                    </div>
                    <span
                      className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border flex items-center justify-center ${badge.bg}`}
                    >
                      <BadgeIcon className="w-2.5 h-2.5" />
                    </span>
                  </div>

                  {/* Content */}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={`text-xs truncate ${
                          notif.read
                            ? 'font-semibold text-[#0F172A] dark:text-slate-200'
                            : 'font-bold text-[#0F172A] dark:text-[#F8FAFC]'
                        }`}
                      >
                        {notif.title}
                      </p>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!notif.read && (
                          <span className="w-2 h-2 rounded-full bg-[#0284C7]" />
                        )}
                        <span className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                          [{notif.timestamp}]
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] line-clamp-2 mt-0.5 leading-snug">
                      {notif.body}
                    </p>

                    {notif.targetTitle && (
                      <span className="inline-block mt-1 px-1.5 py-0.2 rounded text-[10px] font-mono bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#0284C7] dark:text-sky-400 border border-[#E2E8F0] dark:border-[#1F2937]">
                        {notif.targetTitle}
                      </span>
                    )}
                  </div>

                  {/* Dismiss single notification */}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDismissNotification(notif.id);
                    }}
                    aria-label="Dismiss notification"
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-200/50 dark:hover:bg-slate-800 transition-opacity cursor-pointer shrink-0"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

interface NotificationToastStackProps {
  toasts: AppNotification[];
  onSelectToast: (notif: AppNotification) => void;
  onDismissToast: (id: string) => void;
}

export const NotificationToastStack: React.FC<NotificationToastStackProps> = ({
  toasts,
  onSelectToast,
  onDismissToast,
}) => {
  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-12 right-3.5 z-50 flex flex-col gap-2 w-80 max-w-[calc(100vw-1.75rem)] pointer-events-none select-none"
    >
      {toasts.slice(0, 3).map((toast) => {
        const badge = getNotificationTypeBadge(toast.type);
        const BadgeIcon = badge.icon;

        return (
          <div
            key={toast.id}
            onClick={() => onSelectToast(toast)}
            className="pointer-events-auto flex items-start gap-2.5 p-3 bg-white dark:bg-[#111827] border-l-4 border-l-[#0284C7] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg shadow-lg hover:bg-[#F8FAFC] dark:hover:bg-slate-800/90 transition-colors cursor-pointer"
          >
            <div className="relative shrink-0 mt-0.5">
              <div
                style={{
                  backgroundColor: toast.pastelBg || '#E0F2FE',
                  color: toast.pastelText || '#0369A1',
                  borderColor: toast.pastelBorder || '#BAE6FD',
                }}
                className="w-8 h-8 rounded-md border flex items-center justify-center font-bold text-xs"
              >
                {toast.avatarInitials || 'NC'}
              </div>
              <span
                className={`absolute -bottom-1 -right-1 w-4 h-4 rounded-full border flex items-center justify-center ${badge.bg}`}
              >
                <BadgeIcon className="w-2.5 h-2.5" />
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-1.5">
                <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {toast.title}
                </p>
                <span className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8] shrink-0">
                  [{toast.timestamp}]
                </span>
              </div>
              <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] line-clamp-2 mt-0.5">
                {toast.body}
              </p>
            </div>

            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onDismissToast(toast.id);
              }}
              aria-label="Close notification toast"
              className="p-0.5 rounded text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
