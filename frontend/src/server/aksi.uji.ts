// aksi.uji.ts - uji perintah slash lewat aksi.ts (jalur yang dipakai layar) terhadap buzz-server yang sedang jalan, database baru.
//   npx tsx src/server/aksi.uji.ts [ws://127.0.0.1:28900/ws]
import { jalankanPerintah, type KonteksPerintah } from './aksi';
import { Klien, type Peristiwa } from './klien';
import type { RuangSrv } from './peta';
import { urai } from './perintah';

const alamat = process.argv[2] ?? 'ws://127.0.0.1:28900/ws';
const S = 'sandi-uji-buzz';
let gagal = 0;
const tidur = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

function cek(nama: string, benar: boolean, info = '') {
  console.log(`${benar ? 'ok   ' : 'GAGAL'} ${nama}${info ? ` | ${info}` : ''}`);
  if (!benar) gagal += 1;
}

async function akun(handle: string) {
  const k = new Klien(alamat);
  const ev: Peristiwa[] = [];
  k.saatPeristiwa((e) => ev.push(e));
  await k.sambung();
  const r = await k.minta('daftar', { handle, sandi: S });
  const tunggu = async (nama: string, syarat: (e: Peristiwa) => boolean = () => true, ms = 4000) => {
    const akhir = Date.now() + ms;
    for (;;) {
      const i = ev.findIndex((e) => e.ev === nama && syarat(e));
      if (i >= 0) return ev.splice(i, 1)[0];
      if (Date.now() > akhir) return null;
      await tidur(40);
    }
  };
  return { k, r, tunggu };
}

/** Konteks uji: catat dikumpulkan, aksi layar direkam. */
function konteks(k: Klien, ruang: number | null, lawan = '') {
  const baris: string[] = [];
  const rekam: string[] = [];
  const c: KonteksPerintah = {
    minta: (op, data) => k.minta(op, data),
    lang: 'id',
    tab: { type: ruang === null ? 'private' : 'room', targetId: ruang === null ? `u:${lawan.toLowerCase()}` : `r:${ruang}` },
    ruang,
    lawan,
    catat: (isi) => baris.push(isi),
    colek: () => rekam.push('colek'),
    bersihkan: () => rekam.push('bersihkan'),
    pesanTerkirim: (p) => rekam.push(`pesan:${p.ke}:${p.teks}`),
    bukaRuang: async (nama, sandi) => {
      rekam.push(`buka:${nama}:${sandi}`);
      return null;
    },
    keluarRuang: () => rekam.push('keluar'),
    gantiStatus: async (st, ps) => {
      const j = await k.minta('status', { status: st, ...(ps !== undefined ? { pesan_status: ps } : {}) });
      rekam.push(`status:${st}:${ps ?? ''}`);
      return j.ok;
    },
    abaikan: async (h, n) => (await k.minta(n ? 'abaikan' : 'abaikan_batal', { handle: h })).ok,
    blokir: async (h, n) => (await k.minta(n ? 'blokir' : 'blokir_batal', { handle: h })).ok,
    whois: async (h) => {
      rekam.push(`whois:${h}`);
    },
    ruangBerubah: (r) => rekam.push(`ruang:${r.topik}`),
  };
  const jalan = async (teks: string) => {
    baris.length = 0;
    const p = urai(teks);
    if (!p) throw new Error(`bukan perintah: ${teks}`);
    return jalankanPerintah(p, c);
  };
  return { c, baris, rekam, jalan };
}

