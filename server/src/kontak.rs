//! Kontak, permintaan pertemanan, kehadiran, blokir/abaikan, profil, cari, whois (protokol bagian 2-5; Q202c1).

use serde_json::{Value, json};

use crate::Aplikasi;
use crate::akun;
use crate::db::{Kontak, Permintaan, Profil};
use crate::hadir::STATUS;
use crate::ws::{Peta, Sambungan, Siapa, potong, teks};

/// Grup kontak (sama dengan antarmuka).
pub const GRUP: [&str; 3] = ["Keluarga", "Rekan Kerja", "Teman Nongkrong"];
const GRUP_BAWAAN: &str = "Teman Nongkrong";

/// Grup dari masukan; kosong = bawaan.
pub fn grup_sah(v: &str) -> Result<String, &'static str> {
    let v = v.trim();
    if v.is_empty() {
        return Ok(GRUP_BAWAAN.to_string());
    }
    GRUP.iter()
        .find(|g| **g == v)
        .map(|g| (*g).to_string())
        .ok_or("grup harus Keluarga, Rekan Kerja, atau Teman Nongkrong")
}

/// `sasaran` memblokir `pengamat` (hanya akun terdaftar yang bisa memblokir).
fn tertutup(app: &Aplikasi, pengamat: i64, sasaran: i64) -> bool {
    sasaran > 0 && pengamat > 0 && app.db.diblokir(sasaran, pengamat).unwrap_or(true)
}

/// Status `sasaran` seperti terlihat oleh `pengamat`: `offline` bila tidak tersambung, `invisible`, atau memblokir pengamat.
pub fn status_terlihat(app: &Aplikasi, pengamat: i64, sasaran: i64) -> String {
    if tertutup(app, pengamat, sasaran) {
        return "offline".into();
    }
    match app.hadir.status(sasaran) {
        Some(s) if s != "invisible" => s,
        _ => "offline".into(),
    }
}

/// Profil publik `p` seperti terlihat oleh `pengamat`.
pub fn publik(app: &Aplikasi, pengamat: i64, p: &Profil) -> Value {
    let status = status_terlihat(app, pengamat, p.id);
    let idle = if status == "offline" {
        0
    } else {
        app.hadir.idle_menit(p.id)
    };
    let pesan = if tertutup(app, pengamat, p.id) {
        ""
    } else {
        p.pesan_status.as_str()
    };
    json!({
        "handle": p.handle,
        "nama": p.nama,
        "kota": p.kota,
        "minat": p.minat,
        "warna": p.warna,
        "pesan_status": pesan,
        "status": status,
        "idle_menit": idle,
        "bergabung": p.dibuat,
        "tamu": p.tamu,
    })
}

fn kontak_json(app: &Aplikasi, pengamat: i64, k: &Kontak) -> Value {
    let mut v = publik(app, pengamat, &k.profil);
    v["grup"] = json!(k.grup);
    v["catatan"] = json!(k.catatan);
    v
}

fn permintaan_json(p: &Permintaan) -> Value {
    json!({
        "handle": p.profil.handle,
        "nama": p.profil.nama,
        "kota": p.profil.kota,
        "minat": p.profil.minat,
        "warna": p.profil.warna,
        "salam": p.salam,
        "grup": p.grup,
        "waktu": p.waktu,
    })
}

/// Keadaan awal akun `id` (protokol bagian 3, bagian kontak): kontak, permintaan masuk/keluar, blokir, abaikan.
pub fn keadaan(app: &Aplikasi, id: i64) -> Result<Value, String> {
    let e = |e: rusqlite::Error| e.to_string();
    let kontak: Vec<Value> = app
        .db
        .kontak_daftar(id)
        .map_err(e)?
        .iter()
        .map(|k| kontak_json(app, id, k))
        .collect();
    let masuk: Vec<Value> = app
        .db
        .permintaan_daftar(id, true)
        .map_err(e)?
        .iter()
        .map(permintaan_json)
        .collect();
    let keluar: Vec<Value> = app
        .db
        .permintaan_daftar(id, false)
        .map_err(e)?
        .iter()
        .map(permintaan_json)
        .collect();
    Ok(json!({
        "kontak": kontak,
        "permintaan_masuk": masuk,
        "permintaan_keluar": keluar,
        "blokir": app.db.blokir_daftar(id, "blokir").map_err(e)?,
        "abaikan": app.db.blokir_daftar(id, "abaikan").map_err(e)?,
        "grup": GRUP,
        "notif_belum": app.db.notif_belum(id).map_err(e)?,
    }))
}

