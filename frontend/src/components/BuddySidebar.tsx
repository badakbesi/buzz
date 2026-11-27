import React, { useState } from 'react';
import {
  Users,
  Hash,
  ArrowLeftRight,
  ShieldAlert,
  Search,
  Edit3,
  Check,
  X,
  ChevronDown,
  ChevronRight,
  Volume2,
  VolumeX,
  Paperclip,
  Minimize2,
  Maximize2,
  LogOut,
  Grid,
  UserPlus,
  MoreVertical,
  FolderCog,
  Trash2,
  Unlock,
  Sun,
  Moon,
  Languages,
  Mic,
  MicOff,
  Video,
  VideoOff,
  PhoneOff,
  Radio,
  PictureInPicture2,
  Bell,
} from 'lucide-react';
import {
  Contact,
  PublicRoom,
  P2PTransfer,
  PresenceStatus,
  SidebarSection,
  BuddyRequest,
  ContactGroup,
  RoomCategory,
  Language,
  ThemeMode,
  ActiveCallSession,
} from '../types';
import { CONTACT_GROUPS } from '../mockData';
import { getPresenceDotColor, getPresenceLabel } from './ChatTabs';
import { P2PTransferCard } from './P2PTransferCard';
import { RoomBrowser } from './RoomBrowser';
import { TRANSLATIONS, translateGroup } from '../i18n';
import { formatCallDuration } from '../utils/sessionLogic';

interface BuddySidebarProps {
  currentUser: Contact;
  contacts: Contact[];
  buddyRequests: BuddyRequest[];
  rooms: PublicRoom[];
  p2pTransfers: P2PTransfer[];
  activeSection: SidebarSection;
  activeTargetId: string;
  soundEnabled: boolean;
  sessionKilobytes: number;
  currentPingMs: number;
  isSlimBuddyMode: boolean;
  showWatermark: boolean;
  lang: Language;
  theme: ThemeMode;
  unreadNotificationCount: number;
  activeCall?: ActiveCallSession | null;
  onToggleCallMic?: () => void;
  onToggleCallCamera?: () => void;
  onToggleCallPiP?: () => void;
  onEndCall?: () => void;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  onOpenNotificationsModal: () => void;
  onChangeSection: (section: SidebarSection) => void;
  onChangeStatus: (status: PresenceStatus) => void;
  onChangeStatusMessage: (msg: string) => void;
  onSelectContact: (contact: Contact) => void;
  onSelectRoom: (room: PublicRoom) => void;
  onCreateEphemeralRoom: (roomData: {
    name: string;
    category: RoomCategory;
    topic: string;
    motd: string;
    password?: string;
  }) => void | Promise<string | null>;
  onOpenFullRoomCatalog: () => void;
  onApproveBuddyRequest: (requestId: string) => void;
  onRejectBuddyRequest: (requestId: string) => void;
  onAddContactByHandle: (handle: string, group: ContactGroup, note: string) => void;
  onUpdateContactGroupAndNote: (
    contactId: string,
    group: ContactGroup,
    note: string
  ) => void;
  onRemoveContact: (contactId: string) => void;
  onCancelP2P: (transferId: string) => void;
  onTriggerQuickP2P: () => void;
  onToggleSound: () => void;
  onPingRefresh: () => void;
  onToggleSlimBuddyMode: () => void;
  onOpenEntryModal: () => void;
  onRequestLogout: () => void;
  onOpenBlocklistModal: () => void;
  onUnblockPermanent: (contactId: string) => void;
  onUnignoreSession: (contactId: string) => void;
  onToggleWatermark: () => void;
  onContextMenuUser: (contact: Contact, e: React.MouseEvent) => void;
}

