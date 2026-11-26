// obrolan_v01.mjs - uji ruang publik, moderasi, pesan ruang/pribadi, riwayat, reaksi, ubah/hapus, colek, tanda baca,
// notifikasi (protokol v0.1 bagian 6-9; Q202c2). Node 22+.
//   node server/uji/obrolan_v01.mjs tahap1 [http://127.0.0.1:28900] [berkas-keadaan]   (database KOSONG, --tenggang 1 --sementara 3)
//   node server/uji/obrolan_v01.mjs tahap2 [http://127.0.0.1:28900] [berkas-keadaan]   (sesudah server dimulai ulang, data sama)
import { readFileSync, writeFileSync } from 'node:fs';

const [tahap, dasar = 'http://127.0.0.1:28900', berkas = '/tmp/buzz-obrolan.json'] = process.argv.slice(2);
const WS = `${dasar.replace(/^http/, 'ws')}/ws`;
const S = 'sandi-uji-buzz';
let gagal = 0;
const tidur = (ms) => new Promise((ok) => setTimeout(ok, ms));

function cek(nama, benar, info = '') {
  console.log(`${benar ? 'ok   ' : 'GAGAL'} ${nama}${info ? ` | ${info}` : ''}`);
  if (!benar) gagal += 1;
}

class Klien {
  constructor(ws) {
    this.ws = ws;
    this.n = 0;
    this.akhir = 0;
    this.tunggu = new Map();
    this.ev = [];
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      const f = m.re != null ? this.tunggu.get(m.re) : undefined;
      if (f) {
        this.tunggu.delete(m.re);
        f(m);
      } else if (m.ev) this.ev.push(m);
    });
  }

  /** Permintaan tanpa jeda (untuk uji batas laju). */
  cepat(op, data = {}) {
    const id = ++this.n;
    return new Promise((ok, tolak) => {
      const t = setTimeout(() => tolak(new Error(`batas waktu menunggu jawaban ${op}`)), 15000);
      this.tunggu.set(id, (m) => {
        clearTimeout(t);
        ok(m);
      });
      this.ws.send(JSON.stringify({ id, op, ...data }));
    });
  }

  /** Permintaan dengan jeda 110 ms antarpermintaan, agar tidak menyentuh batas laju umum (10/detik). */
  async minta(op, data = {}) {
    const jeda = this.akhir + 110 - Date.now();
    if (jeda > 0) await tidur(jeda);
    this.akhir = Date.now();
    return this.cepat(op, data);
  }

  async peristiwa(nama, syarat = () => true, ms = 5000) {
    const akhir = Date.now() + ms;
    for (;;) {
      const i = this.ev.findIndex((e) => e.ev === nama && syarat(e));
      if (i >= 0) return this.ev.splice(i, 1)[0];
      if (Date.now() > akhir) return null;
      await tidur(40);
    }
  }

  tutup() {
    this.ws.close();
  }
}

function buka() {
  return new Promise((ok, tolak) => {
    const ws = new WebSocket(WS);
    ws.addEventListener('open', () => ok(new Klien(ws)));
    ws.addEventListener('error', () => tolak(new Error(`sambungan ${WS} gagal`)));
  });
}

async function akun(handle) {
  const k = await buka();
  const r = await k.minta('daftar', { handle, sandi: S, nama: handle, kota: 'Bandung' });
  return [k, r];
}

async function masuk(handle) {
  const k = await buka();
  const r = await k.minta('masuk', { handle, sandi: S });
  return [k, r];
}

const keRuang = (id) => ({ ke: 'ruang', id });
const kePribadi = (user) => ({ ke: 'pribadi', user });

