//! Ruang, pesan, reaksi, tanda baca, dan notifikasi di SQLite (skema 3, Q202c2; protokol bagian 6, 7, 9, 11).

use std::collections::{BTreeMap, HashMap};

use rusqlite::{OptionalExtension, params};

use crate::db::Db;

/// Kategori ruang (sama dengan antarmuka).
pub const KATEGORI: [&str; 4] = [
    "Kota & Daerah",
    "Minat & Hobi",
    "Teknologi & Kode",
    "Ngobrol Santai",
];

/// Ruang awal saat tabel ruang kosong (nama, kategori, topik), mengikuti contoh antarmuka.
const RUANG_AWAL: [(&str, &str, &str); 6] = [
    (
        "#Lobi-Nusantara",
        "Ngobrol Santai",
        "Ruang utama: sapa siapa saja, santai dan sopan",
    ),
    (
        "#Ngopi-Malam",
        "Ngobrol Santai",
        "Obrolan malam sambil ngopi",
    ),
    (
        "#Bandung-Raya",
        "Kota & Daerah",
        "Warga dan perantau Bandung",
    ),
    (
        "#Surabaya-Timur",
        "Kota & Daerah",
        "Arek Suroboyo dan sekitarnya",
    ),
    (
        "#Bengkel-Rust",
        "Teknologi & Kode",
        "Rust, sistem, dan jaringan",
    ),
    ("#Kopi-dan-Buku", "Minat & Hobi", "Bacaan, kopi, dan cerita"),
];

pub const SKEMA_3: &str = "
CREATE TABLE ruang (
  id INTEGER PRIMARY KEY,
  nama TEXT NOT NULL UNIQUE COLLATE NOCASE,
  topik TEXT NOT NULL DEFAULT '',
  motd TEXT NOT NULL DEFAULT '',
  kategori TEXT NOT NULL,
  maks INTEGER NOT NULL DEFAULT 50,
  kunci TEXT NOT NULL DEFAULT '',
  sementara INTEGER NOT NULL DEFAULT 0,
  pemilik INTEGER REFERENCES akun(id) ON DELETE SET NULL,
  dibuat INTEGER NOT NULL
);
CREATE TABLE ruang_mod (
  ruang INTEGER NOT NULL REFERENCES ruang(id) ON DELETE CASCADE,
  akun INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  PRIMARY KEY (ruang, akun)
);
CREATE TABLE ruang_ban (
  ruang INTEGER NOT NULL REFERENCES ruang(id) ON DELETE CASCADE,
  akun INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  sampai INTEGER NOT NULL,
  oleh TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (ruang, akun)
);
CREATE TABLE pesan (
  id INTEGER PRIMARY KEY,
  ruang INTEGER REFERENCES ruang(id) ON DELETE CASCADE,
  dari INTEGER REFERENCES akun(id) ON DELETE SET NULL,
  dari_handle TEXT NOT NULL,
  ke INTEGER REFERENCES akun(id) ON DELETE CASCADE,
  jenis TEXT NOT NULL,
  teks TEXT NOT NULL,
  balas_ke INTEGER,
  waktu INTEGER NOT NULL,
  diubah INTEGER NOT NULL DEFAULT 0,
  dihapus INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX pesan_ruang ON pesan(ruang, id);
CREATE INDEX pesan_pribadi ON pesan(dari, ke, id);
CREATE TABLE reaksi (
  pesan INTEGER NOT NULL REFERENCES pesan(id) ON DELETE CASCADE,
  siapa TEXT NOT NULL,
  kunci TEXT NOT NULL,
  PRIMARY KEY (pesan, siapa, kunci)
);
CREATE TABLE baca (
  akun INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  kawan INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  sampai INTEGER NOT NULL,
  PRIMARY KEY (akun, kawan)
);
CREATE TABLE notif (
  id INTEGER PRIMARY KEY,
  akun INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  jenis TEXT NOT NULL,
  judul TEXT NOT NULL,
  isi TEXT NOT NULL,
  tujuan_jenis TEXT NOT NULL DEFAULT '',
  tujuan TEXT NOT NULL DEFAULT '',
  dari TEXT NOT NULL DEFAULT '',
  waktu INTEGER NOT NULL,
  dibaca INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX notif_akun ON notif(akun, id);
";

/// Notifikasi per akun yang disimpan paling banyak.
const NOTIF_SIMPAN: i64 = 500;

#[derive(Clone, Debug)]
pub struct Ruang {
    pub id: i64,
    pub nama: String,
    pub topik: String,
    pub motd: String,
    pub kategori: String,
    pub maks: i64,
    /// Hash Argon2id sandi ruang; kosong = tanpa sandi.
    pub kunci: String,
    pub sementara: bool,
    pub pemilik: Option<i64>,
    pub dibuat: i64,
}

pub struct RuangBaru<'a> {
    pub nama: &'a str,
    pub topik: &'a str,
    pub kategori: &'a str,
    pub maks: i64,
    pub kunci: &'a str,
    pub sementara: bool,
    pub pemilik: i64,
    pub waktu: i64,
}

#[derive(Clone, Debug)]
pub struct Pesan {
    pub id: i64,
    /// Ruang tujuan; `None` = pesan pribadi.
    pub ruang: Option<i64>,
    /// Akun pengirim; `None` = tamu atau sistem.
    pub dari: Option<i64>,
    pub dari_handle: String,
    /// Akun penerima pesan pribadi.
    pub ke: Option<i64>,
    /// `teks`, `aksi`, `colek`, `gabung`, `pergi`, `sistem`.
    pub jenis: String,
    pub teks: String,
    pub balas_ke: Option<i64>,
    /// Waktu kirim (milidetik Unix).
    pub waktu: i64,
    /// Waktu ubah terakhir (milidetik Unix); 0 = belum pernah diubah.
    pub diubah: i64,
    pub dihapus: bool,
}

pub struct PesanBaru<'a> {
    pub ruang: Option<i64>,
    pub dari: Option<i64>,
    pub dari_handle: &'a str,
    pub ke: Option<i64>,
    pub jenis: &'a str,
    pub teks: &'a str,
    pub balas_ke: Option<i64>,
    pub waktu: i64,
}

