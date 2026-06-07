"use client";

import React, { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

interface Room {
  id: string;
  slug: string;
  name: string;
  _count?: { songs: number };
}

interface EditRoom {
  slug: string;
  name: string;
  pin: string;
}

export default function AdminPage() {
  /* --- auth --- */
  const [authed, setAuthed] = useState(false);
  const [checked, setChecked] = useState(false);
  const [adminPin, setAdminPin] = useState("");
  const [pinError, setPinError] = useState("");

  /* --- rooms --- */
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [newSlug, setNewSlug] = useState("");
  const [newName, setNewName] = useState("");
  const [newPin, setNewPin] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");

  /* --- edit room --- */
  const [editing, setEditing] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPin, setEditPin] = useState("");

  /* --- admin pin change --- */
  const [newAdminPin, setNewAdminPin] = useState("");
  const [adminPinMsg, setAdminPinMsg] = useState("");

  /* ---- auth check ---- */
  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      // Fetch server PIN first
      let serverPin = "0000";
      try {
        const res = await fetch("/api/admin/settings");
        const data = await res.json();
        serverPin = data.admin_pin || "0000";
      } catch {}

      if (cancelled) return;

      // Check stored session
      try {
        const stored = localStorage.getItem("playlist-admin-pin");
        if (stored === serverPin) {
          setAuthed(true);
        }
      } catch {}
      setChecked(true);
    };
    check();
    return () => { cancelled = true; };
  }, []);

  const verifyPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError("");
    // Verify against server
    try {
      const res = await fetch("/api/admin/settings");
      const data = await res.json();
      const serverPin = data.admin_pin || "0000";
      if (adminPin === serverPin) {
        localStorage.setItem("playlist-admin-pin", adminPin);
        setAuthed(true);
      } else {
        setPinError("PIN admin salah");
      }
    } catch {
      // Fallback: try against "0000"
      if (adminPin === "0000") {
        localStorage.setItem("playlist-admin-pin", adminPin);
        setAuthed(true);
      } else {
        setPinError("Gagal verifikasi PIN. Coba lagi.");
      }
    }
  };

  /* ---- rooms ---- */
  const fetchRooms = useCallback(async () => {
    try {
      const res = await fetch("/api/rooms");
      const data = await res.json();
      if (Array.isArray(data)) setRooms(data);
    } catch {}
    setLoading(false);
  }, []);

  useEffect(() => {
    if (authed) fetchRooms();
  }, [authed, fetchRooms]);

  const createRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSlug.trim() || !newName.trim()) return;
    setSubmitting(true);
    setMessage("");
    try {
      const res = await fetch("/api/rooms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ slug: newSlug.trim().toLowerCase(), name: newName.trim(), pin: newPin.trim() || undefined }),
      });
      const data = await res.json();
      if (res.ok) {
        setNewSlug(""); setNewName(""); setNewPin("");
        setMessage(`✅ Playlist "${data.name}" berhasil dibuat!`);
        fetchRooms();
      } else {
        setMessage(`❌ ${data.error || "Gagal membuat"}`);
      }
    } catch {
      setMessage("❌ Gagal terhubung ke server");
    } finally {
      setSubmitting(false);
    }
  };

  const deleteRoom = async (slug: string, name: string) => {
    if (!confirm(`Hapus playlist "${name}" beserta semua lagunya?`)) return;
    try {
      const res = await fetch(`/api/rooms/${slug}`, { method: "DELETE" });
      if (res.ok) {
        setMessage(`🗑 Playlist "${name}" dihapus`);
        fetchRooms();
      } else {
        const data = await res.json();
        setMessage(`❌ ${data.error || "Gagal menghapus"}`);
      }
    } catch {
      setMessage("❌ Gagal terhubung ke server");
    }
  };

  /* ---- edit room ---- */
  const startEdit = (room: Room) => {
    setEditing(room.slug);
    setEditName(room.name);
    setEditPin("");
    setMessage("");
  };

  const saveEdit = async (slug: string) => {
    try {
      const body: Record<string, string> = { name: editName };
      if (editPin !== "") body.pin = editPin;
      const res = await fetch(`/api/rooms/${slug}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.ok) {
        setMessage(`✅ Playlist "${data.name}" diperbarui`);
        setEditing(null);
        fetchRooms();
      } else {
        setMessage(`❌ ${data.error || "Gagal mengupdate"}`);
      }
    } catch {
      setMessage("❌ Gagal terhubung ke server");
    }
  };

  /* ---- change admin PIN ---- */
  const changeAdminPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAdminPinMsg("");
    if (!/^\d{4,6}$/.test(newAdminPin)) {
      setAdminPinMsg("❌ PIN harus 4-6 digit angka");
      return;
    }
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ admin_pin: newAdminPin }),
      });
      const data = await res.json();
      if (res.ok) {
        setAdminPinMsg("✅ PIN admin berhasil diubah");
        setNewAdminPin("");
        localStorage.setItem("playlist-admin-pin", newAdminPin);
      } else {
        setAdminPinMsg(`❌ ${data.error || "Gagal mengubah"}`);
      }
    } catch {
      setAdminPinMsg("❌ Gagal terhubung ke server");
    }
  };

  /* --- render --- */
  if (!checked) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted text-sm">🔐 Memeriksa akses...</p>
      </div>
    );
  }

  if (!authed) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="w-full max-w-sm">
          <div className="text-center mb-6">
            <h1 className="font-display text-xl">🔐 Admin Playlist</h1>
            <p className="text-muted text-sm mt-1">Masukkan PIN admin</p>
          </div>
          <Card>
            <form onSubmit={verifyPin} className="space-y-3">
              <Input id="apin" label="PIN Admin" placeholder="0000" value={adminPin} onChange={(e) => setAdminPin(e.target.value)} maxLength={6} autoFocus />
              {pinError && <p className="text-sm font-bold text-danger">{pinError}</p>}
              <Button type="submit" disabled={!adminPin.trim()} className="w-full">🔓 Masuk Admin</Button>
            </form>
          </Card>
          <p className="text-center mt-4">
            <Link href="/" className="text-xs text-muted hover:text-primary underline">← Kembali ke halaman utama</Link>
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen p-4 md:p-6">
      <header className="max-w-3xl mx-auto mb-8">
        <div className="flex items-center gap-4 mb-4">
          <Link href="/" className="text-sm text-muted hover:text-primary underline">← Kembali</Link>
          <h1 className="font-display text-xl md:text-2xl">⚙️ Kelola Playlist</h1>
        </div>
      </header>

      <div className="max-w-3xl mx-auto space-y-6">
        {/* ---- GANTI PIN ADMIN ---- */}
        <Card>
          <CardHeader>🔐 Ganti PIN Admin</CardHeader>
          <form onSubmit={changeAdminPin} className="space-y-3">
            <div className="flex gap-3 items-end">
              <div className="flex-1">
                <Input id="newAdminPin" label="PIN Admin Baru (4-6 digit)" placeholder="****" value={newAdminPin} onChange={(e) => setNewAdminPin(e.target.value)} maxLength={6} />
              </div>
              <Button type="submit" disabled={!newAdminPin.trim()} className="shrink-0">Simpan</Button>
            </div>
            {adminPinMsg && <p className={`text-sm font-bold ${adminPinMsg.startsWith("✅") ? "text-success" : "text-danger"}`}>{adminPinMsg}</p>}
          </form>
        </Card>

        {/* ---- BUAT PLAYLIST ---- */}
        <Card>
          <CardHeader>➕ Buat Playlist Baru</CardHeader>
          <form onSubmit={createRoom} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <Input id="slug" label="Slug (URL)" placeholder="tatausaha" value={newSlug} onChange={(e) => setNewSlug(e.target.value)} required disabled={submitting} />
              <Input id="name" label="Nama Tampilan" placeholder="Ruang Tata Usaha" value={newName} onChange={(e) => setNewName(e.target.value)} required disabled={submitting} />
            </div>
            <Input id="pin" label="PIN Host (4-6 digit, opsional)" placeholder="1234" value={newPin} onChange={(e) => setNewPin(e.target.value)} maxLength={6} disabled={submitting} />
            <p className="text-[10px] text-muted">Kosongkan kalau tidak butuh PIN. PIN digunakan host untuk masuk ke halaman kontrol.</p>
            <Button type="submit" disabled={submitting || !newSlug.trim() || !newName.trim()}>{submitting ? "⏳ Membuat..." : "➕ Buat"}</Button>
          </form>
        </Card>

        {/* ---- DAFTAR PLAYLIST ---- */}
        <Card>
          <CardHeader>📋 Daftar Playlist ({rooms.length})</CardHeader>
          {message && <p className={`text-sm font-bold mb-2 ${message.startsWith("✅") ? "text-success" : "text-danger"}`}>{message}</p>}
          {loading ? (
            <p className="text-sm text-muted text-center py-4">Memuat...</p>
          ) : rooms.length === 0 ? (
            <p className="text-sm text-muted text-center py-4">Belum ada playlist. Buat yang pertama!</p>
          ) : (
            <div className="divide-y-2 divide-dashed divide-fg/20">
              {rooms.map((room) => (
                <div key={room.id}>
                  {editing === room.slug ? (
                    /* ---- INLINE EDIT ---- */
                    <div className="py-3 space-y-2">
                      <Input id={`edit-name-${room.slug}`} label="Nama" value={editName} onChange={(e) => setEditName(e.target.value)} />
                      <Input id={`edit-pin-${room.slug}`} label="PIN (kosongkan = hapus PIN)" placeholder="****" value={editPin} onChange={(e) => setEditPin(e.target.value)} maxLength={6} />
                      <div className="flex gap-2">
                        <Button size="sm" onClick={() => saveEdit(room.slug)}>💾 Simpan</Button>
                        <Button size="sm" variant="danger" onClick={() => setEditing(null)}>Batal</Button>
                      </div>
                    </div>
                  ) : (
                    /* ---- ROOM ROW ---- */
                    <div className="flex items-center justify-between py-3">
                      <div>
                        <p className="font-bold">{room.name}</p>
                        <p className="text-xs text-muted">
                          /{room.slug} — {room._count?.songs || 0} lagu
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <Link href={`/${room.slug}`}><Button size="sm" variant="secondary">🔗</Button></Link>
                        <Button size="sm" variant="secondary" onClick={() => startEdit(room)}>✏️</Button>
                        <Button size="sm" variant="danger" onClick={() => deleteRoom(room.slug, room.name)}>🗑</Button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
