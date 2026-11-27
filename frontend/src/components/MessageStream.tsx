import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  Paperclip,
  Smile,
  PanelRightClose,
  PanelRightOpen,
  ArrowLeft,
  Shield,
  X,
  Terminal,
  MessageSquare,
  AlignLeft,
  Megaphone,
  ChevronUp,
  ChevronDown,
  Lock,
  Phone,
  Video,
  PhoneIncoming,
  Volume2,
  PhoneOff,
  SmilePlus,
  CornerUpLeft,
  Layers,
  CheckCheck,
} from 'lucide-react';
import {
  ChatTab,
  ChatMessage,
  Contact,
  PublicRoom,
  P2PTransfer,
  StreamViewMode,
  Language,
  ActiveCallSession,
  VoiceInputMode,
  ReactionKey,
  MessageReplyRef,
} from '../types';
import { SAMPLE_P2P_FILES } from '../mockData';
import { ChatTabs, getPresenceDotColor, getPresenceLabel } from './ChatTabs';
import { ColekEffectWrapper, ColekButton } from './ColekEffect';
import { P2PTransferCard } from './P2PTransferCard';
import { VoiceVideoStage } from './VoiceVideoStage';
import { TRANSLATIONS, translateGroup } from '../i18n';
import { isConsecutiveBubbleGroup } from '../utils/sessionLogic';

interface MessageStreamProps {
  tabs: ChatTab[];
  activeTab: ChatTab;
  messages: ChatMessage[];
  currentUser: Contact;
  contacts: Contact[];
  rooms: PublicRoom[];
  p2pTransfers: P2PTransfer[];
  typingUsers: string[];
  isDicolek: boolean;
  lastColekInfo: { sender: string; target: string } | null;
  colekCooldown: number;
  showWatermark: boolean;
  isRightPanelOpen: boolean;
  pendingMention: string | null;
  lang: Language;
  activeCall: ActiveCallSession | null;
  onStartPrivateCall: (contact: Contact, withVideo: boolean) => void;
  onSimulateIncomingCall: (contact: Contact) => void;
  onJoinRoomVoiceLounge: (room: PublicRoom, withVideo: boolean) => void;
  onToggleCallMic: () => void;
  onToggleCallCamera: () => void;
  onToggleCallScreenShare: () => void;
  onToggleCallPiP: () => void;
  onToggleCallCollapseStage: () => void;
  onChangeVoiceInputMode: (mode: VoiceInputMode) => void;
  onSetPttPressed: (pressed: boolean) => void;
  onEndCall: () => void;
  onClearPendingMention: () => void;
  onSelectTab: (tabId: string) => void;
  onCloseTab: (tabId: string, e: React.MouseEvent) => void;
  onOpenQuickSwitcher: () => void;
  onToggleViewMode: (tabId: string, mode: StreamViewMode, applyToAll?: boolean) => void;
  onSendMessage: (content: string, replyTo?: MessageReplyRef) => void;
  onToggleReaction: (messageId: string, reactionKey: ReactionKey) => void;
  onTriggerColek: () => void;
  onSendP2PFile: (fileInfo: { name: string; size: string; bytes: number; type: string }) => void;
  onCancelP2P: (transferId: string) => void;
  onUserClick: (contact: Contact, e: React.MouseEvent) => void;
  onToggleRightPanel: () => void;
  onMobileBackToList: () => void;
  onToggleIgnoreSession: (contactId: string) => void;
}

export const MESSAGE_REACTION_OPTIONS: {
  key: ReactionKey;
  emoji: string;
  labelId: string;
  labelEn: string;
}[] = [
  { key: 'like', emoji: '👍', labelId: 'Suka (Like)', labelEn: 'Like' },
  { key: 'laugh', emoji: '😂', labelId: 'Tertawa (Laugh)', labelEn: 'Laugh' },
  { key: 'heart', emoji: '❤️', labelId: 'Suka Banget (Heart)', labelEn: 'Heart' },
  { key: 'cool', emoji: '😎', labelId: 'Keren (Cool)', labelEn: 'Cool' },
  { key: 'fire', emoji: '🔥', labelId: 'Mantap (Fire)', labelEn: 'Fire' },
  { key: 'coffee', emoji: '☕', labelId: 'Ngopi (Coffee)', labelEn: 'Coffee' },
];

const CLASSIC_EMOTICONS = [
  { code: '☕', labelId: 'Ngopi', labelEn: 'Coffee' },
  { code: '👋', labelId: 'Sapa', labelEn: 'Wave' },
  { code: '😄', labelId: 'Senyum', labelEn: 'Smile' },
  { code: '⚡', labelId: 'Kilat P2P', labelEn: 'Fast P2P' },
  { code: '👍', labelId: 'Mantap', labelEn: 'Great' },
  { code: '🙏', labelId: 'Terima kasih', labelEn: 'Thanks' },
  { code: '💻', labelId: 'Ngoding', labelEn: 'Coding' },
  { code: '🌧️', labelId: 'Hujan', labelEn: 'Rain' },
];

const SLASH_COMMANDS = [
  {
    cmd: '/me ',
    descId: 'Aksi naratif (misal: /me menyeduh kopi)',
    descEn: 'Narrative action (e.g. /me brews coffee)',
  },
  {
    cmd: '/colek',
    descId: 'Getarkan panel obrolan lawan bicara (400ms)',
    descEn: 'Shake peer chat window (400ms)',
  },
  {
    cmd: '/slap ',
    descId: 'Teguran klasik mIRC dengan ikan trout',
    descEn: 'Classic mIRC slap with a large trout',
  },
  {
    cmd: '/whois ',
    descId: 'Lihat informasi teknis pengguna',
    descEn: 'Inspect user technical WHOIS card',
  },
  {
    cmd: '/clear',
    descId: 'Bersihkan layar pesan di tab aktif',
    descEn: 'Clear messages in the active tab',
  },
];

