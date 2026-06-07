"use client";

import React, { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";

interface Room {
  slug: string;
  name: string;
  _count?: { songs: number };
}

type View = "home" | "admin-pin";

export default function HomePage() {
  const router = useRouter();
  const [view, setView] = useState<View>("home");
  const [rooms, setRooms] = useState<Room[]>([]);
  const [loading, setLoading] = useState(true);
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    fetch("/api/rooms")
      .then((r) => r.json())
      .then((data) => { if (Array.isArray(data)) setRooms(data); })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  const totalSongs = rooms.reduce((sum, r) => sum + (r._count?.songs || 0), 0);

  const verifyAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    try {
      const res = await fetch("/api/admin/settings");
      const data = await res.json();
      if (pin === (data.admin_pin || "0000")) {
        localStorage.setItem("playlist-admin-pin", pin);
        router.push("/admin");
      } else setError("PIN admin salah");
    } catch {
      if (pin === "0000") { localStorage.setItem("playlist-admin-pin", pin); router.push("/admin"); }
      else setError("Gagal verifikasi");
    }
  };

  return (
    <div className="min-h-screen">
      {/* HOME */}
      {view === "home" && (
        <>
          {/* HERO */}
          <div className="relative overflow-hidden border-b-2 border-fg">
            {/* Background pattern */}
            <div className="absolute inset-0 opacity-[0.03] pointer-events-none"
              style={{ backgroundImage: "radial-gradient(circle, #0F172A 1px, transparent 1px)", backgroundSize: "24px 24px" }} />

            <div className="relative max-w-3xl mx-auto px-4 py-12 md:py-20 text-center">
              {/* Badge */}
              <div className="inline-flex items-center gap-2 border-2 border-fg bg-card px-4 py-1.5 mb-6 shadow-solid-sm">
                <span className="w-2 h-2 bg-success border border-fg" />
                <span className="text-[11px] font-bold tracking-wider uppercase">Antrean Musik Kolaboratif</span>
              </div>

              {/* Title */}
              <h1 className="font-display text-4xl md:text-6xl leading-none mb-4">
                Playlist
              </h1>
              <p className="text-muted text-sm md:text-base max-w-md mx-auto mb-8">
                Satu layar, semua bisa request lagu dari HP. Tanpa login, tanpa ribet.
              </p>

              {/* Stats */}
              <div className="flex items-center justify-center gap-6">
                <div className="text-center">
                  <p className="font-display text-2xl md:text-3xl">{rooms.length}</p>
                  <p className="text-[10px] text-muted uppercase tracking-wider">Playlist</p>
                </div>
                <div className="w-px h-8 bg-fg/20" />
                <div className="text-center">
                  <p className="font-display text-2xl md:text-3xl">{totalSongs}</p>
                  <p className="text-[10px] text-muted uppercase tracking-wider">Lagu</p>
                </div>
              </div>
            </div>
          </div>

          {/* CONTENT */}
          <div className="max-w-3xl mx-auto px-4 py-4 md:py-6">
            {/* Section title */}
            <div className="mb-6">
              <h2 className="font-display text-lg">🎵 Pilih Playlist</h2>
              <p className="text-xs text-muted mt-0.5">Klik untuk masuk sebagai guest</p>
            </div>

            {/* List */}
            {loading ? (
              <div className="text-center py-16">
                <p className="text-3xl mb-3 animate-bounce">🎵</p>
                <p className="text-sm text-muted">Memuat playlist...</p>
              </div>
            ) : rooms.length === 0 ? (
              <Card className="text-center py-12">
                <p className="text-5xl mb-4">🎵</p>
                <h3 className="font-display text-lg mb-2">Belum ada playlist</h3>
                <p className="text-muted text-sm mb-4">Admin bisa membuat playlist baru di halaman admin</p>
                <button onClick={() => { setPin(""); setError(""); setView("admin-pin"); }}
                  className="text-sm text-muted hover:text-fg underline">⚙️ Buka Admin</button>
              </Card>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {rooms.map((room) => (
                  <button key={room.slug}
                    onClick={() => router.push(`/${room.slug}`)}
                    className="group w-full p-5 border-2 border-fg bg-card hover:bg-primary/[0.03] transition-all text-left shadow-solid-sm hover:shadow-solid cursor-pointer">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-display text-base group-hover:text-primary transition-colors truncate">{room.name}</p>
                        <p className="text-[11px] text-muted mt-0.5">/{room.slug}</p>
                      </div>
                      <div className="shrink-0 flex flex-col items-center min-w-[36px]">
                        <span className="text-xl">🎵</span>
                        <span className="text-[10px] font-bold text-muted mt-0.5">{room._count?.songs || 0}</span>
                      </div>
                    </div>
                    {/* Hover indicator */}
                    <div className="flex items-center gap-1 mt-3 pt-3 border-t border-dashed border-fg/15">
                      <span className="text-[10px] text-muted group-hover:text-primary transition-colors">Masuk sebagai guest →</span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* FOOTER */}
          <footer className="border-t-2 border-fg/10 py-6 text-center">
            <div className="group inline-block relative">
              <p className="text-[10px] text-muted group-hover:text-fg transition-colors cursor-default">
                Playlist v2.0 — Antrean Musik Kolaboratif
              </p>
              <button onClick={() => { setPin(""); setError(""); setView("admin-pin"); }}
                className="absolute -top-7 left-1/2 -translate-x-1/2 text-[10px] font-bold border border-fg/30 bg-card px-2 py-0.5 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
                ⚙️ Admin
              </button>
            </div>
          </footer>
        </>
      )}

      {/* ADMIN PIN */}
      {view === "admin-pin" && (
        <div className="min-h-screen flex items-center justify-center p-4">
          <div className="w-full max-w-sm">
            <h1 className="font-display text-xl text-center mb-6">⚙️ Admin</h1>
            <Card>
              <form onSubmit={verifyAdmin} className="space-y-3">
                <Input id="apin" label="PIN Admin" placeholder="0000" value={pin}
                  onChange={(e) => setPin(e.target.value)} maxLength={6} autoFocus />
                {error && <p className="text-sm font-bold text-danger">{error}</p>}
                <Button type="submit" disabled={!pin.trim()} className="w-full">🔓 Masuk</Button>
              </form>
            </Card>
            <button onClick={() => setView("home")}
              className="block mx-auto mt-4 text-xs text-muted hover:text-fg underline">← Kembali</button>
          </div>
        </div>
      )}
    </div>
  );
}
