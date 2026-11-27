// klien.uji.ts - uji klien.ts + peta.ts terhadap buzz-server yang sedang jalan (database baru). Node 22+ (WebSocket bawaan).
//   npx tsx src/server/klien.uji.ts [ws://127.0.0.1:28900/ws]
import { Klien, type Peristiwa } from './klien';
import { idKontak, idRuang, kePesan, keRuang, keSaya, kontakDariKeadaan, kontakPenghuni, type PesanSrv, type RuangSrv } from './peta';

const alamat = process.argv[2] ?? 'ws://127.0.0.1:28900/ws';
const S = 'sandi-uji-buzz';
let gagal = 0;
const tidur = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

function cek(nama: string, benar: boolean, info = '') {
  console.log(`${benar ? 'ok   ' : 'GAGAL'} ${nama}${info ? ` | ${info}` : ''}`);
  if (!benar) gagal += 1;
}

function antrean(k: Klien) {
  const ev: Peristiwa[] = [];
  k.saatPeristiwa((e) => ev.push(e));
  return async (nama: string, syarat: (e: Peristiwa) => boolean = () => true, ms = 5000): Promise<Peristiwa | null> => {
    const akhir = Date.now() + ms;
    for (;;) {
      const i = ev.findIndex((e) => e.ev === nama && syarat(e));
      if (i >= 0) return ev.splice(i, 1)[0];
      if (Date.now() > akhir) return null;
      await tidur(40);
    }
  };
}

async function uji() {
  const A = new Klien(alamat);
  const B = new Klien(alamat);
  const status: string[] = [];
  B.saatStatus((s) => status.push(s));
  await A.sambung();
  await B.sambung();
  cek('dua klien tersambung', A.status === 'tersambung' && B.status === 'tersambung');
  const evA = antrean(A);
  const evB = antrean(B);

  let r = await A.minta('daftar', { handle: 'Ratu', sandi: S, nama: 'Ratu Aurion', kota: 'Bandung', warna: '#D1FAE5' });
  const sayaA = keSaya(r.profil);
  cek('daftar lewat klien + keSaya', r.ok && sayaA.id === 'me' && sayaA.username === 'Ratu' && sayaA.pastelBg === '#D1FAE5', r.galat);
  const tokenA = r.token as string;
  r = await B.minta('daftar', { handle: 'Budi_Sby', sandi: S });
  cek('daftar B', r.ok);
  cek('keadaan awal dipetakan', kontakDariKeadaan(r.keadaan).length === 0);

  r = await A.minta('ruang_daftar');
  const lobiSrv = (r.ruang as RuangSrv[]).find((x) => x.nama === '#Lobi-Nusantara')!;
  const lobi = keRuang(lobiSrv);
  cek('ruang_daftar + keRuang', r.ok && lobi.id === idRuang(lobiSrv.id) && lobi.category === 'Ngobrol Santai');
  r = await A.minta('ruang_masuk', { ruang: lobiSrv.id });
  r = await B.minta('ruang_masuk', { ruang: lobiSrv.id });
  const penghuni = (r.penghuni as any[]).map((p) => kontakPenghuni(p, lobi.id));
  cek('ruang_masuk + kontakPenghuni', r.ok && penghuni.length === 2 && penghuni.some((p) => p.username === 'Ratu' && p.roomRoles?.[lobi.id] === 'mod'));
  const riwayat = (r.riwayat as PesanSrv[]).map((p) => kePesan(p, 'Budi_Sby', 'id'));
  cek('riwayat dipetakan: gabung', riwayat.some((m) => m.type === 'system-join' && m.targetId === lobi.id));

  r = await A.minta('kirim', { tujuan: { ke: 'ruang', id: lobiSrv.id }, teks: 'Halo dari klien' });
  const mA = kePesan(r.pesan, 'Ratu', 'id');
  cek('kirim ruang: dilihat A sebagai me', r.ok && mA.senderId === 'me' && mA.targetId === lobi.id);
  let e = await evB('pesan', (x) => x.pesan.id === r.id);
  const mB = e ? kePesan(e.pesan, 'Budi_Sby', 'id') : null;
  cek('B menerima: pengirim u:ratu, tujuan ruang', mB?.senderId === idKontak('Ratu') && mB?.targetId === lobi.id && mB?.content === 'Halo dari klien');

  r = await B.minta('kirim', { tujuan: { ke: 'pribadi', user: 'Ratu' }, teks: 'pribadi' });
  e = await evA('pesan', (x) => x.pesan.id === r.id);
  const pA = e ? kePesan(e.pesan, 'Ratu', 'id') : null;
  cek('pesan pribadi: tujuan di layar A = kontak B', pA?.targetId === idKontak('Budi_Sby') && pA?.senderId === idKontak('Budi_Sby'));
  cek('pesan pribadi: tujuan di layar B = kontak A', kePesan(r.pesan, 'Budi_Sby', 'id').targetId === idKontak('Ratu'));

  r = await A.minta('reaksi', { pesan: r.id, kunci: 'fire' });
  e = await evB('reaksi', (x) => x.kunci === 'fire');
  cek('reaksi lewat klien', r.ok && e?.user === 'Ratu');
  r = await A.minta('colek', { user: 'Budi_Sby' });
  e = await evB('pesan', (x) => x.pesan.jenis === 'colek');
  cek('colek: B melihat "mencolek Anda"', e !== null && kePesan(e.pesan, 'Budi_Sby', 'id').content === '@Ratu mencolek Anda');

  r = await A.minta('entah');
  cek('op tidak dikenal tidak melempar', r.ok === false && r.galat === 'tidak_dikenal');

  // Putus dan sambung ulang.
  B.putuskanUntukUji();
  const tunggu = Date.now() + 8000;
  while (Date.now() < tunggu && !(status.includes('terputus') && B.status === 'tersambung')) await tidur(100);
  cek('sambung ulang otomatis', status.includes('terputus') && B.status === 'tersambung', status.join(' > '));
  r = await B.minta('saya');
  cek('sesudah sambung ulang: belum masuk (sesi per sambungan)', r.ok === false && r.galat === 'belum_masuk');
  const A2 = new Klien(alamat);
  await A2.sambung();
  r = await A2.minta('lanjut', { token: tokenA });
  cek('lanjut dengan token di klien baru', r.ok && r.profil?.handle === 'Ratu');

  A.tutup();
  await tidur(200);
  cek('tutup sengaja: tidak sambung ulang', A.status === 'terputus');
  r = await A.minta('ping');
  cek('minta saat terputus dijawab galat, tidak melempar', r.ok === false && r.galat === 'terputus');
  B.tutup();
  A2.tutup();
}

const t0 = Date.now();
try {
  await uji();
} catch (err) {
  cek('tanpa pengecualian', false, String((err as Error)?.message ?? err));
}
console.log(`klien: ${gagal === 0 ? 'LOLOS' : `GAGAL ${gagal}`} (${Date.now() - t0} ms)`);
process.exit(gagal === 0 ? 0 : 1);
