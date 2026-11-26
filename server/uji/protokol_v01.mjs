// protokol_v01.mjs - uji protokol NusaChat v0.1 (Q202b) terhadap server yang sedang jalan. Node 22+ (WebSocket bawaan).
//   node server/uji/protokol_v01.mjs <tahap1|tahap2> [http://127.0.0.1:28900] [berkas-token]
// tahap1: database baru (kosong); tahap2: sesudah server dimulai ulang dengan data yang sama.
import { readFileSync, writeFileSync } from 'node:fs';

const [tahap, dasar = 'http://127.0.0.1:28900', berkasToken = '/tmp/nusachat-uji-token'] = process.argv.slice(2);
const WS = `${dasar.replace(/^http/, 'ws')}/ws`;
const SANDI = 'sandi-uji-nusachat';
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
    this.lain = [];
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      const f = m.re != null ? this.tunggu.get(m.re) : undefined;
      if (f) {
        this.tunggu.delete(m.re);
        f(m);
      } else this.lain.push(m);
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

const tidur = (ms) => new Promise((ok) => setTimeout(ok, ms));

async function http() {
  const s = await (await fetch(`${dasar}/api/status`)).json();
  cek('GET /api/status', s.nama === 'nusachat-server' && s.protokol === '0.1', JSON.stringify(s));
  const i = await fetch(`${dasar}/`);
  cek('GET / antarmuka NusaChat', i.status === 200 && (await i.text()).includes('id="root"'), `HTTP ${i.status}`);
  const f = await fetch(`${dasar}/ruang/lobi-nusantara`);
  cek('rute antarmuka lain -> index.html', f.status === 200 && (await f.text()).includes('id="root"'), `HTTP ${f.status}`);
  return s;
}

