//! Penyimpanan SQLite NusaChat (protokol bagian 11). Skema bernomor lewat `PRAGMA user_version`:
//! 1 (Q202b) `akun`, `sesi`; 2 (Q202c1) kolom `akun.status`, tabel `kontak`, `permintaan`, `blokir`;
//! 3 (Q202c2) `ruang`, `ruang_mod`, `ruang_ban`, `pesan`, `reaksi`, `baca`, `notif` (modul `db_ruang`).

use std::path::Path;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use rusqlite::{Connection, OptionalExtension, params};

/// Versi skema yang ditulis program ini.
pub const VERSI_SKEMA: i64 = 3;

const SKEMA_1: &str = "
CREATE TABLE IF NOT EXISTS akun (
  id INTEGER PRIMARY KEY,
  handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
  sandi TEXT NOT NULL,
  nama TEXT NOT NULL DEFAULT '',
  kota TEXT NOT NULL DEFAULT '',
  minat TEXT NOT NULL DEFAULT '',
  warna TEXT NOT NULL DEFAULT '',
  pesan_status TEXT NOT NULL DEFAULT '',
  admin INTEGER NOT NULL DEFAULT 0,
  dibuat INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sesi (
  sidik TEXT PRIMARY KEY,
  akun INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  dibuat INTEGER NOT NULL,
  kedaluwarsa INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sesi_akun ON sesi(akun);
";

const SKEMA_2: &str = "
ALTER TABLE akun ADD COLUMN status TEXT NOT NULL DEFAULT 'online';
CREATE TABLE kontak (
  pemilik INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  teman INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  grup TEXT NOT NULL,
  catatan TEXT NOT NULL DEFAULT '',
  dibuat INTEGER NOT NULL,
  PRIMARY KEY (pemilik, teman)
);
CREATE INDEX kontak_teman ON kontak(teman);
CREATE TABLE permintaan (
  dari INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  ke INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  salam TEXT NOT NULL DEFAULT '',
  grup TEXT NOT NULL,
  waktu INTEGER NOT NULL,
  PRIMARY KEY (dari, ke)
);
CREATE INDEX permintaan_ke ON permintaan(ke);
CREATE TABLE blokir (
  pemilik INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  sasaran INTEGER NOT NULL REFERENCES akun(id) ON DELETE CASCADE,
  jenis TEXT NOT NULL CHECK (jenis IN ('abaikan', 'blokir')),
  waktu INTEGER NOT NULL,
  PRIMARY KEY (pemilik, sasaran, jenis)
);
";

const KOLOM_PROFIL: &str =
    "id, handle, nama, kota, minat, warna, pesan_status, admin, status, dibuat";

/// Profil yang dikirim ke klien (tanpa hash kata sandi). Tamu memakai `id` negatif dan tidak ada di database.
#[derive(Clone, Debug, serde::Serialize)]
pub struct Profil {
    pub id: i64,
    pub handle: String,
    pub nama: String,
    pub kota: String,
    pub minat: String,
    pub warna: String,
    pub pesan_status: String,
    pub admin: bool,
    /// Status kehadiran pilihan terakhir (`online`, `away`, `busy`, `invisible`).
    pub status: String,
    /// Waktu daftar (detik Unix); 0 untuk tamu.
    pub dibuat: i64,
    pub tamu: bool,
}

/// Isi pendaftaran yang sudah diperiksa.
pub struct AkunBaru {
    pub handle: String,
    pub nama: String,
    pub kota: String,
    pub minat: String,
    pub warna: String,
}

/// Satu kontak milik seseorang: profil teman + grup dan catatan pemilik.
#[derive(Clone, Debug)]
pub struct Kontak {
    pub profil: Profil,
    pub grup: String,
    pub catatan: String,
}

/// Permintaan pertemanan: profil pihak lain + salam, grup usulan pengirim, waktu.
#[derive(Clone, Debug)]
pub struct Permintaan {
    pub profil: Profil,
    pub salam: String,
    pub grup: String,
    pub waktu: i64,
}

pub struct Db(Mutex<Connection>);

fn baris_profil(r: &rusqlite::Row<'_>) -> rusqlite::Result<Profil> {
    Ok(Profil {
        id: r.get(0)?,
        handle: r.get(1)?,
        nama: r.get(2)?,
        kota: r.get(3)?,
        minat: r.get(4)?,
        warna: r.get(5)?,
        pesan_status: r.get(6)?,
        admin: r.get(7)?,
        status: r.get(8)?,
        dibuat: r.get(9)?,
        tamu: false,
    })
}

/// Kata cari untuk LIKE dengan ESCAPE '\'.
fn pola_like(kata: &str) -> String {
    let mut s = String::from("%");
    for c in kata.chars() {
        if matches!(c, '\\' | '%' | '_') {
            s.push('\\');
        }
        s.push(c);
    }
    s.push('%');
    s
}

impl Db {
    pub fn buka(path: &Path) -> Result<Self, String> {
        Self::siapkan(Connection::open(path).map_err(|e| e.to_string())?)
    }

    #[cfg(test)]
    pub fn memori() -> Result<Self, String> {
        Self::siapkan(Connection::open_in_memory().map_err(|e| e.to_string())?)
    }

    fn siapkan(c: Connection) -> Result<Self, String> {
        let e = |e: rusqlite::Error| e.to_string();
        c.busy_timeout(Duration::from_secs(5)).map_err(e)?;
        let _mode: String = c
            .query_row("PRAGMA journal_mode = WAL", [], |r| r.get(0))
            .map_err(e)?;
        c.execute_batch("PRAGMA foreign_keys = ON;").map_err(e)?;
        let versi: i64 = c
            .query_row("PRAGMA user_version", [], |r| r.get(0))
            .map_err(e)?;
        if versi > VERSI_SKEMA {
            return Err(format!(
                "skema database versi {versi} lebih baru dari program ini ({VERSI_SKEMA})"
            ));
        }
        if versi < 1 {
            // Database Q202b sudah punya tabel versi 1 tetapi user_version 0; IF NOT EXISTS membuatnya aman.
            c.execute_batch(SKEMA_1).map_err(e)?;
            c.execute_batch("PRAGMA user_version = 1;").map_err(e)?;
        }
        if versi < 2 {
            c.execute_batch(&format!(
                "BEGIN; {SKEMA_2} PRAGMA user_version = 2; COMMIT;"
            ))
            .map_err(e)?;
        }
        if versi < 3 {
            c.execute_batch(&format!(
                "BEGIN; {} PRAGMA user_version = 3; COMMIT;",
                crate::db_ruang::SKEMA_3
            ))
            .map_err(e)?;
        }
        Ok(Self(Mutex::new(c)))
    }

    pub(crate) fn kunci(&self) -> MutexGuard<'_, Connection> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }

    pub fn versi_skema(&self) -> rusqlite::Result<i64> {
        self.kunci()
            .query_row("PRAGMA user_version", [], |r| r.get(0))
    }

    pub fn jumlah_akun(&self) -> rusqlite::Result<i64> {
        self.kunci()
            .query_row("SELECT COUNT(*) FROM akun", [], |r| r.get(0))
    }

    /// Handle sudah dipakai akun (tanpa beda huruf besar/kecil).
    pub fn handle_ada(&self, handle: &str) -> rusqlite::Result<bool> {
        self.kunci().query_row(
            "SELECT EXISTS(SELECT 1 FROM akun WHERE handle = ?1)",
            [handle],
            |r| r.get(0),
        )
    }

    /// Akun baru; `None` bila handle sudah dipakai. Akun pertama menjadi admin.
    pub fn daftar(
        &self,
        b: &AkunBaru,
        sandi_hash: &str,
        sekarang: i64,
    ) -> rusqlite::Result<Option<Profil>> {
        let c = self.kunci();
        let hasil = c.execute(
            "INSERT INTO akun (handle, sandi, nama, kota, minat, warna, admin, dibuat)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, (SELECT COUNT(*) = 0 FROM akun), ?7)",
            params![
                b.handle, sandi_hash, b.nama, b.kota, b.minat, b.warna, sekarang
            ],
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
        self.profil(id)
    }

    pub fn profil(&self, id: i64) -> rusqlite::Result<Option<Profil>> {
        self.kunci()
            .query_row(
                &format!("SELECT {KOLOM_PROFIL} FROM akun WHERE id = ?1"),
                [id],
                baris_profil,
            )
            .optional()
    }

    /// Profil dari handle (tanpa `@`, tanpa beda huruf besar/kecil).
    pub fn profil_handle(&self, handle: &str) -> rusqlite::Result<Option<Profil>> {
        self.kunci()
            .query_row(
                &format!("SELECT {KOLOM_PROFIL} FROM akun WHERE handle = ?1"),
                [handle],
                baris_profil,
            )
            .optional()
    }

    /// (id, hash sandi) akun dengan handle itu.
    pub fn sandi_akun(&self, handle: &str) -> rusqlite::Result<Option<(i64, String)>> {
        self.kunci()
            .query_row(
                "SELECT id, sandi FROM akun WHERE handle = ?1",
                [handle],
                |r| Ok((r.get(0)?, r.get(1)?)),
            )
            .optional()
    }

    /// Hash sandi akun `id`.
    pub fn sandi_id(&self, id: i64) -> rusqlite::Result<Option<String>> {
        self.kunci()
            .query_row("SELECT sandi FROM akun WHERE id = ?1", [id], |r| r.get(0))
            .optional()
    }

    /// Sandi baru; semua sesi lain akun itu dicabut (kecuali `sidik_tetap`). Hasil: jumlah sesi yang dicabut.
    pub fn sandi_ganti(
        &self,
        id: i64,
        sandi_hash: &str,
        sidik_tetap: &str,
    ) -> rusqlite::Result<usize> {
        let mut c = self.kunci();
        let tx = c.transaction()?;
        tx.execute(
            "UPDATE akun SET sandi = ?2 WHERE id = ?1",
            params![id, sandi_hash],
        )?;
        let n = tx.execute(
            "DELETE FROM sesi WHERE akun = ?1 AND sidik <> ?2",
            params![id, sidik_tetap],
        )?;
        tx.commit()?;
        Ok(n)
    }

    pub fn profil_ubah(&self, p: &Profil) -> rusqlite::Result<()> {
        self.kunci().execute(
            "UPDATE akun SET nama = ?2, kota = ?3, minat = ?4, warna = ?5, pesan_status = ?6 WHERE id = ?1",
            params![p.id, p.nama, p.kota, p.minat, p.warna, p.pesan_status],
        )?;
        Ok(())
    }

    pub fn status_simpan(&self, id: i64, status: &str, pesan_status: &str) -> rusqlite::Result<()> {
        self.kunci().execute(
            "UPDATE akun SET status = ?2, pesan_status = ?3 WHERE id = ?1",
            params![id, status, pesan_status],
        )?;
        Ok(())
    }

    pub fn sesi_baru(
        &self,
        sidik: &str,
        akun: i64,
        sekarang: i64,
        umur: i64,
    ) -> rusqlite::Result<()> {
        self.kunci().execute(
            "INSERT INTO sesi (sidik, akun, dibuat, kedaluwarsa) VALUES (?1, ?2, ?3, ?4)",
            params![sidik, akun, sekarang, sekarang + umur],
        )?;
        Ok(())
    }

    /// Akun pemilik sesi yang masih berlaku. Sesi kedaluwarsa dihapus lebih dulu.
    pub fn sesi_akun(&self, sidik: &str, sekarang: i64) -> rusqlite::Result<Option<i64>> {
        let c = self.kunci();
        c.execute("DELETE FROM sesi WHERE kedaluwarsa <= ?1", [sekarang])?;
        c.query_row("SELECT akun FROM sesi WHERE sidik = ?1", [sidik], |r| {
            r.get(0)
        })
        .optional()
    }

    pub fn sesi_hapus(&self, sidik: &str) -> rusqlite::Result<bool> {
        Ok(self
            .kunci()
            .execute("DELETE FROM sesi WHERE sidik = ?1", [sidik])?
            > 0)
    }

    // ---- kontak (Q202c1) ----

    pub fn kontak_daftar(&self, pemilik: i64) -> rusqlite::Result<Vec<Kontak>> {
        let c = self.kunci();
        let mut q = c.prepare(&format!(
            "SELECT {}, k.grup, k.catatan FROM kontak k JOIN akun a ON a.id = k.teman
             WHERE k.pemilik = ?1 ORDER BY a.handle COLLATE NOCASE",
            KOLOM_PROFIL
                .split(", ")
                .map(|k| format!("a.{k}"))
                .collect::<Vec<_>>()
                .join(", ")
        ))?;
        q.query_map([pemilik], |r| {
            Ok(Kontak {
                profil: baris_profil(r)?,
                grup: r.get(10)?,
                catatan: r.get(11)?,
            })
        })?
        .collect()
    }

    pub fn kontak_satu(&self, pemilik: i64, teman: i64) -> rusqlite::Result<Option<Kontak>> {
        Ok(self
            .kontak_daftar(pemilik)?
            .into_iter()
            .find(|k| k.profil.id == teman))
    }

    /// Akun yang menyimpan `teman` sebagai kontak (penerima kabar kehadiran `teman`).
    pub fn pemilik_kontak(&self, teman: i64) -> rusqlite::Result<Vec<i64>> {
        let c = self.kunci();
        let mut q = c.prepare("SELECT pemilik FROM kontak WHERE teman = ?1")?;
        q.query_map([teman], |r| r.get(0))?.collect()
    }

    pub fn berteman(&self, pemilik: i64, teman: i64) -> rusqlite::Result<bool> {
        self.kunci().query_row(
            "SELECT EXISTS(SELECT 1 FROM kontak WHERE pemilik = ?1 AND teman = ?2)",
            params![pemilik, teman],
            |r| r.get(0),
        )
    }

    /// Grup usulan bila ada permintaan `dari` -> `ke`.
    pub fn permintaan_ada(&self, dari: i64, ke: i64) -> rusqlite::Result<Option<String>> {
        self.kunci()
            .query_row(
                "SELECT grup FROM permintaan WHERE dari = ?1 AND ke = ?2",
                params![dari, ke],
                |r| r.get(0),
            )
            .optional()
    }

    pub fn permintaan_buat(
        &self,
        dari: i64,
        ke: i64,
        salam: &str,
        grup: &str,
        waktu: i64,
    ) -> rusqlite::Result<()> {
        self.kunci().execute(
            "INSERT OR REPLACE INTO permintaan (dari, ke, salam, grup, waktu) VALUES (?1, ?2, ?3, ?4, ?5)",
            params![dari, ke, salam, grup, waktu],
        )?;
        Ok(())
    }

    pub fn permintaan_hapus(&self, dari: i64, ke: i64) -> rusqlite::Result<bool> {
        Ok(self.kunci().execute(
            "DELETE FROM permintaan WHERE dari = ?1 AND ke = ?2",
            params![dari, ke],
        )? > 0)
    }

    /// Permintaan untuk `id` (masuk) atau dari `id` (keluar); profil = pihak lain.
    pub fn permintaan_daftar(&self, id: i64, masuk: bool) -> rusqlite::Result<Vec<Permintaan>> {
        let (saya, lain) = if masuk {
            ("ke", "dari")
        } else {
            ("dari", "ke")
        };
        let c = self.kunci();
        let mut q =
            c.prepare(&format!(
            "SELECT {}, p.salam, p.grup, p.waktu FROM permintaan p JOIN akun a ON a.id = p.{lain}
             WHERE p.{saya} = ?1 ORDER BY p.waktu",
            KOLOM_PROFIL.split(", ").map(|k| format!("a.{k}")).collect::<Vec<_>>().join(", ")
        ))?;
        q.query_map([id], |r| {
            Ok(Permintaan {
                profil: baris_profil(r)?,
                salam: r.get(10)?,
                grup: r.get(11)?,
                waktu: r.get(12)?,
            })
        })?
        .collect()
    }

    /// Jadikan `a` dan `b` saling berteman (dua baris kontak), hapus permintaan di kedua arah.
    pub fn jadikan_teman(
        &self,
        a: i64,
        grup_a: &str,
        b: i64,
        grup_b: &str,
        waktu: i64,
    ) -> rusqlite::Result<()> {
        let mut c = self.kunci();
        let tx = c.transaction()?;
        tx.execute(
            "INSERT OR IGNORE INTO kontak (pemilik, teman, grup, dibuat) VALUES (?1, ?2, ?3, ?4)",
            params![a, b, grup_a, waktu],
        )?;
        tx.execute(
            "INSERT OR IGNORE INTO kontak (pemilik, teman, grup, dibuat) VALUES (?1, ?2, ?3, ?4)",
            params![b, a, grup_b, waktu],
        )?;
        tx.execute(
            "DELETE FROM permintaan WHERE (dari = ?1 AND ke = ?2) OR (dari = ?2 AND ke = ?1)",
            params![a, b],
        )?;
        tx.commit()
    }

    /// Hapus pertemanan di kedua arah. `false` bila tidak berteman.
    pub fn hapus_teman(&self, a: i64, b: i64) -> rusqlite::Result<bool> {
        Ok(self.kunci().execute(
            "DELETE FROM kontak WHERE (pemilik = ?1 AND teman = ?2) OR (pemilik = ?2 AND teman = ?1)",
            params![a, b],
        )? > 0)
    }

    pub fn kontak_grup(&self, pemilik: i64, teman: i64, grup: &str) -> rusqlite::Result<bool> {
        Ok(self.kunci().execute(
            "UPDATE kontak SET grup = ?3 WHERE pemilik = ?1 AND teman = ?2",
            params![pemilik, teman, grup],
        )? > 0)
    }

    pub fn kontak_catatan(
        &self,
        pemilik: i64,
        teman: i64,
        catatan: &str,
    ) -> rusqlite::Result<bool> {
        Ok(self.kunci().execute(
            "UPDATE kontak SET catatan = ?3 WHERE pemilik = ?1 AND teman = ?2",
            params![pemilik, teman, catatan],
        )? > 0)
    }

    /// Nyalakan atau matikan `jenis` (`abaikan`/`blokir`) dari `pemilik` ke `sasaran`. Hasil: ada perubahan.
    /// Blokir menyala juga menghapus permintaan pertemanan di kedua arah.
    pub fn blokir_atur(
        &self,
        pemilik: i64,
        sasaran: i64,
        jenis: &str,
        nyala: bool,
        waktu: i64,
    ) -> rusqlite::Result<bool> {
        let mut c = self.kunci();
        let tx = c.transaction()?;
        let n = if nyala {
            tx.execute(
                "INSERT OR IGNORE INTO blokir (pemilik, sasaran, jenis, waktu) VALUES (?1, ?2, ?3, ?4)",
                params![pemilik, sasaran, jenis, waktu],
            )?
        } else {
            tx.execute(
                "DELETE FROM blokir WHERE pemilik = ?1 AND sasaran = ?2 AND jenis = ?3",
                params![pemilik, sasaran, jenis],
            )?
        };
        if nyala && jenis == "blokir" {
            tx.execute(
                "DELETE FROM permintaan WHERE (dari = ?1 AND ke = ?2) OR (dari = ?2 AND ke = ?1)",
                params![pemilik, sasaran],
            )?;
        }
        tx.commit()?;
        Ok(n > 0)
    }

    /// `pemilik` memblokir `sasaran`.
    pub fn diblokir(&self, pemilik: i64, sasaran: i64) -> rusqlite::Result<bool> {
        self.kunci().query_row(
            "SELECT EXISTS(SELECT 1 FROM blokir WHERE pemilik = ?1 AND sasaran = ?2 AND jenis = 'blokir')",
            params![pemilik, sasaran],
            |r| r.get(0),
        )
    }

    /// Handle yang di-`jenis` oleh `pemilik`, urut abjad.
    pub fn blokir_daftar(&self, pemilik: i64, jenis: &str) -> rusqlite::Result<Vec<String>> {
        let c = self.kunci();
        let mut q = c.prepare(
            "SELECT a.handle FROM blokir b JOIN akun a ON a.id = b.sasaran
             WHERE b.pemilik = ?1 AND b.jenis = ?2 ORDER BY a.handle COLLATE NOCASE",
        )?;
        q.query_map(params![pemilik, jenis], |r| r.get(0))?
            .collect()
    }

    /// Cari akun (handle, nama, kota, minat), paling banyak 20; tanpa `pengamat` sendiri dan tanpa akun yang memblokirnya.
    pub fn cari(&self, kata: &str, pengamat: i64) -> rusqlite::Result<Vec<Profil>> {
        let c = self.kunci();
        let mut q = c.prepare(&format!(
            "SELECT {KOLOM_PROFIL} FROM akun a
             WHERE a.id <> ?2
               AND (a.handle LIKE ?1 ESCAPE '\\' OR a.nama LIKE ?1 ESCAPE '\\'
                    OR a.kota LIKE ?1 ESCAPE '\\' OR a.minat LIKE ?1 ESCAPE '\\')
               AND NOT EXISTS (SELECT 1 FROM blokir b WHERE b.pemilik = a.id AND b.sasaran = ?2 AND b.jenis = 'blokir')
             ORDER BY a.handle COLLATE NOCASE LIMIT 20"
        ))?;
        q.query_map(params![pola_like(kata), pengamat], baris_profil)?
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn baru(handle: &str) -> AkunBaru {
        AkunBaru {
            handle: handle.into(),
            nama: "Nama".into(),
            kota: "Bandung".into(),
            minat: "Kopi".into(),
            warna: String::new(),
        }
    }

    #[test]
    fn daftar_admin_pertama_dan_handle_unik() {
        let db = Db::memori().unwrap();
        assert_eq!(db.versi_skema().unwrap(), VERSI_SKEMA);
        let a = db.daftar(&baru("Ratu"), "h", 1).unwrap().unwrap();
        assert!(a.admin);
        assert_eq!(
            (
                a.handle.as_str(),
                a.kota.as_str(),
                a.status.as_str(),
                a.dibuat
            ),
            ("Ratu", "Bandung", "online", 1)
        );
        let b = db.daftar(&baru("Budi"), "h", 2).unwrap().unwrap();
        assert!(!b.admin);
        assert!(db.daftar(&baru("ratu"), "h", 3).unwrap().is_none());
        assert!(db.handle_ada("RATU").unwrap());
        assert!(!db.handle_ada("Citra").unwrap());
        assert_eq!(db.jumlah_akun().unwrap(), 2);
        assert_eq!(db.sandi_akun("rAtU").unwrap().map(|x| x.0), Some(a.id));
        assert_eq!(db.profil_handle("budi").unwrap().map(|p| p.id), Some(b.id));
    }

    #[test]
    fn sesi_berlaku_kedaluwarsa_dan_dihapus() {
        let db = Db::memori().unwrap();
        let a = db.daftar(&baru("Ratu"), "h", 1).unwrap().unwrap();
        db.sesi_baru("s1", a.id, 100, 10).unwrap();
        db.sesi_baru("s2", a.id, 100, 1000).unwrap();
        assert_eq!(db.sesi_akun("s1", 105).unwrap(), Some(a.id));
        assert_eq!(db.sesi_akun("s1", 110).unwrap(), None);
        assert_eq!(db.sesi_akun("s2", 110).unwrap(), Some(a.id));
        assert!(db.sesi_hapus("s2").unwrap());
        assert!(!db.sesi_hapus("s2").unwrap());
        assert_eq!(db.sesi_akun("s2", 110).unwrap(), None);
        assert_eq!(db.sesi_akun("tidak-ada", 110).unwrap(), None);
    }

    #[test]
    fn sandi_ganti_mencabut_sesi_lain() {
        let db = Db::memori().unwrap();
        let a = db.daftar(&baru("Ratu"), "h1", 1).unwrap().unwrap();
        for s in ["s1", "s2", "s3"] {
            db.sesi_baru(s, a.id, 100, 1000).unwrap();
        }
        assert_eq!(db.sandi_ganti(a.id, "h2", "s2").unwrap(), 2);
        assert_eq!(db.sandi_id(a.id).unwrap().as_deref(), Some("h2"));
        assert_eq!(db.sesi_akun("s1", 110).unwrap(), None);
        assert_eq!(db.sesi_akun("s2", 110).unwrap(), Some(a.id));
    }

    #[test]
    fn permintaan_pertemanan_dan_kontak() {
        let db = Db::memori().unwrap();
        let a = db.daftar(&baru("Ratu"), "h", 1).unwrap().unwrap().id;
        let b = db.daftar(&baru("Budi"), "h", 2).unwrap().unwrap().id;
        db.permintaan_buat(a, b, "halo", "Rekan Kerja", 10).unwrap();
        assert_eq!(
            db.permintaan_ada(a, b).unwrap().as_deref(),
            Some("Rekan Kerja")
        );
        assert_eq!(db.permintaan_ada(b, a).unwrap(), None);
        let masuk = db.permintaan_daftar(b, true).unwrap();
        assert_eq!(
            (
                masuk.len(),
                masuk[0].profil.handle.as_str(),
                masuk[0].salam.as_str()
            ),
            (1, "Ratu", "halo")
        );
        assert_eq!(
            db.permintaan_daftar(a, false).unwrap()[0].profil.handle,
            "Budi"
        );
        db.jadikan_teman(b, "Keluarga", a, "Rekan Kerja", 20)
            .unwrap();
        assert!(db.berteman(a, b).unwrap() && db.berteman(b, a).unwrap());
        assert_eq!(db.permintaan_ada(a, b).unwrap(), None);
        assert_eq!(db.kontak_satu(b, a).unwrap().unwrap().grup, "Keluarga");
        assert_eq!(db.kontak_satu(a, b).unwrap().unwrap().grup, "Rekan Kerja");
        assert!(db.kontak_grup(a, b, "Teman Nongkrong").unwrap());
        assert!(db.kontak_catatan(a, b, "rekan lama").unwrap());
        let k = db.kontak_daftar(a).unwrap();
        assert_eq!(
            (k[0].grup.as_str(), k[0].catatan.as_str()),
            ("Teman Nongkrong", "rekan lama")
        );
        assert_eq!(db.pemilik_kontak(a).unwrap(), vec![b]);
        assert!(db.hapus_teman(a, b).unwrap());
        assert!(!db.berteman(a, b).unwrap() && !db.berteman(b, a).unwrap());
        assert!(!db.hapus_teman(a, b).unwrap());
    }

    #[test]
    fn blokir_abaikan_dan_cari() {
        let db = Db::memori().unwrap();
        let a = db.daftar(&baru("Ratu"), "h", 1).unwrap().unwrap().id;
        let b = db.daftar(&baru("Budi_Sby"), "h", 2).unwrap().unwrap().id;
        let c = db.daftar(&baru("Budiman"), "h", 3).unwrap().unwrap().id;
        db.permintaan_buat(a, b, "", "Keluarga", 1).unwrap();
        assert!(db.blokir_atur(b, a, "blokir", true, 5).unwrap());
        assert!(!db.blokir_atur(b, a, "blokir", true, 6).unwrap());
        assert!(db.diblokir(b, a).unwrap() && !db.diblokir(a, b).unwrap());
        assert_eq!(
            db.permintaan_ada(a, b).unwrap(),
            None,
            "blokir menghapus permintaan"
        );
        assert!(db.blokir_atur(a, c, "abaikan", true, 7).unwrap());
        assert!(!db.diblokir(a, c).unwrap(), "abaikan bukan blokir");
        assert_eq!(
            db.blokir_daftar(b, "blokir").unwrap(),
            vec!["Ratu".to_string()]
        );
        assert_eq!(
            db.blokir_daftar(a, "abaikan").unwrap(),
            vec!["Budiman".to_string()]
        );
        let hasil: Vec<String> = db
            .cari("budi", a)
            .unwrap()
            .into_iter()
            .map(|p| p.handle)
            .collect();
        assert_eq!(
            hasil,
            vec!["Budiman".to_string()],
            "Budi_Sby memblokir Ratu"
        );
        let hasil: Vec<String> = db
            .cari("i_s", c)
            .unwrap()
            .into_iter()
            .map(|p| p.handle)
            .collect();
        assert_eq!(
            hasil,
            vec!["Budi_Sby".to_string()],
            "_ di kata cari harfiah"
        );
        assert!(db.cari("%", a).unwrap().is_empty());
        assert!(db.blokir_atur(b, a, "blokir", false, 8).unwrap());
        assert!(!db.diblokir(b, a).unwrap());
    }

    #[test]
    fn database_q202b_dinaikkan_ke_versi_2() {
        let c = Connection::open_in_memory().unwrap();
        c.execute_batch(SKEMA_1).unwrap();
        c.execute(
            "INSERT INTO akun (handle, sandi, dibuat) VALUES ('Lama', 'h', 1)",
            [],
        )
        .unwrap();
        let db = Db::siapkan(c).unwrap();
        assert_eq!(db.versi_skema().unwrap(), VERSI_SKEMA);
        assert_eq!(db.profil_handle("lama").unwrap().unwrap().status, "online");
    }
}
