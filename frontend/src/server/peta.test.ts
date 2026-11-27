import test from 'node:test';
import assert from 'node:assert/strict';
import {
  angkaDari,
  gabungKontak,
  idAnggota,
  idKontak,
  jam,
  keKontak,
  keNotif,
  kePermintaan,
  kePesan,
  keRuang,
  keSaya,
  kontakDariKeadaan,
  kontakPenghuni,
  pastel,
  sisipPesan,
  statusDari,
  tujuanPesan,
  type PesanSrv,
} from './peta';

const pesan = (x: Partial<PesanSrv>): PesanSrv => ({
  id: 1,
  ruang: null,
  dari: 'Ratu',
  ke: 'Budi_Sby',
  jenis: 'teks',
  teks: 'halo',
  balas_ke: null,
  waktu: 0,
  diubah: 0,
  dihapus: false,
  reaksi: {},
  ...x,
});

test('id layar dan angka server', () => {
  assert.equal(idKontak('@Budi_Sby'), 'u:budi_sby');
  assert.equal(angkaDari('r:12', 'r'), 12);
  assert.equal(angkaDari('m:7', 'm'), 7);
  assert.equal(angkaDari('m:7', 'r'), null);
  assert.equal(angkaDari('room-lobi', 'r'), null);
  assert.equal(idAnggota('ratu', 'Ratu'), 'me');
  assert.equal(idAnggota('Budi', 'Ratu'), 'u:budi');
});

test('jam, status, warna', () => {
  assert.match(jam(Date.now()), /^\d{2}:\d{2}$/);
  assert.equal(statusDari('away'), 'away');
  assert.equal(statusDari('aneh'), 'offline');
  assert.deepEqual(pastel('Ratu'), pastel('ratu'), 'warna tetap per handle');
  assert.equal(pastel('x', '#D1FAE5').pastelBg, '#D1FAE5');
});

test('profil sendiri dan kontak', () => {
  const s = keSaya({ id: 1, handle: 'Ratu', nama: 'Ratu Aurion', kota: 'Bandung', minat: 'Kopi', warna: '', pesan_status: 'hai', admin: true, status: 'offline', dibuat: 1795705022, tamu: false });
  assert.equal(s.id, 'me');
  assert.equal(s.status, 'online');
  assert.equal(s.accountType, 'registered');
  assert.equal(s.avatarInitials, 'RA');
  assert.equal(s.joinedYear, 2026);
  const k = kontakDariKeadaan({
    kontak: [{ handle: 'Budi_Sby', nama: 'Budi', status: 'busy', grup: 'Keluarga', catatan: 'rekan' }],
    permintaan_masuk: [],
    permintaan_keluar: [],
    blokir: ['budi_sby'],
    abaikan: [],
    grup: [],
    notif_belum: 0,
  });
  assert.equal(k.length, 1);
  assert.equal(k[0].id, 'u:budi_sby');
  assert.equal(k[0].status, 'busy');
  assert.equal(k[0].group, 'Keluarga');
  assert.equal(k[0].personalNote, 'rekan');
  assert.equal(k[0].isFriend, true);
  assert.equal(k[0].isBlocked, true);
  assert.equal(keKontak({ handle: 'Tamu_1', tamu: true }, { teman: false }).accountType, 'guest');
});

test('permintaan pertemanan', () => {
  const r = kePermintaan({ handle: 'Citra_Yk', nama: '', kota: 'Yogyakarta', minat: '', warna: '', salam: 'halo', grup: 'Rekan Kerja', waktu: 0 });
  assert.equal(r.id, 'req:citra_yk');
  assert.equal(r.displayName, 'Citra Yk');
  assert.equal(r.greeting, 'halo');
  assert.equal(r.suggestedGroup, 'Rekan Kerja');
});

test('ruang, penghuni, dan gabung kontak', () => {
  const r = keRuang({ id: 3, nama: '#Lobi-Nusantara', topik: 't', motd: 'm', kategori: 'Ngobrol Santai', maks: 50, online: 2, terkunci: true, sementara: false, pemilik: '' }, ['me', 'u:budi']);
  assert.equal(r.id, 'r:3');
  assert.equal(r.isLocked, true);
  assert.deepEqual(r.memberIds, ['me', 'u:budi']);
  const p = kontakPenghuni({ handle: 'Budi', tamu: false, peran: 'mod', status: 'online', idle_menit: 0 }, 'r:3');
  assert.equal(p.isFriend, false);
  assert.equal(p.roomRoles?.['r:3'], 'mod');
  const teman = keKontak({ handle: 'Budi', nama: 'Budi Santoso', grup: 'Keluarga', status: 'away' }, { teman: true });
  const hasil = gabungKontak([teman], [p, kontakPenghuni({ handle: 'Dewi', tamu: true, peran: 'tamu', status: 'online', idle_menit: 0 }, 'r:3')]);
  assert.equal(hasil.length, 2);
  assert.equal(hasil[0].displayName, 'Budi Santoso', 'data teman tidak ditimpa');
  assert.equal(hasil[0].isFriend, true);
  assert.equal(hasil[0].status, 'online', 'status diperbarui');
  assert.equal(hasil[0].roomRoles?.['r:3'], 'mod');
  assert.equal(hasil[1].isFriend, false);
});

