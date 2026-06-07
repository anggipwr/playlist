const YOUTUBE_REGEX =
  /(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/|v\/|live\/)|youtu\.be\/)([a-zA-Z0-9_-]{11})/;

export function extractYouTubeId(url: string): string | null {
  const match = url.match(YOUTUBE_REGEX);
  return match ? match[1] : null;
}

export function getThumbnailUrl(youtubeId: string): string {
  return `https://img.youtube.com/vi/${youtubeId}/hqdefault.jpg`;
}

export async function fetchYouTubeTitle(
  youtubeId: string
): Promise<{ title: string; thumbnail: string }> {
  try {
    const res = await fetch(
      `https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${youtubeId}&format=json`,
      { next: { revalidate: 0 } }
    );
    if (!res.ok) throw new Error("oEmbed failed");
    const data = await res.json();
    return {
      title: data.title || "Unknown Title",
      thumbnail: getThumbnailUrl(youtubeId),
    };
  } catch {
    return {
      title: "Unknown Title",
      thumbnail: getThumbnailUrl(youtubeId),
    };
  }
}
