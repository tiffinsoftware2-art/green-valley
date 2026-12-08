/**
 * Async content loaders.
 * - Hero + progress video: static data in src/data/content.ts.
 * - Progress updates: published project updates fetched from the backend API (managed in Admin → Updates).
 * Server-only (uses fs via ./media for the images in /public, and the backend API for updates).
 */
import {
  heroSlides,
  progressVideo,
  banner,
  type HeroSlide,
  type ProgressVideo,
  type Banner,
} from "@/data/content";
import { publicGet } from "@/lib/api";
import { mediaExists, versioned } from "./media";
import { resolveProgressVideo, type ResolvedProgressVideo } from "./progressVideo";

export type ProgressUpdate = { id: string; date: string; title: string; text: string; percent: number };

export async function getHeroSlides(): Promise<HeroSlide[]> {
  return heroSlides;
}

export async function getProgressVideo(): Promise<ProgressVideo> {
  return progressVideo;
}

/** Published project updates, newest first (the admin panel controls what is published). */
export async function getPublishedUpdates(limit = 4): Promise<ProgressUpdate[]> {
  try {
    const { updates } = await publicGet<{ updates: ProgressUpdate[] }>(`/api/public/updates?limit=${limit}`);
    return updates;
  } catch (err) {
    console.error("[content] could not load project updates", err);
    return [];
  }
}

/** Hero slides whose image actually exists, with content-versioned URLs (see versioned()). */
export async function getAvailableHeroSlides(): Promise<HeroSlide[]> {
  return (await getHeroSlides())
    .filter((s) => mediaExists(s.src))
    .map((s) => ({
      ...s,
      src: versioned(s.src),
      // Small-screen poster versions are optional: drop any whose file is missing (falls back to src).
      tabletSrc: mediaExists(s.tabletSrc) ? versioned(s.tabletSrc) : undefined,
      mobileSrc: mediaExists(s.mobileSrc) ? versioned(s.mobileSrc) : undefined,
    }));
}

/** The progress video, resolved for rendering (valid YouTube ID or existing file), else null. */
export async function getAvailableProgressVideo(): Promise<ResolvedProgressVideo | null> {
  return resolveProgressVideo(await getProgressVideo(), { exists: mediaExists, version: versioned });
}

/** The Progress section (and its nav link / hero CTA) shows if there is a video or any published update. */
export async function hasProgressSection(): Promise<boolean> {
  const [video, list] = await Promise.all([getAvailableProgressVideo(), getPublishedUpdates(1)]);
  return video !== null || list.length > 0;
}
export async function getBanner(): Promise<Banner | null> {
  if (!mediaExists(banner.src)) return null;
  return { ...banner, src: versioned(banner.src) };
}