/// Kabari `pengamat` (bila tersambung) tentang kehadiran `p`.
pub fn kirim_hadir(app: &Aplikasi, pengamat: i64, p: &Profil) {
    if !app.hadir.tersambung(pengamat) {
        return;
    }
    let v = publik(app, pengamat, p);
    app.hadir.kirim(
        pengamat,
        &json!({
            "ev": "hadir",
            "user": p.handle,
            "status": v["status"],
            "pesan_status": v["pesan_status"],
            "idle_menit": v["idle_menit"],
        }),
        0,
    );
}

/// Kabari semua yang menyimpan akun `id` sebagai kontak tentang kehadirannya sekarang.
pub fn siarkan_hadir(app: &Aplikasi, id: i64) {
    let Ok(Some(p)) = app.db.profil(id) else {
        return;
    };
    let Ok(pemilik) = app.db.pemilik_kontak(id) else {
        return;
    };
    for o in pemilik {
        kirim_hadir(app, o, &p);
    }
}

impl Sambungan {
    /// (id, profil) bila akun terdaftar; tamu atau belum masuk dijawab galat.
    pub fn akun_saja(&self, re: &Value) -> Option<(i64, Profil)> {
        match &self.siapa {
            Siapa::Akun { profil, .. } => Some((profil.id, profil.clone())),
            Siapa::Tamu { .. } => {
                self.galat(
                    re.clone(),
                    "dilarang",
                    "tamu tidak punya kontak; daftar akun dulu",
                );
                None
            }
            Siapa::Belum => {
                self.galat(re.clone(), "belum_masuk", "masuk dulu");
                None
            }
        }
    }

    /// Akun lain dari handle `m[kunci]` (bukan diri sendiri).
    fn orang(&self, re: &Value, m: &Peta, kunci: &str, saya: i64) -> Option<Profil> {
        let h = teks(m, kunci).trim().trim_start_matches('@');
        if h.is_empty() {
            self.galat(re.clone(), "tidak_sah", "handle wajib diisi");
            return None;
        }
        match self.app.db.profil_handle(h) {
            Ok(Some(p)) if p.id == saya => {
                self.galat(re.clone(), "tidak_sah", "tidak bisa untuk diri sendiri");
                None
            }
            Ok(Some(p)) => Some(p),
            Ok(None) => {
                self.galat(re.clone(), "tidak_ada", "pengguna tidak ada");
                None
            }
            Err(e) => {
                self.sistem(re, &e);
                None
            }
        }
    }

    fn ganti_profil(&mut self, baru: Profil) {
        match &mut self.siapa {
            Siapa::Akun { profil, .. } | Siapa::Tamu { profil, .. } => *profil = baru,
            Siapa::Belum => {}
        }
    }

    fn kontak_satu_json(&self, pemilik: i64, teman: i64) -> Value {
        match self.app.db.kontak_satu(pemilik, teman) {
            Ok(Some(k)) => kontak_json(&self.app, pemilik, &k),
            _ => Value::Null,
        }
    }

    /// Kabari kedua pihak bahwa `saya` dan `dia` kini berteman (sambungan ini mendapatnya lewat jawaban).
    fn kabari_teman_baru(&self, saya: i64, dia: i64) {
        for (x, y, kecuali) in [(saya, dia, self.nomor), (dia, saya, 0)] {
            let k = self.kontak_satu_json(x, y);
            self.app
                .hadir
                .kirim(x, &json!({ "ev": "teman_baru", "kontak": k }), kecuali);
        }
    }

    pub fn op_keadaan(&self, re: &Value) {
        let Some((id, _)) = self.akun_saja(re) else {
            return;
        };
        match keadaan(&self.app, id) {
            Ok(k) => self.jawab(re, json!({ "keadaan": k })),
            Err(e) => self.sistem(re, &e),
        }
    }

    pub fn op_status(&mut self, re: &Value, m: &Peta) {
        let Some(mut p) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let s = teks(m, "status");
        let boleh = if p.tamu {
            s == "online" || s == "invisible"
        } else {
            STATUS.contains(&s)
        };
        if !boleh {
            let pesan = if p.tamu {
                "tamu hanya boleh online atau invisible"
            } else {
                "status harus online, away, busy, atau invisible"
            };
            return self.galat(re.clone(), "tidak_sah", pesan);
        }
        if let Some(ps) = m.get("pesan_status").and_then(Value::as_str) {
            p.pesan_status = potong(ps, 80);
        }
        p.status = s.to_string();
        if !p.tamu
            && let Err(e) = self.app.db.status_simpan(p.id, &p.status, &p.pesan_status)
        {
            return self.sistem(re, &e);
        }
        self.app.hadir.ubah_status(p.id, &p.status);
        let (id, tamu) = (p.id, p.tamu);
        let jawaban = json!({ "status": p.status, "pesan_status": p.pesan_status });
        self.ganti_profil(p);
        if !tamu {
            siarkan_hadir(&self.app, id);
        }
        self.jawab(re, jawaban);
    }

