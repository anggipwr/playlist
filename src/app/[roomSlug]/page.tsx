"use client";

import React, { useEffect, useState, useCallback, useRef } from "react";
import { useParams } from "next/navigation";
import { Card, CardHeader } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import QRCode from "@/components/ui/QRCode";
import { extractYouTubeId } from "@/lib/youtube";

interface Song {
  id: string;
  youtubeId: string;
  title: string;
  thumbnail: string | null;
  addedBy: string;
  status: "QUEUED" | "PLAYING" | "PLAYED" | "SKIPPED";
  votes: number;
  createdAt: string;
}

interface Toast {
  id: number;
  type: "ok" | "err" | "info";
  message: string;
}

/* ================================================================== */
/*  SSE CLIENT                                                        */
/* ================================================================== */
function useSse(roomSlug: string, callbackRef: React.MutableRefObject<() => void>) {
  useEffect(() => {
    let es: EventSource | null = null;
    let retryTimer: ReturnType<typeof setTimeout>;
    const connect = () => {
      try {
        es = new EventSource(`/api/rooms/${roomSlug}/events`);
        es.addEventListener("queue-updated", () => callbackRef.current());
        es.onerror = () => { es?.close(); retryTimer = setTimeout(connect, 5000); };
      } catch { retryTimer = setTimeout(connect, 5000); }
    };
    connect();
    return () => { clearTimeout(retryTimer); es?.close(); };
  }, [roomSlug, callbackRef]);
}

/* ================================================================== */
/*  YOUTUBE API                                                       */
/* ================================================================== */
function useYoutubeApi() {
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    if ((window as any).YT) { setLoaded(true); return; }
    const tag = document.createElement("script");
    tag.src = "https://www.youtube.com/iframe_api";
    document.getElementsByTagName("script")[0].parentNode?.insertBefore(tag, document.getElementsByTagName("script")[0]);
    (window as any).onYouTubeIframeAPIReady = () => setLoaded(true);
  }, []);
  return loaded;
}

/* ================================================================== */
/*  TOASTS                                                            */
/* ================================================================== */
function useToasts() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const idRef = useRef(0);
  const add = useCallback((type: Toast["type"], message: string) => {
    const id = ++idRef.current;
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4000);
  }, []);
  const remove = useCallback((id: number) => setToasts((prev) => prev.filter((t) => t.id !== id)), []);
  return { toasts, add, remove };
}

function ToastContainer({ toasts, onRemove }: { toasts: Toast[]; onRemove: (id: number) => void }) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed top-4 right-4 z-50 flex flex-col gap-2">
      {toasts.map((t) => (
        <div key={t.id} onClick={() => onRemove(t.id)}
          className={`cursor-pointer px-4 py-3 border-2 border-fg shadow-solid-sm font-bold text-sm animate-toast ${
            t.type === "ok" ? "bg-[#D1FAE5]" : t.type === "err" ? "bg-[#FEE2E2]" : "bg-[#DBEAFE]"}`}>
          {t.message}
        </div>
      ))}
    </div>
  );
}