test('pesan: tujuan, pengirim, reaksi, balasan', () => {
  assert.equal(tujuanPesan(pesan({}), 'Ratu'), 'u:budi_sby');
  assert.equal(tujuanPesan(pesan({}), 'budi_sby'), 'u:ratu');
  assert.equal(tujuanPesan(pesan({ ruang: 4, ke: null }), 'Siapa'), 'r:4');
  const m = kePesan(pesan({ id: 9, reaksi: { heart: ['Budi_Sby', 'ratu'] }, balas_ke: { id: 5, dari: 'Budi_Sby', teks: 'asal', dihapus: false } }), 'Ratu', 'id');
  assert.equal(m.id, 'm:9');
  assert.equal(m.senderId, 'me');
  assert.equal(m.type, 'text');
  assert.equal(m.delivered, true);
  assert.deepEqual(m.reactions?.heart, ['Budi_Sby', 'me']);
  assert.equal(m.replyTo?.id, 'm:5');
  assert.equal(m.replyTo?.content, 'asal');
  const b = kePesan(pesan({ diubah: 1 }), 'Budi_Sby', 'id');
  assert.equal(b.senderId, 'u:ratu');
  assert.equal(b.content, 'halo (diubah)');
  assert.equal(b.delivered, undefined);
});

test('pesan sistem, aksi, colek, dihapus', () => {
  assert.equal(kePesan(pesan({ ruang: 1, jenis: 'gabung' }), 'X', 'id').type, 'system-join');
  assert.equal(kePesan(pesan({ ruang: 1, jenis: 'pergi' }), 'X', 'en').content, '← @Ratu left');
  assert.equal(kePesan(pesan({ ruang: 1, jenis: 'sistem', teks: '@A dikeluarkan' }), 'X', 'id').content, '@A dikeluarkan');
  assert.equal(kePesan(pesan({ ruang: 1, jenis: 'aksi', teks: 'tersenyum' }), 'X', 'id').content, '* Ratu tersenyum');
  assert.equal(kePesan(pesan({ jenis: 'colek', teks: '' }), 'Ratu', 'id').content, 'Anda mencolek @Budi_Sby');
  const c = kePesan(pesan({ jenis: 'colek', teks: '' }), 'Budi_Sby', 'id');
  assert.equal(c.type, 'system-colek');
  assert.equal(c.content, '@Ratu mencolek Anda');
  const h = kePesan(pesan({ dihapus: true, teks: '' }), 'X', 'id');
  assert.equal(h.type, 'system-action');
  assert.match(h.content, /dihapus/);
});

test('sisipkan pesan tanpa ganda dan urut', () => {
  const a = kePesan(pesan({ id: 3 }), 'Ratu', 'id');
  const b = kePesan(pesan({ id: 1 }), 'Ratu', 'id');
  const c = kePesan(pesan({ id: 3, teks: 'ubah', diubah: 1 }), 'Ratu', 'id');
  const hasil = sisipPesan([a], [b, c]);
  assert.deepEqual(hasil.map((m) => m.id), ['m:1', 'm:3']);
  assert.equal(hasil[1].content, 'ubah (diubah)');
});

test('notifikasi', () => {
  const n = keNotif({ id: 4, jenis: 'mention', judul: 'Disebut', isi: 'halo @Ratu', tujuan_jenis: 'ruang', tujuan: '2', dari: 'Budi', waktu: 0, dibaca: false }, 'id', () => '#Lobi');
  assert.equal(n.id, 'n:4');
  assert.equal(n.type, 'mention');
  assert.equal(n.targetType, 'room');
  assert.equal(n.targetId, 'r:2');
  assert.equal(n.targetTitle, '#Lobi');
  assert.equal(n.read, false);
  const p = keNotif({ id: 5, jenis: 'reaksi', judul: '', isi: '', tujuan_jenis: 'pribadi', tujuan: 'Budi', dari: 'Budi', waktu: 0, dibaca: true }, 'en');
  assert.equal(p.type, 'reaction');
  assert.equal(p.targetId, 'u:budi');
  assert.equal(p.title, '@Budi reacted');
  assert.equal(keNotif({ id: 6, jenis: 'teman', judul: '', isi: '', tujuan_jenis: 'pribadi', tujuan: 'C', dari: 'C', waktu: 0, dibaca: false }, 'id').type, 'buddy-request');
});