#[derive(Clone, Debug, serde::Serialize)]
pub struct Notif {
    pub id: i64,
    pub jenis: String,
    pub judul: String,
    pub isi: String,
    pub tujuan_jenis: String,
    pub tujuan: String,
    pub dari: String,
    pub waktu: i64,
    pub dibaca: bool,
}

pub struct NotifBaru<'a> {
    pub jenis: &'a str,
    pub judul: &'a str,
    pub isi: &'a str,
    pub tujuan_jenis: &'a str,
    pub tujuan: &'a str,
    pub dari: &'a str,
    pub waktu: i64,
}

const KOLOM_RUANG: &str =
    "id, nama, topik, motd, kategori, maks, kunci, sementara, pemilik, dibuat";
const KOLOM_PESAN: &str =
    "id, ruang, dari, dari_handle, ke, jenis, teks, balas_ke, waktu, diubah, dihapus";
const KOLOM_NOTIF: &str = "id, jenis, judul, isi, tujuan_jenis, tujuan, dari, waktu, dibaca";

fn baris_ruang(r: &rusqlite::Row<'_>) -> rusqlite::Result<Ruang> {
    Ok(Ruang {
        id: r.get(0)?,
        nama: r.get(1)?,
        topik: r.get(2)?,
        motd: r.get(3)?,
        kategori: r.get(4)?,
        maks: r.get(5)?,
        kunci: r.get(6)?,
        sementara: r.get(7)?,
        pemilik: r.get(8)?,
        dibuat: r.get(9)?,
    })
}

fn baris_pesan(r: &rusqlite::Row<'_>) -> rusqlite::Result<Pesan> {
    Ok(Pesan {
        id: r.get(0)?,
        ruang: r.get(1)?,
        dari: r.get(2)?,
        dari_handle: r.get(3)?,
        ke: r.get(4)?,
        jenis: r.get(5)?,
        teks: r.get(6)?,
        balas_ke: r.get(7)?,
        waktu: r.get(8)?,
        diubah: r.get(9)?,
        dihapus: r.get(10)?,
    })
}

