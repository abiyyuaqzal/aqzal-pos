# Aqzal POS & Inventory V3

V3 mengubah MVP browser-only menjadi aplikasi server dengan **Next.js + Prisma + PostgreSQL**. Data produk, inventory, transaksi, pembayaran, stock movement, user dan audit log tersimpan di database pada Ubuntu Server/VM Anda.

## Apa yang sudah real di V3

- Login dari tabel `users` dengan password bcrypt.
- Session melalui cookie HttpOnly yang ditandatangani `AUTH_SECRET`.
- Role awal: `ADMIN`, `KASIR`, `STAFF_GUDANG`.
- Produk tersimpan di PostgreSQL.
- Inventory per warehouse tersimpan di PostgreSQL.
- Penyesuaian stok membuat `StockAdjustment` + `StockMovement`.
- Checkout POS memakai **satu database transaction**: validasi stok, pengurangan inventory, invoice unik, Sale, SaleItem, Payment dan StockMovement.
- Pembatalan transaksi hanya Admin; stok dikembalikan dan ledger `RETURN_SALE` dibuat.
- Invoice memakai sequence atomik (`INV-YYYYMMDD-000001`) agar tidak bentrok saat checkout bersamaan.
- Dashboard, transaksi dan laporan membaca data dari API/database, bukan localStorage.
- Endpoint health check: `/api/health`.

> Seed menyediakan akun dan beberapa produk awal agar aplikasi langsung bisa dites. Data seed tersebut adalah row sungguhan di PostgreSQL, bukan data browser.

## Akun awal

- Admin: `admin@example.com` / `Admin123!`
- Kasir: `kasir@example.com` / `Kasir123!`
- Gudang: `gudang@example.com` / `Gudang123!`

Ganti password sebelum dipakai untuk toko sungguhan (fitur change-password belum dibuat di V3).

---

# Cara termudah di Ubuntu Server VM: Docker Compose

## 1. Install Docker

Pastikan `docker` dan plugin `docker compose` sudah tersedia pada Ubuntu Server.

## 2. Siapkan environment

```bash
cp .env.docker.example .env
openssl rand -hex 32
nano .env
```

Masukkan hasil `openssl` sebagai `AUTH_SECRET`, lalu ganti `POSTGRES_PASSWORD`.

Jika port 3000 sudah dipakai, misalnya Anda ingin tetap menggunakan 3002:

```env
APP_PORT=3002
```

## 3. Build dan jalankan

```bash
docker compose up -d --build
```

Lihat log:

```bash
docker compose logs -f app
```

Cek container:

```bash
docker compose ps
```

Kemudian buka dari PC Anda:

```text
http://IP-UBUNTU-VM:3000
```

atau jika `APP_PORT=3002`:

```text
http://IP-UBUNTU-VM:3002
```

Health check browser/API:

```text
http://IP-UBUNTU-VM:3000/api/health
```

Harus mengembalikan `database: connected`.

Database disimpan pada Docker volume `aqzal_postgres_data`, jadi restart container tidak menghapus transaksi.

---

# Alternatif: PostgreSQL + Node.js langsung di Ubuntu

## 1. Install PostgreSQL

```bash
sudo apt update
sudo apt install -y postgresql postgresql-contrib
sudo systemctl enable --now postgresql
```

Buat user dan database (ganti password):

```bash
sudo -u postgres psql -c "CREATE USER aqzal_pos WITH PASSWORD 'change-me';"
sudo -u postgres psql -c "CREATE DATABASE aqzal_pos OWNER aqzal_pos;"
```

## 2. Environment aplikasi

```bash
cp .env.example .env
openssl rand -hex 32
nano .env
```

Contoh:

```env
DATABASE_URL="postgresql://aqzal_pos:change-me@127.0.0.1:5432/aqzal_pos?schema=public"
AUTH_SECRET="HASIL_OPENSSL_DI_SINI"
COOKIE_SECURE="false"
NODE_ENV="development"
```

`COOKIE_SECURE=false` diperlukan selama Anda masih membuka aplikasi dengan HTTP dari alamat LAN seperti `http://192.168.x.x:3000`. Jika nanti sudah memakai HTTPS, ubah menjadi `true`.

## 3. Install dan setup database

```bash
npm install
npm run db:setup
```

Perintah ini menjalankan Prisma generate, sync schema ke PostgreSQL dan seed awal.

## 4. Development

```bash
npm run dev
```

## 5. Production manual

```bash
npm run build
NODE_ENV=production npm run start
```

`start` listen pada `0.0.0.0`, jadi bisa diakses dari perangkat lain di jaringan VMware/LAN.

---

# Test V3 yang disarankan

1. Login sebagai Admin.
2. Tambah produk baru dan refresh halaman; produk harus tetap ada.
3. Inventory → Barang Masuk +10; refresh browser dan cek saldo tetap bertambah.
4. Kasir → jual produk tersebut; cek stok otomatis berkurang.
5. Transaksi → detail invoice harus muncul.
6. Logout lalu login dari browser/perangkat lain; data transaksi yang sama harus muncul.
7. Login Admin → batalkan transaksi; cek inventory bertambah kembali dan ledger memiliki `CANCELLED_SALE`.
8. Buka `/api/health`; database harus `connected`.

# Catatan V3

V3 sudah database-backed dan cocok untuk pengujian serius di satu toko / satu warehouse utama. Sebelum dipakai sebagai SaaS multi-pelanggan atau toko produksi, tahap berikutnya sebaiknya mencakup: change password/user management, CSRF/rate limiting tambahan, HTTPS reverse proxy, backup otomatis PostgreSQL, supplier/goods receipt UI, stock opname, multi-store tenant isolation, receipt printer/barcode workflow dan migration versioning resmi (`prisma migrate`).
