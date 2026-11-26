//! Pesan ruang dan pribadi, riwayat, reaksi, ubah/hapus, colek, tanda baca, dan notifikasi (protokol bagian 7 dan 9,
//! Q202c2). Semua pesan disimpan di server (keputusan NK4). Tamu hanya bisa mengobrol di ruang.

use serde_json::{Value, json};

use crate::Aplikasi;
use crate::akun;
use crate::db::Profil;
use crate::db_ruang::{NotifBaru, Pesan, PesanBaru, Ruang};
use crate::ruang::peringkat;
use crate::ws::{Peta, Sambungan, teks, teks_bool};

/// Kunci reaksi (sama dengan antarmuka).
pub const REAKSI: [&str; 6] = ["like", "laugh", "heart", "cool", "fire", "coffee"];
const TEKS_MAKS: usize = 4000;
/// Pesan sendiri boleh diubah atau dihapus selama 15 menit.
const JENDELA_UBAH_MS: i64 = 15 * 60 * 1000;
/// Sebutan `@handle` per pesan yang dikabari paling banyak.
const SEBUTAN_MAKS: usize = 5;

enum Tujuan {
    Ruang(Ruang),
    Pribadi(Profil),
}

/// Pesan untuk klien: pengirim, penerima (pribadi), balasan (ringkas), reaksi.
pub fn pesan_json(app: &Aplikasi, p: &Pesan) -> Value {
    let ke =
        p.ke.and_then(|k| app.db.profil(k).ok().flatten())
            .map(|x| x.handle);
    let balas = p
        .balas_ke
        .and_then(|b| app.db.pesan_id(b).ok().flatten())
        .map(|b| {
            let ringkas: String = if b.dihapus {
                String::new()
            } else {
                b.teks.chars().take(120).collect()
            };
            json!({ "id": b.id, "dari": b.dari_handle, "teks": ringkas, "dihapus": b.dihapus })
        });
    let reaksi = app
        .db
        .reaksi_untuk(&[p.id])
        .ok()
        .and_then(|mut m| m.remove(&p.id))
        .unwrap_or_default();
    json!({
        "id": p.id,
        "ruang": p.ruang,
        "dari": p.dari_handle,
        "ke": ke,
        "jenis": p.jenis,
        "teks": p.teks,
        "balas_ke": balas,
        "waktu": p.waktu,
        "diubah": p.diubah,
        "dihapus": p.dihapus,
        "reaksi": reaksi,
    })
}

fn judul(jenis: &str) -> &'static str {
    match jenis {
        "pm" => "Pesan pribadi",
        "mention" => "Disebut di ruang",
        "colek" => "Colek",
        "reaksi" => "Reaksi",
        "teman" => "Permintaan pertemanan",
        _ => "Pemberitahuan",
    }
}

/// Simpan notifikasi untuk akun `akun` dan kirim peristiwa `notif` bila tersambung. Tamu tidak menerima notifikasi.
pub fn notif(
    app: &Aplikasi,
    akun: i64,
    jenis: &str,
    isi: &str,
    tujuan_jenis: &str,
    tujuan: &str,
    dari: &str,
) {
    if akun <= 0 {
        return;
    }
    let isi: String = isi.chars().take(200).collect();
    let baru = NotifBaru {
        jenis,
        judul: judul(jenis),
        isi: &isi,
        tujuan_jenis,
        tujuan,
        dari,
        waktu: akun::sekarang_ms(),
    };
    match app.db.notif_buat(akun, &baru) {
        Ok(n) => app
            .hadir
            .kirim(akun, &json!({ "ev": "notif", "notif": n }), 0),
        Err(e) => tracing::warn!(%e, "notifikasi gagal disimpan"),
    }
}

/// Handle yang disebut `@handle` di teks, unik, paling banyak 5.
pub fn sebutan(isi: &str) -> Vec<String> {
    let mut v: Vec<String> = Vec::new();
    let bukan_handle = |c: char| !(c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '@');
    for kata in isi.split(bukan_handle) {
        if let Some(h) = kata.strip_prefix('@') {
            let h = h.trim_start_matches('@');
            if h.chars().count() >= 2 && !v.iter().any(|x| x.eq_ignore_ascii_case(h)) {
                v.push(h.to_string());
            }
        }
        if v.len() >= SEBUTAN_MAKS {
            break;
        }
    }
    v
}

