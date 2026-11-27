// perintah.ts - pengurai perintah slash Buzz (protokol bagian 8; Q202c3b). Fungsi murni, tanpa jaringan.
import type { Language } from '../types';

export interface Perintah {
  /** Nama perintah huruf kecil tanpa `/`, misalnya `kick`. */
  nama: string;
  /** Kata-kata sesudah nama perintah. */
  args: string[];
  /** Seluruh teks sesudah nama perintah (spasi di dalamnya tetap). */
  sisa: string;
}

/** Urai `/nama arg...`; null bila bukan perintah (tidak diawali `/`, atau `//` untuk mengirim teks yang diawali `/`). */
export function urai(mentah: string): Perintah | null {
  const t = mentah.trim();
  if (!t.startsWith('/') || t.startsWith('//')) return null;
  const m = /^\/(\S+)\s*([\s\S]*)$/.exec(t);
  if (!m) return null;
  const sisa = m[2].trim();
  return { nama: m[1].toLowerCase(), args: sisa ? sisa.split(/\s+/) : [], sisa };
}

/** Teks biasa yang diawali `//` dikirim apa adanya tanpa satu `/` di depan. */
export function teksBiasa(mentah: string): string {
  const t = mentah.trim();
  return t.startsWith('//') ? t.slice(1) : t;
}

/** Handle dari argumen (`@Budi` atau `Budi`), kosong bila tidak ada. */
export const handleArg = (s?: string): string => (s || '').trim().replace(/^@+/, '');

/** Nama ruang dari argumen (`#Lobi` atau `Lobi`), dengan `#`. */
export const ruangArg = (s?: string): string => {
  const x = (s || '').trim().replace(/^#+/, '');
  return x ? `#${x}` : '';
};

/** Angka menit dari argumen; `bawaan` bila kosong; null bila bukan bilangan bulat 0 ke atas. */
export function menitArg(s: string | undefined, bawaan: number): number | null {
  if (s === undefined || s === '') return bawaan;
  return /^\d+$/.test(s) ? Number(s) : null;
}

/** Sisa teks sesudah argumen pertama (untuk `/msg @user teks`, `/kick @user alasan`). */
export const sesudahArgPertama = (p: Perintah): string => p.sisa.replace(/^\S+\s*/, '');

const BANTUAN: Record<Language, string[]> = {
  id: [
    'Perintah Buzz:',
    '/me <aksi> · /slap [nama] · /colek (di obrolan pribadi) · /clear (layar saja)',
    '/msg @user <teks> · /whois @user · /join #ruang [sandi] · /part',
    '/away [pesan] · /back · /ignore @user · /unignore @user · /block @user · /unblock @user',
    'Mod ruang: /topic <teks> · /motd <teks> · /kick @user [alasan] · /mute @user [menit] · /unmute @user',
    '           /ban @user [menit, 0 = selamanya] · /unban @user · /op @user · /deop @user (pemilik)',
    'Teks yang diawali / dikirim dengan //.',
  ],
  en: [
    'Buzz commands:',
    '/me <action> · /slap [name] · /colek (in private chat) · /clear (screen only)',
    '/msg @user <text> · /whois @user · /join #room [password] · /part',
    '/away [message] · /back · /ignore @user · /unignore @user · /block @user · /unblock @user',
    'Room mods: /topic <text> · /motd <text> · /kick @user [reason] · /mute @user [minutes] · /unmute @user',
    '           /ban @user [minutes, 0 = forever] · /unban @user · /op @user · /deop @user (owner)',
    'Send text starting with / as //.',
  ],
};

export const bantuan = (lang: Language): string => BANTUAN[lang].join('\n');
