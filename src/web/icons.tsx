import type { ReadingStatus } from "../domain/types.js";

export type IconName =
  | "i-plus"
  | "i-search"
  | "i-x"
  | "i-bookmark"
  | "i-reading"
  | "i-check-circle"
  | "i-star"
  | "i-pencil"
  | "i-trash"
  | "i-alert"
  | "i-book"
  | "i-books"
  | "i-users"
  | "i-pin"
  | "i-filter"
  | "i-sliders"
  | "i-grid"
  | "i-list"
  | "i-arrow-up-down"
  | "i-arrow-up"
  | "i-arrow-down"
  | "i-chevron-down"
  | "i-camera"
  | "i-download"
  | "i-smartphone"
  | "i-tag"
  | "i-more"
  | "i-loan"
  | "i-sparkle"
  | "i-mic"
  | "i-send"
  | "i-speaker"
  | "i-arrow-right"
  | "i-lock";

export function Icon({ name, className = "icon" }: { name: IconName; className?: string }) {
  return (
    <svg className={className} aria-hidden="true" focusable="false">
      <use href={`#${name}`} />
    </svg>
  );
}

export function IconSprite() {
  return (
    <svg className="sprite" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false">
      <symbol id="i-plus" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14" /></symbol>
      <symbol id="i-search" viewBox="0 0 24 24"><circle cx="10.5" cy="10.5" r="6.2" /><path d="M15.2 15.2 20 20" /></symbol>
      <symbol id="i-x" viewBox="0 0 24 24"><path d="m6 6 12 12M18 6 6 18" /></symbol>
      <symbol id="i-bookmark" viewBox="0 0 24 24"><path d="M7 4.5h10v15l-5-3.6-5 3.6z" /></symbol>
      <symbol id="i-reading" viewBox="0 0 24 24"><path d="M12 6.8C10.3 5.5 7.5 5 4.5 5.4v13c3-.4 5.8.1 7.5 1.4 1.7-1.3 4.5-1.8 7.5-1.4v-13c-3-.4-5.8.1-7.5 1.4z" /><path d="M12 6.8v13" /></symbol>
      <symbol id="i-check-circle" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.3" /><path d="m8.3 12.3 2.6 2.6 4.9-5.4" /></symbol>
      <symbol id="i-star" viewBox="0 0 24 24"><path d="m12 3.7 2.5 5.1 5.6.8-4.1 4 1 5.6-5-2.6-5 2.6 1-5.6-4.1-4 5.6-.8z" /></symbol>
      <symbol id="i-pencil" viewBox="0 0 24 24"><path d="m4.6 19.4 1-4.2L15.9 4.9l3.2 3.2L8.8 18.4z" /><path d="m13.8 7 3.2 3.2" /></symbol>
      <symbol id="i-trash" viewBox="0 0 24 24"><path d="M5 7.5h14M9.8 7.5V5.9c0-.7.6-1.3 1.3-1.3h1.8c.7 0 1.3.6 1.3 1.3v1.6M6.7 7.5l.7 11.1c.1.8.7 1.4 1.5 1.4h6.2c.8 0 1.4-.6 1.5-1.4l.7-11.1M10 11v5.4M14 11v5.4" /></symbol>
      <symbol id="i-alert" viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.3" /><path d="M12 7.7v5.2M12 16.2h.01" /></symbol>
      <symbol id="i-book" viewBox="0 0 24 24"><path d="M5.5 6.2c0-1 .8-1.7 1.7-1.7h10.3v13.3H7.2c-.9 0-1.7.8-1.7 1.7z" /><path d="M5.5 19.5c0 1 .8 1.7 1.7 1.7h10.3v-3.2" /><path d="M8.8 8.5h5.4" /></symbol>
      <symbol id="i-books" viewBox="0 0 24 24"><path d="M3 5.5c2.2-.6 4.2-.2 6 1.1 1.8-1.3 3.8-1.7 6-1.1v13c-2.2-.6-4.2-.2-6 1.1-1.8-1.3-3.8-1.7-6-1.1z" /><path d="M9 6.6v13" /><path d="M18 5.6v11.8c1-.2 2-.2 3 0V5.5c-1-.2-2-.2-3 .1Z" /></symbol>
      <symbol id="i-users" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3" /><path d="M3.5 19c.4-3 2.6-5 5.5-5s5.1 2 5.5 5" /><path d="M16 5.7a3 3 0 0 1 0 5.8M17.5 14.4c2 .4 3.2 2.1 3.5 4.6" /></symbol>
      <symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21s6.2-5.5 6.2-11a6.2 6.2 0 1 0-12.4 0C5.8 15.5 12 21 12 21z" /><circle cx="12" cy="10" r="2.2" /></symbol>
      <symbol id="i-filter" viewBox="0 0 24 24"><path d="M4.5 5h15l-5.7 6.6v5.7l-3.6 1.8v-7.5z" /></symbol>
      <symbol id="i-sliders" viewBox="0 0 24 24"><path d="M4 7h9" /><path d="M17 7h3" /><path d="M14 4v6" /><path d="M4 17h3" /><path d="M11 17h9" /><path d="M8 14v6" /></symbol>
      <symbol id="i-grid" viewBox="0 0 24 24"><rect x="4" y="4" width="6" height="6" rx="1" /><rect x="14" y="4" width="6" height="6" rx="1" /><rect x="4" y="14" width="6" height="6" rx="1" /><rect x="14" y="14" width="6" height="6" rx="1" /></symbol>
      <symbol id="i-list" viewBox="0 0 24 24"><path d="M9 6.5h11M9 12h11M9 17.5h11" /><path d="M4.5 6.5h.01M4.5 12h.01M4.5 17.5h.01" /></symbol>
      <symbol id="i-arrow-up-down" viewBox="0 0 24 24"><path d="M8 4v16m0 0-3-3m3 3 3-3M16 20V4m0 0-3 3m3-3 3 3" /></symbol>
      <symbol id="i-arrow-up" viewBox="0 0 24 24"><path d="M12 19V5m0 0-5 5m5-5 5 5" /></symbol>
      <symbol id="i-arrow-down" viewBox="0 0 24 24"><path d="M12 5v14m0 0-5-5m5 5 5-5" /></symbol>
      <symbol id="i-chevron-down" viewBox="0 0 24 24"><path d="m6 9 6 6 6-6" /></symbol>
      <symbol id="i-camera" viewBox="0 0 24 24"><path d="M4.5 8.4h3.1l1.2-2h6.4l1.2 2h3.1v10.2h-15z" /><circle cx="12" cy="13.4" r="3.1" /></symbol>
      <symbol id="i-download" viewBox="0 0 24 24"><path d="M12 4v10.2m0 0-3.7-3.7M12 14.2l3.7-3.7M5 19.2h14" /></symbol>
      <symbol id="i-tag" viewBox="0 0 24 24"><path d="m3.8 11.6 7.8-7.8H19a1.2 1.2 0 0 1 1.2 1.2v7.4l-7.8 7.8a1.2 1.2 0 0 1-1.7 0l-6.9-6.9a1.2 1.2 0 0 1 0-1.7Z" /><circle cx="16.2" cy="7.8" r="1.1" /></symbol>
      <symbol id="i-smartphone" viewBox="0 0 24 24"><rect x="7" y="3.2" width="10" height="17.6" rx="2" /><path d="M10.8 17.6h2.4" /></symbol>
      <symbol id="i-more" viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none" /><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" /><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none" /></symbol>
      <symbol id="i-loan" viewBox="0 0 24 24"><path d="M4 8h15m0 0-3.4-3.4M19 8l-3.4 3.4M20 16H5m0 0 3.4-3.4M5 16l3.4 3.4" /></symbol>
      <symbol id="i-sparkle" viewBox="0 0 24 24"><path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3z" /><path d="m18.8 15 .5 1.3 1.3.5-1.3.5-.5 1.3-.5-1.3-1.3-.5 1.3-.5.5-1.3z" /></symbol>
      <symbol id="i-mic" viewBox="0 0 24 24"><path d="M12 3.5a3.5 3.5 0 0 0-3.5 3.5v5a3.5 3.5 0 0 0 7 0V7A3.5 3.5 0 0 0 12 3.5Z" /><path d="M5.5 11.5a6.5 6.5 0 0 0 13 0M12 18v3" /></symbol>
      <symbol id="i-send" viewBox="0 0 24 24"><path d="m4 12 16-7-6 15-3.5-6.5L4 12Z" /></symbol>
      <symbol id="i-speaker" viewBox="0 0 24 24"><path d="M4 9.5v5h4l5 4v-13l-5 4H4Z" /><path d="M16.5 8.5a5 5 0 0 1 0 7" /></symbol>
      <symbol id="i-arrow-right" viewBox="0 0 24 24"><path d="M5 12h14m-6-6 6 6-6 6" /></symbol>
      <symbol id="i-lock" viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="10" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></symbol>
    </svg>
  );
}

const STATUS_ICONS: Record<ReadingStatus, IconName> = {
  "to-read": "i-bookmark",
  reading: "i-reading",
  read: "i-check-circle",
};

export function statusIconName(status: ReadingStatus): IconName {
  return STATUS_ICONS[status];
}