/// Tujuan notifikasi untuk pesan `p` dilihat oleh pihak lain: ruang (id) atau pribadi (handle `oleh`).
fn tujuan_notif(p: &Pesan, oleh: &str) -> (&'static str, String) {
    match p.ruang {
        Some(r) => ("ruang", r.to_string()),
        None => ("pribadi", oleh.to_string()),
    }
}

impl Sambungan {
    /// Akun terdaftar lain dari handle `h`.
    fn akun_lain(&self, re: &Value, h: &str, saya: i64) -> Option<Profil> {
        let h = h.trim().trim_start_matches('@');
        if h.is_empty() {
            self.galat(re.clone(), "tidak_sah", "user wajib diisi");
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

    fn tujuan(&self, re: &Value, m: &Peta, saya: &Profil) -> Option<Tujuan> {
        let Some(Value::Object(t)) = m.get("tujuan") else {
            self.galat(re.clone(), "tidak_sah", "tujuan wajib diisi");
            return None;
        };
        match teks(t, "ke") {
            "ruang" => {
                let Some(id) = t.get("id").and_then(Value::as_i64) else {
                    self.galat(re.clone(), "tidak_sah", "tujuan.id ruang wajib angka");
                    return None;
                };
                match self.app.db.ruang_id(id) {
                    Ok(Some(r)) if self.app.ruangan.di_dalam(r.id, self.nomor) => {
                        Some(Tujuan::Ruang(r))
                    }
                    Ok(Some(_)) => {
                        self.galat(re.clone(), "dilarang", "masuk ruang ini dulu");
                        None
                    }
                    Ok(None) => {
                        self.galat(re.clone(), "tidak_ada", "ruang tidak ada");
                        None
                    }
                    Err(e) => {
                        self.sistem(re, &e);
                        None
                    }
                }
            }
            "pribadi" => {
                if saya.tamu {
                    self.galat(
                        re.clone(),
                        "dilarang",
                        "tamu tidak bisa memakai pesan pribadi; daftar akun dulu",
                    );
                    return None;
                }
                self.akun_lain(re, teks(t, "user"), saya.id)
                    .map(Tujuan::Pribadi)
            }
            _ => {
                self.galat(
                    re.clone(),
                    "tidak_sah",
                    "tujuan.ke harus ruang atau pribadi",
                );
                None
            }
        }
    }

    /// Pesan pribadi atau colek dari `saya` ke `dia` boleh: tidak ada yang memblokir.
    fn pribadi_boleh(&self, re: &Value, saya: i64, dia: &Profil) -> bool {
        match (
            self.app.db.diblokir(dia.id, saya),
            self.app.db.diblokir(saya, dia.id),
        ) {
            (Ok(true), _) => {
                self.galat(
                    re.clone(),
                    "diblokir",
                    "pengguna ini tidak menerima pesan dari Anda",
                );
                false
            }
            (_, Ok(true)) => {
                self.galat(re.clone(), "dilarang", "buka blokir pengguna ini dulu");
                false
            }
            (Err(e), _) | (_, Err(e)) => {
                self.sistem(re, &e);
                false
            }
            _ => true,
        }
    }

    /// Pesan `id` yang boleh diakses sambungan ini (di ruangnya, atau pihak pesan pribadi).
    fn pesan_boleh(&self, re: &Value, id: i64, saya: i64) -> Option<Pesan> {
        match self.app.db.pesan_id(id) {
            Ok(Some(p)) => {
                let boleh = match p.ruang {
                    Some(r) => self.app.ruangan.di_dalam(r, self.nomor),
                    None => saya > 0 && (p.dari == Some(saya) || p.ke == Some(saya)),
                };
                if boleh {
                    Some(p)
                } else {
                    self.galat(re.clone(), "dilarang", "tidak bisa mengakses pesan ini");
                    None
                }
            }
            Ok(None) => {
                self.galat(re.clone(), "tidak_ada", "pesan tidak ada");
                None
            }
            Err(e) => {
                self.sistem(re, &e);
                None
            }
        }
    }

    /// Kirim peristiwa `v` tentang pesan `p` ke semua pihaknya, kecuali sambungan ini.
    fn siarkan(&self, p: &Pesan, v: &Value) {
        match p.ruang {
            Some(r) => self.app.ruangan.kirim(r, v, self.nomor),
            None => {
                let saya = self.id();
                for a in [p.dari, p.ke].into_iter().flatten() {
                    self.app
                        .hadir
                        .kirim(a, v, if Some(a) == saya { self.nomor } else { 0 });
                }
            }
        }
    }

    fn id_pesan(&self, re: &Value, m: &Peta) -> Option<i64> {
        let id = m.get("pesan").and_then(Value::as_i64);
        if id.is_none() {
            self.galat(re.clone(), "tidak_sah", "pesan wajib berupa id angka");
        }
        id
    }

    fn teks_sah(&self, re: &Value, m: &Peta) -> Option<String> {
        let isi = teks(m, "teks").trim();
        if isi.is_empty() {
            self.galat(re.clone(), "tidak_sah", "teks kosong");
            return None;
        }
        if isi.chars().count() > TEKS_MAKS {
            self.galat(re.clone(), "tidak_sah", "teks paling panjang 4000 karakter");
            return None;
        }
        Some(isi.to_string())
    }

    pub fn op_kirim(&mut self, re: &Value, m: &Peta) {
        let Some(saya) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        if !self.ember_obrolan.ambil() {
            return self.galat(
                re.clone(),
                "terlalu_cepat",
                "pesan terlalu cepat; tunggu sebentar",
            );
        }
        let Some(tj) = self.tujuan(re, m, &saya) else {
            return;
        };
        let Some(isi) = self.teks_sah(re, m) else {
            return;
        };
        let jenis = match teks(m, "jenis") {
            "" | "teks" => "teks",
            "aksi" => "aksi",
            _ => return self.galat(re.clone(), "tidak_sah", "jenis harus teks atau aksi"),
        };
        let balas = match m.get("balas_ke") {
            None | Some(Value::Null) => None,
            Some(v) => match v.as_i64() {
                Some(b) => Some(b),
                None => return self.galat(re.clone(), "tidak_sah", "balas_ke wajib id angka"),
            },
        };
        let (ruang, ke) = match &tj {
            Tujuan::Ruang(r) => {
                if self.app.ruangan.bisu(r.id, saya.id) {
                    return self.galat(
                        re.clone(),
                        "dilarang",
                        "Anda sedang dibisukan di ruang ini",
                    );
                }
                (Some(r.id), None)
            }
            Tujuan::Pribadi(d) => {
                if !self.pribadi_boleh(re, saya.id, d) {
                    return;
                }
                (None, Some(d.id))
            }
        };
        if let Some(b) = balas {
            match self.app.db.pesan_id(b) {
                Ok(Some(x))
                    if x.ruang == ruang
                        && (ruang.is_some()
                            || x.dari == Some(saya.id)
                            || x.ke == Some(saya.id)) => {}
                Ok(_) => {
                    return self.galat(
                        re.clone(),
                        "tidak_sah",
                        "balas_ke bukan pesan di percakapan ini",
                    );
                }
                Err(e) => return self.sistem(re, &e),
            }
        }
        let baru = PesanBaru {
            ruang,
            dari: (saya.id > 0).then_some(saya.id),
            dari_handle: &saya.handle,
            ke,
            jenis,
            teks: &isi,
            balas_ke: balas,
            waktu: akun::sekarang_ms(),
        };
        let p = match self.app.db.pesan_simpan(&baru) {
            Ok(p) => p,
            Err(e) => return self.sistem(re, &e),
        };
        let v = pesan_json(&self.app, &p);
        self.siarkan(&p, &json!({ "ev": "pesan", "pesan": v }));
        let mut jawaban = json!({ "id": p.id, "waktu": p.waktu, "pesan": v });
        match &tj {
            Tujuan::Ruang(r) => {
                for h in sebutan(&isi) {
                    if let Ok(Some(t)) = self.app.db.profil_handle(&h)
                        && t.id != saya.id
                        && !self.app.db.diblokir(t.id, saya.id).unwrap_or(true)
                    {
                        notif(
                            &self.app,
                            t.id,
                            "mention",
                            &isi,
                            "ruang",
                            &r.id.to_string(),
                            &saya.handle,
                        );
                    }
                }
            }
            Tujuan::Pribadi(d) => {
                let tersambung = self.app.hadir.tersambung(d.id);
                jawaban["terkirim"] = json!(tersambung);
                if !tersambung {
                    notif(
                        &self.app,
                        d.id,
                        "pm",
                        &isi,
                        "pribadi",
                        &saya.handle,
                        &saya.handle,
                    );
                }
            }
        }
        self.jawab(re, jawaban);
    }

    pub fn op_riwayat(&self, re: &Value, m: &Peta) {
        let Some(saya) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let Some(tj) = self.tujuan(re, m, &saya) else {
            return;
        };
        let sebelum = m
            .get("sebelum")
            .and_then(Value::as_i64)
            .filter(|x| *x > 0)
            .unwrap_or(i64::MAX);
        let jumlah = m
            .get("jumlah")
            .and_then(Value::as_i64)
            .unwrap_or(50)
            .clamp(1, 100);
        let hasil = match &tj {
            Tujuan::Ruang(r) => self.app.db.riwayat_ruang(r.id, sebelum, jumlah),
            Tujuan::Pribadi(d) => self.app.db.riwayat_pribadi(saya.id, d.id, sebelum, jumlah),
        };
        match hasil {
            Ok(daftar) => {
                let lagi = i64::try_from(daftar.len()).unwrap_or(0) == jumlah;
                let v: Vec<Value> = daftar.iter().map(|p| pesan_json(&self.app, p)).collect();
                let mut j = json!({ "pesan": v, "lagi": lagi });
                if let Tujuan::Pribadi(d) = &tj {
                    j["dibaca_sampai"] = json!(self.app.db.baca_sampai(d.id, saya.id).unwrap_or(0));
                }
                self.jawab(re, j);
            }
            Err(e) => self.sistem(re, &e),
        }
    }

    pub fn op_reaksi(&self, re: &Value, m: &Peta) {
        let Some(saya) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let Some(id) = self.id_pesan(re, m) else {
            return;
        };
        let kunci = teks(m, "kunci");
        if !REAKSI.contains(&kunci) {
            return self.galat(
                re.clone(),
                "tidak_sah",
                "kunci reaksi harus like, laugh, heart, cool, fire, atau coffee",
            );
        }
        let nyala = teks_bool(m, "nyala", true);
        let Some(p) = self.pesan_boleh(re, id, saya.id) else {
            return;
        };
        if p.dihapus {
            return self.galat(re.clone(), "dilarang", "pesan sudah dihapus");
        }
        let ubah = match self.app.db.reaksi_atur(p.id, &saya.handle, kunci, nyala) {
            Ok(u) => u,
            Err(e) => return self.sistem(re, &e),
        };
        if ubah {
            let ev = json!({
                "ev": "reaksi", "pesan": p.id, "ruang": p.ruang, "kunci": kunci, "user": saya.handle, "nyala": nyala,
            });
            self.siarkan(&p, &ev);
            if nyala && let Some(penulis) = p.dari.filter(|a| *a != saya.id) {
                let (tj, t) = tujuan_notif(&p, &saya.handle);
                notif(
                    &self.app,
                    penulis,
                    "reaksi",
                    &format!("{kunci}: {}", p.teks),
                    tj,
                    &t,
                    &saya.handle,
                );
            }
        }
        self.jawab(re, json!({ "ubah": ubah }));
    }

    pub fn op_ubah(&self, re: &Value, m: &Peta) {
        let Some(saya) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let Some(id) = self.id_pesan(re, m) else {
            return;
        };
        let Some(isi) = self.teks_sah(re, m) else {
            return;
        };
        let Some(p) = self.pesan_boleh(re, id, saya.id) else {
            return;
        };
        let sekarang = akun::sekarang_ms();
        if saya.id <= 0 || p.dari != Some(saya.id) || !matches!(p.jenis.as_str(), "teks" | "aksi") {
            return self.galat(
                re.clone(),
                "dilarang",
                "hanya pesan sendiri yang bisa diubah",
            );
        }
        if p.dihapus {
            return self.galat(re.clone(), "dilarang", "pesan sudah dihapus");
        }
        if sekarang - p.waktu > JENDELA_UBAH_MS {
            return self.galat(
                re.clone(),
                "dilarang",
                "pesan hanya bisa diubah 15 menit sesudah dikirim",
            );
        }
        match self.app.db.pesan_ubah(p.id, &isi, sekarang) {
            Ok(true) => {}
            Ok(false) => return self.galat(re.clone(), "dilarang", "pesan sudah dihapus"),
            Err(e) => return self.sistem(re, &e),
        }
        let baru = match self.app.db.pesan_id(p.id) {
            Ok(Some(x)) => x,
            Ok(None) => return self.galat(re.clone(), "tidak_ada", "pesan tidak ada"),
            Err(e) => return self.sistem(re, &e),
        };
        let v = pesan_json(&self.app, &baru);
        self.siarkan(&baru, &json!({ "ev": "pesan_ubah", "pesan": v }));
        self.jawab(re, json!({ "pesan": v }));
    }

    pub fn op_hapus(&self, re: &Value, m: &Peta) {
        let Some(saya) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        let Some(id) = self.id_pesan(re, m) else {
            return;
        };
        let Some(p) = self.pesan_boleh(re, id, saya.id) else {
            return;
        };
        if p.dihapus {
            return self.galat(re.clone(), "tidak_ada", "pesan sudah dihapus");
        }
        let sekarang = akun::sekarang_ms();
        let sendiri =
            saya.id > 0 && p.dari == Some(saya.id) && sekarang - p.waktu <= JENDELA_UBAH_MS;
        let moderator = match p.ruang {
            Some(r) => {
                matches!(self.app.db.ruang_id(r), Ok(Some(rr)) if peringkat(&self.app, &rr, saya.id) >= 2)
            }
            None => false,
        };
        if !sendiri && !moderator {
            return self.galat(
                re.clone(),
                "dilarang",
                "hanya pesan sendiri (15 menit sesudah dikirim) atau oleh mod ruang",
            );
        }
        match self.app.db.pesan_hapus(p.id, sekarang) {
            Ok(true) => {
                let ev = json!({ "ev": "pesan_hapus", "pesan": p.id, "ruang": p.ruang, "oleh": saya.handle });
                self.siarkan(&p, &ev);
                self.jawab(re, json!({}));
            }
            Ok(false) => self.galat(re.clone(), "tidak_ada", "pesan sudah dihapus"),
            Err(e) => self.sistem(re, &e),
        }
    }

    pub fn op_colek(&mut self, re: &Value, m: &Peta) {
        let Some(saya) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        if saya.tamu {
            return self.galat(re.clone(), "dilarang", "tamu tidak bisa mencolek");
        }
        if !self.ember_obrolan.ambil() {
            return self.galat(
                re.clone(),
                "terlalu_cepat",
                "pesan terlalu cepat; tunggu sebentar",
            );
        }
        let Some(dia) = self.akun_lain(re, teks(m, "user"), saya.id) else {
            return;
        };
        if !self.pribadi_boleh(re, saya.id, &dia) {
            return;
        }
        if !self.app.ruangan.colek_boleh(saya.id, dia.id) {
            return self.galat(
                re.clone(),
                "terlalu_cepat",
                "colek ke orang yang sama paling banyak sekali per 10 detik",
            );
        }
        let baru = PesanBaru {
            ruang: None,
            dari: Some(saya.id),
            dari_handle: &saya.handle,
            ke: Some(dia.id),
            jenis: "colek",
            teks: "",
            balas_ke: None,
            waktu: akun::sekarang_ms(),
        };
        let p = match self.app.db.pesan_simpan(&baru) {
            Ok(p) => p,
            Err(e) => return self.sistem(re, &e),
        };
        let v = pesan_json(&self.app, &p);
        self.siarkan(&p, &json!({ "ev": "pesan", "pesan": v }));
        let isi = format!("@{} mencolek Anda", saya.handle);
        notif(
            &self.app,
            dia.id,
            "colek",
            &isi,
            "pribadi",
            &saya.handle,
            &saya.handle,
        );
        self.jawab(re, json!({ "id": p.id, "waktu": p.waktu, "pesan": v, "terkirim": self.app.hadir.tersambung(dia.id) }));
    }

    pub fn op_baca(&self, re: &Value, m: &Peta) {
        let Some(saya) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        if saya.tamu {
            return self.galat(re.clone(), "dilarang", "tamu tidak punya pesan pribadi");
        }
        let Some(dia) = self.akun_lain(re, teks(m, "user"), saya.id) else {
            return;
        };
        let sampai = match self.app.db.pesan_terakhir_dari(dia.id, saya.id) {
            Ok(x) => x,
            Err(e) => return self.sistem(re, &e),
        };
        if sampai > 0 {
            if let Err(e) = self.app.db.baca_atur(saya.id, dia.id, sampai) {
                return self.sistem(re, &e);
            }
            if !self.app.db.diblokir(saya.id, dia.id).unwrap_or(true) {
                self.app.hadir.kirim(
                    dia.id,
                    &json!({ "ev": "terbaca", "user": saya.handle, "sampai": sampai }),
                    0,
                );
            }
        }
        let n = self
            .app
            .db
            .notif_baca_tujuan(saya.id, "pribadi", &dia.handle)
            .unwrap_or(0);
        self.jawab(re, json!({ "sampai": sampai, "notif_dibaca": n }));
    }

    pub fn op_notif_daftar(&self, re: &Value) {
        let Some(saya) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        if saya.tamu {
            return self.jawab(re, json!({ "notif": [], "belum": 0 }));
        }
        match (
            self.app.db.notif_daftar(saya.id, 100),
            self.app.db.notif_belum(saya.id),
        ) {
            (Ok(n), Ok(b)) => self.jawab(re, json!({ "notif": n, "belum": b })),
            (Err(e), _) | (_, Err(e)) => self.sistem(re, &e),
        }
    }

    pub fn op_notif_baca(&self, re: &Value, m: &Peta) {
        let Some(saya) = self.profil() else {
            return self.galat(re.clone(), "belum_masuk", "masuk dulu");
        };
        if saya.tamu {
            return self.jawab(re, json!({ "dibaca": 0, "belum": 0 }));
        }
        let db = &self.app.db;
        let hasil = if let Some(id) = m.get("notif").and_then(Value::as_i64) {
            db.notif_baca_id(saya.id, id)
        } else if !teks(m, "tujuan_jenis").is_empty() {
            db.notif_baca_tujuan(saya.id, teks(m, "tujuan_jenis"), teks(m, "tujuan"))
        } else if teks_bool(m, "semua", false) {
            db.notif_baca_semua(saya.id)
        } else {
            return self.galat(
                re.clone(),
                "tidak_sah",
                "isi notif (id), tujuan_jenis + tujuan, atau semua: true",
            );
        };
        match (hasil, db.notif_belum(saya.id)) {
            (Ok(n), Ok(b)) => self.jawab(re, json!({ "dibaca": n, "belum": b })),
            (Err(e), _) | (_, Err(e)) => self.sistem(re, &e),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::sebutan;

    #[test]
    fn sebutan_unik_dan_dibatasi() {
        assert_eq!(
            sebutan("Halo @Budi_Sby, apa kabar @budi_sby? cc @Citra-Yk."),
            ["Budi_Sby", "Citra-Yk"]
        );
        assert!(
            sebutan("email ratu@contoh.id dan @a").is_empty(),
            "bukan di awal kata, terlalu pendek"
        );
        assert_eq!(sebutan("@@Ratu").len(), 1);
        assert_eq!(sebutan("@aa @bb @cc @dd @ee @ff @gg").len(), 5);
    }
}
