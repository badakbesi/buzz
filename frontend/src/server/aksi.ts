// aksi.ts - menjalankan perintah slash Buzz terhadap server (Q202c3c). Dipakai App lewat KonteksPerintah; diuji langsung
// terhadap buzz-server di aksi.uji.ts, sehingga jalur yang dipakai layar ikut teruji. Setiap perintah memberi umpan balik:
// baris "✓ ..." bila berhasil, "⚠ ..." bila server menolak, "Pemakaian: ..." bila argumen kurang.
import type { Language, PresenceStatus } from '../types';
import type { Jawaban } from './klien';
import type { PesanSrv, RuangSrv } from './peta';
import * as perintah from './perintah';

export interface KonteksPerintah {
  minta: (op: string, data?: Record<string, unknown>) => Promise<Jawaban>;
  lang: Language;
  /** Tab tempat perintah diketik. */
  tab: { type: 'room' | 'private'; targetId: string };
  /** Nomor ruang server tab ini, null bila bukan ruang. */
  ruang: number | null;
  /** Handle lawan bicara bila tab pribadi. */
  lawan: string;
  /** Tulis baris keterangan di tab ini (tidak dikirim ke server). */
  catat: (isi: string) => void;
  colek: () => void;
  bersihkan: () => void;
  /** Sesudah /msg berhasil: tampilkan pesan dan buka tab pribadinya. */
  pesanTerkirim: (p: PesanSrv) => void;
  /** Masuk ruang bernama `nama`; hasil teks galat atau null bila berhasil. */
  bukaRuang: (nama: string, sandi: string) => Promise<string | null>;
  /** Keluar dari ruang tab ini dan tutup tabnya. */
  keluarRuang: () => void;
  /** Ganti status; hasil true bila berhasil. */
  gantiStatus: (status: PresenceStatus, pesanStatus?: string) => Promise<boolean>;
  abaikan: (handle: string, nyala: boolean) => Promise<boolean>;
  blokir: (handle: string, nyala: boolean) => Promise<boolean>;
  whois: (handle: string) => Promise<void>;
  ruangBerubah: (r: RuangSrv) => void;
}

/** Pesan yang tetap dikirim sebagai obrolan (`/me`, `/slap`), atau null bila perintah sudah ditangani. */
export type HasilPerintah = { jenis: 'aksi'; teks: string } | null;

const T = {
  id: {
    pakai: 'Pemakaian: ',
    hanyaRuang: 'Perintah ini hanya untuk ruang.',
    tidakDikenal: (n: string) => `Perintah /${n} tidak dikenal. Ketik /help.`,
    ruangTidakAda: (n: string) => `Ruang ${n} tidak ada.`,
    bisu: (u: string, m: number) => `✓ @${u} dibisukan ${m} menit di ruang ini.`,
    bisuCabut: (u: string) => `✓ Bisu @${u} dicabut.`,
    kick: (u: string) => `✓ @${u} dikeluarkan dari ruang ini.`,
    ban: (u: string, m: number) => (m === 0 ? `✓ @${u} dilarang masuk ruang ini selamanya.` : `✓ @${u} dilarang masuk ruang ini ${m} menit.`),
    unban: (u: string, ubah: boolean) => (ubah ? `✓ Larangan @${u} dicabut.` : `@${u} tidak sedang dilarang.`),
    op: (u: string, ubah: boolean) => (ubah ? `✓ @${u} sekarang mod ruang ini.` : `@${u} sudah mod.`),
    deop: (u: string, ubah: boolean) => (ubah ? `✓ @${u} tidak lagi mod.` : `@${u} memang bukan mod.`),
    topik: '✓ Topik ruang diganti.',
    motd: (t: string) => `✓ MOTD diganti: ${t}`,
    status: (s: string) => `✓ Status Anda sekarang ${s}.`,
    abaikan: (u: string, n: boolean) => (n ? `✓ Pesan @${u} disembunyikan (abaikan).` : `✓ @${u} tidak diabaikan lagi.`),
    blokir: (u: string, n: boolean) => (n ? `✓ @${u} diblokir.` : `✓ Blokir @${u} dibuka.`),
    seseorang: 'seseorang',
    slap: (s: string) => `menepuk bahu ${s} dengan ikan trout besar khas mIRC! 🐟`,
  },
  en: {
    pakai: 'Usage: ',
    hanyaRuang: 'This command only works in a room.',
    tidakDikenal: (n: string) => `Unknown command /${n}. Type /help.`,
    ruangTidakAda: (n: string) => `Room ${n} does not exist.`,
    bisu: (u: string, m: number) => `✓ @${u} muted for ${m} minutes in this room.`,
    bisuCabut: (u: string) => `✓ @${u} unmuted.`,
    kick: (u: string) => `✓ @${u} was kicked from this room.`,
    ban: (u: string, m: number) => (m === 0 ? `✓ @${u} banned from this room forever.` : `✓ @${u} banned from this room for ${m} minutes.`),
    unban: (u: string, ubah: boolean) => (ubah ? `✓ @${u} unbanned.` : `@${u} was not banned.`),
    op: (u: string, ubah: boolean) => (ubah ? `✓ @${u} is now a room mod.` : `@${u} is already a mod.`),
    deop: (u: string, ubah: boolean) => (ubah ? `✓ @${u} is no longer a mod.` : `@${u} was not a mod.`),
    topik: '✓ Room topic changed.',
    motd: (t: string) => `✓ MOTD changed: ${t}`,
    status: (s: string) => `✓ Your status is now ${s}.`,
    abaikan: (u: string, n: boolean) => (n ? `✓ Messages from @${u} hidden (ignored).` : `✓ @${u} no longer ignored.`),
    blokir: (u: string, n: boolean) => (n ? `✓ @${u} blocked.` : `✓ @${u} unblocked.`),
    seseorang: 'someone',
    slap: (s: string) => `slaps ${s} around a bit with a large mIRC trout! 🐟`,
  },
};