fn baris_notif(r: &rusqlite::Row<'_>) -> rusqlite::Result<Notif> {
    Ok(Notif {
        id: r.get(0)?,
        jenis: r.get(1)?,
        judul: r.get(2)?,
        isi: r.get(3)?,
        tujuan_jenis: r.get(4)?,
        tujuan: r.get(5)?,
        dari: r.get(6)?,
        waktu: r.get(7)?,
        dibaca: r.get(8)?,
    })
}

impl Db {
    /// Buat ruang awal bila tabel ruang kosong. Hasil: jumlah ruang yang dibuat.
    pub fn ruang_isi_awal(&self, waktu: i64) -> rusqlite::Result<usize> {
        let c = self.kunci();
        let ada: i64 = c.query_row("SELECT COUNT(*) FROM ruang", [], |r| r.get(0))?;
        if ada > 0 {
            return Ok(0);
        }
        for (nama, kategori, topik) in RUANG_AWAL {
            let motd = format!("Selamat datang di {nama}. Jaga obrolan tetap sopan.");
            c.execute(
                "INSERT INTO ruang (nama, topik, motd, kategori, dibuat) VALUES (?1, ?2, ?3, ?4, ?5)",
                params![nama, topik, motd, kategori, waktu],
            )?;
        }
        Ok(RUANG_AWAL.len())
    }

    pub fn ruang_daftar(&self) -> rusqlite::Result<Vec<Ruang>> {
        let c = self.kunci();
        let mut q = c.prepare(&format!(
            "SELECT {KOLOM_RUANG} FROM ruang ORDER BY nama COLLATE NOCASE"
        ))?;
        q.query_map([], baris_ruang)?.collect()
    }

    pub fn ruang_id(&self, id: i64) -> rusqlite::Result<Option<Ruang>> {
        self.kunci()
            .query_row(
                &format!("SELECT {KOLOM_RUANG} FROM ruang WHERE id = ?1"),
                [id],
                baris_ruang,
            )
            .optional()
    }

    /// Ruang dengan nama itu (lengkap dengan `#`, tanpa beda huruf besar/kecil).
    pub fn ruang_nama(&self, nama: &str) -> rusqlite::Result<Option<Ruang>> {
        self.kunci()
            .query_row(
                &format!("SELECT {KOLOM_RUANG} FROM ruang WHERE nama = ?1"),
                [nama],
                baris_ruang,
            )
            .optional()
    }

    /// Ruang baru; `None` bila nama sudah dipakai.
    pub fn ruang_buat(&self, b: &RuangBaru<'_>) -> rusqlite::Result<Option<Ruang>> {
        let c = self.kunci();
        let motd = format!("Selamat datang di {}.", b.nama);
        let hasil = c.execute(
            "INSERT INTO ruang (nama, topik, motd, kategori, maks, kunci, sementara, pemilik, dibuat)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)",
            params![b.nama, b.topik, motd, b.kategori, b.maks, b.kunci, b.sementara, b.pemilik, b.waktu],
        );
        match hasil {
            Ok(_) => {}
            Err(rusqlite::Error::SqliteFailure(e, _))
                if e.code == rusqlite::ErrorCode::ConstraintViolation =>
            {
                return Ok(None);
            }
            Err(e) => return Err(e),
        }
        let id = c.last_insert_rowid();
        drop(c);
        self.ruang_id(id)
    }

    /// Simpan topik, MOTD, batas penghuni, dan sandi ruang.
    pub fn ruang_simpan(&self, r: &Ruang) -> rusqlite::Result<()> {
        self.kunci().execute(
            "UPDATE ruang SET topik = ?2, motd = ?3, maks = ?4, kunci = ?5 WHERE id = ?1",
            params![r.id, r.topik, r.motd, r.maks, r.kunci],
        )?;
        Ok(())
    }

    pub fn ruang_hapus(&self, id: i64) -> rusqlite::Result<bool> {
        Ok(self
            .kunci()
            .execute("DELETE FROM ruang WHERE id = ?1", [id])?
            > 0)
    }