async function tahap1() {
  const s = await http();
  cek('database baru kosong', s.akun === 0, `akun ${s.akun}`);

  const a = await buka();
  let r = await a.minta('saya');
  cek('saya sebelum masuk = belum_masuk', r.ok === false && r.galat === 'belum_masuk', r.galat);
  r = await a.minta('daftar', { handle: '@Ratu', sandi: 'pendek', nama: 'Ratu Aurion' });
  cek('daftar kata sandi < 8 ditolak', r.ok === false && r.galat === 'tidak_sah', r.pesan);
  r = await a.minta('daftar', { handle: 'a b', sandi: SANDI });
  cek('daftar handle tidak sah ditolak', r.ok === false && r.galat === 'tidak_sah', r.pesan);
  r = await a.minta('daftar', { handle: '@Ratu', sandi: SANDI, nama: 'Ratu Aurion', kota: 'Bandung', minat: 'Kopi & UI' });
  cek('daftar akun pertama', r.ok === true && r.token?.length === 64 && r.profil?.handle === 'Ratu', JSON.stringify(r.profil));
  cek('akun pertama = admin', r.profil?.admin === true);
  cek('profil tanpa hash kata sandi', r.profil && !('sandi' in r.profil) && !JSON.stringify(r).includes('argon2'));
  r = await a.minta('saya');
  cek('saya sesudah daftar', r.ok === true && r.profil?.kota === 'Bandung');
  r = await a.minta('daftar', { handle: 'Budi', sandi: SANDI });
  cek('daftar saat sudah masuk ditolak', r.ok === false && r.galat === 'dilarang', r.galat);
  a.tutup();

  const b = await buka();
  r = await b.minta('daftar', { handle: 'ratu', sandi: SANDI });
  cek('handle sama beda huruf ditolak', r.ok === false && r.galat === 'handle_dipakai', r.galat);
  r = await b.minta('daftar', { handle: 'Budi_Sby', sandi: SANDI, nama: 'Budi' });
  cek('akun kedua bukan admin', r.ok === true && r.profil?.admin === false);
  b.tutup();

  const c = await buka();
  r = await c.minta('masuk', { handle: 'Ratu', sandi: 'salah-sekali' });
  cek('masuk kata sandi salah', r.ok === false && r.galat === 'sandi_salah', r.galat);
  r = await c.minta('masuk', { handle: 'TidakAda', sandi: SANDI });
  cek('masuk handle tidak ada: galat sama', r.ok === false && r.galat === 'sandi_salah', r.galat);
  r = await c.minta('masuk', { handle: '@ratu', sandi: SANDI, ingat: true });
  cek('masuk benar (@, huruf kecil), sesi 30 hari', r.ok === true && r.profil?.handle === 'Ratu' && r.umur_sesi === 2592000, `umur ${r.umur_sesi}`);
  const token = r.token;
  c.tutup();

  const d = await buka();
  r = await d.minta('lanjut', { token });
  cek('lanjut dengan token', r.ok === true && r.profil?.handle === 'Ratu');
  r = await d.minta('lanjut', { token });
  cek('lanjut kedua di sambungan yang sama ditolak', r.ok === false && r.galat === 'dilarang');
  r = await d.minta('ping');
  cek('ping', r.ok === true && typeof r.waktu === 'number');
  r = await d.minta('entah');
  cek('op tidak dikenal', r.ok === false && r.galat === 'tidak_dikenal');
  d.ws.send('bukan json');
  d.ws.send(JSON.stringify({ id: 99 }));
  await tidur(300);
  cek('pesan bukan JSON dijawab tidak_sah', d.lain.some((x) => x.ok === false && x.galat === 'tidak_sah'));
  d.tutup();
  const d2 = await buka();
  r = await d2.minta('lanjut', { token: '0'.repeat(64) });
  cek('token palsu ditolak', r.ok === false && r.galat === 'tidak_ada', r.galat);
  d2.tutup();

  const e = await buka();
  const f = await buka();
  const g = await buka();
  r = await e.minta('tamu', { nick: 'Ratu' });
  cek('tamu dengan handle terdaftar diberi akhiran', r.ok === true && r.profil?.tamu === true && r.profil?.handle === 'Ratu_2', r.profil?.handle);
  r = await f.minta('tamu', { nick: 'Tamu_Nusantara' });
  cek('tamu biasa', r.ok === true && r.profil?.handle === 'Tamu_Nusantara' && r.token?.length === 64);
  r = await g.minta('tamu', { nick: 'tamu_nusantara' });
  cek('nick tamu yang sedang dipakai diberi akhiran', r.ok === true && r.profil?.handle === 'tamu_nusantara_2', r.profil?.handle);
  r = await g.minta('keluar');
  cek('tamu keluar', r.ok === true);
  e.tutup();
  f.tutup();
  g.tutup();
  await tidur(300);
  const h0 = await buka();
  r = await h0.minta('tamu', { nick: 'Tamu_Nusantara' });
  cek('nick tamu bebas lagi sesudah tamu pergi', r.ok === true && r.profil?.handle === 'Tamu_Nusantara', r.profil?.handle);
  h0.tutup();

  const h = await buka();
  const semua = await Promise.all(Array.from({ length: 60 }, () => h.minta('ping')));
  const ok = semua.filter((x) => x.ok).length;
  const lambat = semua.filter((x) => x.galat === 'terlalu_cepat').length;
  cek('batas laju: 60 ping sekaligus', ok >= 25 && ok <= 40 && ok + lambat === 60, `ok ${ok}, terlalu_cepat ${lambat}`);
  h.tutup();

  writeFileSync(berkasToken, `${token}\n`, { mode: 0o600 });
  const s2 = await (await fetch(`${dasar}/api/status`)).json();
  cek('status: 2 akun', s2.akun === 2, `akun ${s2.akun}`);
}

async function tahap2() {
  const s = await http();
  cek('sesudah server dimulai ulang: 2 akun tersimpan', s.akun === 2, `akun ${s.akun}`);
  const token = readFileSync(berkasToken, 'utf8').trim();
  const a = await buka();
  let r = await a.minta('lanjut', { token });
  cek('sesudah dimulai ulang: lanjut dengan token lama', r.ok === true && r.profil?.handle === 'Ratu');
  r = await a.minta('keluar');
  cek('keluar', r.ok === true);
  r = await a.minta('saya');
  cek('sesudah keluar = belum_masuk', r.ok === false && r.galat === 'belum_masuk');
  a.tutup();
  const b = await buka();
  r = await b.minta('lanjut', { token });
  cek('token dicabut sesudah keluar', r.ok === false && r.galat === 'tidak_ada', r.galat);
  r = await b.minta('masuk', { handle: 'Budi_Sby', sandi: SANDI, ingat: false });
  cek('masuk tanpa ingat: sesi 24 jam', r.ok === true && r.umur_sesi === 86400, `umur ${r.umur_sesi}`);
  b.tutup();
}

const t0 = Date.now();
try {
  if (tahap === 'tahap1') await tahap1();
  else if (tahap === 'tahap2') await tahap2();
  else {
    console.log('tahap harus tahap1 atau tahap2');
    process.exit(2);
  }
} catch (e) {
  cek('tanpa pengecualian', false, String(e?.message ?? e));
}
console.log(`${tahap}: ${gagal === 0 ? 'LOLOS' : `GAGAL ${gagal}`} (${Date.now() - t0} ms)`);
process.exit(gagal === 0 ? 0 : 1);