async function uji() {
  const A = await akun('Ratu');
  const B = await akun('Budi_Sby');
  cek('dua akun (Ratu admin)', A.r.ok && A.r.profil?.admin === true && B.r.ok);
  const rd = await A.k.minta('ruang_daftar');
  const lobi = (rd.ruang as RuangSrv[]).find((r) => r.nama === '#Lobi-Nusantara')!.id;
  await A.k.minta('ruang_masuk', { ruang: lobi });
  await B.k.minta('ruang_masuk', { ruang: lobi });
  const a = konteks(A.k, lobi);
  const b = konteks(B.k, lobi);

  let h = await a.jalan('/help');
  cek('/help: daftar perintah', h === null && a.baris.length === 1 && a.baris[0].includes('Perintah Buzz:') && a.baris[0].includes('/kick @user'));
  await a.jalan('/halo');
  cek('perintah tidak dikenal', a.baris[0]?.includes('tidak dikenal'));
  h = await a.jalan('/me tersenyum');
  cek('/me dikembalikan sebagai aksi', h?.jenis === 'aksi' && h.teks === 'tersenyum');
  await a.jalan('/me');
  cek('/me tanpa isi: pemakaian', a.baris[0]?.startsWith('Pemakaian: /me'));

  await a.jalan('/mute @Budi_Sby 1');
  cek('/mute: konfirmasi', a.baris[0] === '✓ @Budi_Sby dibisukan 1 menit di ruang ini.', a.baris.join(' | '));
  let j = await B.k.minta('kirim', { tujuan: { ke: 'ruang', id: lobi }, teks: 'boleh?' });
  cek('/mute: B tidak bisa kirim', !j.ok && j.galat === 'dilarang');
  await a.jalan('/unmute @Budi_Sby');
  j = await B.k.minta('kirim', { tujuan: { ke: 'ruang', id: lobi }, teks: 'terima kasih' });
  cek('/unmute: konfirmasi, B bisa kirim', a.baris[0] === '✓ Bisu @Budi_Sby dicabut.' && j.ok);
  await a.jalan('/mute @Budi_Sby x');
  cek('/mute menit bukan angka: pemakaian', a.baris[0]?.startsWith('Pemakaian: /mute'));
  await a.jalan('/mute');
  cek('/mute tanpa user: pemakaian', a.baris[0]?.startsWith('Pemakaian: /mute @user [menit]'));

  await a.jalan('/topic Topik baru dari perintah');
  cek('/topic: konfirmasi + ruang berubah', a.baris[0] === '✓ Topik ruang diganti.' && a.rekam.includes('ruang:Topik baru dari perintah'));
  await a.jalan('/motd Selamat datang di uji');
  cek('/motd: konfirmasi', a.baris[0] === '✓ MOTD diganti: Selamat datang di uji');
  await a.jalan('/op @Budi_Sby');
  cek('/op: konfirmasi', a.baris[0] === '✓ @Budi_Sby sekarang mod ruang ini.');
  await a.jalan('/deop @Budi_Sby');
  cek('/deop: konfirmasi', a.baris[0] === '✓ @Budi_Sby tidak lagi mod.');
  await b.jalan('/kick @Ratu');
  cek('anggota /kick admin: ditolak dengan keterangan', b.baris[0]?.startsWith('⚠ hanya pemilik atau mod ruang'), b.baris.join(' | '));

  await a.jalan('/kick @Budi_Sby uji alasan');
  cek('/kick: konfirmasi', a.baris[0] === '✓ @Budi_Sby dikeluarkan dari ruang ini.');
  let e = await B.tunggu('ruang_dikick', (x) => x.ruang === lobi);
  cek('/kick: B menerima ruang_dikick dengan alasan', e?.alasan === 'uji alasan' && e.oleh === 'Ratu' && e.ban === false);
  await a.jalan('/ban @Budi_Sby');
  cek('/ban: konfirmasi selamanya', a.baris[0] === '✓ @Budi_Sby dilarang masuk ruang ini selamanya.');
  j = await B.k.minta('ruang_masuk', { ruang: lobi });
  cek('/ban: B tidak bisa masuk', !j.ok && j.galat === 'dilarang');
  await a.jalan('/unban @Budi_Sby');
  j = await B.k.minta('ruang_masuk', { ruang: lobi });
  cek('/unban: konfirmasi, B masuk lagi', a.baris[0] === '✓ Larangan @Budi_Sby dicabut.' && j.ok);

  await a.jalan('/msg @Budi_Sby halo dari perintah');
  e = await B.tunggu('pesan', (x) => x.pesan?.ruang === null && x.pesan?.dari === 'Ratu');
  cek('/msg: terkirim + tampil', a.rekam.includes('pesan:Budi_Sby:halo dari perintah') && e?.pesan?.teks === 'halo dari perintah');
  await a.jalan('/whois @Budi_Sby');
  await a.jalan('/join #Bengkel-Rust kunci');
  cek('/whois dan /join diteruskan ke layar', a.rekam.includes('whois:Budi_Sby') && a.rekam.includes('buka:#Bengkel-Rust:kunci'));
  await a.jalan('/away lagi ngopi');
  cek('/away: status + konfirmasi', a.rekam.includes('status:away:lagi ngopi') && a.baris[0] === '✓ Status Anda sekarang away.');
  await a.jalan('/back');
  cek('/back', a.baris[0] === '✓ Status Anda sekarang online.');
  await a.jalan('/ignore @Budi_Sby');
  cek('/ignore: konfirmasi', a.baris[0] === '✓ Pesan @Budi_Sby disembunyikan (abaikan).');
  await a.jalan('/unignore @Budi_Sby');
  await a.jalan('/block @Budi_Sby');
  cek('/block: konfirmasi', a.baris[0] === '✓ @Budi_Sby diblokir.');
  await a.jalan('/unblock @Budi_Sby');
  await a.jalan('/part');
  cek('/part: keluar ruang', a.rekam.includes('keluar'));

  const p = konteks(A.k, null, 'Budi_Sby');
  await p.jalan('/kick @Budi_Sby');
  cek('/kick di obrolan pribadi: hanya ruang', p.baris[0] === 'Perintah ini hanya untuk ruang.');
  await p.jalan('/whois');
  cek('/whois tanpa argumen di pribadi: lawan bicara', p.rekam.includes('whois:Budi_Sby'));
  await p.jalan('/colek');
  await p.jalan('/clear');
  cek('/colek dan /clear diteruskan ke layar', p.rekam.includes('colek') && p.rekam.includes('bersihkan'));

  A.k.tutup();
  B.k.tutup();
}

const t0 = Date.now();
try {
  await uji();
} catch (err) {
  cek('tanpa pengecualian', false, String((err as Error)?.message ?? err));
}
console.log(`aksi: ${gagal === 0 ? 'LOLOS' : `GAGAL ${gagal}`} (${Date.now() - t0} ms)`);
process.exit(gagal === 0 ? 0 : 1);
