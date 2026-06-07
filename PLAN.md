# Plan: Multi-Room Playlist

## Tujuan
Aplikasi Playlist mendukung multi-ruangan — setiap ruangan punya antrean lagu sendiri, diakses via URL path (`playlist.asetdkp.online/tatausaha`, `playlist.asetdkp.online/keuangan`, dsb).

## Arsitektur
- **1 server Next.js** melayani semua ruangan (port 8094)
- **1 database PostgreSQL** — tabel `rooms` + `songs` dengan foreign key `roomId`
- Tiap ruangan = laptop sendiri, buka URL ruangan masing-masing
- Guest scan QR → buka URL ruangan → bisa tambah lagu + lihat antrean
- Host (laptop) bisa semua aksi: skip, delete, move-to-top, play

## Skema Database

### Perubahan Prisma Schema
```
model Room {
  id        String   @id @default(cuid())
  slug      String   @unique   // "tatausaha", "keuangan"
  name      String              // "Ruang Tata Usaha", "Ruang Keuangan"
  createdAt DateTime @default(now())
  songs     Song[]
}

model Song {
  ...existing fields...
  roomId    String   @map("room_id")
  room      Room     @relation(fields: [roomId], references: [id], onDelete: Cascade)
  
  @@index([roomId, status])
}
```

## Routing (Next.js App Router)

```
/                           → Room picker (daftar ruangan)
/[roomSlug]                 → Halaman ruangan (player + queue + QR + add form)
/admin                      → Kelola ruangan (tambah/edit/hapus)
/api/rooms                  → API CRUD ruangan
/api/rooms/[roomSlug]/queue → API antrean per ruangan
/api/rooms/[roomSlug]/events → SSE per ruangan
```

## Perubahan File

### 1. Database
- **`prisma/schema.prisma`** — tambah model `Room`, tambah `roomId` ke `Song`, tambah index
- Jalankan `npx prisma db push` untuk migrasi schema

### 2. Library
- **`src/lib/sse.ts`** — ubah dari array global ke `Map<roomId, clients[]>`, `broadcast(roomId, ...)` 
- **`src/lib/youtube.ts`** — tidak berubah
- **`src/lib/prisma.ts`** — tidak berubah
- **`src/lib/validation.ts`** — tidak berubah

### 3. API Routes (BARU — ganti struktur)
Hapus yang lama, buat yang baru:
- **`src/app/api/rooms/route.ts`** — GET (list rooms), POST (create room)
- **`src/app/api/rooms/[roomSlug]/route.ts`** — DELETE (hapus ruangan)
- **`src/app/api/rooms/[roomSlug]/queue/route.ts`** — GET (list antrean), POST (tambah lagu) — scoped by room
- **`src/app/api/rooms/[roomSlug]/queue/[id]/route.ts`** — PATCH (status/move), DELETE (hapus lagu) — scoped by room
- **`src/app/api/rooms/[roomSlug]/events/route.ts`** — SSE stream per ruangan

### 4. Halaman
- **`src/app/page.tsx`** — Room picker: grid card daftar ruangan, tombol ke admin
- **`src/app/[roomSlug]/page.tsx`** — COPY dari page.tsx sekarang, dengan penyesuaian:
  - Ambil `roomSlug` dari params
  - Fetch API ke `/api/rooms/{roomSlug}/queue`
  - SSE connect ke `/api/rooms/{roomSlug}/events`
  - QR code arahkan ke URL ruangan (bukan `/`)
- **`src/app/admin/page.tsx`** — Form tambah ruangan (slug + name), tabel ruangan dengan tombol hapus

### 5. Komponen (opsional)
- Room card component untuk halaman picker

## SSE Multi-Room
```
Sebelum: clients = [{id, controller}] — broadcast ke semua
Sesudah: clients = Map<string, {id, controller}[]> — broadcast(roomId, event, data)
```

Events endpoint menerima `roomSlug` dari URL params, subscribe ke room channel.

## Rate Limit & Duplicate Check
- Rate limit 50 lagu: per ruangan (WHERE roomId + status = QUEUED)
- Duplicate check: per ruangan (WHERE roomId + youtubeId + status IN QUEUED,PLAYING)

## Migration Strategy
1. Push schema baru → Prisma generate
2. Seed room default (slug: "umum", name: "Ruang Umum") — pindahkan lagu existing ke room ini
3. Hapus API routes lama, buat yang baru
4. Pindahkan page.tsx ke `[roomSlug]/page.tsx`, sesuaikan
5. Buat halaman `/` (picker) dan `/admin`
6. Build & restart

## Yang Tidak Berubah
- Tema retro/NeoBrutalist
- Bahasa Indonesia
- Komponen UI (Card, Button, Input, QRCode, Badge, Toast)
- YouTube oEmbed fetch
- Player YouTube IFrame API
- Auto-next setelah lagu selesai
- Polling fallback kalau SSE gagal
- `next.config.ts`, `globals.css`, layout
