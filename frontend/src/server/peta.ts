// peta.ts - pemeta data server Buzz (protokol v0.1) ke bentuk data layar (types.ts). Fungsi murni, tanpa jaringan; Q202c3a.
// Id di layar: kontak `u:<handle huruf kecil>`, ruang `r:<id>`, pesan `m:<id>`, permintaan `req:<handle>`, notifikasi `n:<id>`.
// Diri sendiri selalu `me` (seperti data tiruan), agar komponen yang ada tetap bekerja tanpa diubah.
import type {
  AppNotification,
  AppNotificationType,
  BuddyRequest,
  ChatMessage,
  Contact,
  ContactGroup,
  Language,
  MessageReactions,
  PresenceStatus,
  PublicRoom,
  ReactionKey,
  RoomCategory,
} from '../types';
import { PASTEL_AVATAR_PRESETS } from '../mockData';
import { getInitialsFromHandle } from '../utils/sessionLogic';

export interface ProfilSrv {
  id: number;
  handle: string;
  nama: string;
  kota: string;
  minat: string;
  warna: string;
  pesan_status: string;
  admin: boolean;
  status: string;
  dibuat: number;
  tamu: boolean;
}

export interface UserSrv {
  handle: string;
  nama?: string;
  kota?: string;
  minat?: string;
  warna?: string;
  pesan_status?: string;
  status?: string;
  idle_menit?: number;
  bergabung?: number;
  tamu?: boolean;
  grup?: string;
  catatan?: string;
  teman?: boolean;
}

export interface PermintaanSrv {
  handle: string;
  nama: string;
  kota: string;
  minat: string;
  warna: string;
  salam: string;
  grup: string;
  waktu: number;
}

export interface KeadaanSrv {
  kontak: UserSrv[];
  permintaan_masuk: PermintaanSrv[];
  permintaan_keluar: PermintaanSrv[];
  blokir: string[];
  abaikan: string[];
  grup: string[];
  notif_belum: number;
}

export interface RuangSrv {
  id: number;
  nama: string;
  topik: string;
  motd: string;
  kategori: string;
  maks: number;
  online: number;
  terkunci: boolean;
  sementara: boolean;
  pemilik: string;
  di_dalam?: boolean;
}

export interface PenghuniSrv {
  handle: string;
  tamu: boolean;
  peran: string;
  status: string;
  idle_menit: number;
}

export interface PesanSrv {
  id: number;
  ruang: number | null;
  dari: string;
  ke: string | null;
  jenis: string;
  teks: string;
  balas_ke: { id: number; dari: string; teks: string; dihapus: boolean } | null;
  waktu: number;
  diubah: number;
  dihapus: boolean;
  reaksi: Record<string, string[]>;
}

export interface NotifSrv {
  id: number;
  jenis: string;
  judul: string;
  isi: string;
  tujuan_jenis: string;
  tujuan: string;
  dari: string;
  waktu: number;
  dibaca: boolean;
}

export const idKontak = (handle: string): string => `u:${handle.replace(/^@/, '').toLowerCase()}`;
export const idRuang = (id: number): string => `r:${id}`;
export const idPesan = (id: number): string => `m:${id}`;

/** Angka dari id layar `r:12` atau `m:34`; null bila bukan bentuk itu. */
export function angkaDari(id: string, awal: 'r' | 'm'): number | null {
  const m = new RegExp(`^${awal}:(\\d+)$`).exec(id);
  return m ? Number(m[1]) : null;
}

