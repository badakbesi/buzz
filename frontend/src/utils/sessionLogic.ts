import {
  Contact,
  ContactGroup,
  PresenceStatus,
  ReactionKey,
  MessageReactions,
  AppNotification,
  ChatMessage,
  ChatTab,
  StreamViewMode,
} from '../types';

export interface AuthValidationResult {
  valid: boolean;
  sanitizedHandle: string;
  errorId?: string;
  errorEn?: string;
}

export function normalizeHandle(raw: string): string {
  return raw
    .trim()
    .replace(/^@+/, '')
    .replace(/\s+/g, '_')
    .replace(/[^a-zA-Z0-9_-]/g, '');
}

export function getInitialsFromHandle(handle: string): string {
  const clean = normalizeHandle(handle);
  if (!clean) return 'NC';
  const parts = clean.split(/[_-]+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return clean.slice(0, 2).toUpperCase();
}

export function validateRegisteredAuth(
  rawHandle: string,
  password: string,
  isRegistering: boolean
): AuthValidationResult {
  const sanitizedHandle = normalizeHandle(rawHandle);
  if (!sanitizedHandle || sanitizedHandle.length < 2) {
    return {
      valid: false,
      sanitizedHandle,
      errorId: 'Handle wajib diisi minimal 2 karakter (contoh: @Ratu).',
      errorEn: 'Handle is required and must be at least 2 characters (e.g. @Ratu).',
    };
  }
  if (!password || password.trim().length < 4) {
    return {
      valid: false,
      sanitizedHandle,
      errorId: isRegistering
        ? 'Kata sandi baru minimal 4 karakter.'
        : 'Masukkan kata sandi minimal 4 karakter.',
      errorEn: isRegistering
        ? 'New password must be at least 4 characters.'
        : 'Password must be at least 4 characters.',
    };
  }
  return { valid: true, sanitizedHandle };
}

export function validateGuestAuth(rawNickname: string): AuthValidationResult {
  const sanitizedHandle = normalizeHandle(rawNickname);
  if (!sanitizedHandle || sanitizedHandle.length < 2) {
    return {
      valid: false,
      sanitizedHandle,
      errorId: 'Nickname sementara wajib diisi minimal 2 karakter.',
      errorEn: 'Temporary nickname must be at least 2 characters.',
    };
  }
  return { valid: true, sanitizedHandle };
}

export function computeGroupStats(
  contacts: Contact[],
  group: ContactGroup
): { online: number; total: number } {
  const inGroup = contacts.filter((c) => c.isFriend && !c.isBlocked && c.group === group);
  const online = inGroup.filter((c) => c.status !== 'offline').length;
  return { online, total: inGroup.length };
}

export function parseSlashCommand(input: string): {
  isCommand: boolean;
  command?: 'colek' | 'clear' | 'me' | 'slap' | 'whois' | 'call' | 'unknown';
  argument: string;
} {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) {
    return { isCommand: false, argument: trimmed };
  }
  const parts = trimmed.split(/\s+/);
  const rawCmd = parts[0].slice(1).toLowerCase();
  const argument = parts.slice(1).join(' ').trim();

  if (
    rawCmd === 'colek' ||
    rawCmd === 'clear' ||
    rawCmd === 'me' ||
    rawCmd === 'slap' ||
    rawCmd === 'whois' ||
    rawCmd === 'call'
  ) {
    return { isCommand: true, command: rawCmd, argument };
  }
  return { isCommand: true, command: 'unknown', argument };
}

export function canEnterRoom(
  isLocked: boolean | undefined,
  roomPassword: string | undefined,
  enteredPassword: string
): boolean {
  if (!isLocked) return true;
  const expected = (roomPassword || 'nusantara').trim().toLowerCase();
  return enteredPassword.trim().toLowerCase() === expected;
}

export function filterAllowedGuestStatus(status: PresenceStatus): 'online' | 'invisible' {
  return status === 'invisible' ? 'invisible' : 'online';
}

export function formatCallDuration(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function shouldTriggerPttOnSpace(
  key: string,
  activeElementTag: string | undefined,
  isContentEditable?: boolean
): boolean {
  if (key !== ' ' && key !== 'Spacebar') return false;
  if (isContentEditable) return false;
  const tag = (activeElementTag || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || tag === 'BUTTON') {
    return false;
  }
  return true;
}

export function toggleVoiceLoungeParticipant(
  currentIds: string[],
  userId: string
): { nextIds: string[]; joined: boolean } {
  if (currentIds.includes(userId)) {
    return {
      nextIds: currentIds.filter((id) => id !== userId),
      joined: false,
    };
  }
  return {
    nextIds: [userId, ...currentIds],
    joined: true,
  };
}

export function toggleMessageReaction(
  currentReactions: MessageReactions | undefined,
  reactionKey: ReactionKey,
  userId: string
): { nextReactions: MessageReactions; added: boolean } {
  const base: MessageReactions = { ...(currentReactions || {}) };
  const existingUsers = base[reactionKey] || [];

  if (existingUsers.includes(userId)) {
    const filtered = existingUsers.filter((id) => id !== userId);
    if (filtered.length > 0) {
      base[reactionKey] = filtered;
    } else {
      delete base[reactionKey];
    }
    return { nextReactions: base, added: false };
  }

  base[reactionKey] = [...existingUsers, userId];
  return { nextReactions: base, added: true };
}

export function shouldSuppressNotificationToast(
  userStatus: PresenceStatus,
  dndMuteToast: boolean
): boolean {
  if (userStatus === 'busy') return true;
  return Boolean(dndMuteToast);
}

export function countUnreadNotifications(notifications: AppNotification[]): number {
  return notifications.reduce((acc, item) => acc + (item.read ? 0 : 1), 0);
}

export function markNotificationsReadByTarget(
  notifications: AppNotification[],
  targetId: string
): AppNotification[] {
  return notifications.map((n) =>
    n.targetId === targetId && !n.read ? { ...n, read: true } : n
  );
}

export function isConsecutiveBubbleGroup(
  prevMsg: ChatMessage | undefined,
  currMsg: ChatMessage
): boolean {
  if (!prevMsg) return false;
  if (prevMsg.type !== 'text' || currMsg.type !== 'text') return false;
  if (prevMsg.senderId !== currMsg.senderId) return false;
  return true;
}

export function applyStreamViewModeToTabs(
  tabs: ChatTab[],
  targetTabId: string,
  mode: StreamViewMode,
  applyToAll: boolean = false
): ChatTab[] {
  return tabs.map((tab) => {
    if (applyToAll || tab.id === targetTabId) {
      return { ...tab, viewMode: mode };
    }
    return tab;
  });
}



