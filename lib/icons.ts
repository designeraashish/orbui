/* ============================================================
   ICONS
   OrbUI's one icon language: Lucide's geometry on a 24px grid,
   drawn at 16px (`size-icon`), 14px (`size-icon-sm`) in dense
   rows. Stroke 2 on the grid, round caps and joins, currentColor.
   Every icon used by more than one component lives here; an icon
   only one component needs can stay in that file, drawn the same
   way. No sparkles or wands for AI. Import-free on purpose: it
   ships beside a component as `lib/icons.ts`, like the other helpers.
   ============================================================ */

export const icons = {
  check: "M20 6 9 17l-5-5",
  x: "M18 6 6 18M6 6l12 12",
  plus: "M5 12h14M12 5v14",
  chevronDown: "m6 9 6 6 6-6",
  chevronUp: "m18 15-6-6-6 6",
  chevronLeft: "m15 18-6-6 6-6",
  chevronRight: "m9 18 6-6-6-6",
  arrowUp: "m5 12 7-7 7 7M12 19V5",
  arrowRight: "M5 12h14M12 5l7 7-7 7",
  expand: "M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7",
  copy: "M10 8h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H10a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2zM4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2",
  file: "M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7zM14 2v4a2 2 0 0 0 2 2h4",
  retry: "M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8M21 3v5h-5",
  mic: "M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3",
  pause: "M8 5v14M16 5v14",
  stop: "M7 5h10a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z",
  /** Filled: media controls draw these with `fill="currentColor"`. */
  mediaPlay: "M6 3l14 9-14 9z",
  /** Filled: media controls draw these with `fill="currentColor"`. */
  mediaPause: "M6 4h4v16H6zM14 4h4v16h-4z",
  lock: "M7 11V7a5 5 0 0 1 10 0v4M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2z",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  alert: "m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3M12 9v4M12 17h.01",
  shield: "M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z",
  /** A loading arc: spin it with `m.loop("spin")`. */
  spinner: "M21 12a9 9 0 1 1-6.22-8.56",
  newChat: "M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7M18.38 2.63a1 1 0 0 1 3 3l-9.02 9.01a2 2 0 0 1-.85.51l-2.87.84a.5.5 0 0 1-.62-.62l.84-2.87a2 2 0 0 1 .5-.85z",
  /** Variations of an image: four tiles (never a sparkle). */
  vary: "M4.5 3.75h5.25a0.75 0.75 0 0 1 0.75 0.75v5.25a0.75 0.75 0 0 1 -0.75 0.75H4.5a0.75 0.75 0 0 1 -0.75 -0.75V4.5a0.75 0.75 0 0 1 0.75 -0.75zM14.25 3.75H19.5a0.75 0.75 0 0 1 0.75 0.75v5.25a0.75 0.75 0 0 1 -0.75 0.75H14.25a0.75 0.75 0 0 1 -0.75 -0.75V4.5a0.75 0.75 0 0 1 0.75 -0.75zM4.5 13.5h5.25a0.75 0.75 0 0 1 0.75 0.75V19.5a0.75 0.75 0 0 1 -0.75 0.75H4.5a0.75 0.75 0 0 1 -0.75 -0.75V14.25A0.75 0.75 0 0 1 4.5 13.5zM14.25 13.5H19.5a0.75 0.75 0 0 1 0.75 0.75V19.5a0.75 0.75 0 0 1 -0.75 0.75H14.25A0.75 0.75 0 0 1 13.5 19.5V14.25a0.75 0.75 0 0 1 0.75 -0.75z",
  brush: "M20.25 3.75L11.25 12.75M11.25 12.75c-2.25-.75-4.5.75-4.5 3 0 1.8-1.2 3-3 3.75 3 1.5 7.5.75 9-1.5 1.05-1.5.75-3.45-1.5-5.25z",
} as const;

export type IconName = keyof typeof icons;
