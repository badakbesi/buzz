import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Users,
  MessageSquare,
  Hash,
  User,
  Search,
  X,
  Edit3,
  Check,
  LogOut,
  Grid,
  ShieldAlert,
  Sun,
  Moon,
  Languages,
  Radio,
  Mic,
  MicOff,
  PhoneOff,
  Bell,
} from 'lucide-react';
import {
  Contact,
  PublicRoom,
  ChatMessage,
  P2PTransfer,
  ChatTab,
  PresenceStatus,
  SidebarSection,
  MobileNavTab,
  StreamViewMode,
  BuddyRequest,
  ContactGroup,
  RoomCategory,
  Language,
  ThemeMode,
  ActiveCallSession,
  IncomingCallOffer,
  VoiceInputMode,
  ReactionKey,
  AppNotification,
  MessageReplyRef,
  MessageReactions,
} from './types';
import {
  CURRENT_USER,
  INITIAL_CONTACTS,
  INITIAL_BUDDY_REQUESTS,
  INITIAL_ROOMS,
  INITIAL_MESSAGES,
  INITIAL_P2P_TRANSFERS,
  INITIAL_TABS,
  SAMPLE_P2P_FILES,
  PASTEL_AVATAR_PRESETS,
  INITIAL_NOTIFICATIONS,
} from './mockData';
import { BuddySidebar } from './components/BuddySidebar';
import { MessageStream } from './components/MessageStream';
import { RoomRoster } from './components/RoomRoster';
import { RoomBrowser } from './components/RoomBrowser';
import { UserPopover } from './components/UserPopover';
import { ProfileModal } from './components/ProfileModal';
import { EntryScreen } from './components/EntryScreen';
import { BlocklistModal } from './components/BlocklistModal';
import { AuthGateScreen, AuthSuccessPayload, PermintaanMasuk } from './components/AuthGateScreen';
import { Klien, alamatWs, ambilToken, hapusToken, simpanToken, type Jawaban, type Peristiwa } from './server/klien';
import * as peta from './server/peta';
import * as perintah from './server/perintah';
import { IncomingCallModal } from './components/IncomingCallModal';
import { FloatingPiPCall } from './components/FloatingPiPCall';
import {
  NotificationCenterModal,
  NotificationToastStack,
} from './components/NotificationCenter';
import { getPresenceDotColor, getPresenceLabel } from './components/ChatTabs';
import { soundEngine } from './utils/sound';
import { TRANSLATIONS, translateGroup } from './i18n';
import {
  getInitialsFromHandle,
  formatCallDuration,
  shouldTriggerPttOnSpace,
  toggleMessageReaction,
  shouldSuppressNotificationToast,
  countUnreadNotifications,
  markNotificationsReadByTarget,
  applyStreamViewModeToTabs,
} from './utils/sessionLogic';

/** Mode tiruan (`?demo`): data contoh lama tanpa server. Selain itu Buzz memakai buzz-server (Q202c3a). */
const MODE_DEMO = (() => {
  try {
    return new URLSearchParams(window.location.search).has('demo');
  } catch {
    return false;
  }
})();

const TAB_KOSONG: ChatTab = {
  id: 'tab-kosong',
  type: 'room',
  targetId: '',
  title: '',
  unreadCount: 0,
  viewMode: 'irc',
};

const formatNowTime = (): string => {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
};

const SIMULATED_PRIVATE_REPLIES: Record<Language, Record<string, string[]>> = {
  id: {
    'u-budi': [
      'Siap! Protokol TCP/WebSocket kita stabil sekali sore ini, latensi rata-rata di bawah 16ms.',
      'Setuju, enaknya di klien model klasik begini kita fokus ke substansi obrolan tanpa distraksi feed algoritma.',
      'Kalau ada berkas dokumentasi atau paket baru, klik ikon klip kertas di kiri bawah kotak pesan buat kirim P2P langsung ya!',
    ],
    'u-nadia': [
      'Wah mantap! Kontras mode Terang & Gelap ini bikin mata adem walau baca obrolan seharian.',
      'Sambil dengerin hujan di Bandung, paling enak memang ngobrol santai di #Ngopi-Malam ☕',
      'Terima kasih infonya! Nanti kukabari lagi kalau sketsa ikon barunya sudah beres.',
    ],
    'u-dimas': [
      'Jalur WebRTC DataChannel P2P langsung nyambung tanpa lewat server perantara, privasi & kecepatan maksimal ⚡',
      'Binary Tauri v2 di mesin Linux-ku cuma makan 18 MB RAM total saat buka 5 tab ruangan sekaligus.',
    ],
    default: [
      'Halo! Pesanmu sudah masuk dengan jernih. Lagi santai sore nih ☕',
      'Mantap! Senang bisa terhubung lagi lewat antarmuka yang ringan dan cepat seperti dulu.',
    ],
  },
  en: {
    'u-budi': [
      'Roger that! Our TCP/WebSocket transport is rock solid today, average latency under 16ms.',
      'Agreed—classic communication clients let us focus on real conversation without algorithmic feed noise.',
      'Whenever you have a new package or doc, hit the paperclip icon at the bottom-left for a direct P2P drop!',
    ],
    'u-nadia': [
      'Love it! Switching between Light and Dark mode keeps reading comfortable all day and night.',
      'Listening to the rain in Bandung while hanging out in #Ngopi-Malam ☕',
      'Thanks for the heads-up! I will ping you once the new icon sketches are ready.',
    ],
    'u-dimas': [
      'Direct WebRTC DataChannel P2P connects peer-to-peer with zero cloud relay storage ⚡',
      'Our Tauri v2 desktop binary uses just 18 MB RAM even with 5 active room tabs open.',
    ],
    default: [
      'Hey there! Your message came through loud and clear ☕',
      'Awesome! Great to catch up over a fast, lightweight client.',
    ],
  },
};

const SIMULATED_ROOM_REPLIES: Record<
  Language,
  Record<string, { senderId: string; text: string }[]>
> = {
  id: {
    'room-lobi': [
      {
        senderId: 'u-budi',
        text: 'Betul sekali! Di #Lobi-Nusantara semua pengguna bisa langsung klik nama untuk sapa lewat PM, @Mention, atau gabung ke Ruang Suara di atas.',
      },
      {
        senderId: 'u-nadia',
        text: 'Selamat bergabung buat teman-teman yang baru online sore ini 👋',
      },
      {
        senderId: 'u-arin',
        text: 'Suasana ruang obrolan komunitas yang hangat kayak era Nimbuzz & mig33 dulu memang nggak tergantikan ya.',
      },
    ],
    'room-ngopi': [
      {
        senderId: 'u-citra',
        text: 'Mari angkat cangkir masing-masing! Kopi tubruk maupun teh tawar semuanya sah ☕',
      },
      {
        senderId: 'u-nadia',
        text: 'Jangan lupa rehat sejenak dari layar kalau sudah 2 jam mengetik ya teman-teman.',
      },
    ],
    'room-rust': [
      {
        senderId: 'u-dimas',
        text: 'Kombinasi Rust + Tauri v2 + UI ringan tanpa animasi berat bikin baterai laptop awet seharian.',
      },
      {
        senderId: 'u-budi',
        text: 'Mode Log Klasik IRC di ruang publik ini bikin satu layar bisa muat puluhan baris diskusi teknis!',
      },
    ],
  },
  en: {
    'room-lobi': [
      {
        senderId: 'u-budi',
        text: 'Spot on! In #Lobi-Nusantara anyone can click a nickname to start a PM, @Mention, or hop into the Voice Lounge above.',
      },
      {
        senderId: 'u-nadia',
        text: 'Welcome to everyone who just hopped online 👋',
      },
      {
        senderId: 'u-arin',
        text: 'That warm community chatroom vibe from the classic Nimbuzz & mig33 days is timeless.',
      },
    ],
    'room-ngopi': [
      {
        senderId: 'u-citra',
        text: 'Raise your mugs! Fresh brewed coffee or tea—everyone is welcome ☕',
      },
      {
        senderId: 'u-nadia',
        text: 'Remember to rest your eyes for a minute after a long coding session!',
      },
    ],
    'room-rust': [
      {
        senderId: 'u-dimas',
        text: 'Rust + Tauri v2 + zero-bloat UI keeps CPU usage near zero all day.',
      },
      {
        senderId: 'u-budi',
        text: 'Compact IRC Log mode lets us fit dozens of technical lines on a single screen!',
      },
    ],
  },
};

