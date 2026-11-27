// kontak.uji.ts - uji jalur Q202c3b (kontak, status, notifikasi, whois, moderasi) lewat klien.ts + peta.ts terhadap buzz-server
// yang sedang jalan (database baru). Node 22+.   npx tsx src/server/kontak.uji.ts [ws://127.0.0.1:28900/ws]
import { Klien, type Peristiwa } from './klien';
import * as peta from './peta';
import { urai } from './perintah';

const alamat = process.argv[2] ?? 'ws://127.0.0.1:28900/ws';
const S = 'sandi-uji-buzz';
let gagal = 0;
const tidur = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

function cek(nama: string, benar: boolean, info = '') {
  console.log(`${benar ? 'ok   ' : 'GAGAL'} ${nama}${info ? ` | ${info}` : ''}`);
  if (!benar) gagal += 1;
}

async function buka(handle: string) {
  const k = new Klien(alamat);
  const ev: Peristiwa[] = [];
  k.saatPeristiwa((e) => ev.push(e));
  await k.sambung();
  const r = await k.minta('daftar', { handle, sandi: S, nama: handle.replace(/_/g, ' '), kota: 'Bandung' });
  const tunggu = async (nama: string, syarat: (e: Peristiwa) => boolean = () => true, ms = 5000) => {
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

async function uji() {
  const A = await buka('Ratu');
  const B = await buka('Budi_Sby');
  cek('dua akun', A.r.ok && B.r.ok);

  // Permintaan pertemanan -> kePermintaan, notif teman -> keNotif.
  let j = await A.k.minta('teman_minta', { handle: 'budi_sby', grup: 'Rekan Kerja', salam: 'Kenalan dari ruang publik' });
  cek('teman_minta', j.ok && j.teman === false);
  let e = await B.tunggu('teman_permintaan');
  const req = e ? peta.kePermintaan(e.dari) : null;
  cek('teman_permintaan -> kePermintaan', req?.id === 'req:ratu' && req.username === 'Ratu' && req.greeting === 'Kenalan dari ruang publik' && req.suggestedGroup === 'Rekan Kerja');
  e = await B.tunggu('notif', (x) => x.notif.jenis === 'teman');
  const nt = e ? peta.keNotif(e.notif, 'id') : null;
  cek('notif teman -> keNotif buddy-request', nt?.type === 'buddy-request' && nt.targetType === 'private' && nt.targetId === 'u:ratu' && nt.read === false, JSON.stringify(nt));
  j = await B.k.minta('notif_daftar');
  const daftar = (j.notif as peta.NotifSrv[]).map((n) => peta.keNotif(n, 'id'));
  cek('notif_daftar -> keNotif', j.ok && daftar.length === 1 && daftar[0].id === nt?.id && j.belum === 1);
  j = await B.k.minta('teman_terima', { dari: 'Ratu', grup: 'Keluarga' });
  const kb = peta.keKontak(j.kontak, { teman: true });
  cek('teman_terima -> kontak teman', j.ok && kb.id === 'u:ratu' && kb.isFriend && kb.group === 'Keluarga' && kb.status === 'online');
  e = await A.tunggu('teman_baru');
  const ka = e ? peta.keKontak(e.kontak, { teman: true }) : null;
  cek('teman_baru -> grup usulan A', ka?.id === 'u:budi_sby' && ka.group === 'Rekan Kerja');
  j = await B.k.minta('notif_baca', { notif: Number(nt?.id.slice(2)) });
  cek('notif_baca per id', j.ok && j.belum === 0);

  // Status, pesan status, profil.
  j = await A.k.minta('status', { status: 'away', pesan_status: 'Lagi ngopi' });
  e = await B.tunggu('hadir', (x) => x.user === 'Ratu' && x.status === 'away');
  cek('status away + pesan status sampai ke teman', j.ok && peta.statusDari(e?.status) === 'away' && e?.pesan_status === 'Lagi ngopi');
  j = await A.k.minta('status', { status: 'offline' });
  cek('status offline ditolak (layar memberi kabar)', !j.ok && j.galat === 'tidak_sah');
  j = await A.k.minta('profil_ubah', { nama: 'Ratu Aurion', kota: 'Jakarta', minat: 'Kopi & UI', warna: '#D1FAE5', pesan_status: 'Lagi ngopi' });
  const saya = j.ok ? peta.keSaya(j.profil) : null;
  cek('profil_ubah -> keSaya', saya?.displayName === 'Ratu Aurion' && saya.cityTag === 'Jakarta' && saya.pastelBg === '#D1FAE5');
  j = await B.k.minta('whois', { handle: 'ratu' });
  const w = j.ok ? peta.keKontak(j.user, { teman: true }) : null;
  cek('whois -> kontak', w?.cityTag === 'Jakarta' && w.status === 'away' && w.statusMessage === 'Lagi ngopi');

  // Grup, catatan, abaikan, blokir.
  j = await A.k.minta('teman_grup', { handle: 'Budi_Sby', grup: 'Teman Nongkrong' });
  const j2 = await A.k.minta('teman_catatan', { handle: 'Budi_Sby', catatan: 'rekan proyek' });
  cek('grup + catatan', j.ok && j2.ok && j2.catatan === 'rekan proyek');
  j = await A.k.minta('abaikan', { handle: 'Budi_Sby' });
  let kd = await A.k.minta('keadaan');
  let ks = peta.kontakDariKeadaan(kd.keadaan);
  cek('abaikan -> isIgnored di keadaan', j.ok && ks[0]?.isIgnored === true && ks[0].isBlocked === false && ks[0].personalNote === 'rekan proyek');
  await A.k.minta('abaikan_batal', { handle: 'Budi_Sby' });
  j = await A.k.minta('blokir', { handle: 'Budi_Sby' });
  kd = await A.k.minta('keadaan');
  ks = peta.kontakDariKeadaan(kd.keadaan);
  cek('blokir -> isBlocked di keadaan', j.ok && ks[0]?.isBlocked === true);
  j = await B.k.minta('kirim', { tujuan: { ke: 'pribadi', user: 'Ratu' }, teks: 'halo?' });
  cek('pesan ke yang memblokir ditolak', !j.ok && j.galat === 'diblokir');
  await A.k.minta('blokir_batal', { handle: 'Budi_Sby' });

  // Moderasi lewat perintah slash yang diurai perintah.ts.
  const rd = await A.k.minta('ruang_daftar');
  const lobi = (rd.ruang as peta.RuangSrv[]).find((r) => r.nama === '#Lobi-Nusantara')!.id;
  await A.k.minta('ruang_masuk', { ruang: lobi });
  await B.k.minta('ruang_masuk', { ruang: lobi });
  const p = urai('/topic Topik dari layar')!;
  j = await A.k.minta('ruang_ubah', { ruang: lobi, topik: p.sisa });
  const rb = j.ok ? peta.keRuang(j.ruang) : null;
  cek('/topic -> ruang_ubah -> keRuang', rb?.topic === 'Topik dari layar');
  j = await A.k.minta('ruang_mute', { ruang: lobi, user: 'Budi_Sby', menit: 1 });
  const jb = await B.k.minta('kirim', { tujuan: { ke: 'ruang', id: lobi }, teks: 'boleh?' });
  cek('/mute -> B tidak bisa kirim', j.ok && !jb.ok && jb.galat === 'dilarang');
  await A.k.minta('ruang_mute', { ruang: lobi, user: 'Budi_Sby', menit: 0 });
  j = await A.k.minta('ruang_kick', { ruang: lobi, user: 'Budi_Sby', alasan: 'uji' });
  e = await B.tunggu('ruang_dikick');
  cek('/kick -> ruang_dikick', j.ok && e?.alasan === 'uji' && e.ban === false && e.nama === '#Lobi-Nusantara');

  // Ganti sandi dari sesi lain -> sesi_dicabut.
  const A2 = new Klien(alamat);
  const ev2: Peristiwa[] = [];
  A2.saatPeristiwa((x) => ev2.push(x));
  await A2.sambung();
  await A2.minta('masuk', { handle: 'Ratu', sandi: S });
  j = await A.k.minta('sandi_ubah', { lama: S, baru: 'sandi-baru-buzz' });
  await tidur(300);
  cek('sandi_ubah -> sesi lain menerima sesi_dicabut', j.ok && ev2.some((x) => x.ev === 'sesi_dicabut'));

  A.k.tutup();
  B.k.tutup();
  A2.tutup();
}

const t0 = Date.now();
try {
  await uji();
} catch (err) {
  cek('tanpa pengecualian', false, String((err as Error)?.message ?? err));
}
console.log(`kontak-layar: ${gagal === 0 ? 'LOLOS' : `GAGAL ${gagal}`} (${Date.now() - t0} ms)`);
process.exit(gagal === 0 ? 0 : 1);