/* ================================================================== */
/*  ADD SONG FORM                                                     */
/* ================================================================== */
function AddSongSection({ roomSlug, onAdded, onCancel, queueIds }: {
  roomSlug: string; onAdded: () => void; onCancel: () => void; queueIds: Set<string>;
}) {
  const [url, setUrl] = useState("");
  const [addedBy, setAddedBy] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [dupWarn, setDupWarn] = useState("");

  const extractId = extractYouTubeId;

  useEffect(() => {
    const id = extractId(url);
    setDupWarn(id && queueIds.has(id) ? "⚠️ Lagu ini sudah ada di antrean" : "");
  }, [url, queueIds]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!url.trim()) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/rooms/${roomSlug}/queue`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: url.trim(), addedBy: addedBy.trim() || "Anonim" }),
      });
      if (res.ok) { setUrl(""); setAddedBy(""); setDupWarn(""); onAdded(); }
      else { const d = await res.json(); alert(d.error || "Gagal"); }
    } catch { alert("Gagal terhubung"); }
    finally { setSubmitting(false); }
  };

  return (
    <div>
      <form onSubmit={submit}>
        <Input id="url" label="Link YouTube" placeholder="https://youtu.be/..." value={url}
          onChange={(e) => setUrl(e.target.value)} required autoFocus disabled={submitting} />
        {dupWarn && <p className="text-xs font-bold text-[#B45309] mt-1">{dupWarn}</p>}
        <Input id="name" label="Nama kamu" placeholder="Nama kamu" value={addedBy}
          onChange={(e) => setAddedBy(e.target.value)} maxLength={100} disabled={submitting} />
        <div className="flex gap-2 mt-2">
          <Button type="submit" disabled={submitting || !!dupWarn} className="flex-1 text-sm py-2">
            {submitting ? "⏳ ..." : "➕ Tambah"}
          </Button>
          <Button type="button" variant="danger" onClick={onCancel} disabled={submitting} className="text-sm py-2">Batal</Button>
        </div>
      </form>
      <div className="mt-3 p-2 bg-[#F1F5F9] border border-fg/20 text-[10px]">
        <strong>💡</strong> youtube.com/watch?v=..., youtu.be/..., shorts/, live/
      </div>
    </div>
  );
}

/* ================================================================== */
/*  YOUTUBE PLAYER (host only)                                        */
/* ================================================================== */
function YoutubePlayer({ youtubeId, onEnded, volume, fullscreen }: { youtubeId: string; onEnded: () => void; volume: number; fullscreen?: boolean }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<any>(null);
  const mountedRef = useRef(true);
  const ytReady = useYoutubeApi();
  const endedRef = useRef(onEnded);
  endedRef.current = onEnded;

  useEffect(() => { mountedRef.current = true; return () => { mountedRef.current = false; }; }, []);

  useEffect(() => {
    if (!ytReady || !containerRef.current) return;
    // Safely destroy old player
    if (playerRef.current) {
      try {
        const el = playerRef.current.getIframe?.();
        if (el && document.body.contains(el)) playerRef.current.destroy();
      } catch {}
      playerRef.current = null;
    }
    try {
      playerRef.current = new (window as any).YT.Player(containerRef.current, {
        videoId: youtubeId, playerVars: { autoplay: 1, controls: 0, modestbranding: 1, rel: 0, playsinline: 1 },
        events: {
          onReady: (ev: any) => { try { if (mountedRef.current) ev.target.setVolume(volume); } catch {} },
          onStateChange: (ev: any) => { if (ev.data === 0 && mountedRef.current) endedRef.current(); },
          onError: () => { setTimeout(() => { if (mountedRef.current) endedRef.current(); }, 3000); },
        },
      });
    } catch {}
    return () => {
      if (playerRef.current) {
        try {
          const el = playerRef.current.getIframe?.();
          if (el && document.body.contains(el)) playerRef.current.destroy();
        } catch {}
        playerRef.current = null;
      }
    };
  }, [youtubeId, ytReady]);

  useEffect(() => { try { playerRef.current?.setVolume(volume); } catch {} }, [volume]);

  return <div ref={containerRef} className={fullscreen ? "w-full h-full" : "aspect-video w-full bg-fg/5 border-2 border-fg"} />;
}

function VolumeControl({ volume, onChange }: { volume: number; onChange: (v: number) => void }) {
  return (
    <div className="flex items-center gap-2 shrink-0">
      <span className="text-xs font-bold">{volume}%</span>
      <input type="range" min={0} max={100} value={volume} onChange={(e) => onChange(Number(e.target.value))} className="w-20 accent-primary cursor-pointer" />
    </div>
  );
}

/* ================================================================== */
/*  STATS                                                             */
/* ================================================================== */
function StatsPanel({ roomSlug }: { roomSlug: string }) {
  const [stats, setStats] = useState<{ total: number; top: string; topCount: number }>({ total: 0, top: "", topCount: 0 });
  const today = new Date().toISOString().slice(0, 10);
  useEffect(() => {
    let cancelled = false;
    const fetchStats = async () => {
      try {
        const res = await fetch(`/api/rooms/${roomSlug}/queue?all=1`);
        const data: Song[] = await res.json();
        if (cancelled || !Array.isArray(data)) return;
        const todaySongs = data.filter((s) => s.status === "PLAYED" && s.createdAt.slice(0, 10) === today);
        const reqMap: Record<string, number> = {};
        todaySongs.forEach((s) => { reqMap[s.addedBy] = (reqMap[s.addedBy] || 0) + 1; });
        const top = Object.entries(reqMap).sort((a, b) => b[1] - a[1])[0];
        setStats({ total: todaySongs.length, top: top ? top[0] : "", topCount: top ? top[1] : 0 });
      } catch {}
    };
    fetchStats();
    const iv = setInterval(fetchStats, 60000);
    return () => { cancelled = true; clearInterval(iv); };
  }, [today, roomSlug]);

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between text-xs"><span className="text-muted">🎵 Diputar hari ini</span><span className="font-display text-base">{stats.total}</span></div>
      {stats.top && <div className="flex items-center justify-between text-xs"><span className="text-muted">👑 Top</span><span className="font-bold">{stats.top} ({stats.topCount})</span></div>}
    </div>
  );
}

/* ================================================================== */
/*  MAIN PAGE                                                         */
/* ================================================================== */
export default function RoomPage() {
  const params = useParams();
  const roomSlug = params.roomSlug as string;

  /* ---- anonymous client ID (for voting) ---- */
  const [clientId, setClientId] = useState<string>("");
  useEffect(() => {
    const key = "playlist-client-id";
    let id = localStorage.getItem(key);
    if (!id) {
      id = "anon-" + crypto.randomUUID().slice(0, 8);
      localStorage.setItem(key, id);
    }
    setClientId(id);
  }, []);

  /* ---- host session ---- */
  const [isHost, setIsHost] = useState(false);
  const [showPinForm, setShowPinForm] = useState(false);
  const [hostPin, setHostPin] = useState("");
  const [pinError, setPinError] = useState("");
  const [pinChecking, setPinChecking] = useState(true);

  /* check stored session on mount */
  useEffect(() => {
    const check = async () => {
      try {
        const stored = localStorage.getItem(`playlist-pin-${roomSlug}`);
        if (stored) {
          const res = await fetch(`/api/rooms/${roomSlug}`, {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ pin: stored }),
          });
          const data = await res.json();
          if (data.valid) setIsHost(true);
          else localStorage.removeItem(`playlist-pin-${roomSlug}`);
        }
      } catch {}
      setPinChecking(false);
    };
    check();
  }, [roomSlug]);

  const verifyHostPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setPinError("");
    try {
      const res = await fetch(`/api/rooms/${roomSlug}`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ pin: hostPin }),
      });
      const data = await res.json();
      if (data.valid) {
        localStorage.setItem(`playlist-pin-${roomSlug}`, hostPin);
        setIsHost(true);
        setShowPinForm(false);
      } else {
        setPinError("PIN salah");
      }
    } catch {
      setPinError("Gagal terhubung");
    }
  };

  /* ---- vote tracking ---- */
  const [votedIds, setVotedIds] = useState<Set<string>>(new Set());
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`playlist-votes-${roomSlug}`);
      if (raw) setVotedIds(new Set(JSON.parse(raw)));
    } catch {}
  }, [roomSlug]);

  /* ---- data ---- */
  const [songs, setSongs] = useState<Song[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [current, setCurrent] = useState<Song | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [history, setHistory] = useState<Song[]>([]);
  const [volume, setVolume] = useState(80);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const { toasts, add: addToast, remove: removeToast } = useToasts();
  const lastFetchRef = useRef<number>(Date.now());
  const currentRef = useRef<Song | null>(null);
  const playerWrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => { currentRef.current = current; }, [current]);
  const [addUrl, setAddUrl] = useState(`/${roomSlug}`);
  useEffect(() => { setAddUrl(`${window.location.origin}/${roomSlug}`); }, [roomSlug]);

  /* ---- fetch ---- */
  const fetchQueue = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const res = await fetch(`/api/rooms/${roomSlug}/queue`);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      if (Array.isArray(data)) {
        setSongs(data);
        // Only auto-set current for guests; hosts manage it explicitly
        if (!isHost) {
          const playing = data.find((s: Song) => s.status === "PLAYING");
          setCurrent(playing || null);
        }
        setError("");
        lastFetchRef.current = Date.now();
      }
    } catch (e: any) {
      if (!silent) setError("Gagal memuat: " + (e.message || ""));
    } finally { if (!silent) setLoading(false); }
 }, [roomSlug, isHost]);

  const sseCallbackRef = useRef(() => fetchQueue(true));
  sseCallbackRef.current = () => fetchQueue(true);
  useSse(roomSlug, sseCallbackRef);

  useEffect(() => {
    fetchQueue(false);
    const iv = setInterval(() => fetchQueue(true), 10000);
    return () => clearInterval(iv);
  }, [fetchQueue]);

  /* ---- actions (host only) ---- */
  const handleAdded = useCallback(() => { setShowAdd(false); addToast("ok", "✅ Lagu ditambahkan!"); fetchQueue(true); }, [addToast, fetchQueue]);

  const playSong = useCallback(async (song: Song) => {
    try {
      const res = await fetch(`/api/rooms/${roomSlug}/queue/${song.id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "PLAYING" }),
      });
      if (res.ok) { setCurrent(song); fetchQueue(true); } else addToast("err", "Gagal memutar");
    } catch { addToast("err", "Gagal memutar"); }
  }, [addToast, fetchQueue, roomSlug]);

  const autoPlayNext = useCallback(async () => {
    try {
      const res = await fetch(`/api/rooms/${roomSlug}/queue`);
      if (!res.ok) return;
      const data: Song[] = await res.json();
      const next = data.find((s) => s.status === "QUEUED");
      if (next) {
        await fetch(`/api/rooms/${roomSlug}/queue/${next.id}`, {
          method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "PLAYING" }),
        });
        setCurrent(next);
        setSongs(data.map((s) => (s.id === next.id ? { ...s, status: "PLAYING" as const } : s)));
      } else { setCurrent(null); setSongs(data); }
    } catch { setCurrent(null); }
  }, [roomSlug]);

  const handleEnded = useCallback(async () => {
    const c = currentRef.current; if (!c) return;
    try { await fetch(`/api/rooms/${roomSlug}/queue/${c.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "PLAYED" }) }); } catch {}
    await autoPlayNext();
  }, [autoPlayNext, roomSlug]);

  const skipSong = useCallback(async () => {
    const c = currentRef.current; if (!c) return;
    try {
      await fetch(`/api/rooms/${roomSlug}/queue/${c.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "SKIPPED" }) });
      addToast("info", "⏭ Diskip"); await autoPlayNext();
    } catch { addToast("err", "Gagal skip"); }
  }, [addToast, autoPlayNext, roomSlug]);

  const removeSong = useCallback(async (id: string, title: string) => {
    if (!confirm(`Hapus "${title}"?`)) return;
    try {
      const res = await fetch(`/api/rooms/${roomSlug}/queue/${id}`, { method: "DELETE" });
      if (res.ok) { fetchQueue(true); addToast("info", "🗑 Dihapus"); if (currentRef.current?.id === id) setCurrent(null); }
      else addToast("err", "Gagal menghapus");
    } catch { addToast("err", "Gagal menghapus"); }
  }, [addToast, fetchQueue, roomSlug]);

  const moveToTop = useCallback(async (id: string) => {
    try {
      const res = await fetch(`/api/rooms/${roomSlug}/queue/${id}`, {
        method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "move-to-top" }),
      });
      if (res.ok) { fetchQueue(true); addToast("info", "⬆️ Ke atas"); } else addToast("err", "Gagal");
    } catch { addToast("err", "Gagal"); }
  }, [addToast, fetchQueue, roomSlug]);

  const toggleVote = useCallback(async (songId: string, songTitle: string) => {
    if (!clientId) return;
    const alreadyVoted = votedIds.has(songId);

    // Optimistic update
    setVotedIds((prev) => {
      const next = new Set(prev);
      if (alreadyVoted) next.delete(songId);
      else next.add(songId);
      return next;
    });
    // Update song vote count optimistically
    setSongs((prev) =>
      prev.map((s) =>
        s.id === songId ? { ...s, votes: s.votes + (alreadyVoted ? -1 : 1) } : s
      )
    );

    // Persist voted IDs to localStorage
    try {
      const key = `playlist-votes-${roomSlug}`;
      const raw = localStorage.getItem(key);
      const list: string[] = raw ? JSON.parse(raw) : [];
      const updated = alreadyVoted
        ? list.filter((id) => id !== songId)
        : [...list, songId];
      localStorage.setItem(key, JSON.stringify(updated));
    } catch {}

    try {
      const res = await fetch(
        `/api/rooms/${roomSlug}/queue/${songId}/vote`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ clientId }),
        }
      );
      const data = await res.json();
      if (res.ok) {
        if (data.action === "voted") {
          addToast("ok", `👍 Voted "${songTitle.slice(0, 30)}"`);
        } else {
          addToast("info", `👍 Unvoted "${songTitle.slice(0, 30)}"`);
        }
        // Re-sync actual vote count from server
        setTimeout(() => fetchQueue(true), 300);
      } else {
        // Rollback on failure
        setVotedIds((prev) => {
          const next = new Set(prev);
          if (alreadyVoted) next.add(songId);
          else next.delete(songId);
          return next;
        });
        setSongs((prev) =>
          prev.map((s) =>
            s.id === songId
              ? { ...s, votes: s.votes + (alreadyVoted ? 1 : -1) }
              : s
          )
        );
        addToast("err", data.error || "Gagal vote");
      }
    } catch {
      // Rollback
      setVotedIds((prev) => {
        const next = new Set(prev);
        if (alreadyVoted) next.add(songId);
        else next.delete(songId);
        return next;
      });
      setSongs((prev) =>
        prev.map((s) =>
          s.id === songId
            ? { ...s, votes: s.votes + (alreadyVoted ? 1 : -1) }
            : s
        )
      );
      addToast("err", "Gagal terhubung");
    }
  }, [clientId, votedIds, roomSlug, addToast, fetchQueue]);

  const fetchHistory = useCallback(async () => {
    try {
      const res = await fetch(`/api/rooms/${roomSlug}/queue?all=1`);
      const data = await res.json();
      if (Array.isArray(data)) {
        const played = data.filter((s: Song) => s.status === "PLAYED" || s.status === "SKIPPED");
        // Dedupe by youtubeId — keep only the most recent entry per song
        const seen = new Set<string>();
        const unique = played.filter((s: Song) => {
          if (seen.has(s.youtubeId)) return false;
          seen.add(s.youtubeId);
          return true;
        });
        setHistory(unique);
      }
    } catch {}
  }, [roomSlug]);

  const toggleHistory = useCallback(() => { if (!showHistory) fetchHistory(); setShowHistory((p) => !p); }, [showHistory, fetchHistory]);

  const replaySong = useCallback(async (song: Song) => {
    try {
      const res = await fetch(`/api/rooms/${roomSlug}/queue`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: `https://youtu.be/${song.youtubeId}`, addedBy: song.addedBy }),
      });
      if (res.ok) { fetchQueue(true); addToast("ok", "＋ Ditambah ke antrean"); } else addToast("err", "Gagal");
    } catch { addToast("err", "Gagal"); }
  }, [addToast, fetchQueue, roomSlug]);

  const toggleFullscreen = useCallback(() => {
    const el = document.getElementById("playlist-fullscreen-target");
    if (!el) return;
    if (!document.fullscreenElement) {
      el.requestFullscreen().then(() => setIsFullscreen(true)).catch(() => {});
    } else {
      document.exitFullscreen().then(() => setIsFullscreen(false)).catch(() => {});
    }
  }, []);

  // sync fullscreen state on Escape key
  useEffect(() => {
    const handler = () => { if (!document.fullscreenElement) setIsFullscreen(false); };
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  /* ---- derived ---- */
  const queued = songs.filter((s) => s.status === "QUEUED");
  const activeIds = useRef(new Set<string>());
  activeIds.current = new Set(songs.filter((s) => s.status === "QUEUED" || s.status === "PLAYING").map((s) => s.youtubeId));
  const isStale = Date.now() - lastFetchRef.current > 30000;
  const hasVotedCurrent = current ? votedIds.has(current.id) : false;

  /* ================================================================ */
  return (
    <div id="playlist-fullscreen-target" className="min-h-screen p-4 md:p-6">

      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {/* HEADER */}
      <header className="mb-6 max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <svg width="28" height="28" viewBox="0 0 32 32" fill="none" className="shrink-0">
            <rect x="2" y="2" width="28" height="28" rx="3" fill="#2563EB" stroke="#0F172A" strokeWidth="2.5"/>
            <path d="M9 10H19" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
            <path d="M9 16H16" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
            <path d="M9 22H13" stroke="white" strokeWidth="2.5" strokeLinecap="round"/>
            <path d="M22 13L22 22M22 13L26 17.5L22 22" stroke="#FBBF24" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          </svg>
          <div>
            <h1 className="font-display text-xl md:text-2xl leading-tight">Playlist</h1>
            <p className="text-muted text-[11px] leading-tight">{roomSlug} {isHost && <span className="text-primary font-bold">— Host</span>}</p>
          </div>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {!pinChecking && (
            isHost ? (
              <button onClick={() => { localStorage.removeItem(`playlist-pin-${roomSlug}`); window.location.reload(); }}
                className="group text-[10px] font-bold border-2 border-fg bg-card px-2 py-1 hover:bg-danger/10 hover:border-danger cursor-pointer">
                <span className="group-hover:hidden">🔓 Host</span>
                <span className="hidden group-hover:inline text-danger">Logout</span>
              </button>
            ) : showPinForm ? (
              <form onSubmit={verifyHostPin} className="flex items-center gap-1">
                <input type="password" placeholder="PIN" value={hostPin} onChange={(e) => setHostPin(e.target.value)}
                  maxLength={6} autoFocus className="w-16 px-2 py-1 text-xs border-2 border-fg" />
                <button type="submit" disabled={!hostPin.trim()}
                  className="text-[11px] font-bold border-2 border-fg bg-primary text-white px-2 py-1 disabled:opacity-50 cursor-pointer">OK</button>
                <button type="button" onClick={() => setShowPinForm(false)} className="text-[11px] text-muted hover:text-fg">✕</button>
              </form>
            ) : (
              <button onClick={() => { setHostPin(""); setPinError(""); setShowPinForm(true); }}
                className="group text-[11px] font-bold border-2 border-fg bg-card px-2 py-1 hover:bg-primary/10 cursor-pointer">
                <span className="group-hover:hidden">Ingin Jadi Host?</span>
                <span className="hidden group-hover:inline">Login</span>
              </button>
            )
          )}
          <span className="text-xs font-bold bg-fg text-white px-2 py-1 border-2 border-fg">⏳ {queued.length}</span>
        </div>
      </header>
      {pinError && <div className="max-w-6xl mx-auto mb-4 p-2 border-2 border-fg bg-[#FEE2E2] text-xs font-bold">{pinError}</div>}

      {/* ALERTS */}
      <div className="max-w-6xl mx-auto mb-4">
        {error && <div className="p-3 border-2 border-fg bg-[#FEE2E2] font-semibold text-sm flex items-center justify-between"><span>❌ {error}</span><button className="font-bold underline" onClick={() => fetchQueue(false)}>Retry</button></div>}
        {isStale && !error && <div className="p-2 border-2 border-fg/40 bg-[#FEF3C7] text-xs font-semibold text-center">⚠️ Data mungkin tidak terbaru</div>}
      </div>

      {/* MAIN 2-COLUMN */}
      <div className="max-w-6xl mx-auto flex flex-col lg:flex-row gap-6">
        <div className="flex-1 min-w-0 flex flex-col gap-6">

          {/* NOW PLAYING — single player instance (CSS-based fullscreen, no remount) */}
          <div ref={isHost && current ? playerWrapRef : undefined}>
            {current ? (
              <div className={isFullscreen ? "fixed inset-0 z-50 bg-black flex flex-col" : ""}>
                {/* Fullscreen-only: top-right controls */}
                {isFullscreen && (
                  <div className="absolute top-3 right-3 z-20 flex items-center gap-2">
                    <div className="text-white text-xs font-bold">{volume}%</div>
                    <input type="range" min={0} max={100} value={volume} onChange={(e) => setVolume(Number(e.target.value))} className="w-16 accent-white cursor-pointer" />
                    <button onClick={skipSong}
                      className="text-[10px] font-bold border border-red-500/50 text-red-400 px-2 py-0.5 hover:bg-red-500/10">
                      ⏭ Skip
                    </button>
                    <button onClick={toggleFullscreen}
                      className="text-white/40 hover:text-white text-xs font-bold border border-white/15 px-2 py-0.5">
                      ⛶ Keluar
                    </button>
                  </div>
                )}

                {/* Normal mode: wrap in Card with header */}
                {!isFullscreen ? (
                  <Card>
                    <CardHeader className="flex items-center justify-between flex-wrap gap-2">
                      <span className="font-display">▶ Sedang Diputar</span>
                      {isHost && <div className="flex items-center gap-2"><VolumeControl volume={volume} onChange={setVolume} /><button onClick={toggleFullscreen} className="neo-btn text-[10px] py-1 px-2">⛶ Penuh</button></div>}
                    </CardHeader>
                    {isHost && (
                      <YoutubePlayer youtubeId={current.youtubeId} onEnded={handleEnded} volume={volume} />
                    )}
                    <div className="mt-4 flex flex-col sm:flex-row sm:items-center gap-3">
                      {current.thumbnail && !isHost && <img src={current.thumbnail} alt="" className="w-20 h-12 object-cover border-2 border-fg shrink-0" />}
                      <div className="flex-1 min-w-0">
                        <h2 className="font-display text-base truncate">{current.title}</h2>
                        <p className="text-sm text-muted">🎵 diminta oleh: <strong>{current.addedBy}</strong></p>
                      </div>
                      {/* Vote on now-playing */}
                      <div className="flex items-center gap-1 shrink-0">
                        <span className={`text-xs font-bold min-w-[1.5rem] text-center ${hasVotedCurrent ? "text-primary" : "text-muted"}`}>
                          {current.votes}
                        </span>
                        <button
                          onClick={() => toggleVote(current.id, current.title)}
                          className={`text-sm font-bold border-2 px-2 py-1 transition-all cursor-pointer ${
                            hasVotedCurrent
                              ? "bg-primary text-white border-primary shadow-solid-sm"
                              : "bg-card text-muted border-fg/30 hover:border-primary hover:text-primary"
                          }`}
                          title={hasVotedCurrent ? "Batal vote" : "Vote lagu ini"}
                        >
                          {hasVotedCurrent ? "👎" : "👍"}
                        </button>
                      </div>
                      {isHost && <div className="flex gap-2 shrink-0"><Button variant="danger" size="sm" onClick={skipSong}>⏭ Skip</Button><Button variant="danger" size="sm" onClick={() => removeSong(current.id, current.title)}>🗑 Hapus</Button></div>}
                    </div>
                  </Card>
                ) : (
                  /* Fullscreen mode: player fills screen + overlay elements */
                  <>
                    <div className="flex-1 flex items-center justify-center">
                      <div className="w-full h-full">
                        <YoutubePlayer youtubeId={current.youtubeId} onEnded={handleEnded} volume={volume} fullscreen />
                      </div>
                    </div>
                    {/* Song info — top left */}
                    <div className="absolute top-3 left-3 z-20 max-w-[60%] pointer-events-none">
                      <p className="text-white/80 text-xs md:text-sm truncate drop-shadow-lg">{current.title} — <span className="text-white/40">🎵 {current.addedBy}</span></p>
                      {current.votes > 0 && <p className="text-white/50 text-[10px] mt-0.5 drop-shadow-lg">👍 {current.votes} vote</p>}
                    </div>
                    {/* QR floating */}
                    <div className="absolute bottom-3 right-3 z-20">
                      {addUrl ? <QRCode url={addUrl} /> : <div className="w-14 h-14 bg-white/10" />}
                    </div>
                    {/* Running text — queue ticker at bottom */}
                    <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/80 to-transparent pt-3 pb-1.5 px-4">
                      {queued.length > 0 ? (
                        <div className="overflow-hidden whitespace-nowrap">
                          <p className="inline-block animate-marquee text-white/60 text-[11px]">
                            {queued.map((s, i) => (
                              <span key={s.id}>
                                {i > 0 && <span className="mx-2 text-white/20">│</span>}
                                {i + 1}. {s.title}
                              </span>
                            ))}
                            <span className="mx-2 text-white/20">│</span>
                            <span className="text-white/40">📱 Tambah lagu? Scan QR-Code atau kunjungi: {addUrl}</span>
                            <span className="mx-2 text-white/20">│</span>
                            {queued.map((s, i) => (
                              <span key={`dup-${s.id}`}>
                                {i > 0 && <span className="mx-2 text-white/20">│</span>}
                                {i + 1}. {s.title}
                              </span>
                            ))}
                          </p>
                        </div>
                      ) : (
                        <p className="text-white/30 text-[11px] text-center">Antrean kosong</p>
                      )}
                    </div>
                  </>
                )}
              </div>
            ) : (
              <Card className="text-center py-10">
                <p className="text-5xl mb-4">🎵</p>
                <h2 className="font-display text-xl mb-2">Belum ada lagu</h2>
                <p className="text-muted mb-4">Tambah lagu atau mulai antrean</p>
                {queued.length > 0 && isHost && <Button variant="success" onClick={() => playSong(queued[0])}>▶ Mulai ({queued.length} lagu)</Button>}
              </Card>
            )}
          </div>

          {/* ADD SONG */}
          <Card>
            <button onClick={() => setShowAdd((p) => !p)} className="w-full neo-btn text-sm py-2">
              {showAdd ? "← Tutup Form" : "➕ Tambah Lagu"}
            </button>
            {showAdd && (
              <div className="mt-4">
                <AddSongSection roomSlug={roomSlug} onAdded={handleAdded} onCancel={() => setShowAdd(false)} queueIds={activeIds.current} />
              </div>
            )}
          </Card>

          {/* QUEUE */}
          <Card>
            <CardHeader className="flex items-center justify-between">
              <span>⏳ Antrean ({queued.length} lagu)</span>
              {queued.length > 0 && !current && isHost && <Button size="sm" variant="success" onClick={() => playSong(queued[0])}>▶ Mulai</Button>}
            </CardHeader>
            {loading && songs.length === 0 ? (
              <div className="text-center py-8"><p className="text-2xl mb-2 animate-bounce">🎵</p><p className="text-sm text-muted">Memuat...</p></div>
            ) : queued.length === 0 ? (
              <div className="text-center py-8"><p className="text-muted text-sm">Antrean kosong. Tambah lagu!</p></div>
            ) : (
              <div className="divide-y-2 divide-dashed divide-fg/20 max-h-[55vh] overflow-y-auto">
                {queued.map((s, i) => {
                  const hasVoted = votedIds.has(s.id);
                  return (
                  <div key={s.id} className="flex items-center gap-3 py-3 px-2 hover:bg-primary/5">
                    <span className="font-display text-muted text-sm w-8 shrink-0 text-center">#{i + 1}</span>
                    {s.thumbnail ? <img src={s.thumbnail} alt="" className="w-20 h-11 object-cover border-2 border-fg shrink-0" loading="lazy" />
                      : <div className="w-20 h-11 bg-fg/10 border-2 border-fg shrink-0 flex items-center justify-center text-xs text-muted">🎵</div>}
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-sm truncate">{s.title}</p>
                      <p className="text-xs text-muted">dari: <strong>{s.addedBy}</strong></p>
                    </div>
                    {/* Vote button & count */}
                    <div className="flex items-center gap-1 shrink-0">
                      <span className={`text-xs font-bold min-w-[1.5rem] text-center ${hasVoted ? "text-primary" : "text-muted"}`}>
                        {s.votes > 0 ? s.votes : ""}
                      </span>
                      <button
                        onClick={() => toggleVote(s.id, s.title)}
                        className={`text-sm font-bold border-2 px-2 py-1 transition-all cursor-pointer ${
                          hasVoted
                            ? "bg-primary text-white border-primary shadow-solid-sm"
                            : "bg-card text-muted border-fg/30 hover:border-primary hover:text-primary"
                        }`}
                        title={hasVoted ? "Batal vote" : "Vote lagu ini"}
                      >
                        {hasVoted ? "👍" : "👍"}
                      </button>
                    </div>
                    {isHost && (
                      <div className="flex gap-1 shrink-0">
                        {!current && <Button size="sm" onClick={() => playSong(s)}>▶</Button>}
                        {i > 0 && <Button size="sm" variant="secondary" onClick={() => moveToTop(s.id)} title="Ke atas">⬆️</Button>}
                        <Button variant="danger" size="sm" onClick={() => removeSong(s.id, s.title)}>✕</Button>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>

        {/* SIDEBAR */}
        <div className="w-full lg:w-64 shrink-0 flex flex-col gap-4">
          <Card className="text-center">
            <p className="font-bold text-[11px] mb-2 uppercase tracking-wider">📱 Scan dari HP</p>
            <div className="flex justify-center">{addUrl ? <QRCode url={addUrl} /> : <div className="w-32 h-32 bg-fg/10 border-2 border-fg" />}</div>
            {addUrl && <p className="text-[10px] text-muted mt-2 break-all leading-tight">{addUrl}</p>}
          </Card>
          <Card><CardHeader className="text-sm">📊 Statistik Hari Ini</CardHeader><StatsPanel roomSlug={roomSlug} /></Card>

          <Card>
            <button onClick={toggleHistory} className="w-full text-sm font-bold flex items-center justify-center gap-1 hover:text-primary">
              {showHistory ? "🔼 Sembunyikan Riwayat" : "🔽 Lihat Riwayat"}
            </button>
            {showHistory && (
              <div className="mt-3">
                {history.length === 0 ? <p className="text-xs text-muted text-center py-2">Belum ada riwayat</p> : (
                  <div className="divide-y-2 divide-dashed divide-fg/20 max-h-[30vh] overflow-y-auto">
                    {history.map((s) => (
                      <div key={s.id} className="flex items-center gap-2 py-2 hover:bg-primary/5">
                        {s.thumbnail ? <img src={s.thumbnail} alt="" className="w-14 h-8 object-cover border-2 border-fg shrink-0" loading="lazy" />
                          : <div className="w-14 h-8 bg-fg/10 border-2 border-fg shrink-0 flex items-center justify-center text-[10px]">🎵</div>}
                        <div className="flex-1 min-w-0"><p className="font-semibold text-[11px] truncate">{s.title}</p><p className="text-[10px] text-muted">{s.status === "PLAYED" ? "✅" : "⏭"} {s.addedBy}</p></div>
                        <button onClick={() => replaySong(s)}
                          className="text-[11px] font-bold border-2 border-fg bg-card px-1.5 py-0.5 hover:bg-primary/10 cursor-pointer shrink-0">＋</button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </Card>
        </div>
      </div>

      <footer className="max-w-6xl mx-auto text-center text-[10px] text-muted mt-8 pb-4">
        Playlist v2.0 — {roomSlug} {isHost ? "— Host" : "— Guest"}
      </footer>
    </div>
  );
}