    pub fn op_profil_ubah(&mut self, re: &Value, m: &Peta) {
        let Some((_, mut p)) = self.akun_saja(re) else {
            return;
        };
        let ambil = |k: &str, n: usize, lama: &str| {
            m.get(k)
                .and_then(Value::as_str)
                .map_or_else(|| lama.to_string(), |v| potong(v, n))
        };
        p.nama = ambil("nama", 48, &p.nama);
        p.kota = ambil("kota", 48, &p.kota);
        p.minat = ambil("minat", 64, &p.minat);
        p.warna = ambil("warna", 32, &p.warna);
        p.pesan_status = ambil("pesan_status", 80, &p.pesan_status);
        if let Err(e) = self.app.db.profil_ubah(&p) {
            return self.sistem(re, &e);
        }
        let kabar = json!({
            "ev": "profil", "user": p.handle, "nama": p.nama, "kota": p.kota, "minat": p.minat, "warna": p.warna,
            "pesan_status": p.pesan_status,
        });
        if let Ok(pemilik) = self.app.db.pemilik_kontak(p.id) {
            for o in pemilik {
                if !tertutup(&self.app, o, p.id) {
                    self.app.hadir.kirim(o, &kabar, 0);
                }
            }
        }
        let jawaban = json!({ "profil": p });
        self.ganti_profil(p);
        self.jawab(re, jawaban);
    }

    pub async fn op_sandi_ubah(&mut self, re: &Value, m: &Peta) {
        let Some((id, _)) = self.akun_saja(re) else {
            return;
        };
        let Siapa::Akun { sidik, .. } = &self.siapa else {
            return;
        };
        let sidik = sidik.clone();
        let lama = teks(m, "lama").to_string();
        let baru = teks(m, "baru").to_string();
        if let Err(e) = akun::sandi_sah(&baru) {
            return self.galat(re.clone(), "tidak_sah", e);
        }
        let app = self.app.clone();
        let hasil = tokio::task::spawn_blocking(move || -> Result<Option<usize>, String> {
            let h = app
                .db
                .sandi_id(id)
                .map_err(|e| e.to_string())?
                .ok_or("akun tidak ada")?;
            if !akun::cocok_sandi(&lama, &h) {
                return Ok(None);
            }
            let hb = akun::hash_sandi(&baru)?;
            app.db
                .sandi_ganti(id, &hb, &sidik)
                .map(Some)
                .map_err(|e| e.to_string())
        })
        .await;
        match hasil {
            Ok(Ok(Some(n))) => {
                tracing::info!(dicabut = n, "kata sandi diganti");
                self.app
                    .hadir
                    .kirim(id, &json!({ "ev": "sesi_dicabut" }), self.nomor);
                self.jawab(re, json!({ "sesi_dicabut": n }));
            }
            Ok(Ok(None)) => self.galat(re.clone(), "sandi_salah", "kata sandi lama salah"),
            Ok(Err(e)) => self.sistem(re, &e),
            Err(e) => self.sistem(re, &e),
        }
    }

