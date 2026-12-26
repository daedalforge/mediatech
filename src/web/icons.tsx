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
  | "i-users"
  | "i-pin";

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
      <symbol id="i-users" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3" /><path d="M3.5 19c.4-3 2.6-5 5.5-5s5.1 2 5.5 5" /><path d="M16 5.7a3 3 0 0 1 0 5.8M17.5 14.4c2 .4 3.2 2.1 3.5 4.6" /></symbol>
      <symbol id="i-pin" viewBox="0 0 24 24"><path d="M12 21s6.2-5.5 6.2-11a6.2 6.2 0 1 0-12.4 0C5.8 15.5 12 21 12 21z" /><circle cx="12" cy="10" r="2.2" /></symbol>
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
