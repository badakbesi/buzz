// klien.ts - klien WebSocket Buzz (protokol v0.1, docs/protokol-v0.1.md; Q202c3a). Satu sambungan ke `/ws`: permintaan
// `{id, op, ...}` dijawab `{re, ok, ...}`, peristiwa server `{ev, ...}`. Sambung ulang otomatis bila putus (jeda 1-15 detik);
// sesudah tersambung lagi, pemakai (App) memulihkan sesi dengan op `lanjut` memakai token tersimpan.

export interface Jawaban {
  ok: boolean;
  galat?: string;
  /** Teks galat bila `ok: false`; pada jawaban `kirim`/`colek` berisi objek pesan (PesanSrv), pada `riwayat` daftar pesan. */
  pesan?: any;
  [kunci: string]: any;
}

export interface Peristiwa {
  ev: string;
  [kunci: string]: any;
}

export type StatusSambungan = 'menyambung' | 'tersambung' | 'terputus';

/** Alamat WebSocket: `?server=ws://...` bila ada, selain itu `/ws` di host halaman ini (dev Vite meneruskannya ke 28900). */
export function alamatWs(): string {
  try {
    const q = new URLSearchParams(window.location.search).get('server');
    if (q) return q;
    return `${window.location.protocol === 'https:' ? 'wss' : 'ws'}://${window.location.host}/ws`;
  } catch {
    return 'ws://127.0.0.1:28900/ws';
  }
}

type Tunggu = { selesai: (j: Jawaban) => void; batas: ReturnType<typeof setTimeout> };

export class Klien {
  private ws: WebSocket | null = null;
  private nomor = 0;
  private tunggu = new Map<number, Tunggu>();
  private pendengar = new Set<(e: Peristiwa) => void>();
  private pendengarStatus = new Set<(s: StatusSambungan) => void>();
  private sengajaTutup = false;
  private jeda = 1000;
  private ulang: ReturnType<typeof setTimeout> | null = null;
  status: StatusSambungan = 'terputus';

  constructor(
    private readonly alamat: string,
    private readonly BuatWs: typeof WebSocket = WebSocket,
  ) {}

  private ubahStatus(s: StatusSambungan) {
    if (this.status === s) return;
    this.status = s;
    for (const f of this.pendengarStatus) f(s);
  }

  /** Buka sambungan. Selesai saat tersambung; gagal bila sambungan pertama tidak bisa dibuka. */
  sambung(): Promise<void> {
    this.sengajaTutup = false;
    if (this.ws && (this.ws.readyState === this.BuatWs.OPEN || this.ws.readyState === this.BuatWs.CONNECTING)) {
      return this.status === 'tersambung' ? Promise.resolve() : new Promise((ok) => {
        const lepas = this.saatStatus((s) => {
          if (s === 'tersambung') {
            lepas();
            ok();
          }
        });
      });
    }
    this.ubahStatus('menyambung');
    return new Promise((ok, gagal) => {
      let terbuka = false;
      const ws = new this.BuatWs(this.alamat);
      this.ws = ws;
      ws.addEventListener('open', () => {
        terbuka = true;
        this.jeda = 1000;
        this.ubahStatus('tersambung');
        ok();
      });
      ws.addEventListener('message', (e: MessageEvent) => this.terima(String(e.data)));
      ws.addEventListener('close', () => {
        if (this.ws === ws) this.ws = null;
        for (const [, t] of this.tunggu) {
          clearTimeout(t.batas);
          t.selesai({ ok: false, galat: 'terputus', pesan: 'sambungan ke server terputus' });
        }
        this.tunggu.clear();
        this.ubahStatus('terputus');
        if (!terbuka) gagal(new Error(`tidak bisa tersambung ke ${this.alamat}`));
        if (!this.sengajaTutup) this.jadwalUlang();
      });
    });
  }

  private jadwalUlang() {
    if (this.ulang) return;
    const jeda = this.jeda;
    this.jeda = Math.min(this.jeda * 2, 15000);
    this.ulang = setTimeout(() => {
      this.ulang = null;
      if (!this.sengajaTutup) this.sambung().catch(() => {});
    }, jeda);
  }

  private terima(teks: string) {
    let m: any;
    try {
      m = JSON.parse(teks);
    } catch {
      return;
    }
    if (m && typeof m.re === 'number' && this.tunggu.has(m.re)) {
      const t = this.tunggu.get(m.re)!;
      this.tunggu.delete(m.re);
      clearTimeout(t.batas);
      t.selesai(m as Jawaban);
      return;
    }
    if (m && typeof m.ev === 'string') {
      for (const f of this.pendengar) {
        try {
          f(m as Peristiwa);
        } catch (err) {
          console.error('Buzz: pendengar peristiwa gagal', err);
        }
      }
    }
  }

  /** Kirim permintaan `op`. Tidak pernah gagal: galat sambungan dijawab `{ok: false, galat: 'terputus' | 'waktu_habis'}`. */
  minta(op: string, data: Record<string, unknown> = {}, batasMs = 15000): Promise<Jawaban> {
    const ws = this.ws;
    if (!ws || ws.readyState !== this.BuatWs.OPEN) {
      return Promise.resolve({ ok: false, galat: 'terputus', pesan: 'tidak tersambung ke server' });
    }
    const id = ++this.nomor;
    return new Promise((selesai) => {
      const batas = setTimeout(() => {
        this.tunggu.delete(id);
        selesai({ ok: false, galat: 'waktu_habis', pesan: 'server tidak menjawab' });
      }, batasMs);
      this.tunggu.set(id, { selesai, batas });
      ws.send(JSON.stringify({ ...data, id, op }));
    });
  }

  /** Daftarkan pendengar peristiwa server. Hasil: fungsi untuk melepasnya. */
  saatPeristiwa(f: (e: Peristiwa) => void): () => void {
    this.pendengar.add(f);
    return () => this.pendengar.delete(f);
  }

  saatStatus(f: (s: StatusSambungan) => void): () => void {
    this.pendengarStatus.add(f);
    return () => this.pendengarStatus.delete(f);
  }

  /** Tutup tanpa sambung ulang. */
  tutup() {
    this.sengajaTutup = true;
    if (this.ulang) {
      clearTimeout(this.ulang);
      this.ulang = null;
    }
    this.ws?.close();
  }

  /** Untuk uji: putuskan sambungan seperti jaringan putus (sambung ulang otomatis tetap berjalan). */
  putuskanUntukUji() {
    this.ws?.close();
  }
}

const KUNCI_TOKEN = 'buzz_token';

/** Simpan token sesi: `ingat` = localStorage (bertahan), selain itu sessionStorage (hilang saat tab ditutup). */
export function simpanToken(token: string, ingat: boolean) {
  try {
    hapusToken();
    (ingat ? window.localStorage : window.sessionStorage).setItem(KUNCI_TOKEN, token);
  } catch {
    // penyimpanan peramban tidak tersedia: sesi hanya berlaku selama halaman terbuka
  }
}

export function ambilToken(): string | null {
  try {
    return window.sessionStorage.getItem(KUNCI_TOKEN) || window.localStorage.getItem(KUNCI_TOKEN);
  } catch {
    return null;
  }
}

export function hapusToken() {
  try {
    window.localStorage.removeItem(KUNCI_TOKEN);
    window.sessionStorage.removeItem(KUNCI_TOKEN);
  } catch {
    // abaikan
  }
}