async function tahap1() {
  const st = await (await fetch(`${dasar}/api/status`)).json();
  cek('database kosong, skema 3', st.akun === 0 && st.skema === 3, JSON.stringify(st));
  const [A, ra] = await akun('Ratu');
  cek('keadaan awal memuat notif_belum', ra.keadaan?.notif_belum === 0);
  const [B] = await akun('Budi_Sby');
  const [C] = await akun('Citra_Yk');

  // Ruang awal dan masuk.
  let r = await A.minta('ruang_daftar');
  cek('6 ruang awal, 4 kategori', r.ok && r.ruang?.length === 6 && r.kategori?.length === 4, r.ruang?.map((x) => x.nama).join(' '));
  const lobi = r.ruang?.find((x) => x.nama === '#Lobi-Nusantara')?.id;
  r = await A.minta('ruang_masuk', { ruang: 'lobi-nusantara' });
  cek('A masuk lewat nama: peran admin, 1 penghuni', r.ok && r.ruang?.id === lobi && r.peran === 'admin' && r.penghuni?.length === 1, r.galat);
  cek('riwayat memuat pesan gabung A', r.riwayat?.at(-1)?.jenis === 'gabung' && r.riwayat.at(-1).dari === 'Ratu');
  r = await B.minta('ruang_masuk', { ruang: lobi });
  cek('B masuk lewat id: anggota, 2 penghuni', r.ok && r.peran === 'anggota' && r.penghuni?.length === 2);
  let e = await A.peristiwa('ruang_gabung', (x) => x.penghuni?.handle === 'Budi_Sby');
  cek('A menerima ruang_gabung B', e?.ruang === lobi && e.penghuni.peran === 'anggota');
  e = await A.peristiwa('pesan', (x) => x.pesan.jenis === 'gabung' && x.pesan.dari === 'Budi_Sby');
  cek('A menerima pesan gabung B', !!e);
  const T = await buka();
  await T.minta('tamu', { nick: 'Tamu_Satu' });
  r = await T.minta('ruang_masuk', { ruang: lobi });
  cek('tamu masuk ruang: peran tamu', r.ok && r.peran === 'tamu');
  r = await A.minta('ruang_daftar');
  const lo = r.ruang?.find((x) => x.id === lobi);
  cek('daftar: lobi 3 online, di_dalam, paling atas', lo?.online === 3 && lo.di_dalam === true && r.ruang[0].id === lobi);
  r = await A.minta('ruang_daftar', { kategori: 'Kota & Daerah' });
  cek('daftar per kategori', r.ok && r.ruang.length === 2 && r.ruang.every((x) => x.kategori === 'Kota & Daerah'));

  // Pesan ruang.
  r = await A.minta('kirim', { tujuan: keRuang(lobi), teks: 'Halo @Budi_Sby, selamat datang' });
  const mA = r.id;
  cek('A kirim ke ruang', r.ok && typeof mA === 'number' && r.pesan?.dari === 'Ratu');
  e = await B.peristiwa('pesan', (x) => x.pesan.id === mA);
  cek('B menerima pesan A', e?.pesan?.teks === 'Halo @Budi_Sby, selamat datang' && e.pesan.ruang === lobi);
  e = await T.peristiwa('pesan', (x) => x.pesan.id === mA);
  cek('tamu menerima pesan A', !!e);
  e = await B.peristiwa('notif', (x) => x.notif.jenis === 'mention');
  cek('B menerima notif sebutan', e?.notif?.tujuan_jenis === 'ruang' && e.notif.tujuan === String(lobi) && e.notif.dari === 'Ratu');
  r = await B.minta('kirim', { tujuan: keRuang(lobi), teks: 'menyapa semua', jenis: 'aksi' });
  cek('kirim /me (aksi)', r.ok && r.pesan?.jenis === 'aksi');
  r = await B.minta('kirim', { tujuan: keRuang(lobi), teks: 'Halo juga', balas_ke: mA });
  const mB = r.id;
  cek('balasan memuat ringkasan pesan asal', r.ok && r.pesan?.balas_ke?.id === mA && r.pesan.balas_ke.dari === 'Ratu');
  r = await T.minta('kirim', { tujuan: keRuang(lobi), teks: 'tamu ikut' });
  const mT = r.id;
  cek('tamu kirim ke ruang', r.ok && r.pesan?.dari === 'Tamu_Satu');
  r = await A.minta('kirim', { tujuan: keRuang(lobi), teks: '   ' });
  cek('teks kosong ditolak', !r.ok && r.galat === 'tidak_sah');
  r = await A.minta('kirim', { tujuan: keRuang(lobi), teks: 'x'.repeat(4001) });
  cek('teks > 4000 ditolak', !r.ok && r.galat === 'tidak_sah');
  r = await A.minta('kirim', { tujuan: keRuang(lobi), teks: 'x', jenis: 'html' });
  cek('jenis tidak dikenal ditolak', !r.ok && r.galat === 'tidak_sah');
  r = await C.minta('kirim', { tujuan: keRuang(lobi), teks: 'hai' });
  cek('kirim tanpa masuk ruang ditolak', !r.ok && r.galat === 'dilarang', r.galat);
  r = await C.minta('riwayat', { tujuan: keRuang(lobi) });
  cek('riwayat tanpa masuk ruang ditolak', !r.ok && r.galat === 'dilarang');
  r = await C.minta('ruang_masuk', { ruang: lobi });
  cek('C masuk: riwayat memuat pesan A', r.ok && r.riwayat?.some((p) => p.id === mA));
  r = await C.minta('riwayat', { tujuan: keRuang(lobi), jumlah: 2 });
  cek('riwayat 2 pesan, lagi', r.ok && r.pesan?.length === 2 && r.lagi === true);
  const tertua = r.pesan?.[0]?.id;
  r = await C.minta('riwayat', { tujuan: keRuang(lobi), sebelum: tertua, jumlah: 100 });
  cek('riwayat halaman sebelumnya', r.ok && r.pesan.length > 0 && r.pesan.every((p) => p.id < tertua) && r.lagi === false);

  // Reaksi, ubah, hapus.
  r = await B.minta('reaksi', { pesan: mA, kunci: 'heart' });
  cek('B bereaksi', r.ok && r.ubah === true);
  e = await A.peristiwa('reaksi', (x) => x.pesan === mA && x.user === 'Budi_Sby');
  cek('A menerima reaksi', e?.kunci === 'heart' && e.nyala === true);
  e = await A.peristiwa('notif', (x) => x.notif.jenis === 'reaksi');
  cek('A menerima notif reaksi', e?.notif?.dari === 'Budi_Sby');
  r = await B.minta('reaksi', { pesan: mA, kunci: 'heart' });
  cek('reaksi sama dua kali: tidak berubah', r.ok && r.ubah === false);
  r = await B.minta('reaksi', { pesan: mA, kunci: 'angry' });
  cek('kunci reaksi tidak dikenal', !r.ok && r.galat === 'tidak_sah');
  r = await C.minta('riwayat', { tujuan: keRuang(lobi) });
  cek('riwayat memuat reaksi', r.pesan?.find((p) => p.id === mA)?.reaksi?.heart?.includes('Budi_Sby'));
  r = await A.minta('ubah', { pesan: mA, teks: 'Halo @Budi_Sby, selamat datang di lobi' });
  cek('A ubah pesan sendiri', r.ok && r.pesan?.diubah > 0);
  e = await B.peristiwa('pesan_ubah', (x) => x.pesan.id === mA);
  cek('B menerima pesan_ubah', e?.pesan?.teks === 'Halo @Budi_Sby, selamat datang di lobi');
  r = await B.minta('ubah', { pesan: mA, teks: 'diretas' });
  cek('ubah pesan orang lain ditolak', !r.ok && r.galat === 'dilarang');
  r = await B.minta('hapus', { pesan: mB });
  e = await A.peristiwa('pesan_hapus', (x) => x.pesan === mB);
  cek('B hapus pesan sendiri, A dikabari', r.ok && e?.oleh === 'Budi_Sby');
  r = await T.minta('hapus', { pesan: mA });
  cek('tamu hapus pesan orang lain ditolak', !r.ok && r.galat === 'dilarang');
  r = await A.minta('hapus', { pesan: mT });
  cek('admin hapus pesan tamu', r.ok);
  r = await A.minta('hapus', { pesan: mT });
  cek('hapus dua kali', !r.ok && r.galat === 'tidak_ada');
  r = await A.minta('reaksi', { pesan: mT, kunci: 'like' });
  cek('reaksi pada pesan terhapus ditolak', !r.ok && r.galat === 'dilarang');

  // Pesan pribadi.
  r = await A.minta('kirim', { tujuan: kePribadi('Citra_Yk'), teks: 'Halo Citra' });
  const p1 = r.id;
  cek('A kirim pribadi ke C (online)', r.ok && r.terkirim === true && r.pesan?.ke === 'Citra_Yk');
  e = await C.peristiwa('pesan', (x) => x.pesan.id === p1);
  cek('C menerima pesan pribadi', e?.pesan?.dari === 'Ratu' && e.pesan.ruang === null);
  r = await C.minta('kirim', { tujuan: kePribadi('Ratu'), teks: 'Halo Ratu', balas_ke: p1 });
  const p2 = r.id;
  cek('C membalas pribadi', r.ok && r.pesan?.balas_ke?.id === p1);
  r = await C.minta('kirim', { tujuan: kePribadi('Ratu'), teks: 'x', balas_ke: mA });
  cek('balas_ke dari percakapan lain ditolak', !r.ok && r.galat === 'tidak_sah');
  r = await A.minta('riwayat', { tujuan: kePribadi('citra_yk') });
  cek('riwayat pribadi 2 pesan, belum dibaca', r.ok && r.pesan?.length === 2 && r.dibaca_sampai === 0);
  r = await C.minta('baca', { user: 'Ratu' });
  cek('C membaca', r.ok && r.sampai === p1);
  e = await A.peristiwa('terbaca', (x) => x.user === 'Citra_Yk');
  cek('A menerima terbaca', e?.sampai === p1);
  r = await A.minta('riwayat', { tujuan: kePribadi('Citra_Yk') });
  cek('riwayat pribadi: dibaca_sampai', r.dibaca_sampai === p1);
  r = await A.minta('kirim', { tujuan: kePribadi('Ratu'), teks: 'x' });
  cek('pesan pribadi ke diri sendiri ditolak', !r.ok && r.galat === 'tidak_sah');
  r = await T.minta('kirim', { tujuan: kePribadi('Ratu'), teks: 'x' });
  cek('tamu tidak bisa pesan pribadi', !r.ok && r.galat === 'dilarang');
  r = await A.minta('kirim', { tujuan: kePribadi('Hantu'), teks: 'x' });
  cek('pesan pribadi ke pengguna tidak ada', !r.ok && r.galat === 'tidak_ada');

  // Pesan ke orang offline -> notifikasi.
  const [D] = await akun('Dewi_Bdg');
  D.tutup();
  await tidur(300);
  r = await A.minta('kirim', { tujuan: kePribadi('Dewi_Bdg'), teks: 'Dewi, nanti kabari ya' });
  cek('pesan ke orang offline: terkirim false', r.ok && r.terkirim === false);
  const [D2, rd] = await masuk('Dewi_Bdg');
  cek('D masuk: 1 notif belum dibaca', rd.ok && rd.keadaan?.notif_belum === 1, JSON.stringify(rd.keadaan?.notif_belum));
  r = await D2.minta('notif_daftar');
  cek('notif_daftar: pesan pribadi dari Ratu', r.ok && r.notif?.[0]?.jenis === 'pm' && r.notif[0].dari === 'Ratu' && r.belum === 1);
  r = await D2.minta('riwayat', { tujuan: kePribadi('Ratu') });
  cek('D melihat pesan di riwayat', r.ok && r.pesan?.[0]?.teks === 'Dewi, nanti kabari ya');
  r = await D2.minta('baca', { user: 'Ratu' });
  cek('baca menandai notif pribadi', r.ok && r.notif_dibaca === 1);
  r = await D2.minta('notif_baca', { semua: true });
  cek('notif_baca semua', r.ok && r.belum === 0);
  r = await D2.minta('notif_baca', {});
  cek('notif_baca tanpa isi ditolak', !r.ok && r.galat === 'tidak_sah');
  D2.tutup();

  // Blokir dan colek.
  await C.minta('blokir', { handle: 'Ratu' });
  r = await A.minta('kirim', { tujuan: kePribadi('Citra_Yk'), teks: 'masih di sana?' });
  cek('pesan ke yang memblokir: diblokir', !r.ok && r.galat === 'diblokir');
  r = await C.minta('kirim', { tujuan: kePribadi('Ratu'), teks: 'x' });
  cek('pesan ke yang diblokir sendiri: dilarang', !r.ok && r.galat === 'dilarang');
  r = await A.minta('colek', { user: 'Citra_Yk' });
  cek('colek ke yang memblokir: diblokir', !r.ok && r.galat === 'diblokir');
  await C.minta('blokir_batal', { handle: 'Ratu' });
  r = await A.minta('colek', { user: 'Budi_Sby' });
  cek('colek', r.ok && r.pesan?.jenis === 'colek' && r.terkirim === true);
  e = await B.peristiwa('pesan', (x) => x.pesan.jenis === 'colek' && x.pesan.dari === 'Ratu');
  cek('B menerima colek', !!e);
  e = await B.peristiwa('notif', (x) => x.notif.jenis === 'colek');
  cek('B menerima notif colek', !!e);
  r = await A.minta('colek', { user: 'Budi_Sby' });
  cek('colek kedua dalam 10 detik ditolak', !r.ok && r.galat === 'terlalu_cepat');
  r = await T.minta('colek', { user: 'Ratu' });
  cek('tamu tidak bisa colek', !r.ok && r.galat === 'dilarang');

  // Moderasi.
  r = await A.minta('ruang_mod', { ruang: lobi, user: 'Budi_Sby' });
  cek('A jadikan B mod', r.ok && r.ubah === true && r.peran === 'mod');
  e = await C.peristiwa('ruang_peran', (x) => x.user === 'Budi_Sby');
  cek('penghuni menerima ruang_peran', e?.peran === 'mod');
  r = await C.minta('ruang_kick', { ruang: lobi, user: 'Tamu_Satu' });
  cek('anggota tidak bisa kick', !r.ok && r.galat === 'dilarang');
  r = await B.minta('ruang_kick', { ruang: lobi, user: 'Ratu' });
  cek('mod tidak bisa kick admin', !r.ok && r.galat === 'dilarang');
  r = await B.minta('ruang_kick', { ruang: lobi, user: 'Tamu_Satu', alasan: 'uji' });
  cek('mod kick tamu', r.ok);
  e = await T.peristiwa('ruang_dikick', (x) => x.ruang === lobi);
  cek('tamu menerima ruang_dikick', e?.oleh === 'Budi_Sby' && e.alasan === 'uji' && e.ban === false);
  e = await C.peristiwa('ruang_pergi', (x) => x.user === 'Tamu_Satu');
  cek('penghuni menerima ruang_pergi', !!e);
  r = await T.minta('kirim', { tujuan: keRuang(lobi), teks: 'balik' });
  cek('tamu yang di-kick tidak bisa kirim', !r.ok && r.galat === 'dilarang');
  r = await T.minta('ruang_masuk', { ruang: lobi });
  cek('kick bukan larangan: tamu bisa masuk lagi', r.ok);
  r = await B.minta('ruang_mute', { ruang: lobi, user: 'Citra_Yk', menit: 1 });
  cek('mod membisukan C 1 menit', r.ok && r.menit === 1);
  r = await C.minta('kirim', { tujuan: keRuang(lobi), teks: 'boleh bicara?' });
  cek('yang dibisukan tidak bisa kirim', !r.ok && r.galat === 'dilarang');
  r = await B.minta('ruang_mute', { ruang: lobi, user: 'Citra_Yk', menit: 0 });
  r = await C.minta('kirim', { tujuan: keRuang(lobi), teks: 'terima kasih' });
  cek('bisu dicabut: bisa kirim', r.ok);
  r = await A.minta('ruang_ban', { ruang: lobi, user: 'Citra_Yk' });
  cek('admin melarang C selamanya', r.ok && r.sampai === 0);
  e = await C.peristiwa('ruang_dikick', (x) => x.ban === true);
  cek('C menerima ruang_dikick (ban)', !!e);
  r = await C.minta('ruang_masuk', { ruang: lobi });
  cek('yang dilarang tidak bisa masuk', !r.ok && r.galat === 'dilarang');
  r = await B.minta('ruang_ban', { ruang: lobi, user: 'Tamu_Satu' });
  cek('tamu tidak bisa dilarang', !r.ok && r.galat === 'tidak_sah');
  r = await A.minta('ruang_ban_batal', { ruang: lobi, user: 'Citra_Yk' });
  cek('larangan dicabut', r.ok && r.ubah === true);
  r = await C.minta('ruang_masuk', { ruang: lobi });
  cek('C masuk lagi', r.ok);
  r = await B.minta('ruang_ubah', { ruang: lobi, topik: 'Topik uji Q202c2' });
  cek('mod mengganti topik', r.ok && r.berubah?.includes('topik'));
  e = await C.peristiwa('ruang_berubah', (x) => x.ruang?.topik === 'Topik uji Q202c2');
  cek('penghuni menerima ruang_berubah', !!e);
  e = await C.peristiwa('pesan', (x) => x.pesan.jenis === 'sistem' && x.pesan.teks.includes('mengganti topik'));
  cek('pesan sistem topik', !!e);
  r = await B.minta('ruang_ubah', { ruang: lobi, sandi: 'rahasia' });
  cek('mod tidak bisa memasang sandi', !r.ok && r.galat === 'dilarang');
  r = await C.minta('ruang_ubah', { ruang: lobi, topik: 'x' });
  cek('anggota tidak bisa mengganti topik', !r.ok && r.galat === 'dilarang');

  // Ruang baru bersandi, sementara.
  r = await A.minta('ruang_buat', { nama: 'Ruang-Uji', kategori: 'Teknologi & Kode', topik: 'uji', sandi: 'kunci123', sementara: true, maks: 5 });
  const uji = r.ruang?.id;
  cek('buat ruang bersandi, sementara', r.ok && r.ruang?.terkunci === true && r.ruang.sementara === true && r.ruang.pemilik === 'Ratu' && r.ruang.nama === '#Ruang-Uji', r.galat);
  r = await A.minta('ruang_buat', { nama: '#ruang-uji' });
  cek('nama ruang ganda ditolak', !r.ok && r.galat === 'dilarang');
  r = await A.minta('ruang_buat', { nama: 'X' });
  cek('nama ruang pendek ditolak', !r.ok && r.galat === 'tidak_sah');
  r = await A.minta('ruang_buat', { nama: 'Ruang-Lain', kategori: 'Musik' });
  cek('kategori tidak dikenal ditolak', !r.ok && r.galat === 'tidak_sah');
  r = await T.minta('ruang_buat', { nama: 'Ruang-Tamu' });
  cek('tamu tidak bisa membuat ruang', !r.ok && r.galat === 'dilarang');
  r = await B.minta('ruang_masuk', { ruang: uji });
  cek('ruang bersandi tanpa sandi', !r.ok && r.galat === 'terkunci');
  r = await B.minta('ruang_masuk', { ruang: uji, sandi: 'salah-sandi' });
  cek('ruang bersandi, sandi salah', !r.ok && r.galat === 'terkunci');
  r = await B.minta('ruang_masuk', { ruang: 'Ruang-Uji', sandi: 'kunci123' });
  cek('ruang bersandi, sandi benar', r.ok && r.peran === 'anggota');
  r = await B.minta('ruang_keluar', { ruang: uji });
  cek('keluar ruang', r.ok);
  r = await B.minta('ruang_keluar', { ruang: uji });
  cek('keluar dua kali', !r.ok && r.galat === 'tidak_ada');
  await tidur(4500);
  r = await A.minta('ruang_daftar');
  cek('ruang sementara kosong dihapus', r.ok && !r.ruang.some((x) => x.id === uji) && r.ruang.length === 6);

  // Batas laju obrolan (3/detik, ledakan 10) di sambungan baru.
  const [A3] = await masuk('Ratu');
  await A3.minta('ruang_masuk', { ruang: lobi });
  const hasil = await Promise.all(Array.from({ length: 15 }, (_, i) => A3.cepat('kirim', { tujuan: keRuang(lobi), teks: `cepat ${i}` })));
  const ok = hasil.filter((x) => x.ok).length;
  const lambat = hasil.filter((x) => x.galat === 'terlalu_cepat').length;
  cek('batas laju obrolan: 15 pesan sekaligus', ok >= 9 && ok <= 12 && ok + lambat === 15, `ok ${ok}, terlalu_cepat ${lambat}`);
  A3.tutup();

  // Putus: penghuni lain melihat pergi.
  T.tutup();
  e = await A.peristiwa('ruang_pergi', (x) => x.user === 'Tamu_Satu', 5000);
  cek('tamu putus: ruang_pergi', !!e);
  writeFileSync(berkas, JSON.stringify({ lobi, mA, mB, p1, p2 }));
  A.tutup();
  B.tutup();
  C.tutup();
}