export const MessageStream: React.FC<MessageStreamProps> = ({
  tabs,
  activeTab,
  messages,
  currentUser,
  contacts,
  rooms,
  p2pTransfers,
  typingUsers,
  isDicolek,
  lastColekInfo,
  colekCooldown,
  showWatermark,
  isRightPanelOpen,
  pendingMention,
  lang,
  activeCall,
  onStartPrivateCall,
  onSimulateIncomingCall,
  onJoinRoomVoiceLounge,
  onToggleCallMic,
  onToggleCallCamera,
  onToggleCallScreenShare,
  onToggleCallPiP,
  onToggleCallCollapseStage,
  onChangeVoiceInputMode,
  onSetPttPressed,
  onEndCall,
  onClearPendingMention,
  onSelectTab,
  onCloseTab,
  onOpenQuickSwitcher,
  onToggleViewMode,
  onSendMessage,
  onToggleReaction,
  onTriggerColek,
  onSendP2PFile,
  onCancelP2P,
  onUserClick,
  onToggleRightPanel,
  onMobileBackToList,
  onToggleIgnoreSession,
}) => {
  const t = TRANSLATIONS[lang];
  const [inputText, setInputText] = useState('');
  const [showEmoticons, setShowEmoticons] = useState(false);
  const [showP2PPicker, setShowP2PPicker] = useState(false);
  const [showSlashHelper, setShowSlashHelper] = useState(false);
  const [isMotdExpanded, setIsMotdExpanded] = useState(true);
  const [openReactionPickerMsgId, setOpenReactionPickerMsgId] = useState<string | null>(null);
  const [replyingToMsg, setReplyingToMsg] = useState<MessageReplyRef | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const logContainerRef = useRef<HTMLDivElement>(null);
  const scrollPositionsRef = useRef<Record<string, number>>({});
  const prevTabIdRef = useRef<string>(activeTab.id);

  const activeRoom =
    activeTab.type === 'room' ? rooms.find((r) => r.id === activeTab.targetId) : undefined;
  const activeContact =
    activeTab.type === 'private' ? contacts.find((c) => c.id === activeTab.targetId) : undefined;

  const isCurrentTabInCall =
    Boolean(activeCall) && activeCall?.targetId === activeTab.targetId;

  useEffect(() => {
    setReplyingToMsg(null);
    setOpenReactionPickerMsgId(null);
  }, [activeTab.id]);

  useEffect(() => {
    if (pendingMention) {
      setInputText((prev) => {
        const prefix = prev.trim() ? `${prev.trim()} ` : '';
        return `${prefix}@${pendingMention} `;
      });
      onClearPendingMention();
      setTimeout(() => {
        textareaRef.current?.focus();
      }, 30);
    }
  }, [pendingMention, onClearPendingMention]);

  useEffect(() => {
    const container = logContainerRef.current;
    if (!container) return;

    if (prevTabIdRef.current !== activeTab.id) {
      const savedPos = scrollPositionsRef.current[activeTab.id];
      if (typeof savedPos === 'number') {
        container.scrollTop = savedPos;
      } else {
        container.scrollTop = container.scrollHeight;
      }
      prevTabIdRef.current = activeTab.id;
    } else {
      container.scrollTop = container.scrollHeight;
    }
  }, [activeTab.id, messages.length, activeTab.viewMode]);

  const handleScroll = () => {
    if (logContainerRef.current) {
      scrollPositionsRef.current[activeTab.id] = logContainerRef.current.scrollTop;
    }
  };

  const handleSend = () => {
    const trimmed = inputText.trim();
    if (!trimmed) return;
    onSendMessage(trimmed, replyingToMsg || undefined);
    setInputText('');
    setReplyingToMsg(null);
    setShowSlashHelper(false);
    setShowEmoticons(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    } else if (e.key === 'Escape') {
      setShowEmoticons(false);
      setShowP2PPicker(false);
      setShowSlashHelper(false);
      setReplyingToMsg(null);
    }
  };

  const handleRealFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const sizeMB = (file.size / (1024 * 1024)).toFixed(2);
    onSendP2PFile({
      name: file.name,
      size:
        Number(sizeMB) > 0.1
          ? `${sizeMB} MB`
          : `${Math.max(1, Math.round(file.size / 1024))} KB`,
      bytes: file.size,
      type: file.type || 'application/octet-stream',
    });
    setShowP2PPicker(false);
    e.target.value = '';
  };

  const findContactByUsername = (username: string): Contact | undefined => {
    const clean = username.replace(/^@/, '');
    if (clean.toLowerCase() === currentUser.username.toLowerCase()) return currentUser;
    return contacts.find((c) => c.username.toLowerCase() === clean.toLowerCase());
  };

  const resolveReactorHandle = (userId: string): string => {
    if (userId === 'me') return `@${currentUser.username}`;
    const peer = contacts.find((c) => c.id === userId);
    return peer ? `@${peer.username}` : `@${userId}`;
  };

  const renderReactionChips = (msg: ChatMessage, alignRight: boolean) => {
    const reactions = msg.reactions;
    if (!reactions) return null;
    const entries = MESSAGE_REACTION_OPTIONS.filter(
      (opt) => (reactions[opt.key]?.length || 0) > 0
    );
    if (entries.length === 0) return null;

    return (
      <div
        className={`flex flex-wrap items-center gap-1 mt-1 ${
          alignRight ? 'justify-end' : 'justify-start'
        }`}
      >
        {entries.map((opt) => {
          const userIds = reactions[opt.key] || [];
          const hasReacted = userIds.includes('me');
          const reactorNames = userIds.map(resolveReactorHandle).join(', ');
          const label = lang === 'id' ? opt.labelId : opt.labelEn;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onToggleReaction(msg.id, opt.key);
              }}
              title={`${label} — ${t.reactedByPrefix}: ${reactorNames}`}
              aria-label={`Reaction ${opt.key} (${userIds.length})`}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[11px] font-mono border transition-colors cursor-pointer select-none ${
                hasReacted
                  ? 'bg-sky-50 dark:bg-sky-950/70 text-[#0284C7] dark:text-sky-300 border-[#0284C7]/60 dark:border-sky-500/60 font-semibold'
                  : 'bg-white dark:bg-[#111827] text-[#64748B] dark:text-[#94A3B8] border-[#E2E8F0] dark:border-[#1F2937] hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <span>{opt.emoji}</span>
              <span className="text-[10px]">{userIds.length}</span>
            </button>
          );
        })}
      </div>
    );
  };

  const renderHoverReactionBar = (
    msg: ChatMessage,
    isMeBubble: boolean,
    openBelow: boolean = false
  ) => {
    const isPickerOpen = openReactionPickerMsgId === msg.id;

    return (
      <div
        className={`relative inline-flex items-center gap-0.5 transition-opacity ${
          isPickerOpen
            ? 'opacity-100 z-30'
            : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'
        }`}
      >
        {/* Quick Hover Bar: Quote Reply + Quick Reactions + Full Emoji Picker */}
        <div className="inline-flex items-center gap-0.5 px-1 py-0.5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-md shadow-xs">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setReplyingToMsg({
                id: msg.id,
                senderName: msg.senderName,
                content: msg.content,
              });
              setOpenReactionPickerMsgId(null);
              setTimeout(() => {
                textareaRef.current?.focus();
              }, 20);
            }}
            title={t.replyMsgTitle}
            aria-label={t.replyMsgTitle}
            className="w-6 h-6 rounded flex items-center justify-center text-[#64748B] dark:text-[#94A3B8] hover:text-[#0284C7] dark:hover:text-sky-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
          >
            <CornerUpLeft className="w-3.5 h-3.5" />
          </button>

          {MESSAGE_REACTION_OPTIONS.slice(0, 4).map((opt) => {
            const active = (msg.reactions?.[opt.key] || []).includes('me');
            return (
              <button
                key={opt.key}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleReaction(msg.id, opt.key);
                  setOpenReactionPickerMsgId(null);
                }}
                title={lang === 'id' ? opt.labelId : opt.labelEn}
                aria-label={`React ${opt.key}`}
                className={`w-6 h-6 rounded flex items-center justify-center text-xs transition-transform hover:scale-110 cursor-pointer ${
                  active
                    ? 'bg-sky-100 dark:bg-sky-900/60 ring-1 ring-[#0284C7]'
                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {opt.emoji}
              </button>
            );
          })}

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setOpenReactionPickerMsgId((prev) => (prev === msg.id ? null : msg.id));
            }}
            title={t.addReactionTitle}
            aria-label={t.addReactionTitle}
            className={`w-6 h-6 rounded flex items-center justify-center text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer ${
              isPickerOpen ? 'bg-slate-100 dark:bg-slate-800 text-[#0284C7]' : ''
            }`}
          >
            <SmilePlus className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Full Emoji Reaction Picker Popover */}
        {isPickerOpen && (
          <div
            onClick={(e) => e.stopPropagation()}
            className={`absolute ${
              openBelow ? 'top-full mt-1.5' : 'bottom-full mb-1.5'
            } ${
              isMeBubble ? 'right-0' : 'left-0'
            } z-40 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg shadow-lg p-1.5 flex items-center gap-1 select-none`}
          >
            {MESSAGE_REACTION_OPTIONS.map((opt) => {
              const active = (msg.reactions?.[opt.key] || []).includes('me');
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    onToggleReaction(msg.id, opt.key);
                    setOpenReactionPickerMsgId(null);
                  }}
                  title={lang === 'id' ? opt.labelId : opt.labelEn}
                  aria-label={`Pick reaction ${opt.key}`}
                  className={`flex flex-col items-center justify-center px-2 py-1 rounded-md text-xs transition-colors cursor-pointer ${
                    active
                      ? 'bg-sky-50 dark:bg-sky-950/70 text-[#0284C7] dark:text-sky-300 ring-1 ring-[#0284C7]/60'
                      : 'hover:bg-[#F8FAFC] dark:hover:bg-slate-800 text-[#0F172A] dark:text-[#F8FAFC]'
                  }`}
                >
                  <span className="text-sm leading-none">{opt.emoji}</span>
                  <span className="text-[9px] font-mono text-[#64748B] dark:text-[#94A3B8] mt-1">
                    {opt.key}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  const renderFormattedContent = (text: string, isMeBubble: boolean) => {
    return text.split(/(@[a-zA-Z0-9_]+)/g).map((part, i) => {
      if (part.startsWith('@')) {
        const mentioned = findContactByUsername(part);
        const isMentioningMe =
          part.toLowerCase() === `@${currentUser.username.toLowerCase()}`;
        return (
          <button
            key={i}
            type="button"
            onClick={(e) => {
              if (mentioned) onUserClick(mentioned, e);
            }}
            className={`font-semibold underline underline-offset-2 cursor-pointer ${
              isMeBubble
                ? 'text-white'
                : isMentioningMe
                ? 'bg-sky-100 dark:bg-sky-950/70 text-[#0284C7] dark:text-sky-300 px-1 rounded no-underline'
                : 'text-[#0284C7] dark:text-sky-400 hover:text-[#0369A1]'
            }`}
          >
            {part}
          </button>
        );
      }
      return part;
    });
  };

  const voiceParticipantsInActiveRoom = React.useMemo(() => {
    if (!activeRoom) return [];
    const all = [currentUser, ...contacts];
    const ids =
      activeCall && activeCall.mode === 'group' && activeCall.targetId === activeRoom.id
        ? activeCall.participantIds
        : activeRoom.voiceParticipantIds || [];
    return ids
      .map((id) => all.find((c) => c.id === id))
      .filter((c): c is Contact => Boolean(c));
  }, [activeRoom, activeCall, currentUser, contacts]);

  const allTabsShareActiveMode = tabs.every((tb) => tb.viewMode === activeTab.viewMode);

  return (
    <ColekEffectWrapper isDicolek={isDicolek} lastColekInfo={lastColekInfo} lang={lang}>
      {/* 1. Multi-Conversation Tab Bar */}
      <ChatTabs
        tabs={tabs}
        activeTabId={activeTab.id}
        contacts={contacts}
        lang={lang}
        onSelectTab={onSelectTab}
        onCloseTab={onCloseTab}
        onOpenQuickSwitcher={onOpenQuickSwitcher}
      />

      {/* 2. Header Ruangan / Kontak + Quick Call Buttons + Dual-View Toggle */}
      <div className="px-3.5 py-2 bg-white dark:bg-[#111827] border-b border-[#E2E8F0] dark:border-[#1F2937] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          {/* Mobile Back Button */}
          <button
            type="button"
            onClick={onMobileBackToList}
            aria-label="Back"
            className="md:hidden p-1.5 -ml-1 rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {activeRoom ? (
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                  {activeRoom.name}
                </span>
                {activeRoom.isLocked && (
                  <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                )}
                <span className="text-xs text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true">
                  ·
                </span>
                <span className="text-xs font-mono text-[#10B981] font-medium shrink-0">
                  {activeRoom.onlineCount}/{activeRoom.maxUsers} {t.activeCount}
                </span>
                <span
                  className="hidden sm:inline text-xs text-[#64748B] dark:text-[#94A3B8]"
                  aria-hidden="true"
                >
                  ·
                </span>
                <span className="hidden sm:inline text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8] shrink-0">
                  {activeRoom.latencyMs}ms
                </span>
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                {activeRoom.topic}
              </p>
            </div>
          ) : activeContact ? (
            <div className="flex items-center gap-2.5 min-w-0 flex-1">
              <button
                type="button"
                onClick={(e) => onUserClick(activeContact, e)}
                className="relative shrink-0 cursor-pointer"
              >
                <div
                  style={{
                    backgroundColor: activeContact.pastelBg,
                    color: activeContact.pastelText,
                    borderColor: activeContact.pastelBorder,
                  }}
                  className="w-8 h-8 rounded-md border flex items-center justify-center font-bold text-xs"
                >
                  {activeContact.avatarInitials}
                </div>
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-[#111827] ${getPresenceDotColor(
                    activeContact.status
                  )}`}
                />
              </button>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={(e) => onUserClick(activeContact, e)}
                    className="text-sm font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC] hover:underline truncate cursor-pointer"
                  >
                    @{activeContact.username}
                  </button>
                  <span className="text-xs text-[#64748B] dark:text-[#94A3B8]" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs text-[#64748B] dark:text-[#94A3B8] shrink-0">
                    {getPresenceLabel(activeContact.status, lang)}
                  </span>
                  <span
                    className="hidden sm:inline text-xs text-[#64748B] dark:text-[#94A3B8]"
                    aria-hidden="true"
                  >
                    ·
                  </span>
                  <span className="hidden sm:inline text-xs text-[#0284C7] dark:text-sky-400 font-medium shrink-0">
                    {translateGroup(activeContact.group, lang)}
                  </span>
                </div>
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate italic">
                  {activeContact.personalNote
                    ? `📌 ${activeContact.personalNote} — "${activeContact.statusMessage}"`
                    : `"${activeContact.statusMessage}"`}
                </p>
              </div>
            </div>
          ) : null}
        </div>

        {/* Right Header Controls: Private Call Actions + Dual-View Switcher + Roster Toggle */}
        <div className="flex items-center gap-1.5 shrink-0">
          {/* Private 1-on-1 Call Header Actions: Telepon Suara, Video Call, & Simulasikan Panggilan Masuk */}
          {activeContact && (
            <div className="flex items-center gap-1 mr-1">
              <button
                type="button"
                onClick={() => onStartPrivateCall(activeContact, false)}
                title={t.voiceCallBtn}
                aria-label={t.voiceCallBtn}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#10B981] hover:bg-emerald-600 rounded-md transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
              >
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">{t.voiceCallBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => onStartPrivateCall(activeContact, true)}
                title={t.videoCallBtn}
                aria-label={t.videoCallBtn}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] rounded-md transition-colors cursor-pointer whitespace-nowrap shadow-2xs"
              >
                <Video className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden xl:inline">{t.videoCallBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => onSimulateIncomingCall(activeContact)}
                title={t.simulateIncomingCallBtn}
                aria-label={t.simulateIncomingCallBtn}
                className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium text-[#0284C7] dark:text-sky-300 bg-sky-50 dark:bg-sky-950/60 hover:bg-sky-100 dark:hover:bg-sky-900/60 border border-sky-200 dark:border-sky-800 rounded-md transition-colors cursor-pointer whitespace-nowrap"
              >
                <PhoneIncoming className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden lg:inline">{t.simulateIncomingCallBtn}</span>
              </button>
            </div>
          )}

          {/* Dual-View Message Stream Toggle (Bubble Chat vs Log Klasik IRC) */}
          <div
            role="group"
            aria-label="Message view mode"
            className="flex items-center gap-0.5 p-0.5 bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded-md"
          >
            <button
              type="button"
              onClick={() => onToggleViewMode(activeTab.id, 'bubble')}
              title={t.viewModeBubbleTitle}
              aria-pressed={activeTab.viewMode === 'bubble'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                activeTab.viewMode === 'bubble'
                  ? 'bg-[#0284C7] text-white font-semibold shadow-2xs'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
              }`}
            >
              <MessageSquare className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{t.viewModeBubble}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleViewMode(activeTab.id, 'irc')}
              title={t.viewModeIrcTitle}
              aria-pressed={activeTab.viewMode === 'irc'}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                activeTab.viewMode === 'irc'
                  ? 'bg-[#0284C7] text-white font-semibold shadow-2xs'
                  : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC]'
              }`}
            >
              <AlignLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">{t.viewModeIrc}</span>
            </button>

            {tabs.length > 1 && (
              <button
                type="button"
                onClick={() => onToggleViewMode(activeTab.id, activeTab.viewMode, true)}
                title={`${t.applyViewModeAllTabs} (${
                  activeTab.viewMode === 'bubble' ? t.viewModeBubble : t.viewModeIrc
                })`}
                aria-label={t.applyViewModeAllTabs}
                className={`hidden md:inline-flex items-center justify-center w-6 h-6 rounded transition-colors cursor-pointer ${
                  allTabsShareActiveMode
                    ? 'text-[#0284C7] dark:text-sky-400 bg-sky-50/80 dark:bg-sky-950/40'
                    : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-slate-200/60 dark:hover:bg-slate-800'
                }`}
              >
                <Layers className="w-3 h-3" />
              </button>
            )}
          </div>

          {/* Toggle Right Roster / Contact Info Panel */}
          <button
            type="button"
            onClick={onToggleRightPanel}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] bg-[#F8FAFC] dark:bg-[#0B0F19] hover:bg-slate-100 dark:hover:bg-slate-800 border border-[#E2E8F0] dark:border-[#1F2937] rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            {isRightPanelOpen ? (
              <PanelRightClose className="w-3.5 h-3.5" />
            ) : (
              <PanelRightOpen className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">
              {activeRoom
                ? `${t.occupantsBtn} (${activeRoom.memberIds.length})`
                : t.infoP2PBtn}
            </span>
          </button>
        </div>
      </div>

      {/* 2B. Group Voice & Video Lounge Bar in Public Chatrooms */}
      {activeRoom && (
        <div className="px-3.5 py-2 bg-emerald-50/70 dark:bg-emerald-950/25 border-b border-emerald-200/80 dark:border-emerald-900/60 flex flex-wrap items-center justify-between gap-2 shrink-0 select-none">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
              {t.voiceLoungeActiveBanner.replace(
                '{count}',
                String(voiceParticipantsInActiveRoom.length)
              )}
            </span>

            {/* Mini Avatar Stack of Voice Lounge Participants */}
            <div className="flex -space-x-1.5 items-center">
              {voiceParticipantsInActiveRoom.slice(0, 6).map((vp, idx) => (
                <div
                  key={vp.id}
                  style={{
                    backgroundColor: vp.pastelBg,
                    color: vp.pastelText,
                    borderColor: vp.pastelBorder,
                  }}
                  title={`@${vp.username}`}
                  className={`w-6 h-6 rounded-full border flex items-center justify-center font-bold text-[9px] ${
                    idx === 0 || activeCall?.speakingIds.includes(vp.id)
                      ? 'ring-2 ring-[#10B981]'
                      : ''
                  }`}
                >
                  {vp.avatarInitials}
                </div>
              ))}
            </div>

            <span className="hidden md:inline text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
              ({t.callCodecGroup.replace('{ping}', String(activeRoom.latencyMs))})
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isCurrentTabInCall && activeCall?.mode === 'group' ? (
              <button
                type="button"
                onClick={onEndCall}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold text-white bg-[#EF4444] hover:bg-rose-600 transition-colors cursor-pointer"
              >
                <PhoneOff className="w-3.5 h-3.5" />
                <span>{t.leaveVoiceLoungeBtn}</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => onJoinRoomVoiceLounge(activeRoom, false)}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md text-xs font-semibold text-white bg-[#10B981] hover:bg-emerald-600 transition-colors cursor-pointer shadow-2xs"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  <span>{t.joinVoiceBtn}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onJoinRoomVoiceLounge(activeRoom, true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold text-white bg-[#0284C7] hover:bg-[#0369A1] transition-colors cursor-pointer shadow-2xs"
                >
                  <Video className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">{t.joinVideoBtn}</span>
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* 2C. Active Voice & Video Stage (Shown when in call and not minimized to PiP) */}
      {activeCall && !activeCall.isPiP && (
        <VoiceVideoStage
          callSession={activeCall}
          currentUser={currentUser}
          contacts={contacts}
          lang={lang}
          onToggleMic={onToggleCallMic}
          onToggleCamera={onToggleCallCamera}
          onToggleScreenShare={onToggleCallScreenShare}
          onTogglePiP={onToggleCallPiP}
          onToggleCollapseStage={onToggleCallCollapseStage}
          onChangeVoiceInputMode={onChangeVoiceInputMode}
          onSetPttPressed={onSetPttPressed}
          onEndCall={onEndCall}
          onUserClick={onUserClick}
        />
      )}

      {/* 2D. Collapsible MOTD (Message of the Day) Banner in Public Chatrooms */}
      {activeRoom && (
        <div className="bg-[#F8FAFC] dark:bg-[#0B0F19] border-b border-[#E2E8F0] dark:border-[#1F2937] px-3.5 py-1.5 shrink-0 select-none">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <Megaphone className="w-3.5 h-3.5 text-[#0284C7] shrink-0 mt-0.5" />
              <div className="min-w-0 flex-1">
                {isMotdExpanded ? (
                  <p className="text-xs text-[#0F172A] dark:text-slate-200 leading-relaxed">
                    <span className="font-mono font-semibold text-[#0284C7] mr-1.5">
                      [MOTD]
                    </span>
                    {activeRoom.motd}
                  </p>
                ) : (
                  <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                    <span className="font-mono font-semibold text-[#0284C7] mr-1.5">
                      [MOTD]
                    </span>
                    {activeRoom.motd}
                  </p>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setIsMotdExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded cursor-pointer shrink-0"
            >
              <span>{isMotdExpanded ? t.foldMotd : t.expandMotd}</span>
              {isMotdExpanded ? (
                <ChevronUp className="w-3 h-3" />
              ) : (
                <ChevronDown className="w-3 h-3" />
              )}
            </button>
          </div>
        </div>
      )}

      {/* 3. Message Stream Area */}
      <div
        ref={logContainerRef}
        onScroll={handleScroll}
        className={`relative flex-1 overflow-y-auto px-4 ${
          activeTab.viewMode === 'irc' ? 'py-2.5' : 'py-3'
        } bg-[#F8FAFC] dark:bg-[#0B0F19]`}
      >
        {showWatermark && (
          <div
            aria-hidden="true"
            style={{
              backgroundImage: `radial-gradient(currentColor 1px, transparent 1px)`,
              backgroundSize: '18px 18px',
            }}
            className="fixed inset-0 text-slate-900 dark:text-slate-200 opacity-[0.03] pointer-events-none z-0"
          />
        )}

        <div
          className={`relative z-10 ${
            activeTab.viewMode === 'irc' ? 'space-y-1' : 'space-y-1.5'
          }`}
        >
          {messages.map((msg, msgIndex) => {
            const isMe = msg.senderId === 'me';
            const openBelow = msgIndex <= 1;
            const prevMsg = msgIndex > 0 ? messages[msgIndex - 1] : undefined;
            const isGroupedWithPrev = isConsecutiveBubbleGroup(prevMsg, msg);

            const senderContact = isMe
              ? currentUser
              : contacts.find((c) => c.id === msg.senderId) ||
                findContactByUsername(msg.senderName);

            // Permanently Blocked user: hide completely without trace
            if (senderContact?.isBlocked && !isMe) {
              return null;
            }

            // Session Ignored user ("Senyapkan Sesi Ini"): hide content discreetly
            if (senderContact?.isIgnored && !isMe && msg.type === 'text') {
              return (
                <div
                  key={msg.id}
                  className="flex items-center justify-between px-2.5 py-0.5 bg-slate-100/80 dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded text-[11px] text-[#64748B] dark:text-[#94A3B8] italic"
                >
                  <span>{t.ignoredLineMsg.replace('{user}', msg.senderName)}</span>
                  <button
                    type="button"
                    onClick={() => onToggleIgnoreSession(senderContact.id)}
                    className="text-[#0284C7] dark:text-sky-400 hover:underline not-italic font-medium cursor-pointer ml-2"
                  >
                    {t.showLineBtn}
                  </button>
                </div>
              );
            }

            // System Voice / Call Event row
            if (msg.type === 'system-voice') {
              return (
                <div
                  key={msg.id}
                  className="flex items-center gap-2 px-3 py-1 bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60 rounded-md text-xs text-emerald-900 dark:text-emerald-200 font-medium my-1.5"
                >
                  <span className="font-mono text-[11px] text-emerald-700 dark:text-emerald-400 shrink-0">
                    [{msg.timestamp}]
                  </span>
                  <span>{msg.content}</span>
                </div>
              );
            }

            // System Join / Leave / Action row
            if (
              msg.type === 'system-join' ||
              msg.type === 'system-leave' ||
              msg.type === 'system-action'
            ) {
              return (
                <div
                  key={msg.id}
                  className="flex items-baseline gap-2 py-0.5 text-xs text-[#64748B] dark:text-[#94A3B8] italic"
                >
                  <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8] not-italic shrink-0">
                    [{msg.timestamp}]
                  </span>
                  <span className="leading-snug whitespace-pre-line">{msg.content}</span>
                </div>
              );
            }

            // System COLEK row
            if (msg.type === 'system-colek') {
              return (
                <div
                  key={msg.id}
                  className="flex items-center gap-2 px-3 py-1.5 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-md text-xs text-amber-900 dark:text-amber-200 font-medium my-1.5"
                >
                  <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400 shrink-0">
                    [{msg.timestamp}]
                  </span>
                  <span>⚡ {msg.content}</span>
                </div>
              );
            }

            // P2P File Drop Card
            if (msg.type === 'p2p-file') {
              const transfer = p2pTransfers.find((t) => t.id === msg.p2pTransferId);
              if (!transfer) return null;
              return (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    activeTab.viewMode === 'bubble' && isMe ? 'items-end' : 'items-start'
                  } py-1`}
                >
                  <P2PTransferCard transfer={transfer} lang={lang} onCancel={onCancelP2P} />
                </div>
              );
            }

            // ===============================================================
            // VIEW MODE A: LOG KLASIK IRC / COMPACT 1-LINE DESKTOP STREAM
            // ===============================================================
            if (activeTab.viewMode === 'irc') {
              const rolePrefix =
                msg.isMod || senderContact?.roomRoles?.[activeTab.targetId] === 'mod'
                  ? '@'
                  : '';
              return (
                <div
                  key={msg.id}
                  className="group relative flex flex-col py-0.5 px-1.5 rounded hover:bg-white/90 dark:hover:bg-[#111827] text-xs leading-relaxed transition-colors"
                >
                  <div className="flex items-baseline gap-1.5">
                    <span className="font-mono text-[11px] text-[#64748B] dark:text-[#94A3B8] shrink-0">
                      [{msg.timestamp}]
                    </span>

                    <button
                      type="button"
                      onClick={(e) => {
                        if (senderContact) onUserClick(senderContact, e);
                      }}
                      className={`font-mono font-bold hover:underline cursor-pointer shrink-0 ${
                        isMe
                          ? 'text-[#0284C7] dark:text-sky-400'
                          : rolePrefix === '@'
                          ? 'text-[#0F172A] dark:text-[#F8FAFC]'
                          : 'text-[#334155] dark:text-slate-300'
                      }`}
                    >
                      {rolePrefix}
                      {msg.senderName}:
                    </button>

                    <span className="text-[#0F172A] dark:text-[#F8FAFC] break-words flex-1">
                      {msg.replyTo && (
                        <span className="inline-flex items-center gap-1 px-1.5 py-0.5 mr-1.5 rounded bg-slate-200/70 dark:bg-slate-800 text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8] align-baseline">
                          <span>↪ @{msg.replyTo.senderName}:</span>
                          <span className="truncate max-w-[160px] italic">
                            &ldquo;{msg.replyTo.content}&rdquo;
                          </span>
                        </span>
                      )}
                      {renderFormattedContent(msg.content, false)}
                    </span>

                    {isMe && msg.delivered && (
                      <span
                        title={t.deliveredTitle}
                        className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8] shrink-0 ml-1"
                      >
                        ✓
                      </span>
                    )}

                    {/* Hover Emoji Reaction & Quote Reply Bar */}
                    <div className="shrink-0 ml-1 self-center">
                      {renderHoverReactionBar(msg, true, openBelow)}
                    </div>
                  </div>

                  {renderReactionChips(msg, false)}
                </div>
              );
            }

            // ===============================================================
            // VIEW MODE B: MODERN BUBBLE CHAT (Avatars, Smart Grouping, Quote Replies)
            // ===============================================================
            const isSenderMod =
              msg.isMod || senderContact?.roomRoles?.[activeTab.targetId] === 'mod';

            return (
              <div
                key={msg.id}
                className={`group flex flex-col ${
                  isMe ? 'items-end' : 'items-start'
                } ${isGroupedWithPrev ? 'mt-0.5' : 'mt-2.5'}`}
              >
                <div
                  className={`flex items-end gap-2 max-w-[92%] sm:max-w-[78%] ${
                    isMe ? 'flex-row-reverse' : 'flex-row'
                  }`}
                >
                  {/* Sender Avatar Column (Shown on first bubble of a sequence, spacer on consecutive bubbles) */}
                  <div className="w-8 shrink-0 flex flex-col items-center self-start">
                    {!isGroupedWithPrev ? (
                      <button
                        type="button"
                        onClick={(e) => {
                          if (senderContact) onUserClick(senderContact, e);
                        }}
                        title={`@${msg.senderName}`}
                        className="relative cursor-pointer group/avatar focus:outline-none"
                      >
                        <div
                          style={{
                            backgroundColor: senderContact?.pastelBg || '#E0F2FE',
                            color: senderContact?.pastelText || '#0369A1',
                            borderColor: senderContact?.pastelBorder || '#BAE6FD',
                          }}
                          className="w-8 h-8 rounded-lg border flex items-center justify-center font-bold text-[11px] shadow-2xs transition-transform group-hover/avatar:scale-105"
                        >
                          {senderContact?.avatarInitials ||
                            msg.senderName.slice(0, 2).toUpperCase()}
                        </div>
                        <span
                          className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-[#F8FAFC] dark:ring-[#0B0F19] ${getPresenceDotColor(
                            senderContact?.status || 'online'
                          )}`}
                        />
                      </button>
                    ) : (
                      <div className="w-8 h-1" aria-hidden="true" />
                    )}
                  </div>

                  {/* Modern Chat Bubble Card */}
                  <div
                    className={`relative px-3.5 py-2 border text-xs leading-relaxed shadow-2xs transition-colors ${
                      isMe
                        ? `bg-[#0284C7] text-white border-[#0284C7] rounded-2xl ${
                            !isGroupedWithPrev ? 'rounded-tr-xs' : ''
                          }`
                        : `bg-white dark:bg-[#1E293B] text-[#0F172A] dark:text-[#F1F5F9] border-[#E2E8F0] dark:border-[#1F2937] rounded-2xl ${
                            !isGroupedWithPrev ? 'rounded-tl-xs' : ''
                          }`
                    }`}
                  >
                    {/* Bubble Sender Header (Only shown on the first message of a consecutive group) */}
                    {!isGroupedWithPrev && (
                      <div className="flex items-center justify-between gap-3 mb-1">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              if (senderContact) onUserClick(senderContact, e);
                            }}
                            className={`inline-flex items-center gap-1 font-mono font-bold text-[11px] hover:underline cursor-pointer truncate ${
                              isMe
                                ? 'text-white'
                                : isSenderMod
                                ? 'text-[#0284C7] dark:text-sky-400'
                                : 'text-[#0F172A] dark:text-slate-100'
                            }`}
                          >
                            {isSenderMod && (
                              <Shield
                                className={`w-3 h-3 shrink-0 ${
                                  isMe ? 'text-sky-200' : 'text-[#0284C7] dark:text-sky-400'
                                }`}
                              />
                            )}
                            <span>@{msg.senderName}</span>
                          </button>

                          {!isMe && senderContact?.cityTag && activeTab.type === 'room' && (
                            <span className="text-[10px] px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-[#64748B] dark:text-slate-400 font-medium shrink-0">
                              {senderContact.cityTag}
                            </span>
                          )}
                        </div>
                      </div>
                    )}

                    {/* Quoted Reply Callout Inside Bubble */}
                    {msg.replyTo && (
                      <div
                        className={`mb-1.5 px-2.5 py-1.5 rounded-md border-l-2 text-[11px] leading-snug ${
                          isMe
                            ? 'bg-sky-700/60 border-sky-200 text-sky-50'
                            : 'bg-[#F8FAFC] dark:bg-[#0B0F19]/60 border-[#0284C7] text-[#64748B] dark:text-slate-300'
                        }`}
                      >
                        <div
                          className={`font-mono font-semibold text-[10px] mb-0.5 flex items-center gap-1 ${
                            isMe ? 'text-sky-100' : 'text-[#0284C7] dark:text-sky-400'
                          }`}
                        >
                          <CornerUpLeft className="w-2.5 h-2.5 shrink-0" />
                          <span>@{msg.replyTo.senderName}</span>
                        </div>
                        <p className="line-clamp-2 italic opacity-90">{msg.replyTo.content}</p>
                      </div>
                    )}

                    {/* Message Body + Inline Bottom-Right Timestamp & Delivery Status */}
                    <div className="flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
                      <p className="whitespace-pre-wrap break-words flex-1 min-w-[120px]">
                        {renderFormattedContent(msg.content, isMe)}
                      </p>

                      <span
                        className={`inline-flex items-center gap-1 font-mono text-[10px] leading-none shrink-0 ml-auto select-none ${
                          isMe ? 'text-sky-100/90' : 'text-[#64748B] dark:text-slate-400'
                        }`}
                      >
                        <span>{msg.timestamp}</span>
                        {isMe && msg.delivered && (
                          <span
                            title={t.deliveredTitle}
                            className="inline-flex items-center text-sky-100"
                          >
                            <CheckCheck className="w-3 h-3" />
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Hover Emoji Reaction Picker Trigger & Quick Reply Bar */}
                  <div className="shrink-0 self-center">
                    {renderHoverReactionBar(msg, isMe, openBelow)}
                  </div>
                </div>

                {/* Align reaction chips with the bubble (offset by avatar width w-8 + gap-2 = pl-10 / pr-10) */}
                <div className={isMe ? 'pr-10' : 'pl-10'}>
                  {renderReactionChips(msg, isMe)}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 4. Simulated Typing Indicator Bar */}
      {typingUsers.length > 0 && (
        <div className="px-4 py-1 bg-[#F8FAFC] dark:bg-[#0B0F19] border-t border-[#E2E8F0] dark:border-[#1F2937] text-[11px] text-[#64748B] dark:text-[#94A3B8] italic flex items-center gap-2 shrink-0">
          <span className="font-mono text-[#64748B] dark:text-[#94A3B8] not-italic">···</span>
          <span>
            {typingUsers.join(', ')} {t.isTyping}
          </span>
        </div>
      )}

      {/* 5. Input Box with Quote Reply Banner, Paperclip P2P Drop & COLEK! */}
      <div className="p-2.5 bg-white dark:bg-[#111827] border-t border-[#E2E8F0] dark:border-[#1F2937] shrink-0 relative">
        <input
          ref={fileInputRef}
          type="file"
          onChange={handleRealFileSelect}
          className="hidden"
        />

        {/* Active Quote Reply Preview Banner */}
        {replyingToMsg && (
          <div className="mb-2 px-3 py-1.5 rounded-md bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200/80 dark:border-sky-800/70 border-l-4 border-l-[#0284C7] flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#0284C7] dark:text-sky-400">
                <CornerUpLeft className="w-3 h-3 shrink-0" />
                <span>
                  {t.replyingToPrefix}{' '}
                  <span className="font-mono">@{replyingToMsg.senderName}</span>
                </span>
              </div>
              <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                {replyingToMsg.content}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setReplyingToMsg(null)}
              title={t.cancelReplyTitle}
              aria-label={t.cancelReplyTitle}
              className="p-1 rounded text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-sky-100/60 dark:hover:bg-sky-900/40 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {showP2PPicker && (
          <div className="absolute left-2.5 bottom-full mb-2 w-80 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg shadow-lg p-3 z-40 space-y-2.5 select-none">
            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-1.5">
              <div>
                <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                  {t.p2pDirectHeader}
                </p>
                <p className="text-[10px] text-[#0284C7] dark:text-sky-400 font-medium">
                  {t.p2pZeroServerBadge}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowP2PPicker(false)}
                className="text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-md bg-[#0284C7] hover:bg-[#0369A1] text-white cursor-pointer"
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>{t.chooseDeviceFile}</span>
            </button>

            <div className="space-y-1">
              <p className="text-[10px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                {t.simulateInstantFile}
              </p>
              {SAMPLE_P2P_FILES.map((f) => (
                <button
                  key={f.name}
                  type="button"
                  onClick={() => {
                    onSendP2PFile(f);
                    setShowP2PPicker(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-2 py-1.5 text-left text-xs text-[#0F172A] dark:text-[#F8FAFC] hover:bg-[#F8FAFC] dark:hover:bg-slate-800 border border-[#E2E8F0] dark:border-[#1F2937] rounded transition-colors cursor-pointer"
                >
                  <span className="truncate font-medium">{f.name}</span>
                  <span className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8] shrink-0">
                    {f.size}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {showEmoticons && (
          <div className="absolute left-12 bottom-full mb-2 w-64 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg shadow-lg p-2.5 z-40 select-none">
            <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-[11px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {t.classicEmoticons}
              </span>
              <button
                type="button"
                onClick={() => setShowEmoticons(false)}
                className="text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="grid grid-cols-4 gap-1">
              {CLASSIC_EMOTICONS.map((em) => (
                <button
                  key={em.code}
                  type="button"
                  onClick={() => {
                    setInputText((prev) => `${prev}${em.code} `);
                    setShowEmoticons(false);
                    textareaRef.current?.focus();
                  }}
                  className="flex flex-col items-center justify-center p-1.5 rounded hover:bg-[#F8FAFC] dark:hover:bg-slate-800 text-xs cursor-pointer"
                >
                  <span className="text-base">{em.code}</span>
                  <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8] mt-0.5">
                    {lang === 'id' ? em.labelId : em.labelEn}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {showSlashHelper && (
          <div className="absolute left-24 bottom-full mb-2 w-72 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg shadow-lg p-2.5 z-40 select-none">
            <div className="flex items-center justify-between mb-1.5 pb-1 border-b border-slate-100 dark:border-slate-800">
              <span className="text-[11px] font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {t.quickIrcCommands}
              </span>
              <button
                type="button"
                onClick={() => setShowSlashHelper(false)}
                className="text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="space-y-1">
              {SLASH_COMMANDS.map((sc) => (
                <button
                  key={sc.cmd}
                  type="button"
                  onClick={() => {
                    setInputText(sc.cmd);
                    setShowSlashHelper(false);
                    textareaRef.current?.focus();
                  }}
                  className="w-full flex items-center justify-between px-2 py-1 rounded hover:bg-[#F8FAFC] dark:hover:bg-slate-800 text-left text-xs cursor-pointer"
                >
                  <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                    {sc.cmd}
                  </span>
                  <span className="text-[10px] text-[#64748B] dark:text-[#94A3B8] truncate ml-2">
                    {lang === 'id' ? sc.descId : sc.descEn}
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex items-end gap-1.5">
          <button
            type="button"
            onClick={() => {
              setShowP2PPicker((prev) => !prev);
              setShowEmoticons(false);
              setShowSlashHelper(false);
            }}
            title={t.p2pDirectHeader}
            aria-label={t.p2pDirectHeader}
            className="p-2 rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] bg-[#F8FAFC] dark:bg-[#0B0F19] hover:bg-slate-100 dark:hover:bg-slate-800 border border-[#E2E8F0] dark:border-[#1F2937] transition-colors cursor-pointer shrink-0"
          >
            <Paperclip className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowEmoticons((prev) => !prev);
              setShowP2PPicker(false);
              setShowSlashHelper(false);
            }}
            title={t.classicEmoticons}
            aria-label={t.classicEmoticons}
            className="p-2 rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] bg-[#F8FAFC] dark:bg-[#0B0F19] hover:bg-slate-100 dark:hover:bg-slate-800 border border-[#E2E8F0] dark:border-[#1F2937] transition-colors cursor-pointer shrink-0"
          >
            <Smile className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setShowSlashHelper((prev) => !prev);
              setShowEmoticons(false);
              setShowP2PPicker(false);
            }}
            title={t.quickIrcCommands}
            aria-label={t.quickIrcCommands}
            className="hidden sm:inline-flex p-2 rounded-md text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] bg-[#F8FAFC] dark:bg-[#0B0F19] hover:bg-slate-100 dark:hover:bg-slate-800 border border-[#E2E8F0] dark:border-[#1F2937] transition-colors cursor-pointer shrink-0"
          >
            <Terminal className="w-4 h-4" />
          </button>

          {activeTab.type === 'private' && (
            <ColekButton
              onColek={onTriggerColek}
              cooldownSec={colekCooldown}
              targetName={activeContact ? activeContact.username : activeTab.title}
              lang={lang}
            />
          )}

          <div className="flex-1 min-w-0">
            <textarea
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={
                activeRoom
                  ? t.inputRoomPlaceholder.replace('{room}', activeRoom.name)
                  : t.inputPmPlaceholder.replace(
                      '{user}',
                      activeContact?.username || 'peer'
                    )
              }
              className="w-full px-3 py-1.5 text-xs bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded-md text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] focus:outline-none focus:bg-white dark:focus:bg-[#111827] focus:border-[#0284C7] resize-none leading-relaxed"
            />
          </div>

          <button
            type="button"
            onClick={handleSend}
            disabled={!inputText.trim()}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
              inputText.trim()
                ? 'bg-[#0284C7] hover:bg-[#0369A1] text-white'
                : 'bg-slate-100 dark:bg-slate-800 text-slate-400 dark:text-slate-500 border border-[#E2E8F0] dark:border-[#1F2937] cursor-not-allowed'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{t.sendBtn}</span>
          </button>
        </div>
      </div>
    </ColekEffectWrapper>
  );
};