export async function jalankanPerintah(p: perintah.Perintah, c: KonteksPerintah): Promise<HasilPerintah> {
  const t = T[c.lang];
  const pakai = (isi: string) => c.catat(t.pakai + isi);
  /** Catat galat server; hasil true bila `j` gagal. */
  const gagal = (j: Jawaban): boolean => {
    if (j.ok) return false;
    c.catat(`⚠ ${j.pesan || j.galat}`);
    return true;
  };
  const user = perintah.handleArg(p.args[0]);
  const ruang = (): number | null => {
    if (c.ruang === null) c.catat(t.hanyaRuang);
    return c.ruang;
  };
  switch (p.nama) {
    case 'me':
      if (!p.sisa) {
        pakai('/me <aksi>');
        return null;
      }
      return { jenis: 'aksi', teks: p.sisa };
    case 'slap':
      return { jenis: 'aksi', teks: t.slap(p.sisa || t.seseorang) };
    case 'colek':
      c.colek();
      return null;
    case 'clear':
      c.bersihkan();
      return null;
    case 'help':
    case 'bantuan':
      c.catat(perintah.bantuan(c.lang));
      return null;
    case 'msg': {
      const isi = perintah.sesudahArgPertama(p);
      if (!user || !isi) {
        pakai('/msg @user <teks>');
        return null;
      }
      const j = await c.minta('kirim', { tujuan: { ke: 'pribadi', user }, teks: isi });
      if (!gagal(j)) c.pesanTerkirim(j.pesan as PesanSrv);
      return null;
    }
    case 'whois': {
      const h = user || c.lawan;
      if (!h) pakai('/whois @user');
      else await c.whois(h);
      return null;
    }
    case 'join': {
      const nama = perintah.ruangArg(p.args[0]);
      if (!nama) {
        pakai('/join #ruang [sandi]');
        return null;
      }
      const g = await c.bukaRuang(nama, p.args[1] || '');
      if (g) c.catat(`⚠ ${g}`);
      return null;
    }
    case 'part':
      if (ruang() !== null) c.keluarRuang();
      return null;
    case 'away':
    case 'back': {
      const st: PresenceStatus = p.nama === 'away' ? 'away' : 'online';
      if (await c.gantiStatus(st, p.nama === 'away' && p.sisa ? p.sisa : undefined)) c.catat(t.status(st));
      return null;
    }
    case 'ignore':
    case 'unignore':
    case 'block':
    case 'unblock': {
      if (!user) {
        pakai(`/${p.nama} @user`);
        return null;
      }
      const nyala = p.nama === 'ignore' || p.nama === 'block';
      const ok = p.nama.endsWith('ignore') ? await c.abaikan(user, nyala) : await c.blokir(user, nyala);
      if (ok) c.catat(p.nama.endsWith('ignore') ? t.abaikan(user, nyala) : t.blokir(user, nyala));
      return null;
    }
    case 'topic':
    case 'motd': {
      const n = ruang();
      if (n === null) return null;
      if (!p.sisa) {
        pakai(`/${p.nama} <teks>`);
        return null;
      }
      const j = await c.minta('ruang_ubah', { ruang: n, [p.nama === 'topic' ? 'topik' : 'motd']: p.sisa });
      if (gagal(j)) return null;
      c.ruangBerubah(j.ruang as RuangSrv);
      c.catat(p.nama === 'topic' ? t.topik : t.motd((j.ruang as RuangSrv).motd));
      return null;
    }
    case 'kick':
    case 'mute':
    case 'unmute':
    case 'ban':
    case 'unban':
    case 'op':
    case 'deop': {
      const n = ruang();
      if (n === null) return null;
      const contoh = p.nama === 'kick' ? ' [alasan]' : p.nama === 'mute' || p.nama === 'ban' ? ' [menit]' : '';
      if (!user) {
        pakai(`/${p.nama} @user${contoh}`);
        return null;
      }
      if (p.nama === 'kick') {
        const j = await c.minta('ruang_kick', { ruang: n, user, alasan: perintah.sesudahArgPertama(p) });
        if (!gagal(j)) c.catat(t.kick(user));
      } else if (p.nama === 'mute' || p.nama === 'unmute' || p.nama === 'ban') {
        const menit = p.nama === 'unmute' ? 0 : perintah.menitArg(p.args[1], p.nama === 'mute' ? 10 : 0);
        if (menit === null) {
          pakai(`/${p.nama} @user [menit]`);
          return null;
        }
        const j = await c.minta(p.nama === 'ban' ? 'ruang_ban' : 'ruang_mute', { ruang: n, user, menit });
        if (!gagal(j)) c.catat(p.nama === 'ban' ? t.ban(user, menit) : menit > 0 ? t.bisu(user, menit) : t.bisuCabut(user));
      } else if (p.nama === 'unban') {
        const j = await c.minta('ruang_ban_batal', { ruang: n, user });
        if (!gagal(j)) c.catat(t.unban(user, !!j.ubah));
      } else {
        const nyala = p.nama === 'op';
        const j = await c.minta('ruang_mod', { ruang: n, user, nyala });
        if (!gagal(j)) c.catat(nyala ? t.op(user, !!j.ubah) : t.deop(user, !!j.ubah));
      }
      return null;
    }
    default:
      c.catat(t.tidakDikenal(p.nama));
      return null;
  }
}