    pub fn op_teman_minta(&self, re: &Value, m: &Peta) {
        let Some((saya, sp)) = self.akun_saja(re) else {
            return;
        };
        let Some(t) = self.orang(re, m, "handle", saya) else {
            return;
        };
        let grup = match grup_sah(teks(m, "grup")) {
            Ok(g) => g,
            Err(e) => return self.galat(re.clone(), "tidak_sah", e),
        };
        let db = &self.app.db;
        let cek = (|| -> rusqlite::Result<Option<(&'static str, &'static str)>> {
            if db.berteman(saya, t.id)? {
                return Ok(Some(("dilarang", "sudah berteman")));
            }
            if db.diblokir(saya, t.id)? {
                return Ok(Some(("dilarang", "buka blokir pengguna ini dulu")));
            }
            if db.diblokir(t.id, saya)? {
                return Ok(Some((
                    "diblokir",
                    "pengguna ini tidak menerima permintaan dari Anda",
                )));
            }
            Ok(None)
        })();
        match cek {
            Ok(Some((kode, pesan))) => return self.galat(re.clone(), kode, pesan),
            Ok(None) => {}
            Err(e) => return self.sistem(re, &e),
        }
        // Dia sudah meminta lebih dulu: langsung berteman.
        match db.permintaan_ada(t.id, saya) {
            Ok(Some(grup_dia)) => {
                if let Err(e) = db.jadikan_teman(saya, &grup, t.id, &grup_dia, akun::sekarang()) {
                    return self.sistem(re, &e);
                }
                self.kabari_teman_baru(saya, t.id);
                return self.jawab(
                    re,
                    json!({ "teman": true, "kontak": self.kontak_satu_json(saya, t.id) }),
                );
            }
            Ok(None) => {}
            Err(e) => return self.sistem(re, &e),
        }
        match db.permintaan_ada(saya, t.id) {
            Ok(Some(_)) => return self.galat(re.clone(), "dilarang", "permintaan sudah dikirim"),
            Ok(None) => {}
            Err(e) => return self.sistem(re, &e),
        }
        let salam = potong(teks(m, "salam"), 140);
        let waktu = akun::sekarang();
        if let Err(e) = db.permintaan_buat(saya, t.id, &salam, &grup, waktu) {
            return self.sistem(re, &e);
        }
        crate::pesan::notif(
            &self.app,
            t.id,
            "teman",
            &format!("@{} ingin berteman: {salam}", sp.handle),
            "pribadi",
            &sp.handle,
            &sp.handle,
        );
        let ke_dia = Permintaan {
            profil: sp,
            salam: salam.clone(),
            grup: grup.clone(),
            waktu,
        };
        self.app.hadir.kirim(
            t.id,
            &json!({ "ev": "teman_permintaan", "dari": permintaan_json(&ke_dia) }),
            0,
        );
        let keluar = permintaan_json(&Permintaan {
            profil: t,
            salam,
            grup,
            waktu,
        });
        self.app.hadir.kirim(
            saya,
            &json!({ "ev": "permintaan_terkirim", "ke": keluar }),
            self.nomor,
        );
        self.jawab(re, json!({ "teman": false, "permintaan": keluar }));
    }

    pub fn op_teman_terima(&self, re: &Value, m: &Peta) {
        let Some((saya, _)) = self.akun_saja(re) else {
            return;
        };
        let Some(d) = self.orang(re, m, "dari", saya) else {
            return;
        };
        let grup = match grup_sah(teks(m, "grup")) {
            Ok(g) => g,
            Err(e) => return self.galat(re.clone(), "tidak_sah", e),
        };
        let grup_dia = match self.app.db.permintaan_ada(d.id, saya) {
            Ok(Some(g)) => g,
            Ok(None) => {
                return self.galat(
                    re.clone(),
                    "tidak_ada",
                    "tidak ada permintaan dari pengguna ini",
                );
            }
            Err(e) => return self.sistem(re, &e),
        };
        if let Err(e) = self
            .app
            .db
            .jadikan_teman(saya, &grup, d.id, &grup_dia, akun::sekarang())
        {
            return self.sistem(re, &e);
        }
        self.kabari_teman_baru(saya, d.id);
        self.jawab(re, json!({ "kontak": self.kontak_satu_json(saya, d.id) }));
    }

    pub fn op_teman_tolak(&self, re: &Value, m: &Peta) {
        let Some((saya, _)) = self.akun_saja(re) else {
            return;
        };
        let Some(d) = self.orang(re, m, "dari", saya) else {
            return;
        };
        match self.app.db.permintaan_hapus(d.id, saya) {
            Ok(true) => self.jawab(re, json!({})),
            Ok(false) => self.galat(
                re.clone(),
                "tidak_ada",
                "tidak ada permintaan dari pengguna ini",
            ),
            Err(e) => self.sistem(re, &e),
        }
    }

    pub fn op_teman_batal(&self, re: &Value, m: &Peta) {
        let Some((saya, sp)) = self.akun_saja(re) else {
            return;
        };
        let Some(t) = self.orang(re, m, "handle", saya) else {
            return;
        };
        match self.app.db.permintaan_hapus(saya, t.id) {
            Ok(true) => {
                self.app.hadir.kirim(
                    t.id,
                    &json!({ "ev": "permintaan_batal", "dari": sp.handle }),
                    0,
                );
                self.jawab(re, json!({}));
            }
            Ok(false) => self.galat(
                re.clone(),
                "tidak_ada",
                "tidak ada permintaan ke pengguna ini",
            ),
            Err(e) => self.sistem(re, &e),
        }
    }