export const samaHandle = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** Jam `HH:MM` waktu setempat dari milidetik Unix. */
export function jam(ms: number): string {
  const d = new Date(ms);
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/** Warna avatar: preset yang `bg`-nya sama dengan `warna`, selain itu dipilih tetap dari handle. */
export function pastel(handle: string, warna?: string): { pastelBg: string; pastelText: string; pastelBorder: string } {
  let p = PASTEL_AVATAR_PRESETS.find((x) => x.bg.toLowerCase() === (warna || '').toLowerCase());
  if (!p) {
    let h = 0;
    for (const c of handle.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
    p = PASTEL_AVATAR_PRESETS[h % PASTEL_AVATAR_PRESETS.length];
  }
  return { pastelBg: p.bg, pastelText: p.text, pastelBorder: p.border };
}

const STATUS: PresenceStatus[] = ['online', 'away', 'busy', 'invisible', 'offline'];
export const statusDari = (s?: string): PresenceStatus =>
  STATUS.includes(s as PresenceStatus) ? (s as PresenceStatus) : 'offline';

const GRUP: ContactGroup[] = ['Keluarga', 'Rekan Kerja', 'Teman Nongkrong'];
export const grupDari = (g?: string): ContactGroup =>
  GRUP.includes(g as ContactGroup) ? (g as ContactGroup) : 'Teman Nongkrong';

const tahun = (detik?: number): number => (detik && detik > 0 ? new Date(detik * 1000).getFullYear() : new Date().getFullYear());

export interface OpsiKontak {
  teman?: boolean;
  blokir?: string[];
  abaikan?: string[];
  peranRuang?: Record<string, 'mod' | 'member'>;
}

export function keKontak(u: UserSrv, opsi: OpsiKontak = {}): Contact {
  const ada = (daftar?: string[]) => (daftar || []).some((h) => samaHandle(h, u.handle));
  return {
    id: idKontak(u.handle),
    username: u.handle,
    displayName: u.nama || u.handle.replace(/_/g, ' '),
    avatarInitials: getInitialsFromHandle(u.handle),
    ...pastel(u.handle, u.warna),
    status: statusDari(u.status),
    statusMessage: u.pesan_status || '',
    cityTag: u.kota || '',
    interestTag: u.minat || '',
    clientInfo: 'Buzz Web',
    pingMs: 0,
    joinedYear: tahun(u.bergabung),
    idleMinutes: u.idle_menit || 0,
    group: grupDari(u.grup),
    personalNote: u.catatan || '',
    isFriend: opsi.teman ?? u.grup !== undefined,
    isIgnored: ada(opsi.abaikan),
    isBlocked: ada(opsi.blokir),
    roomRoles: opsi.peranRuang || {},
    accountType: u.tamu ? 'guest' : 'registered',
  };
}

/** Profil sendiri (id `me`). */
export function keSaya(p: ProfilSrv): Contact {
  return {
    ...keKontak(
      { handle: p.handle, nama: p.nama, kota: p.kota, minat: p.minat, warna: p.warna, pesan_status: p.pesan_status, status: p.status, bergabung: p.dibuat, tamu: p.tamu },
      { teman: true },
    ),
    id: 'me',
    status: p.status === 'offline' ? 'online' : statusDari(p.status),
  };
}

export function kePermintaan(p: PermintaanSrv): BuddyRequest {
  return {
    id: `req:${p.handle.toLowerCase()}`,
    username: p.handle,
    displayName: p.nama || p.handle.replace(/_/g, ' '),
    avatarInitials: getInitialsFromHandle(p.handle),
    ...pastel(p.handle, p.warna),
    cityTag: p.kota || '',
    interestTag: p.minat || '',
    greeting: p.salam || '',
    timestamp: jam(p.waktu * 1000),
    suggestedGroup: grupDari(p.grup),
  };
}

/** Kontak dari keadaan awal server (teman, dengan tanda blokir dan abaikan). */
export function kontakDariKeadaan(k: KeadaanSrv): Contact[] {
  return (k.kontak || []).map((u) => keKontak(u, { teman: true, blokir: k.blokir, abaikan: k.abaikan }));
}

/** Id anggota ruang di layar: diri sendiri `me`, lainnya id kontak. */
export const idAnggota = (handle: string, saya: string): string => (samaHandle(handle, saya) ? 'me' : idKontak(handle));

export function keRuang(r: RuangSrv, memberIds: string[] = []): PublicRoom {
  return {
    id: idRuang(r.id),
    name: r.nama,
    topic: r.topik,
    motd: r.motd,
    category: r.kategori as RoomCategory,
    onlineCount: r.online,
    maxUsers: r.maks,
    latencyMs: 0,
    isLocked: r.terkunci,
    isEphemeral: r.sementara,
    memberIds,
    voiceParticipantIds: [],
  };
}

/** Penghuni ruang menjadi kontak bukan teman (untuk daftar penghuni), dengan peran mod di ruang itu. */
export function kontakPenghuni(p: PenghuniSrv, ruangId: string): Contact {
  const peran: 'mod' | 'member' = p.peran === 'mod' || p.peran === 'pemilik' || p.peran === 'admin' ? 'mod' : 'member';
  return keKontak({ handle: p.handle, status: p.status, idle_menit: p.idle_menit, tamu: p.tamu }, { teman: false, peranRuang: { [ruangId]: peran } });
}

/**
 * Gabungkan `baru` ke daftar kontak: teman yang sudah ada tidak ditimpa datanya (hanya status dan peran ruang diperbarui),
 * orang baru ditambahkan sebagai bukan teman.
 */
export function gabungKontak(daftar: Contact[], baru: Contact[]): Contact[] {
  const hasil = [...daftar];
  for (const b of baru) {
    const i = hasil.findIndex((c) => c.id === b.id);
    if (i < 0) {
      hasil.push(b);
    } else {
      const lama = hasil[i];
      hasil[i] = {
        ...lama,
        status: b.status,
        idleMinutes: b.idleMinutes,
        roomRoles: { ...(lama.roomRoles || {}), ...(b.roomRoles || {}) },
      };
    }
  }
  return hasil;
}

function reaksiDari(r: Record<string, string[]> | undefined, saya: string): MessageReactions | undefined {
  if (!r) return undefined;
  const hasil: MessageReactions = {};
  for (const [k, daftar] of Object.entries(r)) {
    if (daftar.length > 0) hasil[k as ReactionKey] = daftar.map((h) => (samaHandle(h, saya) ? 'me' : h));
  }
  return Object.keys(hasil).length > 0 ? hasil : undefined;
}

/** Id tujuan di layar untuk pesan `p` dilihat oleh `saya`: ruang, atau kontak pihak lain pesan pribadi. */
export function tujuanPesan(p: PesanSrv, saya: string): string {
  if (p.ruang !== null && p.ruang !== undefined) return idRuang(p.ruang);
  return idKontak(samaHandle(p.dari, saya) ? p.ke || '' : p.dari);
}

export function kePesan(p: PesanSrv, saya: string, lang: Language): ChatMessage {
  const sendiri = samaHandle(p.dari, saya);
  const id = lang === 'id';
  const dasar = {
    id: idPesan(p.id),
    targetId: tujuanPesan(p, saya),
    senderId: sendiri ? 'me' : idKontak(p.dari),
    senderName: p.dari,
    timestamp: jam(p.waktu),
  };
  if (p.dihapus) {
    return { ...dasar, type: 'system-action', content: id ? `🗑 Pesan @${p.dari} dihapus` : `🗑 Message from @${p.dari} was deleted` };
  }
  switch (p.jenis) {
    case 'gabung':
      return { ...dasar, type: 'system-join', content: id ? `→ @${p.dari} masuk ruang` : `→ @${p.dari} joined` };
    case 'pergi':
      return { ...dasar, type: 'system-leave', content: id ? `← @${p.dari} meninggalkan ruang` : `← @${p.dari} left` };
    case 'sistem':
      return { ...dasar, type: 'system-action', content: p.teks };
    case 'aksi':
      return { ...dasar, type: 'system-action', content: `* ${p.dari} ${p.teks}` };
    case 'colek': {
      const isi = sendiri
        ? id ? `Anda mencolek @${p.ke}` : `You nudged @${p.ke}`
        : id ? `@${p.dari} mencolek Anda` : `@${p.dari} nudged you`;
      return { ...dasar, type: 'system-colek', content: isi };
    }
    default: {
      const ubah = p.diubah > 0 ? (id ? ' (diubah)' : ' (edited)') : '';
      return {
        ...dasar,
        type: 'text',
        content: p.teks + ubah,
        delivered: sendiri ? true : undefined,
        reactions: reaksiDari(p.reaksi, saya),
        replyTo: p.balas_ke
          ? { id: idPesan(p.balas_ke.id), senderName: p.balas_ke.dari, content: p.balas_ke.dihapus ? (id ? '(dihapus)' : '(deleted)') : p.balas_ke.teks }
          : undefined,
      };
    }
  }
}

/**
 * Tambah atau ganti pesan berdasarkan id. Pesan server (`m:<n>`) yang baru disisipkan sebelum pesan server pertama yang
 * nomornya lebih besar; catatan lokal (id lain) tetap di tempatnya.
 */
export function sisipPesan(daftar: ChatMessage[], baru: ChatMessage[]): ChatMessage[] {
  const hasil = [...daftar];
  for (const m of baru) {
    const i = hasil.findIndex((x) => x.id === m.id);
    if (i >= 0) {
      hasil[i] = m;
      continue;
    }
    const n = angkaDari(m.id, 'm');
    const j =
      n === null
        ? -1
        : hasil.findIndex((x) => {
            const k = angkaDari(x.id, 'm');
            return k !== null && k > n;
          });
    if (j < 0) hasil.push(m);
    else hasil.splice(j, 0, m);
  }
  return hasil;
}

const JENIS_NOTIF: Record<string, AppNotificationType> = {
  mention: 'mention',
  pm: 'pm',
  colek: 'colek',
  reaksi: 'reaction',
  teman: 'buddy-request',
};

export function keNotif(n: NotifSrv, lang: Language, namaRuang: (id: string) => string = (x) => x): AppNotification {
  const id = lang === 'id';
  const ruang = n.tujuan_jenis === 'ruang';
  const targetId = ruang ? idRuang(Number(n.tujuan)) : idKontak(n.tujuan || n.dari);
  const judul: Record<string, string> = id
    ? { mention: `@${n.dari} menyebut Anda`, pm: `Pesan pribadi dari @${n.dari}`, colek: `@${n.dari} mencolek Anda`, reaksi: `@${n.dari} bereaksi`, teman: `@${n.dari} ingin berteman` }
    : { mention: `@${n.dari} mentioned you`, pm: `Private message from @${n.dari}`, colek: `@${n.dari} nudged you`, reaksi: `@${n.dari} reacted`, teman: `@${n.dari} wants to be friends` };
  return {
    id: `n:${n.id}`,
    type: JENIS_NOTIF[n.jenis] || 'mention',
    title: judul[n.jenis] || n.judul,
    body: n.isi,
    timestamp: jam(n.waktu),
    read: n.dibaca,
    targetType: ruang ? 'room' : 'private',
    targetId,
    targetTitle: ruang ? namaRuang(targetId) : n.tujuan || n.dari,
    senderHandle: n.dari,
    avatarInitials: getInitialsFromHandle(n.dari || 'Buzz'),
    ...pastel(n.dari || 'Buzz'),
  };
}
