"use client";

import { useEffect, useState } from "react";

// Room photos (meeting_room_metadata.thumbnail_link). The files in the Supabase
// "room-thumbs" bucket are served with Cache-Control max-age=1y, so once the
// browser has one it never asks again; this module adds the two things HTTP
// caching can't: warming that cache before a modal opens, and remembering which
// URLs already decoded so a re-opened banner shows at once instead of fading in.

export const DEFAULT_ROOM_THUMBNAIL = "/default-room-thumbnail.png";

const loaded = new Set<string>(); // decoded in this tab: render without the fade
const warmed = new Set<string>(); // prefetch already requested

/**
 * Fetch room thumbnails into the browser cache while the page is idle, a few at
 * a time, so banners in the booking / wiki / scout screens appear instantly.
 * Skipped on Save-Data or 2G connections. Safe to call repeatedly.
 */
export function prefetchRoomThumbs(urls: (string | null | undefined)[]) {
  if (typeof window === "undefined") return;
  const conn = (navigator as any).connection;
  if (conn?.saveData || /(^|-)2g$/.test(conn?.effectiveType ?? "")) return;

  const queue = [...new Set(urls.filter((u): u is string => !!u))].filter(
    (u) => !warmed.has(u) && !loaded.has(u),
  );
  if (!queue.length) return;
  queue.forEach((u) => warmed.add(u));

  const idle: (cb: () => void) => void =
    (window as any).requestIdleCallback ?? ((cb: () => void) => setTimeout(cb, 300));

  const next = () => {
    const url = queue.shift();
    if (!url) return;
    const img = new Image();
    img.decoding = "async";
    (img as any).fetchPriority = "low";
    img.onload = () => {
      loaded.add(url);
      idle(next);
    };
    img.onerror = () => idle(next);
    img.src = url;
  };
  // Three parallel lanes keep it quick without hogging the connection.
  idle(() => {
    next();
    next();
    next();
  });
}

type Props = {
  src?: string | null;
  alt: string;
  className?: string;
};

/**
 * Lazy, async-decoded room photo that fades in over the parent's skeleton
 * background and falls back to the default thumbnail when the link is broken.
 * The parent sizes it (it fills it with object-cover).
 */
export function RoomThumb({ src, alt, className = "" }: Props) {
  const url = src || DEFAULT_ROOM_THUMBNAIL;
  const [current, setCurrent] = useState(url);
  const [ready, setReady] = useState(() => loaded.has(url));

  useEffect(() => {
    setCurrent(url);
    setReady(loaded.has(url));
  }, [url]);

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={current}
      alt={alt}
      loading="lazy"
      decoding="async"
      // A cached image can finish before React attaches onLoad: check on mount.
      ref={(el) => {
        if (el?.complete && el.naturalWidth > 0 && !ready) {
          loaded.add(current);
          setReady(true);
        }
      }}
      onLoad={() => {
        loaded.add(current);
        setReady(true);
      }}
      onError={() => {
        if (current !== DEFAULT_ROOM_THUMBNAIL) setCurrent(DEFAULT_ROOM_THUMBNAIL);
      }}
      className={`h-full w-full object-cover transition-opacity duration-300 ease-out ${
        ready ? "opacity-100" : "opacity-0"
      } ${className}`}
    />
  );
}