    pub fn op_teman_hapus(&self, re: &Value, m: &Peta) {
        let Some((saya, sp)) = self.akun_saja(re) else {
            return;
        };
        let Some(t) = self.orang(re, m, "handle", saya) else {
            return;
        };
        match self.app.db.hapus_teman(saya, t.id) {
            Ok(true) => {
                self.app.hadir.kirim(
                    t.id,
                    &json!({ "ev": "teman_dihapus", "user": sp.handle }),
                    0,
                );
                self.app.hadir.kirim(
                    saya,
                    &json!({ "ev": "teman_dihapus", "user": t.handle }),
                    self.nomor,
                );
                self.jawab(re, json!({}));
            }
            Ok(false) => self.galat(re.clone(), "tidak_ada", "bukan teman"),
            Err(e) => self.sistem(re, &e),
        }
    }

    pub fn op_teman_grup(&self, re: &Value, m: &Peta) {
        let Some((saya, _)) = self.akun_saja(re) else {
            return;
        };
        let Some(t) = self.orang(re, m, "handle", saya) else {
            return;
        };
        if teks(m, "grup").trim().is_empty() {
            return self.galat(re.clone(), "tidak_sah", "grup wajib diisi");
        }
        let grup = match grup_sah(teks(m, "grup")) {
            Ok(g) => g,
            Err(e) => return self.galat(re.clone(), "tidak_sah", e),
        };
        match self.app.db.kontak_grup(saya, t.id, &grup) {
            Ok(true) => self.jawab(re, json!({ "grup": grup })),
            Ok(false) => self.galat(re.clone(), "tidak_ada", "bukan teman"),
            Err(e) => self.sistem(re, &e),
        }
    }

    pub fn op_teman_catatan(&self, re: &Value, m: &Peta) {
        let Some((saya, _)) = self.akun_saja(re) else {
            return;
        };
        let Some(t) = self.orang(re, m, "handle", saya) else {
            return;
        };
        let catatan = potong(teks(m, "catatan"), 200);
        match self.app.db.kontak_catatan(saya, t.id, &catatan) {
            Ok(true) => self.jawab(re, json!({ "catatan": catatan })),
            Ok(false) => self.galat(re.clone(), "tidak_ada", "bukan teman"),
            Err(e) => self.sistem(re, &e),
        }
    }

    pub fn op_blokir(&self, re: &Value, m: &Peta, jenis: &str, nyala: bool) {
        let Some((saya, _)) = self.akun_saja(re) else {
            return;
        };
        let Some(t) = self.orang(re, m, "handle", saya) else {
            return;
        };
        let ubah = match self
            .app
            .db
            .blokir_atur(saya, t.id, jenis, nyala, akun::sekarang())
        {
            Ok(u) => u,
            Err(e) => return self.sistem(re, &e),
        };
        if ubah && jenis == "blokir" && self.app.db.berteman(t.id, saya).unwrap_or(false) {
            // Kehadiran saya seperti terlihat oleh dia berubah (offline saat diblokir).
            if let Ok(Some(p)) = self.app.db.profil(saya) {
                kirim_hadir(&self.app, t.id, &p);
            }
        }
        self.jawab(re, json!({ "ubah": ubah }));
    }

    pub fn op_cari(&self, re: &Value, m: &Peta) {
        let Some(saya) = self.id() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let kata = teks(m, "kata").trim();
        if kata.chars().count() < 2 {
            return self.galat(re.clone(), "tidak_sah", "kata cari minimal 2 karakter");
        }
        match self.app.db.cari(&potong(kata, 48), saya) {
            Ok(hasil) => {
                let daftar: Vec<Value> = hasil
                    .iter()
                    .map(|p| {
                        let mut v = publik(&self.app, saya, p);
                        v["teman"] =
                            json!(saya > 0 && self.app.db.berteman(saya, p.id).unwrap_or(false));
                        v
                    })
                    .collect();
                self.jawab(re, json!({ "hasil": daftar }));
            }
            Err(e) => self.sistem(re, &e),
        }
    }

    pub fn op_whois(&self, re: &Value, m: &Peta) {
        let Some(saya) = self.id() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let h = teks(m, "handle").trim().trim_start_matches('@');
        match self.app.db.profil_handle(h) {
            Ok(Some(p)) => self.jawab(re, json!({ "user": publik(&self.app, saya, &p) })),
            Ok(None) => self.galat(re.clone(), "tidak_ada", "pengguna tidak ada"),
            Err(e) => self.sistem(re, &e),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::grup_sah;

    #[test]
    fn grup_bawaan_dan_tidak_sah() {
        assert_eq!(grup_sah("").unwrap(), "Teman Nongkrong");
        assert_eq!(grup_sah(" Keluarga ").unwrap(), "Keluarga");
        assert_eq!(grup_sah("Rekan Kerja").unwrap(), "Rekan Kerja");
        assert!(grup_sah("keluarga").is_err());
        assert!(grup_sah("Musuh").is_err());
    }
}
