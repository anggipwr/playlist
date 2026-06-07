import { z } from "zod";

export const addSongSchema = z.object({
  url: z
    .string()
    .min(1, "Link YouTube wajib diisi")
    .regex(
      /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|v\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/,
      "Format link YouTube tidak valid"
    ),
  addedBy: z.string().max(100, "Nama maksimal 100 karakter").optional().default("Anonim"),
});

export const updateStatusSchema = z.object({
  status: z.enum(["QUEUED", "PLAYING", "PLAYED", "SKIPPED"]),
});

export type AddSongInput = z.infer<typeof addSongSchema>;