    /// Jadikan atau cabut mod. Hasil: ada perubahan.
    pub fn mod_atur(&self, ruang: i64, akun: i64, nyala: bool) -> rusqlite::Result<bool> {
        let c = self.kunci();
        let n = if nyala {
            c.execute(
                "INSERT OR IGNORE INTO ruang_mod (ruang, akun) VALUES (?1, ?2)",
                params![ruang, akun],
            )?
        } else {
            c.execute(
                "DELETE FROM ruang_mod WHERE ruang = ?1 AND akun = ?2",
                params![ruang, akun],
            )?
        };
        Ok(n > 0)
    }

    pub fn mod_ada(&self, ruang: i64, akun: i64) -> rusqlite::Result<bool> {
        self.kunci().query_row(
            "SELECT EXISTS(SELECT 1 FROM ruang_mod WHERE ruang = ?1 AND akun = ?2)",
            params![ruang, akun],
            |r| r.get(0),
        )
    }

    /// Larang `akun` masuk `ruang` sampai `sampai` (detik Unix; 0 = selamanya).
    pub fn ban_atur(&self, ruang: i64, akun: i64, sampai: i64, oleh: &str) -> rusqlite::Result<()> {
        self.kunci().execute(
            "INSERT OR REPLACE INTO ruang_ban (ruang, akun, sampai, oleh) VALUES (?1, ?2, ?3, ?4)",
            params![ruang, akun, sampai, oleh],
        )?;
        Ok(())
    }

    pub fn ban_hapus(&self, ruang: i64, akun: i64) -> rusqlite::Result<bool> {
        Ok(self.kunci().execute(
            "DELETE FROM ruang_ban WHERE ruang = ?1 AND akun = ?2",
            params![ruang, akun],
        )? > 0)
    }

    /// Larangan yang masih berlaku (nilai `sampai`). Larangan yang sudah lewat dihapus lebih dulu.
    pub fn ban_aktif(&self, ruang: i64, akun: i64, sekarang: i64) -> rusqlite::Result<Option<i64>> {
        let c = self.kunci();
        c.execute(
            "DELETE FROM ruang_ban WHERE sampai > 0 AND sampai <= ?1",
            [sekarang],
        )?;
        c.query_row(
            "SELECT sampai FROM ruang_ban WHERE ruang = ?1 AND akun = ?2",
            params![ruang, akun],
            |r| r.get(0),
        )
        .optional()
    }

