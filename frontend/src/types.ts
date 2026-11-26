export type PresenceStatus = 'online' | 'away' | 'busy' | 'invisible' | 'offline';

export type Language = 'id' | 'en';
export type ThemeMode = 'light' | 'dark';
export type AccountType = 'registered' | 'guest';

export type ContactGroup = 'Keluarga' | 'Rekan Kerja' | 'Teman Nongkrong';

export type RoomCategory =
  | 'Kota & Daerah'
  | 'Minat & Hobi'
  | 'Teknologi & Kode'
  | 'Ngobrol Santai';

export type StreamViewMode = 'bubble' | 'irc';

export type VoiceInputMode = 'voice-activity' | 'ptt';
export type CallMode = 'private' | 'group';

export interface ActiveCallSession {
  id: string;
  mode: CallMode; // 'private' (1-on-1) or 'group' (Community Room Lounge)
  targetId: string; // contact.id or room.id
  title: string; // e.g. '@Budi_Sby' or '#Lobi-Nusantara'
  startedAt: number;
  durationSec: number;
  isMicMuted: boolean;
  isCameraOn: boolean;
  isScreenSharing: boolean;
  isPiP: boolean;
  isStageCollapsed: boolean;
  voiceInputMode: VoiceInputMode;
  isPttPressed: boolean;
  participantIds: string[];
  speakingIds: string[];
  videoEnabledIds: string[];
  codecLabel: string;
  latencyMs: number;
}

export interface IncomingCallOffer {
  id: string;
  callerId: string;
  caller: Contact;
  initialVideo: boolean;
  timestamp: string;
}

export interface Contact {
  id: string;
  username: string;
  displayName: string;
  avatarInitials: string;
  pastelBg: string;
  pastelText: string;
  pastelBorder: string;
  status: PresenceStatus;
  statusMessage: string;
  cityTag: string;
  interestTag: string;
  clientInfo: string;
  pingMs: number;
  joinedYear: number;
  idleMinutes?: number; // > 10 means Idle (>10m) in room roster
  group: ContactGroup;
  personalNote?: string;
  isFriend: boolean;
  isIgnored?: boolean; // Senyapkan Suara/Teks (Ignore)
  isBlocked?: boolean; // Blokir Permanen
  blockedAt?: string;
  lastSeen?: string;
  roomRoles?: Record<string, 'mod' | 'member'>;
  accountType?: AccountType;
}

export interface BuddyRequest {
  id: string;
  username: string;
  displayName: string;
  avatarInitials: string;
  pastelBg: string;
  pastelText: string;
  pastelBorder: string;
  cityTag: string;
  interestTag: string;
  greeting: string;
  timestamp: string;
  suggestedGroup: ContactGroup;
}

export interface P2PTransfer {
  id: string;
  fileName: string;
  fileSize: string;
  fileSizeBytes: number;
  fileType: string;
  progress: number; // 0 to 100
  speedMbps: number;
  status: 'transferring' | 'completed' | 'cancelled';
  direction: 'outgoing' | 'incoming';
  peerId: string;
  peerName: string;
  timestamp: string;
  protocol: string;
}

export type MessageType =
  | 'text'
  | 'system-join'
  | 'system-leave'
  | 'system-colek'
  | 'system-action'
  | 'system-voice'
  | 'p2p-file';

export type ReactionKey = 'like' | 'laugh' | 'heart' | 'cool' | 'fire' | 'coffee';

export type MessageReactions = Partial<Record<ReactionKey, string[]>>;

export interface MessageReplyRef {
  id: string;
  senderName: string;
  content: string;
}

export interface ChatMessage {
  id: string;
  targetId: string; // contact.id or room.id
  senderId: string;
  senderName: string;
  isMod?: boolean;
  content: string;
  timestamp: string;
  type: MessageType;
  p2pTransferId?: string;
  delivered?: boolean;
  reactions?: MessageReactions;
  replyTo?: MessageReplyRef;
}

export interface PublicRoom {
  id: string;
  name: string;
  topic: string;
  motd: string;
  category: RoomCategory;
  onlineCount: number;
  maxUsers: number;
  latencyMs: number;
  isLocked?: boolean;
  password?: string;
  isEphemeral?: boolean;
  memberIds: string[];
  voiceParticipantIds: string[];
}

export interface ChatTab {
  id: string;
  type: 'private' | 'room';
  targetId: string;
  title: string;
  unreadCount: number;
  viewMode: StreamViewMode;
}

export type SidebarSection = 'contacts' | 'rooms' | 'p2p' | 'settings';
export type MobileNavTab = 'contacts' | 'chats' | 'rooms' | 'settings';

export type AppNotificationType =
  | 'mention'
  | 'pm'
  | 'colek'
  | 'reaction'
  | 'buddy-request'
  | 'p2p-complete'
  | 'call-missed';

export interface AppNotification {
  id: string;
  type: AppNotificationType;
  title: string;
  body: string;
  timestamp: string;
  read: boolean;
  targetType?: 'private' | 'room';
  targetId?: string;
  targetTitle?: string;
  senderHandle?: string;
  avatarInitials?: string;
  pastelBg?: string;
  pastelText?: string;
  pastelBorder?: string;
}