export const BuddySidebar: React.FC<BuddySidebarProps> = ({
  currentUser,
  contacts,
  buddyRequests,
  rooms,
  p2pTransfers,
  activeSection,
  activeTargetId,
  soundEnabled,
  sessionKilobytes,
  currentPingMs,
  isSlimBuddyMode,
  showWatermark,
  lang,
  theme,
  unreadNotificationCount,
  activeCall,
  onToggleCallMic,
  onToggleCallCamera,
  onToggleCallPiP,
  onEndCall,
  onToggleTheme,
  onToggleLang,
  onOpenNotificationsModal,
  onChangeSection,
  onChangeStatus,
  onChangeStatusMessage,
  onSelectContact,
  onSelectRoom,
  onCreateEphemeralRoom,
  onOpenFullRoomCatalog,
  onApproveBuddyRequest,
  onRejectBuddyRequest,
  onAddContactByHandle,
  onUpdateContactGroupAndNote,
  onRemoveContact,
  onCancelP2P,
  onTriggerQuickP2P,
  onToggleSound,
  onPingRefresh,
  onToggleSlimBuddyMode,
  onOpenEntryModal,
  onRequestLogout,
  onOpenBlocklistModal,
  onUnblockPermanent,
  onUnignoreSession,
  onToggleWatermark,
  onContextMenuUser,
}) => {
  const t = TRANSLATIONS[lang];

  const statusOptions: { value: PresenceStatus; label: string; desc: string }[] = [
    { value: 'online', label: t.statusOnline, desc: t.statusOnlineDesc },
    { value: 'away', label: t.statusAway, desc: t.statusAwayDesc },
    { value: 'busy', label: t.statusBusy, desc: t.statusBusyDesc },
    { value: 'invisible', label: t.statusInvisible, desc: t.statusInvisibleDesc },
  ];

  const [isEditingStatusMsg, setIsEditingStatusMsg] = useState(false);
  const [draftStatusMsg, setDraftStatusMsg] = useState(currentUser.statusMessage);
  const [isStatusMenuOpen, setIsStatusMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Collapsible Folder Groups state
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    'Teman Nongkrong': true,
    'Rekan Kerja': true,
    Keluarga: true,
    Offline: true,
  });

  // + Tambah Kontak inline form
  const [isAddingContact, setIsAddingContact] = useState(false);
  const [newContactHandle, setNewContactHandle] = useState('');
  const [newContactGroup, setNewContactGroup] = useState<ContactGroup>('Teman Nongkrong');
  const [newContactNote, setNewContactNote] = useState('');

  // Edit Group & Note inline modal/popover for a specific contact
  const [editingContact, setEditingContact] = useState<Contact | null>(null);
  const [editGroup, setEditGroup] = useState<ContactGroup>('Teman Nongkrong');
  const [editNote, setEditNote] = useState('');

  const toggleGroup = (groupKey: string) => {
    setOpenGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }));
  };

  const handleSaveStatusMsg = () => {
    const trimmed = draftStatusMsg.trim();
    onChangeStatusMessage(trimmed || 'Available on Buzz');
    setIsEditingStatusMsg(false);
  };

  const handleAddContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newContactHandle.trim()) return;
    onAddContactByHandle(
      newContactHandle.trim(),
      newContactGroup,
      newContactNote.trim()
    );
    setNewContactHandle('');
    setNewContactNote('');
    setIsAddingContact(false);
  };

  const handleOpenEditContact = (contact: Contact, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditingContact(contact);
    setEditGroup(contact.group);
    setEditNote(contact.personalNote || '');
  };

  const handleSaveEditContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingContact) return;
    onUpdateContactGroupAndNote(editingContact.id, editGroup, editNote.trim());
    setEditingContact(null);
  };

  // Only show non-blocked friends in the Buddy List
  const friendContacts = contacts.filter((c) => c.isFriend && !c.isBlocked);
  const filteredFriends = friendContacts.filter(
    (c) =>
      c.username.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.displayName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.statusMessage.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (c.personalNote || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  const offlineContacts = filteredFriends.filter((c) => c.status === 'offline');

  const blockedOrIgnoredCount = contacts.filter((c) => c.isBlocked || c.isIgnored).length;
  const activeTransfersCount = p2pTransfers.filter((t) => t.status === 'transferring').length;

  return (
    <aside
      className={`${
        isSlimBuddyMode ? 'w-full' : 'w-full md:w-[290px]'
      } shrink-0 bg-white dark:bg-slate-900 border-r border-[#E2E8F0] dark:border-slate-800 flex flex-col h-full select-none`}
    >
      {/* 1. User Profile Header & Window Mode Actions */}
      <div className="p-3 bg-[#F8FAFC] dark:bg-slate-950 border-b border-[#E2E8F0] dark:border-slate-800">
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="relative shrink-0">
              <div
                style={{
                  backgroundColor: currentUser.pastelBg,
                  color: currentUser.pastelText,
                  borderColor: currentUser.pastelBorder,
                }}
                className="w-9 h-9 rounded-md border flex items-center justify-center font-bold text-xs"
              >
                {currentUser.avatarInitials}
              </div>
              <span
                title={getPresenceLabel(currentUser.status, lang)}
                className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-[#F8FAFC] dark:ring-slate-950 ${getPresenceDotColor(
                  currentUser.status
                )}`}
              />
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenEntryModal}
                  title={t.switchIdentity}
                  className="text-xs font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC] hover:underline truncate cursor-pointer"
                >
                  @{currentUser.username}
                </button>
                <span
                  className={`px-1.5 py-0.2 rounded text-[9px] font-semibold border shrink-0 ${
                    currentUser.accountType === 'guest'
                      ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                      : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                  }`}
                >
                  {currentUser.accountType === 'guest'
                    ? t.accountBadgeGuest
                    : t.accountBadgeRegistered}
                </span>
              </div>

              {/* Presence Dropdown */}
              <div className="relative mt-0.5">
                <button
                  type="button"
                  onClick={() => setIsStatusMenuOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded px-1.5 py-0.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${getPresenceDotColor(
                      currentUser.status
                    )}`}
                  />
                  <span>{getPresenceLabel(currentUser.status, lang)}</span>
                  <ChevronDown className="w-3 h-3 text-slate-400" />
                </button>

                {isStatusMenuOpen && (
                  <div className="absolute left-0 top-full mt-1 w-52 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg shadow-lg py-1 z-40">
                    {statusOptions.map((opt) => (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          onChangeStatus(opt.value);
                          setIsStatusMenuOpen(false);
                        }}
                        className={`w-full flex items-start gap-2.5 px-3 py-1.5 text-left hover:bg-[#F8FAFC] dark:hover:bg-slate-800 transition-colors cursor-pointer ${
                          currentUser.status === opt.value
                            ? 'bg-[#F8FAFC] dark:bg-slate-800 font-semibold'
                            : ''
                        }`}
                      >
                        <span
                          className={`w-2.5 h-2.5 rounded-full mt-1 shrink-0 ${getPresenceDotColor(
                            opt.value
                          )}`}
                        />
                        <div className="min-w-0 flex-1">
                          <p className="text-xs text-[#0F172A] dark:text-[#F8FAFC]">{opt.label}</p>
                          <p className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate">
                            {opt.desc}
                          </p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right action icons: Language (ID/EN), Theme (Light/Dark), Notifications, Sound, Blocklist */}
          <div className="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              onClick={onToggleLang}
              title={t.langSwitchTitle}
              aria-label={t.langSwitchTitle}
              className="px-1.5 py-1 rounded text-[10px] font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC] bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] hover:border-[#0284C7] transition-colors cursor-pointer inline-flex items-center gap-0.5"
            >
              <Languages className="w-3 h-3 text-[#0284C7]" />
              <span>{lang.toUpperCase()}</span>
            </button>

            <button
              type="button"
              onClick={onToggleTheme}
              title={theme === 'dark' ? t.themeLightTitle : t.themeDarkTitle}
              aria-label={theme === 'dark' ? t.themeLightTitle : t.themeDarkTitle}
              className="p-1.5 rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? (
                <Sun className="w-3.5 h-3.5 text-amber-400" />
              ) : (
                <Moon className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenNotificationsModal}
              title={t.notificationsButtonLabel}
              aria-label={t.notificationsButtonLabel}
              className="p-1.5 rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer relative"
            >
              <Bell className="w-3.5 h-3.5" />
              {unreadNotificationCount > 0 && (
                <span className="min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#0284C7] text-white font-mono text-[9px] font-bold flex items-center justify-center absolute -top-0.5 -right-0.5">
                  {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleSound}
              title={soundEnabled ? t.soundOnTitle : t.soundOffTitle}
              aria-label="Toggle notification sound"
              className="p-1.5 rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {soundEnabled ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5 text-slate-400" />
              )}
            </button>

            <button
              type="button"
              onClick={onOpenBlocklistModal}
              title={t.blocklistTitle}
              aria-label={t.blocklistTitle}
              className="p-1.5 rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-colors cursor-pointer relative"
            >
              <ShieldAlert className="w-3.5 h-3.5" />
              {blockedOrIgnoredCount > 0 && (
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 absolute top-1 right-1" />
              )}
            </button>
          </div>
        </div>

        {/* 1-Line Editable Custom Status Message */}
        <div className="mt-2">
          {isEditingStatusMsg ? (
            <div className="flex items-center gap-1">
              <input
                type="text"
                value={draftStatusMsg}
                onChange={(e) => setDraftStatusMsg(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSaveStatusMsg();
                  if (e.key === 'Escape') {
                    setDraftStatusMsg(currentUser.statusMessage);
                    setIsEditingStatusMsg(false);
                  }
                }}
                autoFocus
                maxLength={70}
                placeholder={t.editStatusPlaceholder}
                className="flex-1 min-w-0 text-xs bg-white dark:bg-[#111827] border border-[#0284C7] rounded px-2 py-1 text-[#0F172A] dark:text-[#F8FAFC] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveStatusMsg}
                title={t.save}
                className="p-1 rounded bg-[#0284C7] hover:bg-[#0369A1] text-white cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraftStatusMsg(currentUser.statusMessage);
                  setIsEditingStatusMsg(false);
                }}
                title={t.cancel}
                className="p-1 rounded bg-slate-200 dark:bg-slate-800 text-[#64748B] dark:text-[#94A3B8] hover:bg-slate-300 dark:hover:bg-slate-700 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                setDraftStatusMsg(currentUser.statusMessage);
                setIsEditingStatusMsg(true);
              }}
              title={t.editStatusTitle}
              className="w-full flex items-center justify-between gap-1.5 px-2 py-1 text-left text-xs text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] bg-white dark:bg-[#111827] hover:bg-slate-50 dark:hover:bg-slate-800/70 border border-[#E2E8F0] dark:border-[#1F2937] rounded transition-colors cursor-pointer group"
            >
              <span className="truncate italic">"{currentUser.statusMessage}"</span>
              <Edit3 className="w-3.5 h-3.5 text-slate-400 group-hover:text-[#0F172A] dark:group-hover:text-[#F8FAFC] shrink-0" />
            </button>
          )}
        </div>

        {/* Desktop Utility Strip: Mode Jendela Ramping (290px) + Keluar (Logout) */}
        <div className="mt-2 flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={onToggleSlimBuddyMode}
            title={t.slimWindowMode}
            className={`hidden lg:inline-flex flex-1 items-center justify-center gap-1.5 px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer whitespace-nowrap ${
              isSlimBuddyMode
                ? 'bg-[#0284C7] text-white border-[#0284C7]'
                : 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937] hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {isSlimBuddyMode ? (
              <>
                <Maximize2 className="w-3 h-3 shrink-0" />
                <span>{t.expand3Col}</span>
              </>
            ) : (
              <>
                <Minimize2 className="w-3 h-3 text-[#0284C7] shrink-0" />
                <span>{t.slimWindowMode}</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onRequestLogout}
            aria-label={t.logoutBtn}
            title={t.logoutBtn}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1 text-[11px] font-semibold text-rose-700 dark:text-rose-300 bg-white dark:bg-[#111827] hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-[#E2E8F0] dark:border-[#1F2937] rounded transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3 h-3 shrink-0" />
            <span>{t.logoutBtn}</span>
          </button>
        </div>
      </div>

      {/* 2. Sidebar 4-Tab Navigation: Kontak | Direktori Ruang | File P2P | Pengaturan/Blokir */}
      <div className="grid grid-cols-4 gap-0.5 p-1 bg-[#F8FAFC] dark:bg-slate-950 border-b border-[#E2E8F0] dark:border-slate-800">
        <button
          type="button"
          onClick={() => onChangeSection('contacts')}
          className={`flex flex-col items-center justify-center py-1 px-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeSection === 'contacts'
              ? 'bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 shadow-2xs border border-[#E2E8F0] dark:border-slate-700 font-semibold'
              : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100'
          }`}
        >
          <div className="relative">
            <Users
              className={`w-3.5 h-3.5 ${
                activeSection === 'contacts' ? 'text-[#0284C7]' : ''
              }`}
            />
            {buddyRequests.length > 0 && (
              <span className="w-1.5 h-1.5 rounded-full bg-[#0284C7] absolute -top-0.5 -right-1" />
            )}
          </div>
          <span className="mt-0.5">{t.tabContacts}</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeSection('rooms')}
          className={`flex flex-col items-center justify-center py-1 px-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeSection === 'rooms'
              ? 'bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 shadow-2xs border border-[#E2E8F0] dark:border-slate-700 font-semibold'
              : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100'
          }`}
        >
          <Hash
            className={`w-3.5 h-3.5 ${
              activeSection === 'rooms' ? 'text-[#0284C7]' : ''
            }`}
          />
          <span className="mt-0.5">{t.tabRooms}</span>
        </button>

        <button
          type="button"
          onClick={() => onChangeSection('p2p')}
          className={`flex flex-col items-center justify-center py-1 px-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeSection === 'p2p'
              ? 'bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 shadow-2xs border border-[#E2E8F0] dark:border-slate-700 font-semibold'
              : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100'
          }`}
        >
          <ArrowLeftRight
            className={`w-3.5 h-3.5 ${
              activeSection === 'p2p' ? 'text-[#0284C7]' : ''
            }`}
          />
          <span className="mt-0.5">
            {t.tabP2P} ({activeTransfersCount || p2pTransfers.length})
          </span>
        </button>

        <button
          type="button"
          onClick={() => onChangeSection('settings')}
          className={`flex flex-col items-center justify-center py-1 px-1 rounded text-[10px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
            activeSection === 'settings'
              ? 'bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 shadow-2xs border border-[#E2E8F0] dark:border-slate-700 font-semibold'
              : 'text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100'
          }`}
        >
          <ShieldAlert
            className={`w-3.5 h-3.5 ${
              activeSection === 'settings' ? 'text-[#0284C7]' : ''
            }`}
          />
          <span className="mt-0.5">
            {t.tabBlocklist} ({blockedOrIgnoredCount})
          </span>
        </button>
      </div>

      {/* 3. Tab Content Body */}
      {activeSection === 'contacts' && (
        <>
          {/* Search + "+ Tambah Kontak" Bar */}
          <div className="p-2 border-b border-[#E2E8F0] dark:border-slate-800 flex items-center gap-1.5 bg-white dark:bg-slate-900 shrink-0">
            <div className="relative flex-1 min-w-0">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.searchContactsPlaceholder}
                className="w-full pl-8 pr-6 py-1 text-xs bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-700 rounded text-[#0F172A] dark:text-slate-100 placeholder:text-[#64748B] dark:placeholder:text-slate-500 focus:outline-none focus:bg-white dark:focus:bg-slate-900 focus:border-[#0284C7]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsAddingContact((prev) => !prev)}
              title={t.addContactHeader}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded transition-colors cursor-pointer shrink-0 whitespace-nowrap"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{t.addContactBtn}</span>
            </button>
          </div>

          {/* Inline "+ Tambah Kontak" Form */}
          {isAddingContact && (
            <form
              onSubmit={handleAddContactSubmit}
              className="p-2.5 bg-[#F8FAFC] dark:bg-slate-950 border-b border-[#E2E8F0] dark:border-slate-800 space-y-2 shrink-0"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#0F172A] dark:text-slate-100">
                  {t.addContactHeader}
                </span>
                <button
                  type="button"
                  onClick={() => setIsAddingContact(false)}
                  className="text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <input
                type="text"
                value={newContactHandle}
                onChange={(e) => setNewContactHandle(e.target.value)}
                placeholder={t.handlePlaceholder}
                required
                autoFocus
                className="w-full px-2 py-1 text-xs font-mono bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 border border-[#E2E8F0] dark:border-slate-700 rounded focus:outline-none focus:border-[#0284C7]"
              />
              <div className="grid grid-cols-2 gap-1.5">
                <select
                  value={newContactGroup}
                  onChange={(e) => setNewContactGroup(e.target.value as ContactGroup)}
                  className="px-2 py-1 text-xs bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 border border-[#E2E8F0] dark:border-slate-700 rounded focus:outline-none focus:border-[#0284C7]"
                >
                  {CONTACT_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {translateGroup(g, lang)}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={newContactNote}
                  onChange={(e) => setNewContactNote(e.target.value)}
                  placeholder={t.shortNotePlaceholder}
                  className="px-2 py-1 text-xs bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 border border-[#E2E8F0] dark:border-slate-700 rounded focus:outline-none focus:border-[#0284C7]"
                />
              </div>
              <button
                type="submit"
                className="w-full py-1 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded cursor-pointer"
              >
                {t.saveToContacts}
              </button>
            </form>
          )}

          {/* Inline Edit Contact Group & Note Form */}
          {editingContact && (
            <form
              onSubmit={handleSaveEditContact}
              className="p-2.5 bg-sky-50/70 dark:bg-sky-950/30 border-b border-sky-200 dark:border-sky-900/60 space-y-2 shrink-0"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-[#0F172A] dark:text-slate-100 flex items-center gap-1">
                  <FolderCog className="w-3.5 h-3.5 text-[#0284C7]" />
                  <span>
                    {t.manageContactHeader} @{editingContact.username}
                  </span>
                </span>
                <button
                  type="button"
                  onClick={() => setEditingContact(null)}
                  className="text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#64748B] dark:text-slate-400 mb-0.5">
                  {t.contactGroupLabel}
                </label>
                <select
                  value={editGroup}
                  onChange={(e) => setEditGroup(e.target.value as ContactGroup)}
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 border border-[#E2E8F0] dark:border-slate-700 rounded focus:outline-none focus:border-[#0284C7]"
                >
                  {CONTACT_GROUPS.map((g) => (
                    <option key={g} value={g}>
                      {translateGroup(g, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-semibold text-[#64748B] dark:text-slate-400 mb-0.5">
                  {t.personalNoteLabel}
                </label>
                <input
                  type="text"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder={t.personalNotePlaceholder}
                  className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 text-[#0F172A] dark:text-slate-100 border border-[#E2E8F0] dark:border-slate-700 rounded focus:outline-none focus:border-[#0284C7]"
                />
              </div>

              <div className="flex items-center justify-between gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onRemoveContact(editingContact.id);
                    setEditingContact(null);
                  }}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-rose-700 dark:text-rose-300 bg-white dark:bg-slate-900 hover:bg-rose-50 dark:hover:bg-rose-950/40 border border-rose-200 dark:border-rose-900/50 rounded cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>{t.deleteContact}</span>
                </button>

                <button
                  type="submit"
                  className="px-3 py-1 text-[11px] font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded cursor-pointer"
                >
                  {t.saveChanges}
                </button>
              </div>
            </form>
          )}

          {/* Scrollable Buddy List + Buddy Requests */}
          <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/70">
            {/* Permintaan Pertemanan (Buddy Requests Notification Panel) */}
            {buddyRequests.length > 0 && (
              <div className="p-2 bg-[#F8FAFC] dark:bg-slate-950 space-y-1.5">
                <div className="flex items-center justify-between px-1">
                  <span className="text-[11px] font-bold text-[#0F172A] dark:text-slate-100">
                    {t.buddyRequestsHeader} ({buddyRequests.length})
                  </span>
                  <span className="text-[10px] font-mono text-[#0284C7]">{t.newBadge}</span>
                </div>

                {buddyRequests.map((req) => (
                  <div
                    key={req.id}
                    className="p-2 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-800 rounded-md space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          style={{
                            backgroundColor: req.pastelBg,
                            color: req.pastelText,
                            borderColor: req.pastelBorder,
                          }}
                          className="w-7 h-7 rounded border flex items-center justify-center font-bold text-[10px] shrink-0"
                        >
                          {req.avatarInitials}
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-bold font-mono text-[#0F172A] dark:text-slate-100 truncate">
                            @{req.username}
                          </p>
                          <p className="text-[10px] text-[#64748B] dark:text-slate-400 truncate">
                            {req.cityTag} · {translateGroup(req.suggestedGroup, lang)}
                          </p>
                        </div>
                      </div>
                      <span className="text-[10px] font-mono text-[#64748B] dark:text-slate-400 shrink-0">
                        {req.timestamp}
                      </span>
                    </div>

                    <p className="text-[11px] text-[#0F172A] dark:text-slate-200 italic line-clamp-2">
                      "{req.greeting}"
                    </p>

                    <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onApproveBuddyRequest(req.id)}
                        className="py-1 text-[11px] font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded cursor-pointer"
                      >
                        {t.approve}
                      </button>
                      <button
                        type="button"
                        onClick={() => onRejectBuddyRequest(req.id)}
                        className="py-1 text-[11px] font-medium text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 bg-[#F8FAFC] dark:bg-slate-950 hover:bg-slate-100 dark:hover:bg-slate-800 border border-[#E2E8F0] dark:border-slate-700 rounded cursor-pointer"
                      >
                        {t.reject}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Collapsible Contact Folder Groups: Teman Nongkrong, Rekan Kerja, Keluarga */}
            <div className="py-1">
              {CONTACT_GROUPS.map((groupName) => {
                const allInGroup = filteredFriends.filter((c) => c.group === groupName);
                const onlineInGroup = allInGroup.filter((c) => c.status !== 'offline');
                const isOpen = openGroups[groupName] ?? true;

                return (
                  <div
                    key={groupName}
                    className="border-b border-slate-100 dark:border-slate-800/70 last:border-b-0"
                  >
                    <button
                      type="button"
                      onClick={() => toggleGroup(groupName)}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold text-[#0F172A] dark:text-slate-100 hover:bg-[#F8FAFC] dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                    >
                      <span className="flex items-center gap-1">
                        {isOpen ? (
                          <ChevronDown className="w-3 h-3 text-[#64748B] dark:text-slate-400" />
                        ) : (
                          <ChevronRight className="w-3 h-3 text-[#64748B] dark:text-slate-400" />
                        )}
                        <span>{translateGroup(groupName, lang)}</span>
                      </span>
                      <span className="font-mono text-[11px] text-[#64748B] dark:text-slate-400">
                        ({onlineInGroup.length}/{allInGroup.length})
                      </span>
                    </button>

                    {isOpen && (
                      <div className="space-y-0.5 px-1.5 pb-1.5">
                        {onlineInGroup.map((contact) => {
                          const isSelected =
                            activeTargetId === contact.id && !isSlimBuddyMode;
                          return (
                            <div
                              key={contact.id}
                              role="button"
                              tabIndex={0}
                              onClick={() => onSelectContact(contact)}
                              onContextMenu={(e) => {
                                e.preventDefault();
                                onContextMenuUser(contact, e);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') {
                                  e.preventDefault();
                                  onSelectContact(contact);
                                }
                              }}
                              className={`group flex items-center gap-2 px-2 py-1.5 rounded-md border transition-colors cursor-pointer ${
                                isSelected
                                  ? 'bg-sky-50/90 dark:bg-sky-950/40 text-[#0284C7] dark:text-sky-300 border-sky-200 dark:border-sky-800'
                                  : 'border-transparent hover:bg-[#F8FAFC] dark:hover:bg-slate-800/60 text-[#0F172A] dark:text-slate-100'
                              }`}
                            >
                              <div className="relative shrink-0">
                                <div
                                  style={{
                                    backgroundColor: contact.pastelBg,
                                    color: contact.pastelText,
                                    borderColor: contact.pastelBorder,
                                  }}
                                  className="w-7 h-7 rounded border flex items-center justify-center font-bold text-[11px]"
                                >
                                  {contact.avatarInitials}
                                </div>
                                <span
                                  title={getPresenceLabel(contact.status, lang)}
                                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 ${getPresenceDotColor(
                                    contact.status
                                  )}`}
                                />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-center justify-between gap-1">
                                  <span className="text-xs font-semibold font-mono truncate">
                                    {contact.username}
                                    {contact.isIgnored && (
                                      <span className="ml-1 text-[10px] font-sans text-amber-700 dark:text-amber-400 font-normal">
                                        {t.ignoredBadge}
                                      </span>
                                    )}
                                  </span>
                                  <span className="text-[10px] font-mono text-[#64748B] dark:text-slate-400 shrink-0">
                                    {contact.pingMs}ms
                                  </span>
                                </div>
                                <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                                  {contact.personalNote
                                    ? `📌 ${contact.personalNote}`
                                    : contact.statusMessage}
                                </p>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => handleOpenEditContact(contact, e)}
                                title={t.manageContactHeader}
                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 rounded text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-slate-800 transition-opacity cursor-pointer shrink-0"
                              >
                                <MoreVertical className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          );
                        })}

                        {onlineInGroup.length === 0 && (
                          <p className="px-3 py-1 text-[11px] text-[#64748B] dark:text-slate-400 italic">
                            {t.noOnlineInGroup}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}

              {/* Offline Folder Group */}
              <div className="mt-1 pt-1 border-t border-slate-100 dark:border-slate-800/70">
                <button
                  type="button"
                  onClick={() => toggleGroup('Offline')}
                  className="w-full flex items-center justify-between px-3 py-1.5 text-[11px] font-semibold text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 hover:bg-[#F8FAFC] dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
                >
                  <span className="flex items-center gap-1">
                    {openGroups.Offline ? (
                      <ChevronDown className="w-3 h-3" />
                    ) : (
                      <ChevronRight className="w-3 h-3" />
                    )}
                    <span>{t.statusOffline}</span>
                  </span>
                  <span className="font-mono text-[11px]">({offlineContacts.length})</span>
                </button>

                {openGroups.Offline && (
                  <div className="space-y-0.5 px-1.5 pb-2">
                    {offlineContacts.map((contact) => {
                      const isSelected =
                        activeTargetId === contact.id && !isSlimBuddyMode;
                      return (
                        <div
                          key={contact.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => onSelectContact(contact)}
                          onContextMenu={(e) => {
                            e.preventDefault();
                            onContextMenuUser(contact, e);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              onSelectContact(contact);
                            }
                          }}
                          className={`group flex items-center gap-2 px-2 py-1.5 rounded-md border transition-colors cursor-pointer opacity-75 hover:opacity-100 ${
                            isSelected
                              ? 'bg-sky-50/90 dark:bg-sky-950/40 text-[#0284C7] dark:text-sky-300 border-sky-200 dark:border-sky-800'
                              : 'border-transparent hover:bg-[#F8FAFC] dark:hover:bg-slate-800/60 text-[#64748B] dark:text-slate-400'
                          }`}
                        >
                          <div className="relative shrink-0">
                            <div className="w-7 h-7 rounded bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[#64748B] dark:text-slate-400 font-semibold text-[11px]">
                              {contact.avatarInitials}
                            </div>
                            <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-slate-900 bg-[#94A3B8]" />
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex items-center justify-between gap-1">
                              <span className="text-xs font-medium font-mono text-[#0F172A] dark:text-slate-200 truncate">
                                {contact.username}
                              </span>
                              <span className="text-[10px] text-[#64748B] dark:text-slate-400 shrink-0">
                                {translateGroup(contact.group, lang)}
                              </span>
                            </div>
                            <p className="text-[11px] text-[#64748B] dark:text-slate-400 truncate">
                              {contact.personalNote
                                ? `📌 ${contact.personalNote}`
                                : contact.statusMessage}
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={(e) => handleOpenEditContact(contact, e)}
                            title={t.manageContactHeader}
                            className="opacity-0 group-hover:opacity-100 p-1 rounded text-[#64748B] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-100 cursor-pointer shrink-0"
                          >
                            <MoreVertical className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Tab 2: Direktori Ruang Obrolan (Public Room Browser) */}
      {activeSection === 'rooms' && (
        <div className="flex-1 min-h-0 flex flex-col">
          <RoomBrowser
            rooms={rooms}
            activeRoomId={activeTargetId}
            compactSidebarMode={true}
            lang={lang}
            onSelectRoom={onSelectRoom}
            onCreateEphemeralRoom={onCreateEphemeralRoom}
            onOpenFullCatalog={onOpenFullRoomCatalog}
          />
        </div>
      )}

      {/* Tab 3: File P2P */}
      {activeSection === 'p2p' && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                {t.p2pDirectHeader}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                {t.p2pZeroServerBadge}
              </p>
            </div>
            <button
              type="button"
              onClick={onTriggerQuickP2P}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded cursor-pointer whitespace-nowrap"
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>{t.sendFileBtn}</span>
            </button>
          </div>

          <div className="space-y-2">
            {p2pTransfers.map((tr) => (
              <P2PTransferCard
                key={tr.id}
                transfer={tr}
                compact
                lang={lang}
                onCancel={onCancelP2P}
              />
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Pengaturan & Daftar Blokir (Blocklist Manager) */}
      {activeSection === 'settings' && (
        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-bold text-[#0F172A] dark:text-slate-100">
                {t.moderationSidebarTitle}
              </p>
              <p className="text-[11px] text-[#64748B] dark:text-slate-400">
                {t.moderationSidebarDesc}
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenBlocklistModal}
              className="px-2.5 py-1 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded cursor-pointer whitespace-nowrap"
            >
              {t.manageFullBtn}
            </button>
          </div>

          {/* Permanent Blocked List preview */}
          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-[#0F172A] dark:text-slate-100">
              {t.permanentBlocklistHeader} ({contacts.filter((c) => c.isBlocked).length})
            </p>
            {contacts
              .filter((c) => c.isBlocked)
              .map((user) => (
                <div
                  key={user.id}
                  className="p-2 bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold font-mono text-[#0F172A] dark:text-slate-100 truncate">
                      @{user.username}
                    </p>
                    <p className="text-[10px] text-[#64748B] dark:text-slate-400 truncate">
                      {user.blockedAt || '14 Nov 2026'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUnblockPermanent(user.id)}
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-[#0284C7] dark:text-sky-400 bg-white dark:bg-slate-900 border border-[#E2E8F0] dark:border-slate-700 hover:bg-sky-50 dark:hover:bg-sky-950/40 rounded cursor-pointer shrink-0"
                  >
                    <Unlock className="w-3 h-3" />
                    <span>{t.unblockBtn}</span>
                  </button>
                </div>
              ))}
          </div>

          {/* Session Ignored preview */}
          <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
            <p className="text-[11px] font-semibold text-[#0F172A] dark:text-slate-100">
              {t.sessionIgnoredHeader} (
              {contacts.filter((c) => c.isIgnored && !c.isBlocked).length})
            </p>
            {contacts
              .filter((c) => c.isIgnored && !c.isBlocked)
              .map((user) => (
                <div
                  key={user.id}
                  className="p-2 bg-[#F8FAFC] dark:bg-slate-950 border border-[#E2E8F0] dark:border-slate-800 rounded-md flex items-center justify-between gap-2"
                >
                  <span className="text-xs font-mono font-semibold text-[#0F172A] dark:text-slate-100 truncate">
                    @{user.username}
                  </span>
                  <button
                    type="button"
                    onClick={() => onUnignoreSession(user.id)}
                    className="px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded cursor-pointer"
                  >
                    {t.unignoreBtn}
                  </button>
                </div>
              ))}
            {contacts.filter((c) => c.isIgnored && !c.isBlocked).length === 0 && (
              <p className="text-[11px] text-[#64748B] dark:text-slate-400 italic">
                {t.noSessionIgnored}
              </p>
            )}
          </div>
        </div>
      )}

      {/* 3B. Panel Kontrol Panggilan Aktif (Active Call Control Panel at Bottom of Sidebar) */}
      {activeCall && (
        <div className="p-2.5 bg-emerald-50/80 dark:bg-emerald-950/30 border-t border-emerald-200 dark:border-emerald-800/80 space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0">
              <Radio className="w-3.5 h-3.5 text-[#10B981] animate-pulse shrink-0" />
              <div className="min-w-0">
                <p className="text-[11px] font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {activeCall.title}
                </p>
                <p className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 truncate">
                  {activeCall.codecLabel}
                </p>
              </div>
            </div>

            <span className="font-mono text-[11px] font-bold px-1.5 py-0.5 rounded bg-emerald-600 text-white shrink-0">
              {formatCallDuration(activeCall.durationSec)}
            </span>
          </div>

          <div className="grid grid-cols-4 gap-1">
            <button
              type="button"
              onClick={onToggleCallMic}
              title={activeCall.isMicMuted ? t.micUnmuteBtn : t.micMuteBtn}
              className={`py-1 px-1.5 rounded text-[10px] font-semibold flex items-center justify-center border cursor-pointer ${
                activeCall.isMicMuted
                  ? 'bg-amber-100 dark:bg-amber-950 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-800'
                  : 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937]'
              }`}
            >
              {activeCall.isMicMuted ? (
                <MicOff className="w-3.5 h-3.5 text-amber-600" />
              ) : (
                <Mic className="w-3.5 h-3.5 text-[#10B981]" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleCallCamera}
              title={activeCall.isCameraOn ? t.cameraOffBtn : t.cameraOnBtn}
              className={`py-1 px-1.5 rounded text-[10px] font-semibold flex items-center justify-center border cursor-pointer ${
                activeCall.isCameraOn
                  ? 'bg-[#0284C7] text-white border-[#0284C7]'
                  : 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937]'
              }`}
            >
              {activeCall.isCameraOn ? (
                <Video className="w-3.5 h-3.5" />
              ) : (
                <VideoOff className="w-3.5 h-3.5" />
              )}
            </button>

            <button
              type="button"
              onClick={onToggleCallPiP}
              title={t.pipModeBtn}
              className={`py-1 px-1.5 rounded text-[10px] font-semibold flex items-center justify-center border cursor-pointer ${
                activeCall.isPiP
                  ? 'bg-[#0284C7] text-white border-[#0284C7]'
                  : 'bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937]'
              }`}
            >
              <PictureInPicture2 className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              onClick={onEndCall}
              title={t.endCallBtn}
              className="py-1 px-1.5 rounded text-[10px] font-semibold text-white bg-[#EF4444] hover:bg-rose-600 flex items-center justify-center cursor-pointer"
            >
              <PhoneOff className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* 4. Bilah Telemetri Efisiensi (Footer Sidebar) */}
      <div className="px-2.5 py-2 bg-[#F8FAFC] dark:bg-slate-950 border-t border-[#E2E8F0] dark:border-slate-800 flex items-center justify-between gap-1.5 text-[11px] text-[#64748B] dark:text-slate-400 shrink-0">
        <button
          type="button"
          onClick={onPingRefresh}
          title={t.pingRefreshTitle}
          className="flex items-center gap-1.5 hover:text-[#0F172A] dark:hover:text-slate-100 transition-colors cursor-pointer truncate min-w-0"
        >
          <span className="text-[#10B981] text-xs leading-none" aria-hidden="true">
            ●
          </span>
          <span className="font-mono text-[10px] truncate">
            {t.connected} • {currentPingMs} ms • {t.sessionData}: {sessionKilobytes.toFixed(1)} KB
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleWatermark}
          title={showWatermark ? t.watermarkHideTitle : t.watermarkShowTitle}
          className={`p-1 rounded border transition-colors cursor-pointer shrink-0 ${
            showWatermark
              ? 'bg-white dark:bg-slate-900 border-[#0284C7] text-[#0284C7]'
              : 'bg-transparent border-transparent text-[#64748B] dark:text-slate-400 hover:bg-slate-200/60 dark:hover:bg-slate-800'
          }`}
        >
          <Grid className="w-3 h-3" />
        </button>
      </div>
    </aside>
  );
};