export default function App() {
  // Theme (Light / Dark) & Language (ID / EN) state persisted in localStorage
  const [theme, setTheme] = useState<ThemeMode>(() => {
    try {
      const saved = window.localStorage.getItem('buzz_theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch {
      // ignore storage errors
    }
    return 'light';
  });
  const [lang, setLang] = useState<Language>('id');

  // Sync `.dark` class on `<html>` element and persist in localStorage
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem('buzz_theme', theme);
    } catch {
      // ignore storage errors
    }
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const toggleLang = useCallback(() => {
    setLang((prev) => (prev === 'id' ? 'en' : 'id'));
  }, []);

  const t = TRANSLATIONS[lang];

  // Auth Gate state: starts at AuthGateScreen unless ?autostart=1 is in the URL
  const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      return MODE_DEMO && params.get('autostart') === '1';
    } catch {
      return false;
    }
  });
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState<boolean>(false);

  // Core user & directory state
  const [currentUser, setCurrentUser] = useState<Contact>({
    ...CURRENT_USER,
    accountType: 'registered',
  });
  const [contacts, setContacts] = useState<Contact[]>(MODE_DEMO ? INITIAL_CONTACTS : []);
  const [buddyRequests, setBuddyRequests] = useState<BuddyRequest[]>(
    MODE_DEMO ? INITIAL_BUDDY_REQUESTS : []
  );
  const [rooms, setRooms] = useState<PublicRoom[]>(MODE_DEMO ? INITIAL_ROOMS : []);
  const [messagesByTarget, setMessagesByTarget] =
    useState<Record<string, ChatMessage[]>>(MODE_DEMO ? INITIAL_MESSAGES : {});
  const [p2pTransfers, setP2PTransfers] = useState<P2PTransfer[]>(
    MODE_DEMO ? INITIAL_P2P_TRANSFERS : []
  );

  // Voice & Video Call (Private 1-on-1 & Group Lounge) state
  const [activeCall, setActiveCall] = useState<ActiveCallSession | null>(null);
  const [incomingCallOffer, setIncomingCallOffer] = useState<IncomingCallOffer | null>(null);

  // Navigation & Tabs state
  const [tabs, setTabs] = useState<ChatTab[]>(MODE_DEMO ? INITIAL_TABS : []);
  const [activeTabId, setActiveTabId] = useState<string>(MODE_DEMO ? INITIAL_TABS[0].id : '');
  const [sidebarSection, setSidebarSection] = useState<SidebarSection>('contacts');
  const [isCenterCatalogOpen, setIsCenterCatalogOpen] = useState<boolean>(false);

  // Desktop Slim Buddy List Mode ("Mode Jendela Ramping" 290px ala YM / Nimbuzz PC)
  const [isSlimBuddyMode, setIsSlimBuddyMode] = useState<boolean>(false);

  // Mobile (< 768px) single-pane state
  const [mobileNavTab, setMobileNavTab] = useState<MobileNavTab>('chats');
  const [mobileChatOpen, setMobileChatOpen] = useState<boolean>(false);

  // Right column (Roster / Contact Info) visibility
  const [isRightPanelOpenDesktop, setIsRightPanelOpenDesktop] = useState<boolean>(true);
  const [isRightDrawerOpenTablet, setIsRightDrawerOpenTablet] = useState<boolean>(false);

  // Visual & Audio preferences
  const [showWatermark, setShowWatermark] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  // Interactive telemetry & simulation states
  const [sessionKilobytes, setSessionKilobytes] = useState<number>(21.8);
  const [currentPingMs, setCurrentPingMs] = useState<number>(14);
  const [typingByTarget, setTypingByTarget] = useState<Record<string, string[]>>({});
  const [isDicolek, setIsDicolek] = useState<boolean>(false);
  const [lastColekInfo, setLastColekInfo] = useState<{ sender: string; target: string } | null>(null);
  const [colekCooldown, setColekCooldown] = useState<number>(0);
  const [pendingMention, setPendingMention] = useState<string | null>(null);

  // Popovers & Modals
  const [popoverState, setPopoverState] = useState<{
    contact: Contact;
    position: { x: number; y: number };
  } | null>(null);
  const [profileModalContact, setProfileModalContact] = useState<Contact | null>(null);
  const [isEntryModalOpen, setIsEntryModalOpen] = useState<boolean>(false);
  const [isBlocklistModalOpen, setIsBlocklistModalOpen] = useState<boolean>(false);
  const [isQuickSwitcherOpen, setIsQuickSwitcherOpen] = useState<boolean>(false);
  const [quickSwitcherQuery, setQuickSwitcherQuery] = useState<string>('');

  // Real-time Notifications & Floating Toast state
  const [notifications, setNotifications] =
    useState<AppNotification[]>(MODE_DEMO ? INITIAL_NOTIFICATIONS : []);
  const [activeToasts, setActiveToasts] = useState<AppNotification[]>([]);
  const [isNotificationModalOpen, setIsNotificationModalOpen] = useState<boolean>(false);
  const [dndMuteToast, setDndMuteToast] = useState<boolean>(false);
  const [simNotifCursor, setSimNotifCursor] = useState<number>(0);

  // Mobile profile status editor
  const [mobileDraftStatus, setMobileDraftStatus] = useState<string>(currentUser.statusMessage);
  const [isEditingMobileStatus, setIsEditingMobileStatus] = useState<boolean>(false);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0] || TAB_KOSONG;
  const activeMessages = messagesByTarget[activeTab.targetId] || [];
  const activeRoom =
    activeTab.type === 'room' ? rooms.find((r) => r.id === activeTab.targetId) : undefined;
  const activeContact =
    activeTab.type === 'private' ? contacts.find((c) => c.id === activeTab.targetId) : undefined;

  const totalUnreadCount = tabs.reduce((acc, t) => acc + t.unreadCount, 0);
  const unreadNotificationCount = countUnreadNotifications(notifications);

  // Live Call Timer & Active Speaker Ring Simulation
  useEffect(() => {
    if (!activeCall) return;
    const timer = setInterval(() => {
      setActiveCall((prev) => {
        if (!prev) return null;
        const peers = prev.participantIds.filter((id) => id !== 'me');
        const nextSpeakerPool: string[] = [];
        if (peers.length > 0) {
          const pickedPeer = peers[prev.durationSec % peers.length];
          nextSpeakerPool.push(pickedPeer);
        }
        const meTransmitting =
          !prev.isMicMuted &&
          (prev.voiceInputMode === 'voice-activity'
            ? prev.durationSec % 3 === 0
            : prev.isPttPressed);
        if (meTransmitting) {
          nextSpeakerPool.push('me');
        }
        return {
          ...prev,
          durationSec: prev.durationSec + 1,
          speakingIds: nextSpeakerPool,
        };
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [activeCall?.id]);

  // Cooldown timer for COLEK button
  useEffect(() => {
    if (colekCooldown <= 0) return;
    const timer = setInterval(() => {
      setColekCooldown((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [colekCooldown]);

  // Animate active P2P file transfers smoothly to 100%
  useEffect(() => {
    const hasActive = p2pTransfers.some((t) => t.status === 'transferring');
    if (!hasActive) return;

    const interval = setInterval(() => {
      setP2PTransfers((prev) =>
        prev.map((tr) => {
          if (tr.status !== 'transferring') return tr;
          const nextProgress = Math.min(100, tr.progress + 9);
          return {
            ...tr,
            progress: nextProgress,
            status: nextProgress >= 100 ? 'completed' : 'transferring',
          };
        })
      );
    }, 600);

    return () => clearInterval(interval);
  }, [p2pTransfers]);

  // Periodic subtle typing indicator simulation on active tab
  useEffect(() => {
    if (!MODE_DEMO) return;
    const interval = setInterval(() => {
      if (Math.random() < 0.28) {
        const targetId = activeTab.targetId;
        const typerName =
          activeTab.type === 'private'
            ? activeContact?.username || 'Budi_Sby'
            : activeRoom
            ? contacts.find(
                (c) =>
                  activeRoom.memberIds.includes(c.id) &&
                  c.status === 'online' &&
                  !c.isBlocked &&
                  !c.isIgnored
              )?.username || 'Nadia_Bdg'
            : 'Budi_Sby';

        setTypingByTarget((prev) => ({ ...prev, [targetId]: [typerName] }));
        setTimeout(() => {
          setTypingByTarget((prev) => ({ ...prev, [targetId]: [] }));
        }, 2600);
      }
    }, 11000);

    return () => clearInterval(interval);
  }, [activeTab, activeContact, activeRoom, contacts]);

  // Global Keyboard Shortcuts:
  // - Alt + ArrowLeft / Alt + ArrowRight to cycle active chat tabs
  // - Space (Hold) for Push-to-Talk when in Voice Lounge / Call & not typing in inputs
  // - Esc to close popovers/drawers/modals
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPopoverState(null);
        setProfileModalContact(null);
        setIsQuickSwitcherOpen(false);
        setIsRightDrawerOpenTablet(false);
        setIsEntryModalOpen(false);
        setIsBlocklistModalOpen(false);
        setIncomingCallOffer(null);
        return;
      }

      if (e.altKey && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
        e.preventDefault();
        setIsCenterCatalogOpen(false);
        setTabs((currentTabs) => {
          if (currentTabs.length <= 1) return currentTabs;
          const idx = currentTabs.findIndex((t) => t.id === activeTabId);
          const nextIdx =
            e.key === 'ArrowRight'
              ? (idx + 1) % currentTabs.length
              : (idx - 1 + currentTabs.length) % currentTabs.length;
          const nextTab = currentTabs[nextIdx];
          setActiveTabId(nextTab.id);
          return currentTabs.map((t) =>
            t.id === nextTab.id ? { ...t, unreadCount: 0 } : t
          );
        });
        return;
      }

      // Push-to-Talk on Space key hold when in PTT mode and not typing in an input
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeCall &&
        activeCall.voiceInputMode === 'ptt' &&
        shouldTriggerPttOnSpace(e.key, activeEl?.tagName, activeEl?.isContentEditable)
      ) {
        e.preventDefault();
        setActiveCall((prev) =>
          prev
            ? {
                ...prev,
                isPttPressed: true,
                speakingIds: prev.speakingIds.includes('me')
                  ? prev.speakingIds
                  : ['me', ...prev.speakingIds],
              }
            : null
        );
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if ((e.key === ' ' || e.key === 'Spacebar') && activeCall?.voiceInputMode === 'ptt') {
        setActiveCall((prev) =>
          prev
            ? {
                ...prev,
                isPttPressed: false,
                speakingIds: prev.speakingIds.filter((id) => id !== 'me'),
              }
            : null
        );
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [activeTabId, activeCall]);

  const appendMessage = useCallback((targetId: string, msg: ChatMessage) => {
    setMessagesByTarget((prev) => ({
      ...prev,
      [targetId]: [...(prev[targetId] || []), msg],
    }));
    const addedKb = Math.max(0.1, Number(((msg.content.length + 64) / 1024).toFixed(2)));
    setSessionKilobytes((prev) => Number((prev + addedKb).toFixed(1)));
  }, []);

  const pushNotification = useCallback(
    (payload: Omit<AppNotification, 'id' | 'timestamp' | 'read'>) => {
      const newNotif: AppNotification = {
        ...payload,
        id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: formatNowTime(),
        read: false,
      };
      setNotifications((prev) => [newNotif, ...prev]);

      if (!shouldSuppressNotificationToast(currentUser.status, dndMuteToast)) {
        setActiveToasts((prev) => [newNotif, ...prev].slice(0, 3));
        setTimeout(() => {
          setActiveToasts((prev) => prev.filter((item) => item.id !== newNotif.id));
        }, 5500);
      }
    },
    [currentUser.status, dndMuteToast]
  );

  const openOrFocusTab = useCallback(
    (type: 'private' | 'room', targetId: string, title: string) => {
      setTabs((prev) => {
        const existing = prev.find((t) => t.targetId === targetId);
        if (existing) {
          setActiveTabId(existing.id);
          return prev.map((t) => (t.id === existing.id ? { ...t, unreadCount: 0 } : t));
        }
        const newTab: ChatTab = {
          id: `tab-${type}-${targetId}-${Date.now()}`,
          type,
          targetId,
          title,
          unreadCount: 0,
          viewMode: type === 'room' ? 'irc' : 'bubble',
        };
        setActiveTabId(newTab.id);
        return [...prev, newTab];
      });
      setNotifications((prev) => markNotificationsReadByTarget(prev, targetId));
      setIsCenterCatalogOpen(false);
      setIsSlimBuddyMode(false);
      setMobileChatOpen(true);
    },
    []
  );

  const handleSelectNotification = useCallback(
    (notif: AppNotification) => {
      if (!MODE_DEMO) {
        pilihNotifRef.current(notif);
        return;
      }
      setNotifications((prev) =>
        prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n))
      );
      setActiveToasts((prev) => prev.filter((t) => t.id !== notif.id));
      if (notif.targetType && notif.targetId && notif.targetTitle) {
        openOrFocusTab(notif.targetType, notif.targetId, notif.targetTitle);
      }
      setIsNotificationModalOpen(false);
    },
    [openOrFocusTab]
  );

  const handleSimulateIncomingNotification = useCallback(() => {
    if (!MODE_DEMO) return;
    const samples: Omit<AppNotification, 'id' | 'timestamp' | 'read'>[] = [
      {
        type: 'mention',
        title:
          lang === 'id'
            ? `@Budi_Sby menyebut Anda di #Lobi-Nusantara`
            : `@Budi_Sby mentioned you in #Lobi-Nusantara`,
        body:
          lang === 'id'
            ? `Halo @${currentUser.username}! Yuk gabung ke Ruang Suara di atas, kita lagi bahas rilis Tauri v2.`
            : `Hey @${currentUser.username}! Hop into the Voice Lounge above, we're discussing the Tauri v2 release.`,
        targetType: 'room',
        targetId: 'room-lobi',
        targetTitle: '#Lobi-Nusantara',
        senderHandle: 'Budi_Sby',
        avatarInitials: 'BS',
        pastelBg: '#D1FAE5',
        pastelText: '#047857',
        pastelBorder: '#A7F3D0',
      },
      {
        type: 'colek',
        title:
          lang === 'id'
            ? `⚡ COLEK! Perhatian dari @Nadia_Bdg`
            : `⚡ COLEK! Attention shake from @Nadia_Bdg`,
        body:
          lang === 'id'
            ? `@Nadia_Bdg mencolek Anda di jendela obrolan pribadi.`
            : `@Nadia_Bdg sent a COLEK! window shake in private chat.`,
        targetType: 'private',
        targetId: 'u-nadia',
        targetTitle: 'Nadia_Bdg',
        senderHandle: 'Nadia_Bdg',
        avatarInitials: 'NK',
        pastelBg: '#EDE9FE',
        pastelText: '#6D28D9',
        pastelBorder: '#DDD6FE',
      },
      {
        type: 'reaction',
        title:
          lang === 'id'
            ? `@Dimas_Jkt bereaksi 🔥 pada pesan Anda`
            : `@Dimas_Jkt reacted 🔥 to your message`,
        body: `"Binary Tauri v2 kita ukuran instalasinya cuma 3.6 MB..."`,
        targetType: 'room',
        targetId: 'room-rust',
        targetTitle: '#Bengkel-Rust',
        senderHandle: 'Dimas_Jkt',
        avatarInitials: 'DW',
        pastelBg: '#E0F2FE',
        pastelText: '#0369A1',
        pastelBorder: '#BAE6FD',
      },
      {
        type: 'pm',
        title:
          lang === 'id'
            ? `Pesan Pribadi dari @Arin_Bali`
            : `Private Message from @Arin_Bali`,
        body:
          lang === 'id'
            ? `Ratu, hasil scan film hitam-putih Denpasar sudah siap dikirim lewat P2P Langsung ya!`
            : `Ratu, the B&W analog film scans from Denpasar are ready for direct P2P drop!`,
        targetType: 'private',
        targetId: 'u-arin',
        targetTitle: 'Arin_Bali',
        senderHandle: 'Arin_Bali',
        avatarInitials: 'AP',
        pastelBg: '#FCE7F3',
        pastelText: '#BE185D',
        pastelBorder: '#FBCFE8',
      },
    ];

    const picked = samples[simNotifCursor % samples.length];
    setSimNotifCursor((prev) => prev + 1);
    if (picked.type === 'colek') {
      soundEngine.playColek();
    } else {
      soundEngine.playMessagePop();
    }
    pushNotification(picked);
  }, [lang, currentUser.username, simNotifCursor, pushNotification]);

  // =========================================================================
  // VOICE & VIDEO CALL (PRIVATE 1-ON-1 & GROUP LOUNGE) HANDLERS
  // =========================================================================
  const handleStartPrivateCall = useCallback(
    (contact: Contact, withVideo: boolean) => {
      if (!MODE_DEMO) {
        openOrFocusTab('private', contact.id, contact.username);
        belumTersedia(contact.id, 'panggilan');
        return;
      }
      openOrFocusTab('private', contact.id, contact.username);
      soundEngine.playCallConnect();

      const newSession: ActiveCallSession = {
        id: `call-priv-${Date.now()}`,
        mode: 'private',
        targetId: contact.id,
        title: `@${contact.username}`,
        startedAt: Date.now(),
        durationSec: 0,
        isMicMuted: false,
        isCameraOn: withVideo,
        isScreenSharing: false,
        isPiP: false,
        isStageCollapsed: false,
        voiceInputMode: 'voice-activity',
        isPttPressed: false,
        participantIds: ['me', contact.id],
        speakingIds: [contact.id],
        videoEnabledIds: withVideo ? ['me', contact.id] : [],
        codecLabel: `Opus 48kbps • ${contact.pingMs || 18}ms`,
        latencyMs: contact.pingMs || 18,
      };
      setActiveCall(newSession);

      appendMessage(contact.id, {
        id: `sys-call-${Date.now()}`,
        targetId: contact.id,
        senderId: 'system',
        senderName: currentUser.username,
        content:
          lang === 'id'
            ? `🎙️ Panggilan ${withVideo ? 'Video' : 'Suara'} P2P WebRTC tersambung dengan @${contact.username} (Opus 48kbps • ${contact.pingMs || 18}ms)`
            : `🎙️ P2P WebRTC ${withVideo ? 'Video' : 'Voice'} Call connected with @${contact.username} (Opus 48kbps • ${contact.pingMs || 18}ms)`,
        timestamp: formatNowTime(),
        type: 'system-voice',
      });
    },
    [openOrFocusTab, appendMessage, currentUser.username, lang]
  );

  const handleSimulateIncomingCall = useCallback((contact?: Contact) => {
    if (!MODE_DEMO) return;
    const caller =
      contact ||
      contacts.find((c) => c.id === 'u-budi') ||
      contacts[0];
    soundEngine.playCallRing();
    setIncomingCallOffer({
      id: `inc-${Date.now()}`,
      callerId: caller.id,
      caller,
      initialVideo: true,
      timestamp: formatNowTime(),
    });
  }, [contacts]);

  const handleAcceptIncomingCall = useCallback(
    (offer: IncomingCallOffer, withVideo: boolean) => {
      setIncomingCallOffer(null);
      handleStartPrivateCall(offer.caller, withVideo);
    },
    [handleStartPrivateCall]
  );

  const handleDeclineIncomingCallWithMessage = useCallback(
    (offer: IncomingCallOffer, quickMessage: string) => {
      setIncomingCallOffer(null);
      soundEngine.playCallEnd();
      openOrFocusTab('private', offer.caller.id, offer.caller.username);

      appendMessage(offer.caller.id, {
        id: `sys-decline-${Date.now()}`,
        targetId: offer.caller.id,
        senderId: 'system',
        senderName: currentUser.username,
        content:
          lang === 'id'
            ? `📵 Panggilan masuk dari @${offer.caller.username} ditolak dengan pesan singkat.`
            : `📵 Incoming call from @${offer.caller.username} declined with a quick reply.`,
        timestamp: formatNowTime(),
        type: 'system-voice',
      });

      appendMessage(offer.caller.id, {
        id: `msg-decline-${Date.now()}`,
        targetId: offer.caller.id,
        senderId: 'me',
        senderName: currentUser.username,
        content: quickMessage,
        timestamp: formatNowTime(),
        type: 'text',
        delivered: true,
      });
    },
    [openOrFocusTab, appendMessage, currentUser.username, lang]
  );

  const handleJoinRoomVoiceLounge = useCallback(
    (room: PublicRoom, withVideo: boolean) => {
      if (!MODE_DEMO) {
        belumTersedia(room.id, 'panggilan');
        return;
      }
      openOrFocusTab('room', room.id, room.name);
      soundEngine.playCallConnect();

      const existingVoiceIds = room.voiceParticipantIds || ['u-budi', 'u-nadia'];
      const mergedParticipants = existingVoiceIds.includes('me')
        ? existingVoiceIds
        : ['me', ...existingVoiceIds];

      setRooms((prev) =>
        prev.map((r) =>
          r.id === room.id ? { ...r, voiceParticipantIds: mergedParticipants } : r
        )
      );

      const newSession: ActiveCallSession = {
        id: `call-lounge-${room.id}-${Date.now()}`,
        mode: 'group',
        targetId: room.id,
        title: `${room.name} Lounge`,
        startedAt: Date.now(),
        durationSec: 0,
        isMicMuted: false,
        isCameraOn: withVideo,
        isScreenSharing: false,
        isPiP: false,
        isStageCollapsed: false,
        voiceInputMode: 'voice-activity',
        isPttPressed: false,
        participantIds: mergedParticipants,
        speakingIds: [mergedParticipants.find((id) => id !== 'me') || 'me'],
        videoEnabledIds: withVideo ? ['me', 'u-budi'] : ['u-budi'],
        codecLabel: `64 kbps Opus • ${room.latencyMs}ms`,
        latencyMs: room.latencyMs,
      };
      setActiveCall(newSession);

      appendMessage(room.id, {
        id: `sys-voice-join-${Date.now()}`,
        targetId: room.id,
        senderId: 'system',
        senderName: currentUser.username,
        content:
          lang === 'id'
            ? `🎙️ @${currentUser.username} bergabung ke obrolan suara (${room.name})`
            : `🎙️ @${currentUser.username} joined the voice lounge (${room.name})`,
        timestamp: formatNowTime(),
        type: 'system-voice',
      });
    },
    [openOrFocusTab, appendMessage, currentUser.username, lang]
  );

  const handleEndCall = useCallback(() => {
    if (!activeCall) return;
    soundEngine.playCallEnd();

    if (activeCall.mode === 'group') {
      setRooms((prev) =>
        prev.map((r) =>
          r.id === activeCall.targetId
            ? {
                ...r,
                voiceParticipantIds: (r.voiceParticipantIds || []).filter(
                  (id) => id !== 'me'
                ),
              }
            : r
        )
      );
      appendMessage(activeCall.targetId, {
        id: `sys-voice-leave-${Date.now()}`,
        targetId: activeCall.targetId,
        senderId: 'system',
        senderName: currentUser.username,
        content:
          lang === 'id'
            ? `🎙️ @${currentUser.username} keluar dari obrolan suara (Durasi: ${formatCallDuration(activeCall.durationSec)})`
            : `🎙️ @${currentUser.username} left the voice lounge (Duration: ${formatCallDuration(activeCall.durationSec)})`,
        timestamp: formatNowTime(),
        type: 'system-voice',
      });
    } else {
      appendMessage(activeCall.targetId, {
        id: `sys-call-end-${Date.now()}`,
        targetId: activeCall.targetId,
        senderId: 'system',
        senderName: currentUser.username,
        content:
          lang === 'id'
            ? `📞 Panggilan dengan ${activeCall.title} selesai (Durasi: ${formatCallDuration(activeCall.durationSec)})`
            : `📞 Call with ${activeCall.title} ended (Duration: ${formatCallDuration(activeCall.durationSec)})`,
        timestamp: formatNowTime(),
        type: 'system-voice',
      });
    }

    setActiveCall(null);
  }, [activeCall, appendMessage, currentUser.username, lang]);

  const handleToggleCallMic = useCallback(() => {
    setActiveCall((prev) =>
      prev ? { ...prev, isMicMuted: !prev.isMicMuted } : null
    );
  }, []);

  const handleToggleCallCamera = useCallback(() => {
    setActiveCall((prev) => {
      if (!prev) return null;
      const nextCam = !prev.isCameraOn;
      const nextVideoIds = nextCam
        ? prev.videoEnabledIds.includes('me')
          ? prev.videoEnabledIds
          : ['me', ...prev.videoEnabledIds]
        : prev.videoEnabledIds.filter((id) => id !== 'me');
      return { ...prev, isCameraOn: nextCam, videoEnabledIds: nextVideoIds };
    });
  }, []);

  const handleToggleCallScreenShare = useCallback(() => {
    setActiveCall((prev) =>
      prev ? { ...prev, isScreenSharing: !prev.isScreenSharing } : null
    );
  }, []);

  const handleToggleCallPiP = useCallback(() => {
    setActiveCall((prev) => (prev ? { ...prev, isPiP: !prev.isPiP } : null));
  }, []);

  const handleToggleCallCollapseStage = useCallback(() => {
    setActiveCall((prev) =>
      prev ? { ...prev, isStageCollapsed: !prev.isStageCollapsed } : null
    );
  }, []);

  const handleChangeVoiceInputMode = useCallback((mode: VoiceInputMode) => {
    setActiveCall((prev) =>
      prev ? { ...prev, voiceInputMode: mode, isPttPressed: false } : null
    );
  }, []);

  const handleSetPttPressed = useCallback((pressed: boolean) => {
    setActiveCall((prev) => {
      if (!prev) return null;
      const nextSpeaking = pressed
        ? prev.speakingIds.includes('me')
          ? prev.speakingIds
          : ['me', ...prev.speakingIds]
        : prev.speakingIds.filter((id) => id !== 'me');
      return { ...prev, isPttPressed: pressed, speakingIds: nextSpeaking };
    });
  }, []);

  const handleSelectTab = (tabId: string) => {
    setActiveTabId(tabId);
    setIsCenterCatalogOpen(false);
    const chosen = tabs.find((t) => t.id === tabId);
    if (chosen) {
      setNotifications((prev) => markNotificationsReadByTarget(prev, chosen.targetId));
    }
    setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, unreadCount: 0 } : t)));
  };

  const handleCloseTab = (tabId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (tabs.length <= 1) return;
    const idx = tabs.findIndex((t) => t.id === tabId);
    const nextTabs = tabs.filter((t) => t.id !== tabId);
    setTabs(nextTabs);
    if (!MODE_DEMO) {
      const ditutup = tabs.find((t) => t.id === tabId);
      if (ditutup?.type === 'room') keluarRuangServer(ditutup.targetId);
    }
    if (activeTabId === tabId) {
      const nextActive = nextTabs[Math.max(0, idx - 1)];
      setActiveTabId(nextActive.id);
    }
  };

  const handleToggleViewMode = (
    tabId: string,
    mode: StreamViewMode,
    applyToAll: boolean = false
  ) => {
    setTabs((prev) => applyStreamViewModeToTabs(prev, tabId, mode, applyToAll));
  };

  const handleToggleReaction = useCallback(
    (messageId: string, reactionKey: ReactionKey) => {
      if (!MODE_DEMO) {
        void reaksiServer(messageId, reactionKey);
        return;
      }
      const targetId = activeTab.targetId;
      let didAdd = false;
      setMessagesByTarget((prev) => {
        const list = prev[targetId] || [];
        const updated = list.map((msg) => {
          if (msg.id !== messageId) return msg;
          const res = toggleMessageReaction(msg.reactions, reactionKey, 'me');
          didAdd = res.added;
          return {
            ...msg,
            reactions: res.nextReactions,
          };
        });
        return {
          ...prev,
          [targetId]: updated,
        };
      });
      if (didAdd) {
        soundEngine.playMessagePop();
      }
    },
    [activeTab.targetId]
  );

  // =========================================================================
  // BUDDY LIST, GROUPS & FRIEND REQUEST HANDLERS
  // =========================================================================
  const handleApproveBuddyRequest = (requestId: string) => {
    if (!MODE_DEMO) {
      void terimaTemanServer(requestId);
      return;
    }
    const req = buddyRequests.find((r) => r.id === requestId);
    if (!req) return;

    const newFriend: Contact = {
      id: `u-${req.username.toLowerCase()}-${Date.now()}`,
      username: req.username,
      displayName: req.displayName,
      avatarInitials: req.avatarInitials,
      pastelBg: req.pastelBg,
      pastelText: req.pastelText,
      pastelBorder: req.pastelBorder,
      status: 'online',
      statusMessage: req.greeting,
      cityTag: req.cityTag,
      interestTag: req.interestTag,
      clientInfo: 'Buzz Web / PWA Client',
      pingMs: 19,
      joinedYear: 2026,
      idleMinutes: 0,
      group: req.suggestedGroup,
      personalNote:
        lang === 'id'
          ? `Disetujui dari permintaan pertemanan (${req.cityTag})`
          : `Approved from buddy request (${req.cityTag})`,
      isFriend: true,
    };

    setContacts((prev) => [newFriend, ...prev]);
    setBuddyRequests((prev) => prev.filter((r) => r.id !== requestId));
    setMessagesByTarget((prev) => ({
      ...prev,
      [newFriend.id]: [
        {
          id: `pm-init-${Date.now()}`,
          targetId: newFriend.id,
          senderId: newFriend.id,
          senderName: newFriend.username,
          content: req.greeting,
          timestamp: formatNowTime(),
          type: 'text',
          delivered: true,
        },
      ],
    }));
    soundEngine.playMessagePop();
  };

  const handleRejectBuddyRequest = (requestId: string) => {
    if (!MODE_DEMO) {
      void tolakTemanServer(requestId);
      return;
    }
    setBuddyRequests((prev) => prev.filter((r) => r.id !== requestId));
  };

  const handleAddContactByHandle = (
    rawHandle: string,
    group: ContactGroup,
    note: string
  ) => {
    if (!MODE_DEMO) {
      void mintaTemanServer(rawHandle, group, note);
      return;
    }
    const cleanHandle = rawHandle.replace(/^@/, '').replace(/\s+/g, '_');
    const existing = contacts.find(
      (c) => c.username.toLowerCase() === cleanHandle.toLowerCase()
    );

    if (existing) {
      setContacts((prev) =>
        prev.map((c) =>
          c.id === existing.id
            ? {
                ...c,
                isFriend: true,
                isBlocked: false,
                group,
                personalNote: note || c.personalNote,
              }
            : c
        )
      );
      openOrFocusTab('private', existing.id, existing.username);
      return;
    }

    const preset =
      PASTEL_AVATAR_PRESETS[
        Math.floor(Math.random() * PASTEL_AVATAR_PRESETS.length)
      ];
    const newContact: Contact = {
      id: `u-custom-${Date.now()}`,
      username: cleanHandle,
      displayName: cleanHandle.replace(/_/g, ' '),
      avatarInitials: cleanHandle.slice(0, 2).toUpperCase(),
      pastelBg: preset.bg,
      pastelText: preset.text,
      pastelBorder: preset.border,
      status: 'online',
      statusMessage:
        lang === 'id'
          ? 'Baru bergabung di daftar teman Buzz'
          : 'Newly added to Buzz buddy list',
      cityTag: 'Nusantara',
      interestTag: 'Komunitas',
      clientInfo: 'Tauri v2 Desktop • Buzz',
      pingMs: 17,
      joinedYear: 2026,
      idleMinutes: 0,
      group,
      personalNote: note || undefined,
      isFriend: true,
    };

    setContacts((prev) => [newContact, ...prev]);
    setMessagesByTarget((prev) => ({
      ...prev,
      [newContact.id]: [
        {
          id: `sys-add-${Date.now()}`,
          targetId: newContact.id,
          senderId: 'system',
          senderName: 'System',
          content:
            lang === 'id'
              ? `→ @${newContact.username} telah ditambahkan ke grup "${group}".`
              : `→ @${newContact.username} has been added to group "${translateGroup(group, 'en')}".`,
          timestamp: formatNowTime(),
          type: 'system-join',
        },
      ],
    }));
    openOrFocusTab('private', newContact.id, newContact.username);
  };

  const handleUpdateContactGroupAndNote = (
    contactId: string,
    group: ContactGroup,
    personalNote: string
  ) => {
    if (!MODE_DEMO) {
      void ubahGrupServer(contactId, group, personalNote);
      return;
    }
    setContacts((prev) =>
      prev.map((c) =>
        c.id === contactId
          ? { ...c, group, personalNote: personalNote || undefined, isFriend: true }
          : c
      )
    );
  };

  const handleRemoveContact = (contactId: string) => {
    if (!MODE_DEMO) {
      void hapusTemanServer(contactId);
      return;
    }
    setContacts((prev) =>
      prev.map((c) => (c.id === contactId ? { ...c, isFriend: false } : c))
    );
  };

  // =========================================================================
  // MODERATION: SESSION IGNORE & PERMANENT BLOCKLIST HANDLERS
  // =========================================================================
  const handleToggleIgnoreSession = (contactId: string) => {
    if (!MODE_DEMO) {
      const c = contacts.find((x) => x.id === contactId);
      if (c) void abaikanServer(c.username, !c.isIgnored, c.accountType === 'guest');
      return;
    }
    setContacts((prev) =>
      prev.map((c) => (c.id === contactId ? { ...c, isIgnored: !c.isIgnored } : c))
    );
  };

  const handleToggleBlockPermanent = (contactId: string) => {
    if (!MODE_DEMO) {
      const c = contacts.find((x) => x.id === contactId);
      if (c) void blokirServer(c.username, !c.isBlocked);
      return;
    }
    const target = contacts.find((c) => c.id === contactId);
    if (!target) return;
    const willBeBlocked = !target.isBlocked;

    setContacts((prev) =>
      prev.map((c) =>
        c.id === contactId
          ? {
              ...c,
              isBlocked: willBeBlocked,
              blockedAt: willBeBlocked ? `14 Nov 2026, ${formatNowTime()}` : undefined,
            }
          : c
      )
    );

    if (willBeBlocked) {
      setTabs((prevTabs) => {
        const filtered = prevTabs.filter((t) => t.targetId !== contactId);
        if (filtered.length > 0 && activeTab.targetId === contactId) {
          setActiveTabId(filtered[0].id);
        }
        return filtered.length > 0 ? filtered : prevTabs;
      });
    }
  };

  const handleBlockByHandle = (rawHandle: string) => {
    if (!MODE_DEMO) {
      const h = perintah.handleArg(rawHandle);
      if (h) void blokirServer(h, true);
      return;
    }
    const clean = rawHandle.replace(/^@/, '').trim();
    const existing = contacts.find(
      (c) => c.username.toLowerCase() === clean.toLowerCase()
    );
    if (existing) {
      setContacts((prev) =>
        prev.map((c) =>
          c.id === existing.id
            ? { ...c, isBlocked: true, blockedAt: `14 Nov 2026, ${formatNowTime()}` }
            : c
        )
      );
      return;
    }

    const blockedContact: Contact = {
      id: `u-blocked-${Date.now()}`,
      username: clean,
      displayName: clean,
      avatarInitials: clean.slice(0, 2).toUpperCase(),
      pastelBg: '#FEE2E2',
      pastelText: '#991B1B',
      pastelBorder: '#FECACA',
      status: 'offline',
      statusMessage: lang === 'id' ? 'Akun diblokir permanen' : 'Permanently blocked account',
      cityTag: '-',
      interestTag: '-',
      clientInfo: 'Blocked Peer',
      pingMs: 0,
      joinedYear: 2026,
      group: 'Teman Nongkrong',
      isFriend: false,
      isBlocked: true,
      blockedAt: `14 Nov 2026, ${formatNowTime()}`,
    };
    setContacts((prev) => [...prev, blockedContact]);
  };

  // =========================================================================
  // CHAT, COLEK & EPHEMERAL ROOM HANDLERS
  // =========================================================================
  const handleTriggerColek = useCallback(() => {
    if (colekCooldown > 0) return;
    if (!MODE_DEMO) {
      void colekServer();
      return;
    }

    const targetLabel =
      activeTab.type === 'private'
        ? activeContact?.username || activeTab.title
        : activeRoom?.name || activeTab.title;

    soundEngine.playColek();
    setIsDicolek(true);
    setLastColekInfo({ sender: currentUser.username, target: targetLabel });
    setColekCooldown(4);

    setTimeout(() => {
      setIsDicolek(false);
    }, 450);

    const colekMsg: ChatMessage = {
      id: `colek-${Date.now()}`,
      targetId: activeTab.targetId,
      senderId: 'me',
      senderName: currentUser.username,
      content:
        lang === 'id'
          ? `Anda mencolek ${targetLabel}`
          : `You sent a COLEK! to ${targetLabel}`,
      timestamp: formatNowTime(),
      type: 'system-colek',
    };
    appendMessage(activeTab.targetId, colekMsg);

    if (activeTab.type === 'private' && activeContact && !activeContact.isBlocked) {
      const targetId = activeTab.targetId;
      setTypingByTarget((prev) => ({ ...prev, [targetId]: [activeContact.username] }));
      setTimeout(() => {
        setTypingByTarget((prev) => ({ ...prev, [targetId]: [] }));
        soundEngine.playMessagePop();
        appendMessage(targetId, {
          id: `reply-colek-${Date.now()}`,
          targetId,
          senderId: activeContact.id,
          senderName: activeContact.username,
          content:
            lang === 'id'
              ? `Waduh bergetar jendelaku! 😄 Hadir @${currentUser.username}, ada apa nih?`
              : `Whoa, my chat window just shook! 😄 Here @${currentUser.username}, what's up?`,
          timestamp: formatNowTime(),
          type: 'text',
          delivered: true,
        });
      }, 1200);
    }
  }, [
    colekCooldown,
    activeTab,
    activeContact,
    activeRoom,
    currentUser.username,
    appendMessage,
    lang,
  ]);

  const handleSendMessage = (rawContent: string, replyTo?: MessageReplyRef) => {
    if (!MODE_DEMO) {
      void kirimServer(rawContent, replyTo);
      return;
    }
    const targetId = activeTab.targetId;

    if (rawContent.startsWith('/')) {
      const parts = rawContent.split(' ');
      const cmd = parts[0].toLowerCase();
      const arg = parts.slice(1).join(' ').trim();

      if (cmd === '/colek') {
        handleTriggerColek();
        return;
      }

      if (cmd === '/clear') {
        setMessagesByTarget((prev) => ({
          ...prev,
          [targetId]: [
            {
              id: `sys-clear-${Date.now()}`,
              targetId,
              senderId: 'system',
              senderName: 'System',
              content:
                lang === 'id'
                  ? 'Layar log percakapan telah dibersihkan.'
                  : 'Conversation log has been cleared.',
              timestamp: formatNowTime(),
              type: 'system-action',
            },
          ],
        }));
        return;
      }

      if (cmd === '/me') {
        appendMessage(targetId, {
          id: `act-${Date.now()}`,
          targetId,
          senderId: 'me',
          senderName: currentUser.username,
          content: `* ${currentUser.username} ${
            arg || (lang === 'id' ? 'tersenyum santai' : 'smiles')
          }`,
          timestamp: formatNowTime(),
          type: 'system-action',
        });
        return;
      }

      if (cmd === '/slap') {
        const slapTarget = arg || (activeContact ? activeContact.username : 'Budi_Sby');
        appendMessage(targetId, {
          id: `slap-${Date.now()}`,
          targetId,
          senderId: 'me',
          senderName: currentUser.username,
          content:
            lang === 'id'
              ? `* ${currentUser.username} menepuk bahu ${slapTarget} dengan ikan trout besar khas mIRC! 🐟`
              : `* ${currentUser.username} slaps ${slapTarget} around a bit with a large mIRC trout! 🐟`,
          timestamp: formatNowTime(),
          type: 'system-action',
        });
        return;
      }

      if (cmd === '/whois') {
        const cleanName = (arg || activeContact?.username || 'Budi_Sby').replace(/^@/, '');
        const found =
          contacts.find((c) => c.username.toLowerCase() === cleanName.toLowerCase()) ||
          activeContact ||
          contacts[0];
        if (found) {
          setProfileModalContact(found);
        }
        return;
      }
    }

    const isMod = activeRoom ? currentUser.roomRoles?.[activeRoom.id] === 'mod' : false;
    const newMsg: ChatMessage = {
      id: `msg-${Date.now()}`,
      targetId,
      senderId: 'me',
      senderName: currentUser.username,
      isMod,
      content: rawContent,
      timestamp: formatNowTime(),
      type: 'text',
      delivered: true,
      replyTo,
    };

    soundEngine.playMessagePop();
    appendMessage(targetId, newMsg);

    if (
      activeTab.type === 'private' &&
      activeContact &&
      activeContact.status !== 'offline' &&
      !activeContact.isBlocked
    ) {
      const dict = SIMULATED_PRIVATE_REPLIES[lang];
      const replyPool = dict[activeContact.id] || dict.default;
      const pickedReply = replyPool[Math.floor(Math.random() * replyPool.length)];

      setTimeout(() => {
        setTypingByTarget((prev) => ({ ...prev, [targetId]: [activeContact.username] }));
      }, 550);

      setTimeout(() => {
        setTypingByTarget((prev) => ({ ...prev, [targetId]: [] }));
        soundEngine.playMessagePop();
        appendMessage(targetId, {
          id: `reply-${Date.now()}`,
          targetId,
          senderId: activeContact.id,
          senderName: activeContact.username,
          content: pickedReply,
          timestamp: formatNowTime(),
          type: 'text',
          delivered: true,
        });
        pushNotification({
          type: 'pm',
          title:
            lang === 'id'
              ? `Pesan Pribadi dari @${activeContact.username}`
              : `Private Message from @${activeContact.username}`,
          body: pickedReply,
          targetType: 'private',
          targetId: activeContact.id,
          targetTitle: activeContact.username,
          senderHandle: activeContact.username,
          avatarInitials: activeContact.avatarInitials,
          pastelBg: activeContact.pastelBg,
          pastelText: activeContact.pastelText,
          pastelBorder: activeContact.pastelBorder,
        });
      }, 1900);
    } else if (activeTab.type === 'room' && activeRoom) {
      const roomDict = SIMULATED_ROOM_REPLIES[lang];
      const roomPool = roomDict[activeRoom.id] || roomDict['room-lobi'];
      const picked = roomPool[Math.floor(Math.random() * roomPool.length)];
      const responder = contacts.find((c) => c.id === picked.senderId) || contacts[0];

      if (!responder.isBlocked && !responder.isIgnored) {
        setTimeout(() => {
          setTypingByTarget((prev) => ({ ...prev, [targetId]: [responder.username] }));
        }, 700);

        setTimeout(() => {
          setTypingByTarget((prev) => ({ ...prev, [targetId]: [] }));
          soundEngine.playMessagePop();
          appendMessage(targetId, {
            id: `room-reply-${Date.now()}`,
            targetId,
            senderId: responder.id,
            senderName: responder.username,
            isMod: responder.roomRoles?.[activeRoom.id] === 'mod',
            content: picked.text,
            timestamp: formatNowTime(),
            type: 'text',
            delivered: true,
          });
          pushNotification({
            type: 'mention',
            title:
              lang === 'id'
                ? `@${responder.username} membalas di ${activeRoom.name}`
                : `@${responder.username} replied in ${activeRoom.name}`,
            body: picked.text,
            targetType: 'room',
            targetId: activeRoom.id,
            targetTitle: activeRoom.name,
            senderHandle: responder.username,
            avatarInitials: responder.avatarInitials,
            pastelBg: responder.pastelBg,
            pastelText: responder.pastelText,
            pastelBorder: responder.pastelBorder,
          });
        }, 2100);
      }
    }
  };

  const handleSendP2PFile = (fileInfo: {
    name: string;
    size: string;
    bytes: number;
    type: string;
  }) => {
    if (!MODE_DEMO) {
      belumTersedia(activeTab.targetId, 'berkas');
      return;
    }
    const peerName =
      activeTab.type === 'private'
        ? activeContact?.username || 'Budi_Sby'
        : activeRoom?.name || '#Lobi-Nusantara';
    const peerId = activeTab.type === 'private' ? activeContact?.id || 'u-budi' : activeTab.targetId;

    const newTransfer: P2PTransfer = {
      id: `p2p-${Date.now()}`,
      fileName: fileInfo.name,
      fileSize: fileInfo.size,
      fileSizeBytes: fileInfo.bytes,
      fileType: fileInfo.type,
      progress: 14,
      speedMbps: Number((2.1 + Math.random() * 2.4).toFixed(1)),
      status: 'transferring',
      direction: 'outgoing',
      peerId,
      peerName,
      timestamp: formatNowTime(),
      protocol: t.p2pZeroServerBadge,
    };

    setP2PTransfers((prev) => [newTransfer, ...prev]);

    const fileMsg: ChatMessage = {
      id: `msg-p2p-${Date.now()}`,
      targetId: activeTab.targetId,
      senderId: 'me',
      senderName: currentUser.username,
      content: fileInfo.name,
      timestamp: formatNowTime(),
      type: 'p2p-file',
      p2pTransferId: newTransfer.id,
      delivered: true,
    };

    soundEngine.playMessagePop();
    appendMessage(activeTab.targetId, fileMsg);
  };

  const handleCancelP2P = (transferId: string) => {
    setP2PTransfers((prev) =>
      prev.map((t) => (t.id === transferId ? { ...t, status: 'cancelled' } : t))
    );
  };

  const handleSimulateRoomJoinLeave = () => {
    if (!MODE_DEMO) return;
    if (!activeRoom) return;
    soundEngine.playRoomEvent();

    const candidates = contacts.filter((c) => c.id !== 'me' && !c.isBlocked);
    const randomContact = candidates[Math.floor(Math.random() * candidates.length)];
    const isCurrentlyIn = activeRoom.memberIds.includes(randomContact.id);

    if (isCurrentlyIn && activeRoom.memberIds.length > 4) {
      setRooms((prev) =>
        prev.map((r) =>
          r.id === activeRoom.id
            ? {
                ...r,
                onlineCount: Math.max(1, r.onlineCount - 1),
                memberIds: r.memberIds.filter((id) => id !== randomContact.id),
              }
            : r
        )
      );
      appendMessage(activeRoom.id, {
        id: `sys-leave-${Date.now()}`,
        targetId: activeRoom.id,
        senderId: 'system',
        senderName: randomContact.username,
        content:
          lang === 'id'
            ? `← ${randomContact.username} keluar dari ${activeRoom.name} (Ping timeout: 180s)`
            : `← ${randomContact.username} left ${activeRoom.name} (Ping timeout: 180s)`,
        timestamp: formatNowTime(),
        type: 'system-leave',
      });
    } else {
      setRooms((prev) =>
        prev.map((r) =>
          r.id === activeRoom.id
            ? {
                ...r,
                onlineCount: r.onlineCount + 1,
                memberIds: r.memberIds.includes(randomContact.id)
                  ? r.memberIds
                  : [...r.memberIds, randomContact.id],
              }
            : r
        )
      );
      appendMessage(activeRoom.id, {
        id: `sys-join-${Date.now()}`,
        targetId: activeRoom.id,
        senderId: 'system',
        senderName: randomContact.username,
        content:
          lang === 'id'
            ? `→ ${randomContact.username} [~${randomContact.username.toLowerCase()}@nusantara.id] bergabung ke ${activeRoom.name}`
            : `→ ${randomContact.username} [~${randomContact.username.toLowerCase()}@nusantara.id] joined ${activeRoom.name}`,
        timestamp: formatNowTime(),
        type: 'system-join',
      });
    }
  };

  const handleCreateEphemeralRoom = (roomData: {
    name: string;
    category: RoomCategory;
    topic: string;
    motd: string;
    password?: string;
  }) => {
    if (!MODE_DEMO) {
      void buatRuangServer(roomData);
      return;
    }
    const formattedName = roomData.name.startsWith('#')
      ? roomData.name.replace(/\s+/g, '-')
      : `#${roomData.name.replace(/\s+/g, '-')}`;

    const existing = rooms.find(
      (r) => r.name.toLowerCase() === formattedName.toLowerCase()
    );
    if (existing) {
      openOrFocusTab('room', existing.id, existing.name);
      return;
    }

    const newRoom: PublicRoom = {
      id: `room-eph-${Date.now()}`,
      name: formattedName,
      topic: roomData.topic,
      motd: roomData.motd,
      category: roomData.category,
      onlineCount: 2,
      maxUsers: 50,
      latencyMs: 14,
      isLocked: Boolean(roomData.password),
      password: roomData.password,
      isEphemeral: true,
      memberIds: ['me', 'u-budi'],
      voiceParticipantIds: ['u-budi'],
    };

    setRooms((prev) => [newRoom, ...prev]);
    setMessagesByTarget((prev) => ({
      ...prev,
      [newRoom.id]: [
        {
          id: `sys-init-${Date.now()}`,
          targetId: newRoom.id,
          senderId: 'system',
          senderName: 'System',
          content:
            lang === 'id'
              ? `→ Ruangan Sementara ${newRoom.name} telah dibuat (${newRoom.category}). Ruangan otomatis ditutup saat penghuni terakhir keluar.`
              : `→ Ephemeral Room ${newRoom.name} created. Room automatically closes when the last occupant leaves.`,
          timestamp: formatNowTime(),
          type: 'system-join',
        },
      ],
    }));
    openOrFocusTab('room', newRoom.id, newRoom.name);
  };

  const handleConfirmEntry = (updated: {
    username: string;
    displayName: string;
    cityTag: string;
    interestTag: string;
    status: PresenceStatus;
    statusMessage: string;
    pastelBg: string;
    pastelText: string;
    pastelBorder: string;
  }) => {
    if (!MODE_DEMO) {
      void profilServer(updated);
      return;
    }
    const initials = updated.username.slice(0, 2).toUpperCase();
    setCurrentUser((prev) => ({
      ...prev,
      ...updated,
      avatarInitials: initials,
    }));

    appendMessage(activeTab.targetId, {
      id: `sys-nick-${Date.now()}`,
      targetId: activeTab.targetId,
      senderId: 'system',
      senderName: updated.username,
      content:
        lang === 'id'
          ? `→ Identitas jaringan diperbarui menjadi @${updated.username} (${updated.cityTag} • ${updated.interestTag})`
          : `→ Network identity updated to @${updated.username} (${updated.cityTag} • ${updated.interestTag})`,
      timestamp: formatNowTime(),
      type: 'system-join',
    });
  };

  const handleUserClick = (contact: Contact, e: React.MouseEvent) => {
    e.stopPropagation();
    setPopoverState({
      contact,
      position: { x: e.clientX, y: e.clientY },
    });
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      soundEngine.enabled = next;
      return next;
    });
  };

  const handlePingRefresh = () => {
    const newPing = Math.floor(11 + Math.random() * 9);
    setCurrentPingMs(newPing);
    setSessionKilobytes((prev) => Number((prev + 0.2).toFixed(1)));
  };

  const handleAuthSuccess = (payload: AuthSuccessPayload) => {
    const initials = getInitialsFromHandle(payload.username);
    setCurrentUser((prev) => ({
      ...prev,
      accountType: payload.accountType,
      username: payload.username,
      displayName: payload.displayName,
      avatarInitials: initials,
      cityTag: payload.cityTag,
      interestTag: payload.interestTag,
      status: payload.status,
      statusMessage: payload.statusMessage,
      pastelBg: payload.pastelBg,
      pastelText: payload.pastelText,
      pastelBorder: payload.pastelBorder,
    }));
    setMobileDraftStatus(payload.statusMessage);
    setIsAuthenticated(true);
    soundEngine.playRoomEvent();
  };

  const handleConfirmLogout = () => {
    if (!MODE_DEMO) {
      void keluarServer();
      return;
    }
    if (currentUser.accountType === 'guest') {
      setContacts(INITIAL_CONTACTS);
      setBuddyRequests(INITIAL_BUDDY_REQUESTS);
    }
    setActiveCall(null);
    setIncomingCallOffer(null);
    setPopoverState(null);
    setProfileModalContact(null);
    setIsLogoutModalOpen(false);
    setIsSlimBuddyMode(false);
    setMobileChatOpen(false);
    setIsAuthenticated(false);
  };

  // =========================================================================
  // MODE SERVER (Q202c3a): buzz-server lewat WebSocket (server/klien.ts, server/peta.ts). `?demo` = data tiruan lama.
  // Fungsi di bawah dipanggil dari handler di atas; keadaan terbaru dibaca lewat ref agar tidak basi.
  // =========================================================================
  const klienRef = useRef<Klien | null>(null);
  const sayaRef = useRef<string>('');
  const tamuRef = useRef<boolean>(false);
  const masukRef = useRef<boolean>(false);
  const ruangMasukRef = useRef<Set<string>>(new Set());
  const riwayatRef = useRef<Set<string>>(new Set());
  const langRef = useRef<Language>(lang);
  langRef.current = lang;
  const activeTabRef = useRef<ChatTab>(activeTab);
  activeTabRef.current = activeTab;
  const roomsRef = useRef<PublicRoom[]>(rooms);
  roomsRef.current = rooms;
  const kontakRef = useRef<Contact[]>(contacts);
  kontakRef.current = contacts;
  const pesanRef = useRef<Record<string, ChatMessage[]>>(messagesByTarget);
  pesanRef.current = messagesByTarget;
  const [sambungan, setSambungan] = useState<'menyambung' | 'tersambung' | 'terputus'>('terputus');
  const [sesiSiap, setSesiSiap] = useState<boolean>(MODE_DEMO);

  const id = () => langRef.current === 'id';

  const catatanLokal = (targetId: string, isi: string) => {
    if (!targetId) return;
    appendMessage(targetId, {
      id: `lokal-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      targetId,
      senderId: 'system',
      senderName: 'Buzz',
      content: isi,
      timestamp: formatNowTime(),
      type: 'system-action',
    });
  };

  const belumTersedia = (targetId: string, apa: 'panggilan' | 'berkas') =>
    catatanLokal(
      targetId,
      id()
        ? apa === 'panggilan'
          ? 'Panggilan suara/video belum tersedia di server Buzz v0.1 (menyusul Q202d-e).'
          : 'Kirim berkas P2P belum tersedia di server Buzz v0.1 (menyusul Q202d).'
        : apa === 'panggilan'
          ? 'Voice/video calls are not available on Buzz server v0.1 yet (coming in Q202d-e).'
          : 'P2P file transfer is not available on Buzz server v0.1 yet (coming in Q202d).'
    );

  const handleLawan = (targetId: string): string =>
    kontakRef.current.find((c) => c.id === targetId)?.username ||
    tabs.find((t) => t.targetId === targetId)?.title ||
    '';

  const ubahSemuaPesan = (f: (m: ChatMessage) => ChatMessage) =>
    setMessagesByTarget((prev) => {
      const hasil: Record<string, ChatMessage[]> = {};
      for (const [k, v] of Object.entries(prev)) hasil[k] = v.map(f);
      return hasil;
    });

  const ubahReaksi = (mid: string, siapa: string, kunci: ReactionKey, nyala: boolean) =>
    ubahSemuaPesan((m) => {
      if (m.id !== mid) return m;
      const r: MessageReactions = { ...(m.reactions || {}) };
      const daftar = (r[kunci] || []).filter((x) => x !== siapa);
      if (nyala) daftar.push(siapa);
      if (daftar.length > 0) r[kunci] = daftar;
      else delete r[kunci];
      return { ...m, reactions: Object.keys(r).length > 0 ? r : undefined };
    });

  /** Pesan dari server (jawaban `kirim` atau peristiwa `pesan`) masuk ke layar. */
  const terimaPesan = (ps: peta.PesanSrv, dariSaya = false) => {
    const saya = sayaRef.current;
    const m = peta.kePesan(ps, saya, langRef.current);
    const target = m.targetId;
    setMessagesByTarget((prev) => ({ ...prev, [target]: peta.sisipPesan(prev[target] || [], [m]) }));
    const masukDariOrang = !dariSaya && m.senderId !== 'me';
    const aktif = activeTabRef.current.targetId === target;
    if (ps.ruang === null) {
      const lawan = peta.samaHandle(ps.dari, saya) ? ps.ke || '' : ps.dari;
      setContacts((prev) =>
        prev.some((c) => c.id === target)
          ? prev
          : [...prev, peta.keKontak({ handle: lawan, status: 'online' }, { teman: false })]
      );
      if (masukDariOrang) {
        setTabs((prev) => {
          if (prev.some((t) => t.targetId === target)) {
            return aktif ? prev : prev.map((t) => (t.targetId === target ? { ...t, unreadCount: t.unreadCount + 1 } : t));
          }
          return [
            ...prev,
            { id: `tab-private-${target}`, type: 'private', targetId: target, title: lawan, unreadCount: 1, viewMode: 'bubble' },
          ];
        });
        if (aktif) void klienRef.current?.minta('baca', { user: lawan });
      }
    } else if (masukDariOrang && !aktif) {
      setTabs((prev) => prev.map((t) => (t.targetId === target ? { ...t, unreadCount: t.unreadCount + 1 } : t)));
    }
    if (masukDariOrang) {
      if (ps.jenis === 'colek') {
        soundEngine.playColek();
        setIsDicolek(true);
        setLastColekInfo({ sender: ps.dari, target: saya });
        setTimeout(() => setIsDicolek(false), 450);
      } else if (ps.jenis === 'teks' || ps.jenis === 'aksi') {
        soundEngine.playMessagePop();
      }
    }
  };

  const olahPeristiwa = (e: Peristiwa) => {
    if (!masukRef.current) return;
    const saya = sayaRef.current;
    switch (e.ev) {
      case 'pesan':
        terimaPesan(e.pesan as peta.PesanSrv);
        break;
      case 'pesan_ubah': {
        const m = peta.kePesan(e.pesan as peta.PesanSrv, saya, langRef.current);
        setMessagesByTarget((prev) => ({ ...prev, [m.targetId]: peta.sisipPesan(prev[m.targetId] || [], [m]) }));
        break;
      }
      case 'pesan_hapus': {
        const mid = peta.idPesan(e.pesan);
        const isi = id() ? `🗑 Pesan dihapus oleh @${e.oleh}` : `🗑 Message deleted by @${e.oleh}`;
        ubahSemuaPesan((m) =>
          m.id === mid ? { ...m, type: 'system-action', content: isi, reactions: undefined, replyTo: undefined } : m
        );
        break;
      }
      case 'reaksi':
        ubahReaksi(peta.idPesan(e.pesan), peta.samaHandle(e.user, saya) ? 'me' : e.user, e.kunci as ReactionKey, !!e.nyala);
        break;
      case 'ruang_gabung': {
        const rid = peta.idRuang(e.ruang);
        const p = e.penghuni as peta.PenghuniSrv;
        const mid = peta.idAnggota(p.handle, saya);
        setRooms((prev) =>
          prev.map((r) =>
            r.id === rid && !r.memberIds.includes(mid)
              ? { ...r, memberIds: [...r.memberIds, mid], onlineCount: r.onlineCount + 1 }
              : r
          )
        );
        if (mid !== 'me') setContacts((prev) => peta.gabungKontak(prev, [peta.kontakPenghuni(p, rid)]));
        break;
      }
      case 'ruang_pergi': {
        const rid = peta.idRuang(e.ruang);
        const mid = peta.idAnggota(e.user, saya);
        setRooms((prev) =>
          prev.map((r) =>
            r.id === rid && r.memberIds.includes(mid)
              ? { ...r, memberIds: r.memberIds.filter((x) => x !== mid), onlineCount: Math.max(0, r.onlineCount - 1) }
              : r
          )
        );
        break;
      }
      case 'ruang_berubah': {
        const baru = peta.keRuang(e.ruang as peta.RuangSrv);
        setRooms((prev) => prev.map((r) => (r.id === baru.id ? { ...baru, memberIds: r.memberIds } : r)));
        break;
      }
      case 'ruang_peran': {
        const rid = peta.idRuang(e.ruang);
        const peran: 'mod' | 'member' = e.peran === 'mod' || e.peran === 'pemilik' || e.peran === 'admin' ? 'mod' : 'member';
        if (peta.samaHandle(e.user, saya)) {
          setCurrentUser((prev) => ({ ...prev, roomRoles: { ...(prev.roomRoles || {}), [rid]: peran } }));
        } else {
          const cid = peta.idKontak(e.user);
          setContacts((prev) =>
            prev.map((c) => (c.id === cid ? { ...c, roomRoles: { ...(c.roomRoles || {}), [rid]: peran } } : c))
          );
        }
        break;
      }
      case 'ruang_dikick': {
        const rid = peta.idRuang(e.ruang);
        ruangMasukRef.current.delete(rid);
        setRooms((prev) => prev.map((r) => (r.id === rid ? { ...r, memberIds: r.memberIds.filter((x) => x !== 'me') } : r)));
        const alasan = e.alasan ? ` (${e.alasan})` : '';
        catatanLokal(
          rid,
          id()
            ? `⛔ Anda ${e.ban ? 'dilarang masuk' : 'dikeluarkan'} dari ${e.nama} oleh @${e.oleh}${alasan}`
            : `⛔ You were ${e.ban ? 'banned' : 'kicked'} from ${e.nama} by @${e.oleh}${alasan}`
        );
        break;
      }
      case 'hadir': {
        const cid = peta.idKontak(e.user);
        setContacts((prev) =>
          prev.map((c) =>
            c.id === cid
              ? { ...c, status: peta.statusDari(e.status), statusMessage: e.pesan_status ?? c.statusMessage, idleMinutes: e.idle_menit ?? 0 }
              : c
          )
        );
        break;
      }
      case 'profil': {
        const cid = peta.idKontak(e.user);
        setContacts((prev) =>
          prev.map((c) =>
            c.id === cid
              ? { ...c, displayName: e.nama || c.displayName, cityTag: e.kota ?? c.cityTag, interestTag: e.minat ?? c.interestTag, statusMessage: e.pesan_status ?? c.statusMessage }
              : c
          )
        );
        break;
      }
      case 'teman_permintaan': {
        const r = peta.kePermintaan(e.dari as peta.PermintaanSrv);
        setBuddyRequests((prev) => [...prev.filter((x) => x.id !== r.id), r]);
        soundEngine.playMessagePop();
        break;
      }
      case 'permintaan_batal':
        setBuddyRequests((prev) => prev.filter((x) => x.id !== `req:${String(e.dari).toLowerCase()}`));
        break;
      case 'teman_baru':
        pasangTeman(e.kontak as peta.UserSrv);
        break;
      case 'teman_dihapus':
        ubahKontak(peta.idKontak(e.user), (x) => ({ ...x, isFriend: false }));
        break;
      case 'notif':
        tambahNotif(peta.keNotif(e.notif as peta.NotifSrv, langRef.current, namaRuang));
        break;
      case 'sesi_dicabut':
        if (!tamuRef.current) {
          void klienRef.current?.minta('keluar');
          hapusToken();
          keluarLokal();
          window.alert(
            id()
              ? 'Kata sandi akun ini diganti dari perangkat lain; silakan masuk lagi.'
              : 'This account password was changed on another device; please sign in again.'
          );
        }
        break;
      default:
        break;
    }
  };

  /** Masuk ruang di server. Hasil null bila berhasil, selain itu jawaban galat server. */
  const masukRuangServer = async (room: PublicRoom, sandi: string, fokus: boolean): Promise<Jawaban | null> => {
    const k = klienRef.current;
    const n = peta.angkaDari(room.id, 'r');
    if (!k || n === null) return { ok: false, galat: 'tidak_ada', pesan: 'ruang tidak dikenal' };
    const j = await k.minta('ruang_masuk', { ruang: n, sandi });
    if (!j.ok) return j;
    const saya = sayaRef.current;
    const r = peta.keRuang(j.ruang as peta.RuangSrv);
    const penghuni = j.penghuni as peta.PenghuniSrv[];
    r.memberIds = penghuni.map((p) => peta.idAnggota(p.handle, saya));
    setRooms((prev) => (prev.some((x) => x.id === r.id) ? prev.map((x) => (x.id === r.id ? r : x)) : [...prev, r]));
    setContacts((prev) =>
      peta.gabungKontak(
        prev,
        penghuni.filter((p) => !peta.samaHandle(p.handle, saya)).map((p) => peta.kontakPenghuni(p, r.id))
      )
    );
    const peranSaya: 'mod' | 'member' = j.peran === 'mod' || j.peran === 'pemilik' || j.peran === 'admin' ? 'mod' : 'member';
    setCurrentUser((prev) => ({ ...prev, roomRoles: { ...(prev.roomRoles || {}), [r.id]: peranSaya } }));
    const riwayat = (j.riwayat as peta.PesanSrv[]).map((p) => peta.kePesan(p, saya, langRef.current));
    setMessagesByTarget((prev) => ({ ...prev, [r.id]: peta.sisipPesan(prev[r.id] || [], riwayat) }));
    ruangMasukRef.current.add(r.id);
    if (fokus) openOrFocusTab('room', r.id, r.name);
    return null;
  };

  const pilihRuang = (room: PublicRoom) => {
    if (MODE_DEMO || ruangMasukRef.current.has(room.id)) {
      openOrFocusTab('room', room.id, room.name);
      return;
    }
    void (async () => {
      let j = await masukRuangServer(room, '', true);
      if (j && j.galat === 'terkunci') {
        const sandi = window.prompt(id() ? `Sandi ruang ${room.name}:` : `Password for ${room.name}:`);
        if (!sandi) return;
        j = await masukRuangServer(room, sandi, true);
      }
      if (j) window.alert(j.pesan || j.galat || 'gagal masuk ruang');
    })();
  };

  const keluarRuangServer = (rid: string) => {
    const k = klienRef.current;
    const n = peta.angkaDari(rid, 'r');
    if (!k || n === null || !ruangMasukRef.current.has(rid)) return;
    ruangMasukRef.current.delete(rid);
    setRooms((prev) =>
      prev.map((r) =>
        r.id === rid
          ? { ...r, memberIds: r.memberIds.filter((x) => x !== 'me'), onlineCount: Math.max(0, r.onlineCount - 1) }
          : r
      )
    );
    void k.minta('ruang_keluar', { ruang: n });
  };

  const buatRuangServer = async (d: { name: string; category: RoomCategory; topic: string; password?: string }) => {
    const k = klienRef.current;
    if (!k) return;
    const j = await k.minta('ruang_buat', {
      nama: d.name.trim().replace(/\s+/g, '-'),
      kategori: d.category,
      topik: d.topic,
      sandi: d.password || '',
      sementara: true,
    });
    if (!j.ok) {
      window.alert(j.pesan || j.galat || 'gagal membuat ruang');
      return;
    }
    const r = peta.keRuang(j.ruang as peta.RuangSrv);
    setRooms((prev) => [...prev.filter((x) => x.id !== r.id), r]);
    const g = await masukRuangServer(r, d.password || '', true);
    if (g) window.alert(g.pesan || g.galat || 'gagal masuk ruang');
  };

  const kirimServer = async (raw: string, replyTo?: MessageReplyRef) => {
    const k = klienRef.current;
    const tab = activeTabRef.current;
    const isi = raw.trim();
    if (!k || !tab.targetId || !isi) return;
    let teks = isi;
    let jenis = 'teks';
    const cmd = perintah.urai(isi);
    if (cmd) {
      const lanjut = await perintahServer(cmd, tab);
      if (!lanjut) return;
      jenis = lanjut.jenis;
      teks = lanjut.teks;
    } else {
      teks = perintah.teksBiasa(isi);
    }
    const tujuan =
      tab.type === 'room'
        ? { ke: 'ruang', id: peta.angkaDari(tab.targetId, 'r') }
        : { ke: 'pribadi', user: handleLawan(tab.targetId) };
    const balas = replyTo ? peta.angkaDari(replyTo.id, 'm') : null;
    const j = await k.minta('kirim', { tujuan, teks, jenis, ...(balas !== null ? { balas_ke: balas } : {}) });
    if (!j.ok) {
      catatanLokal(tab.targetId, `⚠ ${j.pesan || j.galat}`);
      return;
    }
    soundEngine.playMessagePop();
    terimaPesan(j.pesan as peta.PesanSrv, true);
  };

  const reaksiServer = async (messageId: string, kunci: ReactionKey) => {
    const k = klienRef.current;
    const n = peta.angkaDari(messageId, 'm');
    const target = activeTabRef.current.targetId;
    if (!k || n === null) return;
    const msg = (pesanRef.current[target] || []).find((m) => m.id === messageId);
    const nyala = !(msg?.reactions?.[kunci] || []).includes('me');
    const j = await k.minta('reaksi', { pesan: n, kunci, nyala });
    if (!j.ok) {
      catatanLokal(target, `⚠ ${j.pesan || j.galat}`);
      return;
    }
    ubahReaksi(messageId, 'me', kunci, nyala);
    if (nyala) soundEngine.playMessagePop();
  };

  const colekServer = async () => {
    const k = klienRef.current;
    const tab = activeTabRef.current;
    if (!k || !tab.targetId) return;
    if (tab.type !== 'private') {
      catatanLokal(
        tab.targetId,
        id() ? 'Colek ditujukan ke satu orang: buka obrolan pribadinya dulu.' : 'Nudges go to one person: open a private chat first.'
      );
      return;
    }
    const user = handleLawan(tab.targetId);
    const j = await k.minta('colek', { user });
    if (!j.ok) {
      catatanLokal(tab.targetId, `⚠ ${j.pesan || j.galat}`);
      return;
    }
    soundEngine.playColek();
    setIsDicolek(true);
    setLastColekInfo({ sender: sayaRef.current, target: user });
    setColekCooldown(10);
    setTimeout(() => setIsDicolek(false), 450);
    terimaPesan(j.pesan as peta.PesanSrv, true);
  };

  /** Keluar dari tampilan (tanpa menghubungi server). */
  const keluarLokal = () => {
    masukRef.current = false;
    sayaRef.current = '';
    tamuRef.current = false;
    ruangMasukRef.current = new Set();
    riwayatRef.current = new Set();
    setContacts([]);
    setBuddyRequests([]);
    setRooms([]);
    setMessagesByTarget({});
    setNotifications([]);
    setTabs([]);
    setActiveTabId('');
    setActiveCall(null);
    setIncomingCallOffer(null);
    setPopoverState(null);
    setProfileModalContact(null);
    setIsLogoutModalOpen(false);
    setIsSlimBuddyMode(false);
    setMobileChatOpen(false);
    setIsAuthenticated(false);
  };

  const keluarServer = async () => {
    await klienRef.current?.minta('keluar');
    hapusToken();
    keluarLokal();
  };

  /** Sesudah daftar/masuk/tamu/lanjut berhasil: isi layar dari server, masuk #Lobi-Nusantara. Hasil: teks galat atau null. */
  const mulaiSesi = async (j: Jawaban): Promise<string | null> => {
    const k = klienRef.current;
    if (!k) return 'klien belum siap';
    const profil = j.profil as peta.ProfilSrv;
    sayaRef.current = profil.handle;
    tamuRef.current = profil.tamu;
    masukRef.current = true;
    ruangMasukRef.current = new Set();
    riwayatRef.current = new Set();
    const saya = peta.keSaya(profil);
    setCurrentUser(saya);
    setMobileDraftStatus(saya.statusMessage);
    const keadaan = j.keadaan as peta.KeadaanSrv | undefined;
    setContacts(keadaan ? peta.kontakDariKeadaan(keadaan) : []);
    setBuddyRequests(keadaan ? (keadaan.permintaan_masuk || []).map(peta.kePermintaan) : []);
    setNotifications([]);
    setMessagesByTarget({});
    setTabs([]);
    setActiveTabId('');
    const rd = await k.minta('ruang_daftar');
    if (!rd.ok) {
      masukRef.current = false;
      return rd.pesan || 'daftar ruang gagal dimuat';
    }
    const daftar = (rd.ruang as peta.RuangSrv[]).map((r) => peta.keRuang(r));
    setRooms(daftar);
    roomsRef.current = daftar;
    void muatNotif();
    const lobi = daftar.find((r) => r.name.toLowerCase() === '#lobi-nusantara') || daftar[0];
    if (lobi) {
      const g = await masukRuangServer(lobi, '', true);
      if (g) {
        masukRef.current = false;
        return g.pesan || 'gagal masuk #Lobi-Nusantara';
      }
    }
    setIsAuthenticated(true);
    soundEngine.playRoomEvent();
    return null;
  };

  const handleServerAuth = async (req: PermintaanMasuk): Promise<string | null> => {
    const k = klienRef.current;
    if (!k) return 'klien belum siap';
    if (k.status !== 'tersambung') {
      try {
        await k.sambung();
      } catch {
        return id() ? 'Tidak bisa tersambung ke server Buzz.' : 'Cannot reach the Buzz server.';
      }
    }
    const j =
      req.mode === 'tamu'
        ? await k.minta('tamu', { nick: req.handle, status: req.status === 'invisible' ? 'invisible' : 'online', warna: req.warna })
        : await k.minta(req.mode, {
            handle: req.handle,
            sandi: req.sandi,
            ingat: req.ingat,
            nama: req.nama,
            kota: req.kota,
            minat: req.minat,
            warna: req.warna,
          });
    if (!j.ok) return j.pesan || j.galat || 'gagal';
    if (req.mode !== 'tamu' && typeof j.token === 'string') simpanToken(j.token, req.ingat);
    return mulaiSesi(j);
  };

  /** Sesudah sambungan pulih: lanjutkan sesi dan masuk lagi ke ruang yang terbuka. */
  const pulihkan = async () => {
    const k = klienRef.current;
    if (!k || !masukRef.current) return;
    const token = tamuRef.current ? null : ambilToken();
    const j = token ? await k.minta('lanjut', { token }) : null;
    if (!j || !j.ok) {
      if (token) hapusToken();
      keluarLokal();
      window.alert(id() ? 'Sesi berakhir; silakan masuk lagi.' : 'Session ended; please sign in again.');
      return;
    }
    const profil = j.profil as peta.ProfilSrv;
    sayaRef.current = profil.handle;
    setCurrentUser((prev) => ({ ...peta.keSaya(profil), roomRoles: prev.roomRoles }));
    const keadaan = j.keadaan as peta.KeadaanSrv | undefined;
    if (keadaan) {
      setContacts((prev) => peta.gabungKontak(peta.kontakDariKeadaan(keadaan), prev.filter((c) => !c.isFriend)));
      setBuddyRequests((keadaan.permintaan_masuk || []).map(peta.kePermintaan));
    }
    void muatNotif();
    const ruang = [...ruangMasukRef.current];
    ruangMasukRef.current = new Set();
    for (const rid of ruang) {
      const r = roomsRef.current.find((x) => x.id === rid);
      if (r) await masukRuangServer(r, '', false);
    }
  };

  const olahRef = useRef(olahPeristiwa);
  olahRef.current = olahPeristiwa;
  const mulaiRef = useRef(mulaiSesi);
  mulaiRef.current = mulaiSesi;
  const pulihRef = useRef(pulihkan);
  pulihRef.current = pulihkan;

  // Sambungan ke buzz-server: dibuka sekali; token tersimpan dicoba dengan `lanjut`.
  useEffect(() => {
    if (MODE_DEMO) return;
    const k = new Klien(alamatWs());
    klienRef.current = k;
    let pernah = false;
    let hidup = true;
    const lepasEv = k.saatPeristiwa((e) => olahRef.current(e));
    const lepasSt = k.saatStatus((s) => {
      setSambungan(s);
      if (s === 'tersambung') {
        if (pernah && masukRef.current) void pulihRef.current();
        pernah = true;
      }
    });
    k.sambung()
      .then(async () => {
        const token = ambilToken();
        if (token) {
          const j = await k.minta('lanjut', { token });
          if (j.ok) await mulaiRef.current(j);
          else hapusToken();
        }
      })
      .catch(() => {})
      .finally(() => {
        if (hidup) setSesiSiap(true);
      });
    return () => {
      hidup = false;
      lepasEv();
      lepasSt();
      k.tutup();
      if (klienRef.current === k) klienRef.current = null;
    };
  }, []);

  // Tab pribadi dibuka: muat riwayat sekali, tandai pesan dari lawan sudah dibaca.
  useEffect(() => {
    if (MODE_DEMO || !masukRef.current || tamuRef.current) return;
    const tab = activeTab;
    if (tab.type === 'room' && tab.targetId) {
      const n = peta.angkaDari(tab.targetId, 'r');
      if (n !== null) void klienRef.current?.minta('notif_baca', { tujuan_jenis: 'ruang', tujuan: String(n) });
      return;
    }
    if (tab.type !== 'private' || !tab.targetId) return;
    const user = handleLawan(tab.targetId);
    const k = klienRef.current;
    if (!user || !k) return;
    if (!riwayatRef.current.has(tab.targetId)) {
      riwayatRef.current.add(tab.targetId);
      void k.minta('riwayat', { tujuan: { ke: 'pribadi', user } }).then((j) => {
        if (!j.ok) {
          riwayatRef.current.delete(tab.targetId);
          return;
        }
        const ms = (j.pesan as peta.PesanSrv[]).map((p) => peta.kePesan(p, sayaRef.current, langRef.current));
        setMessagesByTarget((prev) => ({ ...prev, [tab.targetId]: peta.sisipPesan(prev[tab.targetId] || [], ms) }));
      });
    }
    void k.minta('baca', { user });
  }, [activeTab.targetId]);

  // =========================================================================
  // MODE SERVER (Q202c3b): kontak, permintaan pertemanan, status, profil, blokir/abaikan, notifikasi, whois, perintah slash dan
  // moderasi ruang. Dipanggil dari handler lama (cabang `!MODE_DEMO`); keadaan terbaru dibaca lewat ref.
  // =========================================================================
  const permintaanRef = useRef<BuddyRequest[]>(buddyRequests);
  permintaanRef.current = buddyRequests;
  const statusSayaRef = useRef<PresenceStatus>(currentUser.status);
  statusSayaRef.current = currentUser.status;
  const pesanStatusRef = useRef<string>(currentUser.statusMessage);
  pesanStatusRef.current = currentUser.statusMessage;
  const dndRef = useRef<boolean>(dndMuteToast);
  dndRef.current = dndMuteToast;

  const namaRuang = (rid: string): string => roomsRef.current.find((r) => r.id === rid)?.name || rid;

  const tampilToast = (n: AppNotification) => {
    if (shouldSuppressNotificationToast(statusSayaRef.current, dndRef.current)) return;
    setActiveToasts((prev) => [n, ...prev.filter((x) => x.id !== n.id)].slice(0, 3));
    setTimeout(() => setActiveToasts((prev) => prev.filter((x) => x.id !== n.id)), 5500);
  };

  /** Kabar singkat di pojok layar (tidak disimpan di daftar notifikasi). */
  const kabar = (judul: string, isi = '') =>
    tampilToast({
      id: `kabar-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      type: 'buddy-request',
      title: judul,
      body: isi,
      timestamp: formatNowTime(),
      read: true,
      avatarInitials: 'BZ',
      ...peta.pastel('Buzz'),
    });

  const galatServer = (j: Jawaban) => kabar(`⚠ ${j.pesan || j.galat || (id() ? 'gagal' : 'failed')}`);

  const tambahNotif = (n: AppNotification) => {
    setNotifications((prev) => [n, ...prev.filter((x) => x.id !== n.id)]);
    tampilToast(n);
  };

  const muatNotif = async () => {
    const k = klienRef.current;
    if (!k || tamuRef.current) return;
    const j = await k.minta('notif_daftar');
    if (!j.ok) return;
    setNotifications((j.notif as peta.NotifSrv[]).map((n) => peta.keNotif(n, langRef.current, namaRuang)));
  };

  const angkaNotif = (nid: string): number | null => {
    const m = /^n:(\d+)$/.exec(nid);
    return m ? Number(m[1]) : null;
  };

  const bacaNotifServer = (nid: string) => {
    const n = angkaNotif(nid);
    if (n !== null && !tamuRef.current) void klienRef.current?.minta('notif_baca', { notif: n });
  };

  const bacaSemuaNotifServer = () => {
    if (!MODE_DEMO && !tamuRef.current) void klienRef.current?.minta('notif_baca', { semua: true });
  };

  const pilihNotif = (notif: AppNotification) => {
    setNotifications((prev) => prev.map((n) => (n.id === notif.id ? { ...n, read: true } : n)));
    setActiveToasts((prev) => prev.filter((t) => t.id !== notif.id));
    bacaNotifServer(notif.id);
    setIsNotificationModalOpen(false);
    if (!notif.targetId) return;
    if (notif.targetType === 'room') {
      const r = roomsRef.current.find((x) => x.id === notif.targetId);
      if (r) pilihRuang(r);
    } else {
      openOrFocusTab('private', notif.targetId, notif.targetTitle || notif.senderHandle || '');
    }
  };
  const pilihNotifRef = useRef(pilihNotif);
  pilihNotifRef.current = pilihNotif;

  /** Pasang `u` sebagai teman (data lengkap dari server), peran ruang lama tetap. */
  const pasangTeman = (u: peta.UserSrv) => {
    const baru = peta.keKontak(u, { teman: true });
    setContacts((prev) => {
      const lama = prev.find((c) => c.id === baru.id);
      const k: Contact = lama
        ? { ...baru, roomRoles: lama.roomRoles, isIgnored: lama.isIgnored, isBlocked: lama.isBlocked }
        : baru;
      return [...prev.filter((c) => c.id !== baru.id), k];
    });
    setBuddyRequests((prev) => prev.filter((r) => r.id !== `req:${u.handle.toLowerCase()}`));
  };

  const ubahKontak = (cid: string, f: (c: Contact) => Contact) =>
    setContacts((prev) => prev.map((c) => (c.id === cid ? f(c) : c)));

  const terimaTemanServer = async (requestId: string) => {
    const k = klienRef.current;
    const req = permintaanRef.current.find((r) => r.id === requestId);
    if (!k || !req) return;
    const j = await k.minta('teman_terima', { dari: req.username, grup: req.suggestedGroup });
    if (!j.ok) return galatServer(j);
    pasangTeman(j.kontak as peta.UserSrv);
    soundEngine.playMessagePop();
  };

  const tolakTemanServer = async (requestId: string) => {
    const k = klienRef.current;
    const req = permintaanRef.current.find((r) => r.id === requestId);
    if (!k || !req) return;
    const j = await k.minta('teman_tolak', { dari: req.username });
    if (!j.ok && j.galat !== 'tidak_ada') return galatServer(j);
    setBuddyRequests((prev) => prev.filter((r) => r.id !== requestId));
  };

  const mintaTemanServer = async (raw: string, group: ContactGroup, salam: string) => {
    const k = klienRef.current;
    const handle = perintah.handleArg(raw).replace(/\s+/g, '_');
    if (!k || !handle) return;
    if (tamuRef.current) {
      kabar(id() ? 'Tamu tidak punya daftar teman; daftar akun dulu.' : 'Guests have no buddy list; register first.');
      return;
    }
    const j = await k.minta('teman_minta', { handle, grup: group, salam });
    if (!j.ok) return galatServer(j);
    if (j.teman) {
      pasangTeman(j.kontak as peta.UserSrv);
      kabar(id() ? `@${handle} sekarang teman Anda` : `@${handle} is now your buddy`);
    } else {
      kabar(id() ? `Permintaan pertemanan dikirim ke @${handle}` : `Buddy request sent to @${handle}`);
    }
  };

  const ubahGrupServer = async (cid: string, group: ContactGroup, catatan: string) => {
    const k = klienRef.current;
    const c = kontakRef.current.find((x) => x.id === cid);
    if (!k || !c) return;
    if (!c.isFriend) {
      await mintaTemanServer(c.username, group, catatan);
      return;
    }
    const j1 = await k.minta('teman_grup', { handle: c.username, grup: group });
    if (!j1.ok) return galatServer(j1);
    const j2 = await k.minta('teman_catatan', { handle: c.username, catatan });
    if (!j2.ok) return galatServer(j2);
    ubahKontak(cid, (x) => ({ ...x, group, personalNote: catatan || undefined }));
  };

  const hapusTemanServer = async (cid: string) => {
    const k = klienRef.current;
    const c = kontakRef.current.find((x) => x.id === cid);
    if (!k || !c) return;
    const j = await k.minta('teman_hapus', { handle: c.username });
    if (!j.ok && j.galat !== 'tidak_ada') return galatServer(j);
    ubahKontak(cid, (x) => ({ ...x, isFriend: false }));
  };

  /** Abaikan atau batalkan untuk akun `handle`; tamu hanya di layar ini (server tidak menyimpan). */
  const abaikanServer = async (handle: string, nyala: boolean, tamu = false) => {
    const k = klienRef.current;
    if (!k) return;
    if (!tamu && !tamuRef.current) {
      const j = await k.minta(nyala ? 'abaikan' : 'abaikan_batal', { handle });
      if (!j.ok && j.galat !== 'tidak_ada') return galatServer(j);
    }
    ubahKontak(peta.idKontak(handle), (x) => ({ ...x, isIgnored: nyala }));
  };

  const tutupTab = (targetId: string) => {
    setTabs((prev) => {
      const sisa = prev.filter((t) => t.targetId !== targetId);
      if (activeTabRef.current.targetId === targetId) setActiveTabId(sisa[0]?.id || '');
      return sisa;
    });
  };

  const blokirServer = async (handle: string, nyala: boolean) => {
    const k = klienRef.current;
    if (!k) return;
    if (tamuRef.current) {
      kabar(id() ? 'Tamu tidak bisa memblokir; pakai abaikan.' : 'Guests cannot block; use ignore.');
      return;
    }
    const cid = peta.idKontak(handle);
    const c = kontakRef.current.find((x) => x.id === cid);
    if (c?.accountType === 'guest') {
      kabar(id() ? 'Tamu tidak bisa diblokir; pakai abaikan.' : 'Guests cannot be blocked; use ignore.');
      return;
    }
    const j = await k.minta(nyala ? 'blokir' : 'blokir_batal', { handle });
    if (!j.ok) return galatServer(j);
    const waktu = nyala ? `${new Date().toLocaleDateString(id() ? 'id-ID' : 'en-GB')}, ${formatNowTime()}` : undefined;
    if (c) {
      ubahKontak(cid, (x) => ({ ...x, isBlocked: nyala, blockedAt: waktu }));
    } else if (nyala) {
      setContacts((prev) => [...prev, { ...peta.keKontak({ handle, status: 'offline' }, { teman: false }), isBlocked: true, blockedAt: waktu }]);
    }
    if (nyala) {
      tutupTab(cid);
      setBuddyRequests((prev) => prev.filter((r) => r.id !== `req:${handle.toLowerCase()}`));
    }
  };

  const gantiStatus = async (st: PresenceStatus, pesanStatus?: string) => {
    if (MODE_DEMO) {
      setCurrentUser((prev) => ({ ...prev, status: st, ...(pesanStatus !== undefined ? { statusMessage: pesanStatus } : {}) }));
      return;
    }
    const k = klienRef.current;
    if (!k) return;
    const j = await k.minta('status', { status: st, ...(pesanStatus !== undefined ? { pesan_status: pesanStatus } : {}) });
    if (!j.ok) return galatServer(j);
    setCurrentUser((prev) => ({ ...prev, status: peta.statusDari(j.status), statusMessage: j.pesan_status ?? prev.statusMessage }));
    setMobileDraftStatus(j.pesan_status ?? '');
  };

  const gantiPesanStatus = (pesan: string) => void gantiStatus(statusSayaRef.current, pesan);

  const profilServer = async (u: { username: string; displayName: string; cityTag: string; interestTag: string; status: PresenceStatus; statusMessage: string; pastelBg: string }) => {
    const k = klienRef.current;
    if (!k) return;
    if (tamuRef.current) {
      kabar(id() ? 'Tamu tidak punya profil tersimpan; daftar akun dulu.' : 'Guests have no saved profile; register first.');
      return;
    }
    if (!peta.samaHandle(u.username.replace(/^@/, ''), sayaRef.current)) {
      kabar(id() ? 'Handle tidak bisa diganti; data lain tetap disimpan.' : 'Your handle cannot be changed; other details were saved.');
    }
    const j = await k.minta('profil_ubah', { nama: u.displayName, kota: u.cityTag, minat: u.interestTag, warna: u.pastelBg, pesan_status: u.statusMessage });
    if (!j.ok) return galatServer(j);
    setCurrentUser((prev) => ({ ...peta.keSaya(j.profil as peta.ProfilSrv), status: prev.status, roomRoles: prev.roomRoles }));
    if (u.status !== statusSayaRef.current) await gantiStatus(u.status);
    kabar(id() ? 'Profil disimpan' : 'Profile saved');
  };

  const whoisServer = async (handle: string, targetId: string) => {
    const k = klienRef.current;
    if (!k || !handle) return;
    const j = await k.minta('whois', { handle });
    if (!j.ok) {
      catatanLokal(targetId, `⚠ ${j.pesan || j.galat}`);
      return;
    }
    const lama = kontakRef.current.find((c) => c.id === peta.idKontak(handle));
    setProfileModalContact({ ...peta.keKontak(j.user as peta.UserSrv, { teman: lama?.isFriend ?? false }), ...(lama ? { group: lama.group, personalNote: lama.personalNote } : {}) });
  };

  /** Jalankan perintah slash. Hasil: pesan yang tetap dikirim (`/me`, `/slap`), atau null bila sudah ditangani. */
  const perintahServer = async (p: perintah.Perintah, tab: ChatTab): Promise<{ jenis: string; teks: string } | null> => {
    const k = klienRef.current;
    if (!k) return null;
    const catat = (isi: string) => catatanLokal(tab.targetId, isi);
    const gagal = (j: Jawaban) => {
      if (j.ok) return false;
      catat(`⚠ ${j.pesan || j.galat}`);
      return true;
    };
    const user = perintah.handleArg(p.args[0]);
    const pakai = (isi: string) => catat((id() ? 'Pemakaian: ' : 'Usage: ') + isi);
    const ruangAktif = (): number | null => {
      const n = tab.type === 'room' ? peta.angkaDari(tab.targetId, 'r') : null;
      if (n === null) catat(id() ? 'Perintah ini hanya untuk ruang.' : 'This command only works in a room.');
      return n;
    };
    switch (p.nama) {
      case 'me':
        if (!p.sisa) {
          pakai('/me <aksi>');
          return null;
        }
        return { jenis: 'aksi', teks: p.sisa };
      case 'slap': {
        const siapa = p.sisa || (id() ? 'seseorang' : 'someone');
        return {
          jenis: 'aksi',
          teks: id() ? `menepuk bahu ${siapa} dengan ikan trout besar khas mIRC! 🐟` : `slaps ${siapa} around a bit with a large mIRC trout! 🐟`,
        };
      }
      case 'colek':
        void colekServer();
        return null;
      case 'clear':
        setMessagesByTarget((prev) => ({ ...prev, [tab.targetId]: [] }));
        return null;
      case 'help':
      case 'bantuan':
        catat(perintah.bantuan(langRef.current));
        return null;
      case 'msg': {
        const isi = perintah.sesudahArgPertama(p);
        if (!user || !isi) {
          pakai('/msg @user <teks>');
          return null;
        }
        const j = await k.minta('kirim', { tujuan: { ke: 'pribadi', user }, teks: isi });
        if (gagal(j)) return null;
        terimaPesan(j.pesan as peta.PesanSrv, true);
        openOrFocusTab('private', peta.idKontak(user), (j.pesan as peta.PesanSrv).ke || user);
        return null;
      }
      case 'whois': {
        const h = user || (tab.type === 'private' ? handleLawan(tab.targetId) : '');
        if (!h) pakai('/whois @user');
        else await whoisServer(h, tab.targetId);
        return null;
      }
      case 'join': {
        const nama = perintah.ruangArg(p.args[0]);
        if (!nama) {
          pakai('/join #ruang [sandi]');
          return null;
        }
        let r = roomsRef.current.find((x) => x.name.toLowerCase() === nama.toLowerCase());
        if (!r) {
          const d = await k.minta('ruang_daftar');
          if (gagal(d)) return null;
          const semua = (d.ruang as peta.RuangSrv[]).map((x) => peta.keRuang(x));
          setRooms((prev) => semua.map((x) => ({ ...x, memberIds: prev.find((y) => y.id === x.id)?.memberIds || [] })));
          r = semua.find((x) => x.name.toLowerCase() === nama.toLowerCase());
        }
        if (!r) {
          catat(id() ? `Ruang ${nama} tidak ada.` : `Room ${nama} does not exist.`);
          return null;
        }
        const g = await masukRuangServer(r, p.args[1] || '', true);
        if (g) catat(`⚠ ${g.pesan || g.galat}`);
        return null;
      }
      case 'part':
        if (ruangAktif() !== null) {
          keluarRuangServer(tab.targetId);
          tutupTab(tab.targetId);
        }
        return null;
      case 'away':
        await gantiStatus('away', p.sisa || undefined);
        return null;
      case 'back':
        await gantiStatus('online');
        return null;
      case 'ignore':
      case 'unignore':
      case 'block':
      case 'unblock': {
        if (!user) {
          pakai(`/${p.nama} @user`);
          return null;
        }
        const tamu = kontakRef.current.find((c) => c.id === peta.idKontak(user))?.accountType === 'guest';
        if (p.nama === 'ignore' || p.nama === 'unignore') await abaikanServer(user, p.nama === 'ignore', tamu);
        else await blokirServer(user, p.nama === 'block');
        return null;
      }
      case 'topic':
      case 'motd': {
        const n = ruangAktif();
        if (n === null) return null;
        if (!p.sisa) {
          pakai(`/${p.nama} <teks>`);
          return null;
        }
        const j = await k.minta('ruang_ubah', { ruang: n, [p.nama === 'topic' ? 'topik' : 'motd']: p.sisa });
        if (gagal(j)) return null;
        const baru = peta.keRuang(j.ruang as peta.RuangSrv);
        setRooms((prev) => prev.map((x) => (x.id === baru.id ? { ...baru, memberIds: x.memberIds } : x)));
        if (p.nama === 'motd') catat(id() ? `MOTD diganti: ${baru.motd}` : `MOTD changed: ${baru.motd}`);
        return null;
      }
      case 'kick':
      case 'mute':
      case 'unmute':
      case 'ban':
      case 'unban':
      case 'op':
      case 'deop': {
        const n = ruangAktif();
        if (n === null) return null;
        if (!user) {
          pakai(`/${p.nama} @user${p.nama === 'kick' ? ' [alasan]' : p.nama === 'mute' || p.nama === 'ban' ? ' [menit]' : ''}`);
          return null;
        }
        let j: Jawaban;
        if (p.nama === 'kick') {
          j = await k.minta('ruang_kick', { ruang: n, user, alasan: perintah.sesudahArgPertama(p) });
        } else if (p.nama === 'mute' || p.nama === 'unmute' || p.nama === 'ban') {
          const menit = p.nama === 'unmute' ? 0 : perintah.menitArg(p.args[1], p.nama === 'mute' ? 10 : 0);
          if (menit === null) {
            pakai(`/${p.nama} @user [menit]`);
            return null;
          }
          j = await k.minta(p.nama === 'ban' ? 'ruang_ban' : 'ruang_mute', { ruang: n, user, menit });
        } else if (p.nama === 'unban') {
          j = await k.minta('ruang_ban_batal', { ruang: n, user });
          if (!gagal(j)) catat(j.ubah ? (id() ? `Larangan @${user} dicabut.` : `@${user} unbanned.`) : id() ? `@${user} tidak sedang dilarang.` : `@${user} was not banned.`);
          return null;
        } else {
          j = await k.minta('ruang_mod', { ruang: n, user, nyala: p.nama === 'op' });
        }
        gagal(j);
        return null;
      }
      default:
        catat(id() ? `Perintah /${p.nama} tidak dikenal. Ketik /help.` : `Unknown command /${p.nama}. Type /help.`);
        return null;
    }
  };

  if (!isAuthenticated) {
    if (!MODE_DEMO && !sesiSiap) {
      return (
        <div className="h-screen w-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B0F19] text-sm text-[#64748B] dark:text-[#94A3B8]">
          {lang === 'id' ? 'Menyambung ke server Buzz…' : 'Connecting to the Buzz server…'}
        </div>
      );
    }
    return (
      <AuthGateScreen
        theme={theme}
        lang={lang}
        savedHandle={`@${currentUser.username}`}
        savedStatus={currentUser.status}
        savedStatusMessage={currentUser.statusMessage}
        onToggleTheme={toggleTheme}
        onToggleLang={toggleLang}
        onAuthenticated={handleAuthSuccess}
        onServerAuth={MODE_DEMO ? undefined : handleServerAuth}
      />
    );
  }

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#0F172A] dark:text-[#F8FAFC]">
      {!MODE_DEMO && sambungan !== 'tersambung' && (
        <div className="fixed top-0 inset-x-0 z-[200] bg-amber-500 text-white text-xs font-medium text-center py-1">
          {lang === 'id'
            ? 'Sambungan ke server Buzz terputus, mencoba menyambung lagi…'
            : 'Connection to the Buzz server lost, reconnecting…'}
        </div>
      )}
      {/* =====================================================================
          DESKTOP (`>= 1024px`) & TABLET (`768px - 1023px`)
          Supports both Full 3-Column Mode & "Mode Jendela Ramping" (290px Slim Buddy List)
      ===================================================================== */}
      <div className="hidden md:flex flex-1 min-h-0 min-w-0 overflow-hidden">
        {isSlimBuddyMode ? (
          /* Mode Jendela Ramping 290px (Classic YM / Nimbuzz PC Vertical Buddy List Window) */
          <div className="flex-1 flex items-center justify-center bg-[#F8FAFC] dark:bg-[#0B0F19] p-6">
            <div className="w-[290px] h-full max-h-[680px] bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg shadow-lg overflow-hidden flex flex-col">
              <div className="px-3 py-2 bg-[#0284C7] text-white flex items-center justify-between text-xs font-bold shrink-0">
                <span>{t.slimWindowHeader}</span>
                <button
                  type="button"
                  onClick={() => setIsSlimBuddyMode(false)}
                  className="px-2 py-0.5 bg-white/15 hover:bg-white/25 rounded text-[11px] font-medium cursor-pointer"
                >
                  {t.expandBtn}
                </button>
              </div>
              <div className="flex-1 min-h-0 flex flex-col">
                <BuddySidebar
                  currentUser={currentUser}
                  contacts={contacts}
                  buddyRequests={buddyRequests}
                  rooms={rooms}
                  p2pTransfers={p2pTransfers}
                  activeSection={sidebarSection}
                  activeTargetId={activeTab.targetId}
                  soundEnabled={soundEnabled}
                  sessionKilobytes={sessionKilobytes}
                  currentPingMs={currentPingMs}
                  isSlimBuddyMode={true}
                  showWatermark={showWatermark}
                  lang={lang}
                  theme={theme}
                  unreadNotificationCount={unreadNotificationCount}
                  activeCall={activeCall}
                  onToggleCallMic={handleToggleCallMic}
                  onToggleCallCamera={handleToggleCallCamera}
                  onToggleCallPiP={handleToggleCallPiP}
                  onEndCall={handleEndCall}
                  onToggleTheme={toggleTheme}
                  onToggleLang={toggleLang}
                  onOpenNotificationsModal={() => setIsNotificationModalOpen(true)}
                  onChangeSection={setSidebarSection}
                  onChangeStatus={(status) =>
                    void gantiStatus(status)
                  }
                  onChangeStatusMessage={(statusMessage) =>
                    gantiPesanStatus(statusMessage)
                  }
                  onSelectContact={(c) => openOrFocusTab('private', c.id, c.username)}
                  onSelectRoom={pilihRuang}
                  onCreateEphemeralRoom={handleCreateEphemeralRoom}
                  onOpenFullRoomCatalog={() => {
                    setIsSlimBuddyMode(false);
                    setIsCenterCatalogOpen(true);
                  }}
                  onApproveBuddyRequest={handleApproveBuddyRequest}
                  onRejectBuddyRequest={handleRejectBuddyRequest}
                  onAddContactByHandle={handleAddContactByHandle}
                  onUpdateContactGroupAndNote={handleUpdateContactGroupAndNote}
                  onRemoveContact={handleRemoveContact}
                  onCancelP2P={handleCancelP2P}
                  onTriggerQuickP2P={() => handleSendP2PFile(SAMPLE_P2P_FILES[0])}
                  onToggleSound={handleToggleSound}
                  onPingRefresh={handlePingRefresh}
                  onToggleSlimBuddyMode={() => setIsSlimBuddyMode(false)}
                  onOpenEntryModal={() => setIsEntryModalOpen(true)}
                  onRequestLogout={() => setIsLogoutModalOpen(true)}
                  onOpenBlocklistModal={() => setIsBlocklistModalOpen(true)}
                  onUnblockPermanent={handleToggleBlockPermanent}
                  onUnignoreSession={handleToggleIgnoreSession}
                  onToggleWatermark={() => setShowWatermark((prev) => !prev)}
                  onContextMenuUser={handleUserClick}
                />
              </div>
            </div>
          </div>
        ) : (
          /* Standard 3-Column Desktop (290px + Flex + 250px) / 2-Column Tablet Layout */
          <>
            {/* Column 1: Left BuddySidebar (290px) */}
            <BuddySidebar
              currentUser={currentUser}
              contacts={contacts}
              buddyRequests={buddyRequests}
              rooms={rooms}
              p2pTransfers={p2pTransfers}
              activeSection={sidebarSection}
              activeTargetId={activeTab.targetId}
              soundEnabled={soundEnabled}
              sessionKilobytes={sessionKilobytes}
              currentPingMs={currentPingMs}
              isSlimBuddyMode={false}
              showWatermark={showWatermark}
              lang={lang}
              theme={theme}
              unreadNotificationCount={unreadNotificationCount}
              activeCall={activeCall}
              onToggleCallMic={handleToggleCallMic}
              onToggleCallCamera={handleToggleCallCamera}
              onToggleCallPiP={handleToggleCallPiP}
              onEndCall={handleEndCall}
              onToggleTheme={toggleTheme}
              onToggleLang={toggleLang}
              onOpenNotificationsModal={() => setIsNotificationModalOpen(true)}
              onChangeSection={setSidebarSection}
              onChangeStatus={(status) => void gantiStatus(status)}
              onChangeStatusMessage={(statusMessage) =>
                gantiPesanStatus(statusMessage)
              }
              onSelectContact={(c) => openOrFocusTab('private', c.id, c.username)}
              onSelectRoom={pilihRuang}
              onCreateEphemeralRoom={handleCreateEphemeralRoom}
              onOpenFullRoomCatalog={() => setIsCenterCatalogOpen(true)}
              onApproveBuddyRequest={handleApproveBuddyRequest}
              onRejectBuddyRequest={handleRejectBuddyRequest}
              onAddContactByHandle={handleAddContactByHandle}
              onUpdateContactGroupAndNote={handleUpdateContactGroupAndNote}
              onRemoveContact={handleRemoveContact}
              onCancelP2P={handleCancelP2P}
              onTriggerQuickP2P={() => handleSendP2PFile(SAMPLE_P2P_FILES[0])}
              onToggleSound={handleToggleSound}
              onPingRefresh={handlePingRefresh}
              onToggleSlimBuddyMode={() => setIsSlimBuddyMode(true)}
              onOpenEntryModal={() => setIsEntryModalOpen(true)}
              onRequestLogout={() => setIsLogoutModalOpen(true)}
              onOpenBlocklistModal={() => setIsBlocklistModalOpen(true)}
              onUnblockPermanent={handleToggleBlockPermanent}
              onUnignoreSession={handleToggleIgnoreSession}
              onToggleWatermark={() => setShowWatermark((prev) => !prev)}
              onContextMenuUser={handleUserClick}
            />

            {/* Column 2: Center Area (Either Full Public Room Browser Catalog OR Active MessageStream) */}
            {isCenterCatalogOpen ? (
              <div className="flex-1 flex flex-col min-w-0 min-h-0">
                <RoomBrowser
                  rooms={rooms}
                  activeRoomId={activeTab.targetId}
                  compactSidebarMode={false}
                  lang={lang}
                  onSelectRoom={pilihRuang}
                  onCreateEphemeralRoom={handleCreateEphemeralRoom}
                  onCloseFullCatalog={() => setIsCenterCatalogOpen(false)}
                />
              </div>
            ) : (
              <MessageStream
                tabs={tabs}
                activeTab={activeTab}
                messages={activeMessages}
                currentUser={currentUser}
                contacts={contacts}
                rooms={rooms}
                p2pTransfers={p2pTransfers}
                typingUsers={typingByTarget[activeTab.targetId] || []}
                isDicolek={isDicolek}
                lastColekInfo={lastColekInfo}
                colekCooldown={colekCooldown}
                showWatermark={showWatermark}
                isRightPanelOpen={isRightPanelOpenDesktop}
                pendingMention={pendingMention}
                lang={lang}
                activeCall={activeCall}
                onStartPrivateCall={handleStartPrivateCall}
                onSimulateIncomingCall={handleSimulateIncomingCall}
                onJoinRoomVoiceLounge={handleJoinRoomVoiceLounge}
                onToggleCallMic={handleToggleCallMic}
                onToggleCallCamera={handleToggleCallCamera}
                onToggleCallScreenShare={handleToggleCallScreenShare}
                onToggleCallPiP={handleToggleCallPiP}
                onToggleCallCollapseStage={handleToggleCallCollapseStage}
                onChangeVoiceInputMode={handleChangeVoiceInputMode}
                onSetPttPressed={handleSetPttPressed}
                onEndCall={handleEndCall}
                onClearPendingMention={() => setPendingMention(null)}
                onSelectTab={handleSelectTab}
                onCloseTab={handleCloseTab}
                onOpenQuickSwitcher={() => setIsQuickSwitcherOpen(true)}
                onToggleViewMode={handleToggleViewMode}
                onSendMessage={handleSendMessage}
                onToggleReaction={handleToggleReaction}
                onTriggerColek={handleTriggerColek}
                onSendP2PFile={handleSendP2PFile}
                onCancelP2P={handleCancelP2P}
                onUserClick={handleUserClick}
                onToggleRightPanel={() => {
                  if (window.innerWidth >= 1024) {
                    setIsRightPanelOpenDesktop((prev) => !prev);
                  } else {
                    setIsRightDrawerOpenTablet((prev) => !prev);
                  }
                }}
                onMobileBackToList={() => setMobileChatOpen(false)}
                onToggleIgnoreSession={handleToggleIgnoreSession}
              />
            )}

            {/* Column 3: Right RoomRoster (250px on Desktop, Slide-over Drawer on Tablet) */}
            {(isRightPanelOpenDesktop || isRightDrawerOpenTablet) && !isCenterCatalogOpen && (
              <RoomRoster
                mode={activeTab.type}
                currentUser={currentUser}
                activeRoom={activeRoom}
                activeContact={activeContact}
                contacts={contacts}
                p2pTransfers={p2pTransfers}
                activeCall={activeCall}
                isOpenOnMobileOrTablet={isRightDrawerOpenTablet}
                lang={lang}
                onCloseDrawer={() => setIsRightDrawerOpenTablet(false)}
                onUserClick={handleUserClick}
                onTriggerColek={handleTriggerColek}
                onTriggerP2PFile={() => handleSendP2PFile(SAMPLE_P2P_FILES[0])}
                onCancelP2P={handleCancelP2P}
                onSimulateRoomJoinLeave={handleSimulateRoomJoinLeave}
                onUpdateContactGroupAndNote={handleUpdateContactGroupAndNote}
                onToggleIgnoreSession={handleToggleIgnoreSession}
                onToggleBlockPermanent={handleToggleBlockPermanent}
                onStartPrivateCall={handleStartPrivateCall}
                onSimulateIncomingCall={handleSimulateIncomingCall}
              />
            )}
          </>
        )}
      </div>

      {/* =====================================================================
          MOBILE (`< 768px`) SINGLE-HAND FULLSCREEN + FLOATING CALL BAR + 4-TAB BOTTOM NAV
          Tabs: Kontak | Obrolan | Ruang Publik | Profil & Pengaturan
      ===================================================================== */}
      <div className="flex md:hidden flex-1 flex-col min-h-0 min-w-0 overflow-hidden">
        {mobileChatOpen ? (
          <div className="flex-1 flex flex-col min-h-0">
            <MessageStream
              tabs={tabs}
              activeTab={activeTab}
              messages={activeMessages}
              currentUser={currentUser}
              contacts={contacts}
              rooms={rooms}
              p2pTransfers={p2pTransfers}
              typingUsers={typingByTarget[activeTab.targetId] || []}
              isDicolek={isDicolek}
              lastColekInfo={lastColekInfo}
              colekCooldown={colekCooldown}
              showWatermark={showWatermark}
              isRightPanelOpen={isRightDrawerOpenTablet}
              pendingMention={pendingMention}
              lang={lang}
              activeCall={activeCall}
              onStartPrivateCall={handleStartPrivateCall}
              onSimulateIncomingCall={handleSimulateIncomingCall}
              onJoinRoomVoiceLounge={handleJoinRoomVoiceLounge}
              onToggleCallMic={handleToggleCallMic}
              onToggleCallCamera={handleToggleCallCamera}
              onToggleCallScreenShare={handleToggleCallScreenShare}
              onToggleCallPiP={handleToggleCallPiP}
              onToggleCallCollapseStage={handleToggleCallCollapseStage}
              onChangeVoiceInputMode={handleChangeVoiceInputMode}
              onSetPttPressed={handleSetPttPressed}
              onEndCall={handleEndCall}
              onClearPendingMention={() => setPendingMention(null)}
              onSelectTab={handleSelectTab}
              onCloseTab={handleCloseTab}
              onOpenQuickSwitcher={() => setIsQuickSwitcherOpen(true)}
              onToggleViewMode={handleToggleViewMode}
              onSendMessage={handleSendMessage}
              onToggleReaction={handleToggleReaction}
              onTriggerColek={handleTriggerColek}
              onSendP2PFile={handleSendP2PFile}
              onCancelP2P={handleCancelP2P}
              onUserClick={handleUserClick}
              onToggleRightPanel={() => setIsRightDrawerOpenTablet((prev) => !prev)}
              onMobileBackToList={() => setMobileChatOpen(false)}
              onToggleIgnoreSession={handleToggleIgnoreSession}
            />
            {isRightDrawerOpenTablet && (
              <RoomRoster
                mode={activeTab.type}
                currentUser={currentUser}
                activeRoom={activeRoom}
                activeContact={activeContact}
                contacts={contacts}
                p2pTransfers={p2pTransfers}
                activeCall={activeCall}
                isOpenOnMobileOrTablet={isRightDrawerOpenTablet}
                lang={lang}
                onCloseDrawer={() => setIsRightDrawerOpenTablet(false)}
                onUserClick={handleUserClick}
                onTriggerColek={handleTriggerColek}
                onTriggerP2PFile={() => handleSendP2PFile(SAMPLE_P2P_FILES[0])}
                onCancelP2P={handleCancelP2P}
                onSimulateRoomJoinLeave={handleSimulateRoomJoinLeave}
                onUpdateContactGroupAndNote={handleUpdateContactGroupAndNote}
                onToggleIgnoreSession={handleToggleIgnoreSession}
                onToggleBlockPermanent={handleToggleBlockPermanent}
                onStartPrivateCall={handleStartPrivateCall}
                onSimulateIncomingCall={handleSimulateIncomingCall}
              />
            )}
          </div>
        ) : (
          <div className="flex-1 flex flex-col min-h-0 bg-[#F8FAFC] dark:bg-[#0B0F19]">
            {/* Mobile Header */}
            <header className="px-4 py-2.5 bg-white dark:bg-[#111827] border-b border-[#E2E8F0] dark:border-[#1F2937] flex items-center justify-between shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
                  Buzz
                </span>
                <span className="text-xs text-[#64748B] dark:text-[#94A3B8]">·</span>
                <span className="text-xs font-mono text-[#10B981]">● {currentPingMs}ms</span>
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={toggleLang}
                  title={t.langSwitchTitle}
                  className="px-1.5 py-1 rounded text-[10px] font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC] bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] inline-flex items-center gap-0.5 cursor-pointer"
                >
                  <Languages className="w-3 h-3 text-[#0284C7]" />
                  <span>{lang.toUpperCase()}</span>
                </button>

                <button
                  type="button"
                  onClick={toggleTheme}
                  title={theme === 'dark' ? t.themeLightTitle : t.themeDarkTitle}
                  className="p-1.5 rounded text-[#64748B] dark:text-[#94A3B8] bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] cursor-pointer"
                >
                  {theme === 'dark' ? (
                    <Sun className="w-3.5 h-3.5 text-amber-400" />
                  ) : (
                    <Moon className="w-3.5 h-3.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsNotificationModalOpen(true)}
                  title={t.notificationsButtonLabel}
                  aria-label={t.notificationsButtonLabel}
                  className="p-1.5 rounded text-[#64748B] dark:text-[#94A3B8] bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] cursor-pointer relative"
                >
                  <Bell className="w-3.5 h-3.5" />
                  {unreadNotificationCount > 0 && (
                    <span className="min-w-[14px] h-[14px] px-0.5 rounded-full bg-[#0284C7] text-white font-mono text-[9px] font-bold flex items-center justify-center absolute -top-1 -right-1">
                      {unreadNotificationCount > 9 ? '9+' : unreadNotificationCount}
                    </span>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => setIsEntryModalOpen(true)}
                  className="flex items-center gap-1.5 text-xs text-[#0F172A] dark:text-[#F8FAFC] bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] px-2 py-1 rounded cursor-pointer"
                >
                  <span
                    className={`w-2 h-2 rounded-full ${getPresenceDotColor(currentUser.status)}`}
                  />
                  <span className="font-mono font-semibold">@{currentUser.username}</span>
                </button>
              </div>
            </header>

            {/* Mobile Tab Views */}
            <div className="flex-1 overflow-y-auto min-h-0">
              {mobileNavTab === 'contacts' && (
                <div className="p-3 space-y-2">
                  {buddyRequests.length > 0 && (
                    <div className="p-2.5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg space-y-2 mb-3">
                      <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {t.buddyRequestsHeader} ({buddyRequests.length})
                      </p>
                      {buddyRequests.map((req) => (
                        <div
                          key={req.id}
                          className="p-2 bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC]">
                              @{req.username}
                            </p>
                            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8] truncate">
                              {req.greeting}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleApproveBuddyRequest(req.id)}
                              className="px-2 py-1 text-[11px] font-semibold text-white bg-[#0284C7] rounded"
                            >
                              {t.approve}
                            </button>
                            <button
                              type="button"
                              onClick={() => handleRejectBuddyRequest(req.id)}
                              className="px-2 py-1 text-[11px] text-[#64748B] dark:text-[#94A3B8] bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded"
                            >
                              {t.reject}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] px-1">
                    {t.tabContacts} ({contacts.filter((c) => c.isFriend && !c.isBlocked).length})
                  </p>
                  {contacts
                    .filter((c) => c.isFriend && !c.isBlocked)
                    .map((contact) => (
                      <button
                        key={contact.id}
                        type="button"
                        onClick={() => openOrFocusTab('private', contact.id, contact.username)}
                        className="w-full flex items-center gap-3 p-2.5 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg text-left cursor-pointer"
                      >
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
                            className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full ring-2 ring-white dark:ring-[#111827] ${getPresenceDotColor(
                              contact.status
                            )}`}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between">
                            <span className="text-xs font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC]">
                              @{contact.username}
                            </span>
                            <span className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                              {translateGroup(contact.group, lang)} ·{' '}
                              {contact.pingMs > 0 ? `${contact.pingMs}ms` : 'Off'}
                            </span>
                          </div>
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                            {contact.personalNote
                              ? `📌 ${contact.personalNote}`
                              : contact.statusMessage}
                          </p>
                        </div>
                      </button>
                    ))}
                </div>
              )}

              {mobileNavTab === 'chats' && (
                <div className="p-3 space-y-2">
                  <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC] px-1">
                    {t.mobileTabChats} ({tabs.length})
                  </p>
                  {tabs.map((tab) => {
                    const lastMsg = (messagesByTarget[tab.targetId] || []).slice(-1)[0];
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => {
                          handleSelectTab(tab.id);
                          setMobileChatOpen(true);
                        }}
                        className="w-full flex items-center justify-between gap-3 p-3 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg text-left cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold font-mono text-[#0F172A] dark:text-[#F8FAFC] truncate">
                              {tab.title}
                            </span>
                            <span className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                              [{tab.viewMode.toUpperCase()}]
                            </span>
                            {tab.unreadCount > 0 && (
                              <span className="px-1.5 py-0.2 text-[10px] font-mono text-white rounded bg-[#0284C7]">
                                {tab.unreadCount}
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#64748B] dark:text-[#94A3B8] truncate mt-0.5">
                            {lastMsg
                              ? `${lastMsg.senderName}: ${lastMsg.content}`
                              : '...'}
                          </p>
                        </div>
                        <span className="text-[10px] font-mono text-[#64748B] dark:text-[#94A3B8] shrink-0">
                          [{lastMsg?.timestamp || ''}]
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {mobileNavTab === 'rooms' && (
                <div className="h-full flex flex-col">
                  <RoomBrowser
                    rooms={rooms}
                    activeRoomId={activeTab.targetId}
                    compactSidebarMode={true}
                    lang={lang}
                    onSelectRoom={pilihRuang}
                    onCreateEphemeralRoom={handleCreateEphemeralRoom}
                  />
                </div>
              )}

              {mobileNavTab === 'settings' && (
                <div className="p-3 space-y-3">
                  <div className="p-4 bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          style={{
                            backgroundColor: currentUser.pastelBg,
                            color: currentUser.pastelText,
                            borderColor: currentUser.pastelBorder,
                          }}
                          className="w-12 h-12 rounded-lg border flex items-center justify-center font-bold text-base"
                        >
                          {currentUser.avatarInitials}
                        </div>
                        <div>
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                              {currentUser.displayName}
                            </p>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${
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
                          <p className="text-xs font-mono text-[#64748B] dark:text-[#94A3B8]">
                            @{currentUser.username} · {currentUser.cityTag}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => setIsLogoutModalOpen(true)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-md cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{t.logoutBtn}</span>
                      </button>
                    </div>

                    {/* Theme & Language Switcher Row */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={toggleTheme}
                        className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-md bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] text-[#0F172A] dark:text-[#F8FAFC] cursor-pointer"
                      >
                        {theme === 'dark' ? (
                          <>
                            <Sun className="w-3.5 h-3.5 text-amber-400" />
                            <span>{t.themeLightTitle}</span>
                          </>
                        ) : (
                          <>
                            <Moon className="w-3.5 h-3.5 text-[#0284C7]" />
                            <span>{t.themeDarkTitle}</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={toggleLang}
                        className="flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-md bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] text-[#0F172A] dark:text-[#F8FAFC] cursor-pointer"
                      >
                        <Languages className="w-3.5 h-3.5 text-[#0284C7]" />
                        <span>{lang === 'id' ? 'Bahasa: Indonesia' : 'Language: English'}</span>
                      </button>
                    </div>

                    {/* Presence Switcher */}
                    <div>
                      <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] mb-1.5">
                        {t.initialStatusLabel}
                      </p>
                      <div className="grid grid-cols-2 gap-1.5">
                        {(['online', 'away', 'busy', 'invisible'] as PresenceStatus[]).map((st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => void gantiStatus(st)}
                            className={`flex items-center gap-2 px-2.5 py-1.5 rounded border text-xs cursor-pointer ${
                              currentUser.status === st
                                ? 'bg-[#0284C7] text-white border-[#0284C7] font-semibold'
                                : 'bg-[#F8FAFC] dark:bg-[#0B0F19] text-[#0F172A] dark:text-[#F8FAFC] border-[#E2E8F0] dark:border-[#1F2937]'
                            }`}
                          >
                            <span className={`w-2 h-2 rounded-full ${getPresenceDotColor(st)}`} />
                            <span className="truncate">{getPresenceLabel(st, lang)}</span>
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Custom Status Message */}
                    <div>
                      <p className="text-xs font-semibold text-[#0F172A] dark:text-[#F8FAFC] mb-1">
                        {t.shortStatusMsgLabel}
                      </p>
                      {isEditingMobileStatus ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={mobileDraftStatus}
                            onChange={(e) => setMobileDraftStatus(e.target.value)}
                            className="flex-1 px-2.5 py-1.5 text-xs border border-[#0284C7] rounded bg-white dark:bg-[#111827] text-[#0F172A] dark:text-[#F8FAFC]"
                          />
                          <button
                            type="button"
                            onClick={() => {
                              gantiPesanStatus(mobileDraftStatus.trim() || currentUser.statusMessage);
                              setIsEditingMobileStatus(false);
                            }}
                            className="p-1.5 rounded text-white bg-[#0284C7]"
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setMobileDraftStatus(currentUser.statusMessage);
                            setIsEditingMobileStatus(true);
                          }}
                          className="w-full flex items-center justify-between px-3 py-2 text-xs bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded italic text-[#0F172A] dark:text-[#F8FAFC]"
                        >
                          <span className="truncate">"{currentUser.statusMessage}"</span>
                          <Edit3 className="w-3.5 h-3.5 text-[#64748B] dark:text-[#94A3B8] shrink-0" />
                        </button>
                      )}
                    </div>

                    {/* Blocklist Manager Trigger on Mobile */}
                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
                      <div>
                        <p className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                          {t.moderationSidebarTitle}
                        </p>
                        <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
                          {contacts.filter((c) => c.isBlocked).length} ·{' '}
                          {contacts.filter((c) => c.isIgnored && !c.isBlocked).length}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setIsBlocklistModalOpen(true)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold text-white bg-[#0284C7] rounded-md cursor-pointer"
                      >
                        <ShieldAlert className="w-3.5 h-3.5" />
                        <span>{t.manageFullBtn}</span>
                      </button>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs text-[#64748B] dark:text-[#94A3B8]">
                      <span className="font-mono text-[11px]">
                        ● {t.connected} • {currentPingMs} ms • {t.sessionData}:{' '}
                        {sessionKilobytes.toFixed(1)} KB
                      </span>
                      <button
                        type="button"
                        onClick={() => setShowWatermark((prev) => !prev)}
                        className="inline-flex items-center gap-1 text-[11px] text-[#0284C7] font-medium"
                      >
                        <Grid className="w-3 h-3" />
                        <span>{showWatermark ? t.watermarkActive : t.watermarkOff}</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Mobile Floating Call Bar above Bottom Navigation when a call is active in background */}
            {activeCall && (
              <div className="px-3 py-2 bg-emerald-600 text-white flex items-center justify-between gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    openOrFocusTab(
                      activeCall.mode === 'group' ? 'room' : 'private',
                      activeCall.targetId,
                      activeCall.title
                    );
                  }}
                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                >
                  <Radio className="w-4 h-4 animate-pulse shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-bold font-mono truncate">{activeCall.title}</p>
                    <p className="text-[10px] font-mono text-emerald-100 truncate">
                      {formatCallDuration(activeCall.durationSec)} • {activeCall.codecLabel}
                    </p>
                  </div>
                </button>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={handleToggleCallMic}
                    className="p-1.5 rounded bg-white/15 hover:bg-white/25 cursor-pointer"
                  >
                    {activeCall.isMicMuted ? (
                      <MicOff className="w-3.5 h-3.5 text-amber-200" />
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleEndCall}
                    className="p-1.5 rounded bg-rose-600 hover:bg-rose-700 cursor-pointer"
                  >
                    <PhoneOff className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Mobile 4-Tab Bottom Navigation Bar: Kontak | Obrolan | Ruang Publik | Profil & Pengaturan */}
            <nav className="grid grid-cols-4 bg-white dark:bg-[#111827] border-t border-[#E2E8F0] dark:border-[#1F2937] py-1.5 px-2 shrink-0">
              <button
                type="button"
                onClick={() => setMobileNavTab('contacts')}
                className={`flex flex-col items-center justify-center py-1 rounded text-[11px] font-medium cursor-pointer ${
                  mobileNavTab === 'contacts'
                    ? 'text-[#0284C7] font-semibold'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                <Users className="w-4 h-4 mb-0.5" />
                <span>{t.tabContacts}</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileNavTab('chats')}
                className={`relative flex flex-col items-center justify-center py-1 rounded text-[11px] font-medium cursor-pointer ${
                  mobileNavTab === 'chats'
                    ? 'text-[#0284C7] font-semibold'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                <div className="relative">
                  <MessageSquare className="w-4 h-4 mb-0.5" />
                  {totalUnreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-2.5 px-1 text-[9px] font-mono font-bold text-white bg-[#0284C7] rounded-full">
                      {totalUnreadCount}
                    </span>
                  )}
                </div>
                <span>{t.mobileTabChats}</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileNavTab('rooms')}
                className={`flex flex-col items-center justify-center py-1 rounded text-[11px] font-medium cursor-pointer ${
                  mobileNavTab === 'rooms'
                    ? 'text-[#0284C7] font-semibold'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                <Hash className="w-4 h-4 mb-0.5" />
                <span>{t.mobileTabRooms}</span>
              </button>

              <button
                type="button"
                onClick={() => setMobileNavTab('settings')}
                className={`flex flex-col items-center justify-center py-1 rounded text-[11px] font-medium cursor-pointer ${
                  mobileNavTab === 'settings'
                    ? 'text-[#0284C7] font-semibold'
                    : 'text-[#64748B] dark:text-[#94A3B8]'
                }`}
              >
                <User className="w-4 h-4 mb-0.5" />
                <span>{t.mobileTabSettings}</span>
              </button>
            </nav>
          </div>
        )}
      </div>

      {/* =====================================================================
          FLOATING POPOVERS, TOAST NOTIFICATIONS, PiP CALL WINDOW & MODALS
      ===================================================================== */}
      <NotificationToastStack
        toasts={activeToasts}
        onSelectToast={handleSelectNotification}
        onDismissToast={(id) =>
          setActiveToasts((prev) => prev.filter((item) => item.id !== id))
        }
      />

      <NotificationCenterModal
        isOpen={isNotificationModalOpen}
        notifications={notifications}
        userStatus={currentUser.status}
        dndMuteToast={dndMuteToast}
        lang={lang}
        onClose={() => setIsNotificationModalOpen(false)}
        onSelectNotification={handleSelectNotification}
        onDismissNotification={(nid) => {
          setNotifications((prev) => prev.filter((n) => n.id !== nid));
          if (!MODE_DEMO) bacaNotifServer(nid);
        }}
        onMarkAllRead={() => {
          setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
          bacaSemuaNotifServer();
        }}
        onClearAll={() => {
          setNotifications([]);
          setActiveToasts([]);
          bacaSemuaNotifServer();
        }}
        onToggleDndMuteToast={() => setDndMuteToast((prev) => !prev)}
        onSimulateIncomingNotification={handleSimulateIncomingNotification}
      />

      <FloatingPiPCall
        callSession={activeCall}
        currentUser={currentUser}
        contacts={contacts}
        lang={lang}
        onRestoreStage={() =>
          setActiveCall((prev) =>
            prev ? { ...prev, isPiP: false, isStageCollapsed: false } : null
          )
        }
        onToggleMic={handleToggleCallMic}
        onToggleCamera={handleToggleCallCamera}
        onEndCall={handleEndCall}
      />

      <IncomingCallModal
        offer={incomingCallOffer}
        lang={lang}
        onAcceptVoice={(offer) => handleAcceptIncomingCall(offer, false)}
        onAcceptVideo={(offer) => handleAcceptIncomingCall(offer, true)}
        onDeclineWithMessage={handleDeclineIncomingCallWithMessage}
        onDismiss={() => setIncomingCallOffer(null)}
      />

      {popoverState && (
        <UserPopover
          contact={popoverState.contact}
          position={popoverState.position}
          lang={lang}
          onClose={() => setPopoverState(null)}
          onStartPrivateChat={(c) => openOrFocusTab('private', c.id, c.username)}
          onMentionUser={(username) => setPendingMention(username)}
          onAddToContacts={(c) =>
            handleAddContactByHandle(
              c.username,
              'Teman Nongkrong',
              lang === 'id' ? 'Kenalan dari ruang publik' : 'Met in public chatroom'
            )
          }
          onViewProfile={(c) => setProfileModalContact(c)}
          onToggleIgnoreSession={handleToggleIgnoreSession}
          onToggleBlockPermanent={handleToggleBlockPermanent}
        />
      )}

      <ProfileModal
        contact={profileModalContact}
        rooms={rooms}
        lang={lang}
        onClose={() => setProfileModalContact(null)}
        onStartPrivateChat={(c) => openOrFocusTab('private', c.id, c.username)}
        onSendP2PFile={(c) => {
          openOrFocusTab('private', c.id, c.username);
          setTimeout(() => handleSendP2PFile(SAMPLE_P2P_FILES[0]), 120);
        }}
        onToggleIgnore={handleToggleIgnoreSession}
      />

      {/* Quick Lobby Entry Modal ("Alur Masuk Instan") */}
      <EntryScreen
        isOpen={isEntryModalOpen}
        currentUser={currentUser}
        lang={lang}
        onClose={() => setIsEntryModalOpen(false)}
        onConfirmEntry={handleConfirmEntry}
      />

      {/* Blocklist Manager Modal ("Panel Manajemen Daftar Blokir") */}
      <BlocklistModal
        isOpen={isBlocklistModalOpen}
        contacts={contacts}
        lang={lang}
        onClose={() => setIsBlocklistModalOpen(false)}
        onUnblockPermanent={handleToggleBlockPermanent}
        onUnignoreSession={handleToggleIgnoreSession}
        onBlockByHandle={handleBlockByHandle}
      />

      {/* Quick Tab Switcher Modal */}
      {isQuickSwitcherOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          onClick={() => setIsQuickSwitcherOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.openTabBtn}
            className="w-full max-w-md bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3 bg-[#F8FAFC] dark:bg-[#0B0F19] border-b border-[#E2E8F0] dark:border-[#1F2937] flex items-center gap-2">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={quickSwitcherQuery}
                onChange={(e) => setQuickSwitcherQuery(e.target.value)}
                placeholder={t.quickSwitcherPlaceholder}
                autoFocus
                className="flex-1 text-xs bg-transparent text-[#0F172A] dark:text-[#F8FAFC] placeholder:text-[#64748B] dark:placeholder:text-[#94A3B8] focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setIsQuickSwitcherOpen(false)}
                className="p-1 text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="max-h-72 overflow-y-auto p-2 space-y-2">
              <div>
                <p className="px-2 py-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {t.mobileTabRooms}
                </p>
                {rooms
                  .filter((r) =>
                    r.name.toLowerCase().includes(quickSwitcherQuery.toLowerCase())
                  )
                  .map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => {
                        pilihRuang(r);
                        setIsQuickSwitcherOpen(false);
                        setQuickSwitcherQuery('');
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded hover:bg-[#F8FAFC] dark:hover:bg-slate-800 text-xs cursor-pointer"
                    >
                      <span className="font-mono font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                        {r.name}
                      </span>
                      <span className="font-mono text-[11px] text-[#10B981]">
                        {r.onlineCount}/{r.maxUsers}
                      </span>
                    </button>
                  ))}
              </div>

              <div>
                <p className="px-2 py-1 text-[11px] font-semibold text-[#64748B] dark:text-[#94A3B8]">
                  {t.privateContactsHeader}
                </p>
                {contacts
                  .filter(
                    (c) =>
                      !c.isBlocked &&
                      (c.username.toLowerCase().includes(quickSwitcherQuery.toLowerCase()) ||
                        c.displayName.toLowerCase().includes(quickSwitcherQuery.toLowerCase()))
                  )
                  .map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        openOrFocusTab('private', c.id, c.username);
                        setIsQuickSwitcherOpen(false);
                        setQuickSwitcherQuery('');
                      }}
                      className="w-full flex items-center justify-between px-2.5 py-1.5 rounded hover:bg-[#F8FAFC] dark:hover:bg-slate-800 text-xs cursor-pointer"
                    >
                      <div className="flex items-center gap-2">
                        <span
                          className={`w-2 h-2 rounded-full ${getPresenceDotColor(c.status)}`}
                        />
                        <span className="font-mono font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                          @{c.username}
                        </span>
                        <span className="text-[#64748B] dark:text-[#94A3B8]">
                          ({translateGroup(c.group, lang)})
                        </span>
                      </div>
                      <span className="font-mono text-[10px] text-[#64748B] dark:text-[#94A3B8]">
                        {c.pingMs > 0 ? `${c.pingMs}ms` : t.statusOffline}
                      </span>
                    </button>
                  ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Logout Confirmation Dialog */}
      {isLogoutModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          onClick={() => setIsLogoutModalOpen(false)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={t.logoutConfirmTitle}
            className="w-full max-w-sm bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1F2937] rounded-lg shadow-xl overflow-hidden p-4 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-md bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 flex items-center justify-center text-rose-600 dark:text-rose-400 shrink-0">
                  <LogOut className="w-4 h-4" />
                </div>
                <div>
                  <h2 className="text-xs font-bold text-[#0F172A] dark:text-[#F8FAFC]">
                    {t.logoutConfirmTitle}
                  </h2>
                  <p className="text-[11px] font-mono text-[#64748B] dark:text-[#94A3B8]">
                    @{currentUser.username}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsLogoutModalOpen(false)}
                className="text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs font-medium text-[#0F172A] dark:text-[#F8FAFC]">
              {t.logoutConfirmMessage}
            </p>
            <p className="text-[11px] text-[#64748B] dark:text-[#94A3B8]">
              {currentUser.accountType === 'guest'
                ? t.logoutGuestNotice
                : t.logoutRegisteredNotice}
            </p>

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E2E8F0] dark:border-[#1F2937]">
              <button
                type="button"
                onClick={() => setIsLogoutModalOpen(false)}
                className="px-3 py-1.5 text-xs font-medium text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] bg-[#F8FAFC] dark:bg-[#0B0F19] border border-[#E2E8F0] dark:border-[#1F2937] rounded-md cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleConfirmLogout}
                className="px-3.5 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-md cursor-pointer inline-flex items-center gap-1.5"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{t.confirmLogoutBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