    pub fn pesan_simpan(&self, b: &PesanBaru<'_>) -> rusqlite::Result<Pesan> {
        let c = self.kunci();
        c.execute(
            "INSERT INTO pesan (ruang, dari, dari_handle, ke, jenis, teks, balas_ke, waktu)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                b.ruang,
                b.dari,
                b.dari_handle,
                b.ke,
                b.jenis,
                b.teks,
                b.balas_ke,
                b.waktu
            ],
        )?;
        Ok(Pesan {
            id: c.last_insert_rowid(),
            ruang: b.ruang,
            dari: b.dari,
            dari_handle: b.dari_handle.to_string(),
            ke: b.ke,
            jenis: b.jenis.to_string(),
            teks: b.teks.to_string(),
            balas_ke: b.balas_ke,
            waktu: b.waktu,
            diubah: 0,
            dihapus: false,
        })
    }

    pub fn pesan_id(&self, id: i64) -> rusqlite::Result<Option<Pesan>> {
        self.kunci()
            .query_row(
                &format!("SELECT {KOLOM_PESAN} FROM pesan WHERE id = ?1"),
                [id],
                baris_pesan,
            )
            .optional()
    }

    pub fn pesan_ubah(&self, id: i64, teks: &str, waktu: i64) -> rusqlite::Result<bool> {
        Ok(self.kunci().execute(
            "UPDATE pesan SET teks = ?2, diubah = ?3 WHERE id = ?1 AND dihapus = 0",
            params![id, teks, waktu],
        )? > 0)
    }

    /// Tandai pesan dihapus (isi dikosongkan; baris tetap agar balasan dan riwayat tetap berurutan).
    pub fn pesan_hapus(&self, id: i64, waktu: i64) -> rusqlite::Result<bool> {
        Ok(self.kunci().execute(
            "UPDATE pesan SET teks = '', dihapus = 1, diubah = ?2 WHERE id = ?1 AND dihapus = 0",
            params![id, waktu],
        )? > 0)
    }

    /// Paling banyak `jumlah` pesan ruang sebelum id `sebelum`, urut lama ke baru.
    pub fn riwayat_ruang(
        &self,
        ruang: i64,
        sebelum: i64,
        jumlah: i64,
    ) -> rusqlite::Result<Vec<Pesan>> {
        let c = self.kunci();
        let mut q = c.prepare(&format!(
            "SELECT {KOLOM_PESAN} FROM pesan WHERE ruang = ?1 AND id < ?2 ORDER BY id DESC LIMIT ?3"
        ))?;
        let mut v: Vec<Pesan> = q
            .query_map(params![ruang, sebelum, jumlah], baris_pesan)?
            .collect::<Result<_, _>>()?;
        v.reverse();
        Ok(v)
    }

    /// Paling banyak `jumlah` pesan pribadi antara `a` dan `b` sebelum id `sebelum`, urut lama ke baru.
    pub fn riwayat_pribadi(
        &self,
        a: i64,
        b: i64,
        sebelum: i64,
        jumlah: i64,
    ) -> rusqlite::Result<Vec<Pesan>> {
        let c = self.kunci();
        let mut q = c.prepare(&format!(
            "SELECT {KOLOM_PESAN} FROM pesan
             WHERE ruang IS NULL AND ((dari = ?1 AND ke = ?2) OR (dari = ?2 AND ke = ?1)) AND id < ?3
             ORDER BY id DESC LIMIT ?4"
        ))?;
        let mut v: Vec<Pesan> = q
            .query_map(params![a, b, sebelum, jumlah], baris_pesan)?
            .collect::<Result<_, _>>()?;
        v.reverse();
        Ok(v)
    }

    /// Id pesan pribadi terakhir dari `dari` untuk `ke` (0 bila tidak ada).
    pub fn pesan_terakhir_dari(&self, dari: i64, ke: i64) -> rusqlite::Result<i64> {
        self.kunci().query_row(
            "SELECT COALESCE(MAX(id), 0) FROM pesan WHERE ruang IS NULL AND dari = ?1 AND ke = ?2",
            params![dari, ke],
            |r| r.get(0),
        )
    }

    /// Nyalakan atau matikan reaksi `kunci` dari `siapa` (handle). Hasil: ada perubahan.
    pub fn reaksi_atur(
        &self,
        pesan: i64,
        siapa: &str,
        kunci: &str,
        nyala: bool,
    ) -> rusqlite::Result<bool> {
        let c = self.kunci();
        let n = if nyala {
            c.execute(
                "INSERT OR IGNORE INTO reaksi (pesan, siapa, kunci) VALUES (?1, ?2, ?3)",
                params![pesan, siapa, kunci],
            )?
        } else {
            c.execute(
                "DELETE FROM reaksi WHERE pesan = ?1 AND siapa = ?2 AND kunci = ?3",
                params![pesan, siapa, kunci],
            )?
        };
        Ok(n > 0)
    }

    /// Reaksi untuk pesan-pesan `ids`: id -> (kunci -> handle, urut waktu reaksi). Pesan tanpa reaksi tidak ada di peta.
    pub fn reaksi_untuk(
        &self,
        ids: &[i64],
    ) -> rusqlite::Result<HashMap<i64, BTreeMap<String, Vec<String>>>> {
        let c = self.kunci();
        let mut q = c.prepare("SELECT kunci, siapa FROM reaksi WHERE pesan = ?1 ORDER BY rowid")?;
        let mut hasil = HashMap::new();
        for id in ids {
            let mut peta: BTreeMap<String, Vec<String>> = BTreeMap::new();
            for baris in q.query_map([id], |r| {
                Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?))
            })? {
                let (kunci, siapa) = baris?;
                peta.entry(kunci).or_default().push(siapa);
            }
            if !peta.is_empty() {
                hasil.insert(*id, peta);
            }
        }
        Ok(hasil)
    }

    /// `akun` sudah membaca pesan pribadi dari `kawan` sampai id `sampai` (tidak pernah mundur).
    pub fn baca_atur(&self, akun: i64, kawan: i64, sampai: i64) -> rusqlite::Result<()> {
        self.kunci().execute(
            "INSERT INTO baca (akun, kawan, sampai) VALUES (?1, ?2, ?3)
             ON CONFLICT(akun, kawan) DO UPDATE SET sampai = MAX(sampai, excluded.sampai)",
            params![akun, kawan, sampai],
        )?;
        Ok(())
    }

    /// Sampai id berapa `akun` sudah membaca pesan dari `kawan` (0 bila belum).
    pub fn baca_sampai(&self, akun: i64, kawan: i64) -> rusqlite::Result<i64> {
        Ok(self
            .kunci()
            .query_row(
                "SELECT sampai FROM baca WHERE akun = ?1 AND kawan = ?2",
                params![akun, kawan],
                |r| r.get(0),
            )
            .optional()?
            .unwrap_or(0))
    }

    /// Notifikasi baru untuk `akun`; yang lebih lama dari 500 terakhir dibuang.
    pub fn notif_buat(&self, akun: i64, b: &NotifBaru<'_>) -> rusqlite::Result<Notif> {
        let c = self.kunci();
        c.execute(
            "INSERT INTO notif (akun, jenis, judul, isi, tujuan_jenis, tujuan, dari, waktu)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                akun,
                b.jenis,
                b.judul,
                b.isi,
                b.tujuan_jenis,
                b.tujuan,
                b.dari,
                b.waktu
            ],
        )?;
        let id = c.last_insert_rowid();
        c.execute(
            "DELETE FROM notif WHERE akun = ?1
               AND id <= (SELECT id FROM notif WHERE akun = ?1 ORDER BY id DESC LIMIT 1 OFFSET ?2)",
            params![akun, NOTIF_SIMPAN],
        )?;
        Ok(Notif {
            id,
            jenis: b.jenis.to_string(),
            judul: b.judul.to_string(),
            isi: b.isi.to_string(),
            tujuan_jenis: b.tujuan_jenis.to_string(),
            tujuan: b.tujuan.to_string(),
            dari: b.dari.to_string(),
            waktu: b.waktu,
            dibaca: false,
        })
    }

    /// Paling banyak `jumlah` notifikasi terbaru `akun`, urut baru ke lama.
    pub fn notif_daftar(&self, akun: i64, jumlah: i64) -> rusqlite::Result<Vec<Notif>> {
        let c = self.kunci();
        let mut q = c.prepare(&format!(
            "SELECT {KOLOM_NOTIF} FROM notif WHERE akun = ?1 ORDER BY id DESC LIMIT ?2"
        ))?;
        q.query_map(params![akun, jumlah], baris_notif)?.collect()
    }

    pub fn notif_belum(&self, akun: i64) -> rusqlite::Result<i64> {
        self.kunci().query_row(
            "SELECT COUNT(*) FROM notif WHERE akun = ?1 AND dibaca = 0",
            [akun],
            |r| r.get(0),
        )
    }

    pub fn notif_baca_id(&self, akun: i64, id: i64) -> rusqlite::Result<usize> {
        self.kunci().execute(
            "UPDATE notif SET dibaca = 1 WHERE akun = ?1 AND id = ?2 AND dibaca = 0",
            params![akun, id],
        )
    }

    pub fn notif_baca_tujuan(
        &self,
        akun: i64,
        tujuan_jenis: &str,
        tujuan: &str,
    ) -> rusqlite::Result<usize> {
        self.kunci().execute(
            "UPDATE notif SET dibaca = 1
             WHERE akun = ?1 AND tujuan_jenis = ?2 AND tujuan = ?3 COLLATE NOCASE AND dibaca = 0",
            params![akun, tujuan_jenis, tujuan],
        )
    }

    pub fn notif_baca_semua(&self, akun: i64) -> rusqlite::Result<usize> {
        self.kunci().execute(
            "UPDATE notif SET dibaca = 1 WHERE akun = ?1 AND dibaca = 0",
            [akun],
        )
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::AkunBaru;

    fn akun(db: &Db, h: &str) -> i64 {
        let b = AkunBaru {
            handle: h.into(),
            nama: String::new(),
            kota: String::new(),
            minat: String::new(),
            warna: String::new(),
        };
        db.daftar(&b, "h", 1).unwrap().unwrap().id
    }

    fn pesan<'a>(
        ruang: Option<i64>,
        dari: i64,
        h: &'a str,
        ke: Option<i64>,
        teks: &'a str,
    ) -> PesanBaru<'a> {
        PesanBaru {
            ruang,
            dari: Some(dari),
            dari_handle: h,
            ke,
            jenis: "teks",
            teks,
            balas_ke: None,
            waktu: 1,
        }
    }

    #[test]
    fn ruang_awal_buat_dan_moderasi() {
        let db = Db::memori().unwrap();
        assert_eq!(db.ruang_isi_awal(1).unwrap(), 6);
        assert_eq!(db.ruang_isi_awal(2).unwrap(), 0, "hanya bila kosong");
        let lobi = db.ruang_nama("#lobi-nusantara").unwrap().unwrap();
        assert_eq!(
            (lobi.kategori.as_str(), lobi.maks, lobi.pemilik),
            ("Ngobrol Santai", 50, None)
        );
        let a = akun(&db, "Ratu");
        let b = akun(&db, "Budi");
        let baru = RuangBaru {
            nama: "#Uji",
            topik: "t",
            kategori: "Minat & Hobi",
            maks: 5,
            kunci: "hash",
            sementara: true,
            pemilik: a,
            waktu: 3,
        };
        let r = db.ruang_buat(&baru).unwrap().unwrap();
        assert_eq!(
            (r.pemilik, r.sementara, r.kunci.as_str()),
            (Some(a), true, "hash")
        );
        assert!(
            db.ruang_buat(&RuangBaru {
                nama: "#uji",
                ..baru
            })
            .unwrap()
            .is_none(),
            "nama unik"
        );
        assert!(db.mod_atur(r.id, b, true).unwrap());
        assert!(!db.mod_atur(r.id, b, true).unwrap());
        assert!(db.mod_ada(r.id, b).unwrap());
        db.ban_atur(r.id, b, 100, "Ratu").unwrap();
        assert_eq!(db.ban_aktif(r.id, b, 50).unwrap(), Some(100));
        assert_eq!(
            db.ban_aktif(r.id, b, 100).unwrap(),
            None,
            "larangan lewat waktu dihapus"
        );
        db.ban_atur(r.id, b, 0, "Ratu").unwrap();
        assert_eq!(
            db.ban_aktif(r.id, b, 1_000_000).unwrap(),
            Some(0),
            "0 = selamanya"
        );
        assert!(db.ban_hapus(r.id, b).unwrap());
        let mut r2 = r.clone();
        r2.topik = "baru".into();
        r2.kunci = String::new();
        db.ruang_simpan(&r2).unwrap();
        let r3 = db.ruang_id(r.id).unwrap().unwrap();
        assert_eq!((r3.topik.as_str(), r3.kunci.as_str()), ("baru", ""));
        assert_eq!(db.ruang_daftar().unwrap().len(), 7);
        assert!(db.ruang_hapus(r.id).unwrap());
        assert!(db.ruang_id(r.id).unwrap().is_none());
    }

    #[test]
    fn pesan_riwayat_reaksi_dan_baca() {
        let db = Db::memori().unwrap();
        db.ruang_isi_awal(1).unwrap();
        let lobi = db.ruang_nama("#Lobi-Nusantara").unwrap().unwrap().id;
        let a = akun(&db, "Ratu");
        let b = akun(&db, "Budi");
        let ids: Vec<i64> = (0..5)
            .map(|i| {
                db.pesan_simpan(&pesan(Some(lobi), a, "Ratu", None, &format!("r{i}")))
                    .unwrap()
                    .id
            })
            .collect();
        let h = db.riwayat_ruang(lobi, i64::MAX, 3).unwrap();
        assert_eq!(
            h.iter().map(|p| p.teks.as_str()).collect::<Vec<_>>(),
            ["r2", "r3", "r4"]
        );
        let h = db.riwayat_ruang(lobi, ids[2], 10).unwrap();
        assert_eq!(
            h.iter().map(|p| p.teks.as_str()).collect::<Vec<_>>(),
            ["r0", "r1"]
        );
        let p1 = db
            .pesan_simpan(&pesan(None, a, "Ratu", Some(b), "halo"))
            .unwrap();
        let p2 = db
            .pesan_simpan(&pesan(None, b, "Budi", Some(a), "hai"))
            .unwrap();
        assert_eq!(db.riwayat_pribadi(b, a, i64::MAX, 10).unwrap().len(), 2);
        assert!(
            db.riwayat_ruang(lobi, i64::MAX, 100)
                .unwrap()
                .iter()
                .all(|p| p.ruang == Some(lobi))
        );
        assert_eq!(db.pesan_terakhir_dari(a, b).unwrap(), p1.id);
        assert_eq!(db.pesan_terakhir_dari(b, a).unwrap(), p2.id);
        db.baca_atur(b, a, p1.id).unwrap();
        db.baca_atur(b, a, p1.id - 1).unwrap();
        assert_eq!(
            db.baca_sampai(b, a).unwrap(),
            p1.id,
            "tanda baca tidak mundur"
        );
        assert_eq!(db.baca_sampai(a, b).unwrap(), 0);
        assert!(db.reaksi_atur(p1.id, "Budi", "heart", true).unwrap());
        assert!(!db.reaksi_atur(p1.id, "Budi", "heart", true).unwrap());
        assert!(db.reaksi_atur(p1.id, "Ratu", "heart", true).unwrap());
        assert!(db.reaksi_atur(p1.id, "Ratu", "fire", true).unwrap());
        let rk = db.reaksi_untuk(&[p1.id, p2.id]).unwrap();
        assert_eq!(rk[&p1.id]["heart"], ["Budi", "Ratu"]);
        assert!(!rk.contains_key(&p2.id));
        assert!(db.reaksi_atur(p1.id, "Ratu", "fire", false).unwrap());
        assert!(db.pesan_ubah(p1.id, "halo lagi", 9).unwrap());
        let x = db.pesan_id(p1.id).unwrap().unwrap();
        assert_eq!((x.teks.as_str(), x.diubah), ("halo lagi", 9));
        assert!(db.pesan_hapus(p1.id, 10).unwrap());
        assert!(!db.pesan_hapus(p1.id, 11).unwrap());
        assert!(
            !db.pesan_ubah(p1.id, "x", 12).unwrap(),
            "pesan terhapus tidak bisa diubah"
        );
        let x = db.pesan_id(p1.id).unwrap().unwrap();
        assert!(x.dihapus && x.teks.is_empty());
    }

    #[test]
    fn notifikasi_dan_batas_simpan() {
        let db = Db::memori().unwrap();
        let a = akun(&db, "Ratu");
        let n = |isi: &str, tj: &'static str, t: &'static str| NotifBaru {
            jenis: "pm",
            judul: "Pesan pribadi",
            isi: "x",
            tujuan_jenis: tj,
            tujuan: t,
            dari: "Budi",
            waktu: isi.len() as i64,
        };
        for _ in 0..3 {
            db.notif_buat(a, &n("a", "pribadi", "Budi")).unwrap();
        }
        let x = db.notif_buat(a, &n("b", "ruang", "1")).unwrap();
        assert_eq!(db.notif_belum(a).unwrap(), 4);
        assert_eq!(db.notif_daftar(a, 2).unwrap()[0].id, x.id, "terbaru dulu");
        assert_eq!(db.notif_baca_tujuan(a, "pribadi", "budi").unwrap(), 3);
        assert_eq!(db.notif_baca_id(a, x.id).unwrap(), 1);
        assert_eq!(db.notif_belum(a).unwrap(), 0);
        for _ in 0..(NOTIF_SIMPAN + 10) {
            db.notif_buat(a, &n("c", "ruang", "1")).unwrap();
        }
        assert_eq!(
            db.notif_daftar(a, 10_000).unwrap().len() as i64,
            NOTIF_SIMPAN
        );
        assert_eq!(db.notif_baca_semua(a).unwrap() as i64, NOTIF_SIMPAN);
    }
}
