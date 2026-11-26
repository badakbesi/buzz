// kontak_v01.mjs - uji kontak, kehadiran, blokir/abaikan, profil, sandi (protokol v0.1 bagian 2-5; Q202c1). Node 22+.
//   node server/uji/kontak_v01.mjs [http://127.0.0.1:28900]
// Server harus memakai database KOSONG dan --tenggang 1 (orang yang terputus diumumkan offline sesudah 1 detik).
const dasar = process.argv[2] ?? 'http://127.0.0.1:28900';
const WS = `${dasar.replace(/^http/, 'ws')}/ws`;
const S = 'sandi-uji-nusachat';
const S2 = 'sandi-baru-nusachat';
let gagal = 0;

function cek(nama, benar, info = '') {
  console.log(`${benar ? 'ok   ' : 'GAGAL'} ${nama}${info ? ` | ${info}` : ''}`);
  if (!benar) gagal += 1;
}

class Klien {
  constructor(ws) {
    this.ws = ws;
    this.n = 0;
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

  minta(op, data = {}) {
    const id = ++this.n;
    return new Promise((ok, tolak) => {
      const t = setTimeout(() => tolak(new Error(`batas waktu menunggu jawaban ${op}`)), 10000);
      this.tunggu.set(id, (m) => {
        clearTimeout(t);
        ok(m);
      });
      this.ws.send(JSON.stringify({ id, op, ...data }));
    });
  }

  /** Peristiwa `nama` pertama yang cocok `syarat` (diambil dari antrean), atau null sesudah `ms`. */
  async peristiwa(nama, syarat = () => true, ms = 5000) {
    const akhir = Date.now() + ms;
    for (;;) {
      const i = this.ev.findIndex((e) => e.ev === nama && syarat(e));
      if (i >= 0) return this.ev.splice(i, 1)[0];
      if (Date.now() > akhir) return null;
      await new Promise((ok) => setTimeout(ok, 40));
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

async function akun(handle, nama, kota) {
  const k = await buka();
  const r = await k.minta('daftar', { handle, sandi: S, nama, kota, minat: 'Kopi' });
  return [k, r];
}

async function uji() {
  const st = await (await fetch(`${dasar}/api/status`)).json();
  cek('database kosong, skema 2 ke atas', st.akun === 0 && st.skema >= 2, JSON.stringify(st));

  const [A, ra] = await akun('Ratu', 'Ratu Aurion', 'Bandung');
  cek('daftar A: keadaan awal kosong', ra.ok && ra.keadaan?.kontak?.length === 0 && ra.keadaan?.grup?.length === 3, JSON.stringify(ra.keadaan));
  cek('profil memuat status dan waktu daftar', ra.profil?.status === 'online' && ra.profil?.dibuat > 1700000000);
  const [B] = await akun('Budi_Sby', 'Budi', 'Surabaya');
  const [C] = await akun('Citra_Yk', 'Citra', 'Yogyakarta');

  // Permintaan pertemanan.
  let r = await A.minta('teman_minta', { handle: '@budi_sby', salam: 'Halo Budi', grup: 'Rekan Kerja' });
  cek('A minta B', r.ok && r.teman === false && r.permintaan?.handle === 'Budi_Sby', r.galat);
  let e = await B.peristiwa('teman_permintaan');
  cek('B menerima teman_permintaan', e?.dari?.handle === 'Ratu' && e.dari.salam === 'Halo Budi' && e.dari.grup === 'Rekan Kerja');
  r = await A.minta('teman_minta', { handle: 'Budi_Sby' });
  cek('minta dua kali ditolak', !r.ok && r.galat === 'dilarang', r.galat);
  r = await A.minta('teman_minta', { handle: 'ratu' });
  cek('minta diri sendiri ditolak', !r.ok && r.galat === 'tidak_sah', r.galat);
  r = await A.minta('teman_minta', { handle: 'Hantu' });
  cek('minta pengguna yang tidak ada', !r.ok && r.galat === 'tidak_ada', r.galat);
  r = await A.minta('teman_minta', { handle: 'Citra_Yk', grup: 'Musuh' });
  cek('grup tidak sah ditolak', !r.ok && r.galat === 'tidak_sah', r.galat);
  r = await B.minta('keadaan');
  cek('keadaan B: permintaan masuk dari A', r.ok && r.keadaan.permintaan_masuk[0]?.handle === 'Ratu');
  r = await A.minta('keadaan');
  cek('keadaan A: permintaan keluar ke B', r.ok && r.keadaan.permintaan_keluar[0]?.handle === 'Budi_Sby');
  r = await B.minta('teman_terima', { dari: 'Ratu', grup: 'Keluarga' });
  cek('B menerima: kontak A, grup B, online', r.ok && r.kontak?.handle === 'Ratu' && r.kontak.grup === 'Keluarga' && r.kontak.status === 'online', JSON.stringify(r.kontak));
  e = await A.peristiwa('teman_baru');
  cek('A menerima teman_baru (grup usulan A)', e?.kontak?.handle === 'Budi_Sby' && e.kontak.grup === 'Rekan Kerja' && e.kontak.status === 'online');

  // Kehadiran.
  r = await A.minta('status', { status: 'away', pesan_status: 'Lagi ngopi' });
  cek('A away', r.ok && r.status === 'away' && r.pesan_status === 'Lagi ngopi');
  e = await B.peristiwa('hadir', (x) => x.user === 'Ratu' && x.status === 'away');
  cek('B melihat A away + pesan status', e?.pesan_status === 'Lagi ngopi');
  await A.minta('status', { status: 'invisible' });
  e = await B.peristiwa('hadir', (x) => x.user === 'Ratu' && x.status === 'offline');
  cek('A invisible terlihat offline', !!e);
  r = await A.minta('status', { status: 'offline' });
  cek('status offline tidak bisa dipilih', !r.ok && r.galat === 'tidak_sah');
  await A.minta('status', { status: 'online' });
  e = await B.peristiwa('hadir', (x) => x.user === 'Ratu' && x.status === 'online');
  cek('A online lagi, pesan status tetap', e?.pesan_status === 'Lagi ngopi');

  // Saling meminta = langsung berteman.
  r = await C.minta('teman_minta', { handle: 'Ratu' });
  cek('C minta A', r.ok && r.teman === false);
  await A.peristiwa('teman_permintaan');
  r = await A.minta('teman_minta', { handle: 'Citra_Yk' });
  cek('A minta C balik = langsung berteman', r.ok && r.teman === true && r.kontak?.handle === 'Citra_Yk', JSON.stringify(r));
  e = await C.peristiwa('teman_baru');
  cek('C menerima teman_baru', e?.kontak?.handle === 'Ratu');

  // Grup dan catatan.
  r = await A.minta('teman_grup', { handle: 'Budi_Sby', grup: 'Teman Nongkrong' });
  cek('ganti grup', r.ok && r.grup === 'Teman Nongkrong');
  r = await A.minta('teman_grup', { handle: 'Budi_Sby', grup: '' });
  cek('grup kosong ditolak', !r.ok && r.galat === 'tidak_sah');
  r = await A.minta('teman_catatan', { handle: 'Budi_Sby', catatan: 'rekan proyek' });
  cek('catatan kontak', r.ok && r.catatan === 'rekan proyek');
  r = await A.minta('keadaan');
  const kb = r.keadaan?.kontak?.find((k) => k.handle === 'Budi_Sby');
  cek('keadaan A: 2 kontak, grup + catatan B', r.keadaan?.kontak?.length === 2 && kb?.grup === 'Teman Nongkrong' && kb?.catatan === 'rekan proyek');

  // Blokir dan abaikan.
  B.ev.length = 0;
  r = await A.minta('blokir', { handle: 'Budi_Sby' });
  cek('A blokir B', r.ok && r.ubah === true);
  e = await B.peristiwa('hadir', (x) => x.user === 'Ratu');
  cek('B melihat A offline, pesan status tersembunyi', e?.status === 'offline' && e.pesan_status === '', JSON.stringify(e));
  r = await B.minta('whois', { handle: 'Ratu' });
  cek('whois oleh yang diblokir: offline', r.ok && r.user?.status === 'offline');
  r = await A.minta('blokir', { handle: 'Budi_Sby' });
  cek('blokir dua kali: tidak berubah', r.ok && r.ubah === false);
  r = await A.minta('keadaan');
  cek('keadaan A: daftar blokir', r.keadaan?.blokir?.includes('Budi_Sby'));
  r = await A.minta('blokir_batal', { handle: 'Budi_Sby' });
  e = await B.peristiwa('hadir', (x) => x.user === 'Ratu' && x.status === 'online');
  cek('buka blokir: B melihat A online', r.ok && r.ubah === true && !!e);
  await B.minta('blokir', { handle: 'Citra_Yk' });
  r = await C.minta('teman_minta', { handle: 'Budi_Sby' });
  cek('diblokir: permintaan ditolak', !r.ok && r.galat === 'diblokir', r.galat);
  r = await C.minta('cari', { kata: 'bud' });
  cek('cari tidak menampilkan yang memblokir', r.ok && !r.hasil.some((x) => x.handle === 'Budi_Sby'), JSON.stringify(r.hasil?.map((x) => x.handle)));
  r = await A.minta('cari', { kata: 'bud' });
  cek('cari: teman + status', r.ok && r.hasil.some((x) => x.handle === 'Budi_Sby' && x.teman === true && x.status === 'online'));
  r = await A.minta('cari', { kata: 'b' });
  cek('cari kurang dari 2 karakter ditolak', !r.ok && r.galat === 'tidak_sah');
  await A.minta('abaikan', { handle: 'Citra_Yk' });
  r = await A.minta('keadaan');
  cek('abaikan tercatat (bukan blokir)', r.keadaan?.abaikan?.includes('Citra_Yk') && !r.keadaan.blokir.includes('Citra_Yk'));
  await A.minta('abaikan_batal', { handle: 'Citra_Yk' });

  // Profil.
  r = await A.minta('profil_ubah', { kota: 'Jakarta' });
  cek('profil_ubah: kota berubah, nama tetap', r.ok && r.profil?.kota === 'Jakarta' && r.profil.nama === 'Ratu Aurion');
  e = await B.peristiwa('profil', (x) => x.user === 'Ratu');
  cek('B menerima kabar profil', e?.kota === 'Jakarta');

  // Hapus, batal, tolak.
  r = await A.minta('teman_hapus', { handle: 'Citra_Yk' });
  e = await C.peristiwa('teman_dihapus');
  cek('hapus teman: C dikabari', r.ok && e?.user === 'Ratu');
  r = await A.minta('teman_hapus', { handle: 'Citra_Yk' });
  cek('hapus lagi: bukan teman', !r.ok && r.galat === 'tidak_ada');
  await A.minta('teman_minta', { handle: 'Citra_Yk' });
  await C.peristiwa('teman_permintaan');
  r = await A.minta('teman_batal', { handle: 'Citra_Yk' });
  e = await C.peristiwa('permintaan_batal');
  cek('batalkan permintaan: C dikabari', r.ok && e?.dari === 'Ratu');
  await C.minta('teman_minta', { handle: 'Ratu' });
  await A.peristiwa('teman_permintaan');
  r = await A.minta('teman_tolak', { dari: 'Citra_Yk' });
  const r2 = await A.minta('keadaan');
  cek('tolak permintaan', r.ok && r2.keadaan?.permintaan_masuk?.length === 0);

  // Tamu.
  const T = await buka();
  await T.minta('tamu', { nick: 'Tamu_Satu' });
  r = await T.minta('teman_minta', { handle: 'Ratu' });
  cek('tamu tidak bisa berteman', !r.ok && r.galat === 'dilarang');
  r = await T.minta('status', { status: 'busy' });
  cek('tamu tidak bisa busy', !r.ok && r.galat === 'tidak_sah');
  r = await T.minta('whois', { handle: 'Ratu' });
  cek('tamu bisa whois', r.ok && r.user?.handle === 'Ratu' && r.user.kota === 'Jakarta');
  T.tutup();

  // Ganti kata sandi.
  const A2 = await buka();
  r = await A2.minta('masuk', { handle: 'Ratu', sandi: S });
  const tokenLama = r.token;
  r = await A.minta('sandi_ubah', { lama: 'salah-sekali', baru: S2 });
  cek('ganti sandi: sandi lama salah', !r.ok && r.galat === 'sandi_salah');
  r = await A.minta('sandi_ubah', { lama: S, baru: 'pendek' });
  cek('ganti sandi: sandi baru pendek', !r.ok && r.galat === 'tidak_sah');
  r = await A.minta('sandi_ubah', { lama: S, baru: S2 });
  cek('ganti sandi', r.ok && r.sesi_dicabut >= 1, `dicabut ${r.sesi_dicabut}`);
  e = await A2.peristiwa('sesi_dicabut');
  cek('sambungan lain menerima sesi_dicabut', !!e);
  A2.tutup();
  const X = await buka();
  r = await X.minta('lanjut', { token: tokenLama });
  cek('token sesi lain dicabut', !r.ok && r.galat === 'tidak_ada');
  r = await X.minta('masuk', { handle: 'Ratu', sandi: S2 });
  cek('masuk dengan sandi baru', r.ok);
  X.tutup();

  // Terputus: offline sesudah tenggang.
  B.tutup();
  e = await A.peristiwa('hadir', (x) => x.user === 'Budi_Sby' && x.status === 'offline', 8000);
  cek('B terputus: A melihat B offline sesudah tenggang', !!e);
  const B2 = await buka();
  await B2.minta('masuk', { handle: 'Budi_Sby', sandi: S });
  e = await A.peristiwa('hadir', (x) => x.user === 'Budi_Sby' && x.status === 'online');
  cek('B masuk lagi: A melihat B online', !!e);
  B2.tutup();
  A.tutup();
  C.tutup();
}

const t0 = Date.now();
try {
  await uji();
} catch (err) {
  cek('tanpa pengecualian', false, String(err?.message ?? err));
}
console.log(`kontak: ${gagal === 0 ? 'LOLOS' : `GAGAL ${gagal}`} (${Date.now() - t0} ms)`);
process.exit(gagal === 0 ? 0 : 1);