async function tahap2() {
  const k = JSON.parse(readFileSync(berkas, 'utf8'));
  const st = await (await fetch(`${dasar}/api/status`)).json();
  cek('sesudah mulai ulang: skema 3, 4 akun', st.skema === 3 && st.akun === 4, JSON.stringify(st));
  const [A] = await masuk('Ratu');
  let r = await A.minta('ruang_daftar');
  const lo = r.ruang?.find((x) => x.id === k.lobi);
  cek('ruang dan topik tersimpan, penghuni kosong', r.ruang?.length === 6 && lo?.topik === 'Topik uji Q202c2' && lo.online === 0);
  r = await A.minta('ruang_masuk', { ruang: k.lobi });
  cek('masuk lobi lagi', r.ok && r.penghuni?.length === 1);
  r = await A.minta('riwayat', { tujuan: keRuang(k.lobi), sebelum: k.mA + 1, jumlah: 1 });
  const pa = r.pesan?.[0];
  cek('pesan A tersimpan dengan ubahan dan reaksi', pa?.id === k.mA && pa.teks === 'Halo @Budi_Sby, selamat datang di lobi' && pa.diubah > 0 && pa.reaksi?.heart?.includes('Budi_Sby'));
  r = await A.minta('riwayat', { tujuan: keRuang(k.lobi), sebelum: k.mB + 1, jumlah: 1 });
  cek('pesan B tetap terhapus', r.pesan?.[0]?.id === k.mB && r.pesan[0].dihapus === true && r.pesan[0].teks === '');
  r = await A.minta('riwayat', { tujuan: kePribadi('Citra_Yk') });
  cek('riwayat pribadi tersimpan, tanda baca tersimpan', r.pesan?.length === 2 && r.pesan[1].id === k.p2 && r.dibaca_sampai === k.p1);
  r = await A.minta('notif_daftar');
  cek('notifikasi A tersimpan (reaksi)', r.ok && r.notif?.some((n) => n.jenis === 'reaksi'));
  const [B] = await masuk('Budi_Sby');
  r = await B.minta('ruang_masuk', { ruang: k.lobi });
  cek('peran mod B tersimpan', r.ok && r.peran === 'mod');
  const g = await A.peristiwa('ruang_gabung', (x) => x.penghuni?.handle === 'Budi_Sby');
  cek('A menerima ruang_gabung B', g?.penghuni?.peran === 'mod');
  r = await B.minta('kirim', { tujuan: keRuang(k.lobi), teks: 'sesudah mulai ulang' });
  const e = await A.peristiwa('pesan', (x) => x.pesan.id === r.id);
  cek('pesan baru sesudah mulai ulang', r.ok && e?.pesan?.teks === 'sesudah mulai ulang');
  A.tutup();
  B.tutup();
}

const t0 = Date.now();
try {
  if (tahap === 'tahap1') await tahap1();
  else if (tahap === 'tahap2') await tahap2();
  else {
    console.log('tahap harus tahap1 atau tahap2');
    process.exit(2);
  }
} catch (err) {
  cek('tanpa pengecualian', false, String(err?.message ?? err));
}
console.log(`obrolan ${tahap}: ${gagal === 0 ? 'LOLOS' : `GAGAL ${gagal}`} (${Date.now() - t0} ms)`);
process.exit(gagal === 0 ? 0 : 1);
