import React from 'react';
import { Hash, X, MessageSquarePlus } from 'lucide-react';
import { ChatTab, Contact, PresenceStatus, Language } from '../types';
import { TRANSLATIONS, translatePresenceLabel } from '../i18n';

interface ChatTabsProps {
  tabs: ChatTab[];
  activeTabId: string;
  contacts: Contact[];
  lang: Language;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string, e: React.MouseEvent) => void;
  onOpenQuickSwitcher: () => void;
}

export const getPresenceDotColor = (status: PresenceStatus): string => {
  switch (status) {
    case 'online':
      return 'bg-[#10B981]';
    case 'away':
      return 'bg-[#F59E0B]';
    case 'busy':
      return 'bg-[#EF4444]';
    case 'invisible':
    case 'offline':
    default:
      return 'bg-[#94A3B8]';
  }
};

export const getPresenceLabel = (status: PresenceStatus, lang: Language = 'id'): string => {
  return translatePresenceLabel(status, lang);
};

export const ChatTabs: React.FC<ChatTabsProps> = ({
  tabs,
  activeTabId,
  contacts,
  lang,
  onSelectTab,
  onCloseTab,
  onOpenQuickSwitcher,
}) => {
  const t = TRANSLATIONS[lang];

  return (
    <div className="flex items-center justify-between bg-[#F8FAFC] dark:bg-slate-950 border-b border-[#E2E8F0] dark:border-slate-800 px-2 pt-1.5 gap-1 overflow-x-auto select-none shrink-0">
      <div className="flex items-center gap-1 overflow-x-auto min-w-0">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTabId;
          const contact =
            tab.type === 'private' ? contacts.find((c) => c.id === tab.targetId) : undefined;

          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              tabIndex={0}
              onClick={() => onSelectTab(tab.id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onSelectTab(tab.id);
                }
              }}
              onAuxClick={(e) => {
                if (e.button === 1 && tabs.length > 1) {
                  onCloseTab(tab.id, e);
                }
              }}
              className={`group flex items-center gap-2 px-3 py-1.5 text-xs font-medium rounded-t-md border border-b-2 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                isActive
                  ? 'bg-white dark:bg-slate-900 border-[#E2E8F0] dark:border-slate-800 border-b-[#0284C7] dark:border-b-sky-400 text-[#0284C7] dark:text-sky-400 font-semibold'
                  : 'bg-[#F1F5F9]/70 dark:bg-slate-900/50 border-transparent text-[#64748B] dark:text-slate-400 hover:bg-white dark:hover:bg-slate-900 hover:text-[#0F172A] dark:hover:text-slate-100'
              }`}
            >
              {tab.type === 'room' ? (
                <Hash
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isActive
                      ? 'text-[#0284C7] dark:text-sky-400'
                      : 'text-[#64748B] dark:text-slate-400'
                  }`}
                />
              ) : (
                <span
                  title={
                    contact
                      ? `${contact.username}: ${getPresenceLabel(contact.status, lang)}`
                      : t.tabContacts
                  }
                  className={`w-2 h-2 rounded-full shrink-0 ${getPresenceDotColor(
                    contact?.status || 'offline'
                  )}`}
                />
              )}

              <span className="truncate max-w-[130px]">
                {tab.type === 'room' ? tab.title.replace(/^#/, '') : tab.title}
              </span>

              {tab.unreadCount > 0 && !isActive && (
                <span className="px-1.5 py-0.2 text-[10px] font-mono font-semibold text-white rounded bg-[#0284C7]">
                  {tab.unreadCount}
                </span>
              )}

              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => onCloseTab(tab.id, e)}
                  title={`${t.closeTabTitle} ${tab.title}`}
                  aria-label={`${t.closeTabTitle} ${tab.title}`}
                  className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 transition-colors cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        <button
          type="button"
          onClick={onOpenQuickSwitcher}
          title={t.openTabBtn}
          className="flex items-center gap-1 px-2.5 py-1.5 mb-0.5 text-xs font-medium text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 hover:bg-white dark:hover:bg-slate-900 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <MessageSquarePlus className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t.openTabBtn}</span>
        </button>
      </div>

      <span
        title="Alt + ←/→"
        className="hidden xl:inline-block px-2 py-0.5 text-[10px] font-mono text-[#64748B] dark:text-slate-400 shrink-0"
      >
        Alt + ←/→
      </span>
    </div>
  );
};
