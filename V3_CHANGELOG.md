# V3 Changelog

## Browser demo -> PostgreSQL
- Menghapus demo-data/localStorage sebagai sumber data.
- Menambahkan `/api/state` untuk membaca produk, stok, transaksi, payment dan stock ledger dari PostgreSQL.

## Authentication
- Login memeriksa `User.passwordHash` menggunakan bcrypt.
- Session cookie HttpOnly ditandatangani HMAC (`AUTH_SECRET`).
- Logout menghapus server session cookie.
- Role: ADMIN, KASIR, STAFF_GUDANG.
- Mutation API memiliki permission check di server.

## Product & Inventory
- Create/edit product melalui Prisma.
- Perubahan stock dari edit product tetap menghasilkan StockAdjustment + StockMovement.
- Barang masuk/keluar menggunakan database transaction dan mencegah stok negatif.

## POS
- Harga dihitung ulang di server, tidak mempercayai harga dari browser.
- Stok divalidasi lagi di server.
- Checkout atomik: Inventory + Sale + SaleItem + Payment + StockMovement.
- Invoice sequence atomik dan timezone Asia/Jayapura.

## Cancellation
- Hanya ADMIN.
- Sale berubah CANCELLED.
- Inventory dikembalikan.
- StockMovement RETURN_SALE dibuat.
- AuditLog dibuat.

## Deployment
- Dockerfile + docker-compose.yml.
- PostgreSQL 16 container dengan persistent volume.
- `/api/health` untuk cek koneksi database.
- `.env.example` untuk instalasi native Ubuntu.
- `.env.docker.example` untuk Docker Compose.
