// Inline SVG icons (24x24, stroke = currentColor). No image files.

import type { ReactNode, SVGProps } from "react";

type P = SVGProps<SVGSVGElement> & { size?: number | string };

function I({ size = "1em", children, ...p }: P & { children: ReactNode }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden {...p}>
      {children}
    </svg>
  );
}

export const IKeyboard = (p: P) => (
  <I {...p}>
    <rect x="2.5" y="6" width="19" height="12" rx="2.5" />
    <path d="M6.5 10h.01M10 10h.01M13.5 10h.01M17.5 10h.01M6.5 14h.01M17.5 14h.01M9.5 14h5" />
  </I>
);
export const IMap = (p: P) => (
  <I {...p}>
    <path d="M9 4 3.5 6v14L9 18l6 2 5.5-2V4L15 6 9 4Z" />
    <path d="M9 4v14M15 6v14" />
  </I>
);
export const IShirt = (p: P) => (
  <I {...p}>
    <path d="M8.5 3.5 4 5.5 2.5 10l3.5 1.2V20.5h12V11.2l3.5-1.2L20 5.5l-4.5-2a3.5 3.5 0 0 1-7 0Z" />
  </I>
);
export const IPause = (p: P) => (
  <I {...p}>
    <path d="M9 5v14M15 5v14" strokeWidth={2.6} />
  </I>
);
export const IMic = (p: P) => (
  <I {...p}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </I>
);
export const IMicOff = (p: P) => (
  <I {...p}>
    <path d="M15 9.5V6a3 3 0 0 0-5.7-1.3M9 9v2a3 3 0 0 0 4.6 2.5M18.5 11a6.5 6.5 0 0 1-1.1 3.6M5.5 11a6.5 6.5 0 0 0 10 5.5M12 17.5V21M3 3l18 18" />
  </I>
);
export const IUsers = (p: P) => (
  <I {...p}>
    <circle cx="9" cy="8" r="3.2" />
    <path d="M3 19.5c.6-3.2 3-5 6-5s5.4 1.8 6 5M16 4.9a3.2 3.2 0 0 1 0 6.2M18 14.8c1.6.7 2.7 2.3 3 4.7" />
  </I>
);
export const ISnow = (p: P) => (
  <I {...p}>
    <path d="M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M9.5 3.8 12 6l2.5-2.2M9.5 20.2 12 18l2.5 2.2" />
  </I>
);
export const ISun = (p: P) => (
  <I {...p}>
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
  </I>
);
export const IMoon = (p: P) => (
  <I {...p}>
    <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" />
  </I>
);
export const ICloud = (p: P) => (
  <I {...p}>
    <path d="M7 18.5h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.6 1.6A3.3 3.3 0 0 0 7 18.5Z" />
  </I>
);
export const IRain = (p: P) => (
  <I {...p}>
    <path d="M7 15h10.5a4 4 0 0 0 .4-8 6 6 0 0 0-11.6 1.6A3.3 3.3 0 0 0 7 15ZM8 18l-1 2.5M12 18l-1 2.5M16 18l-1 2.5" />
  </I>
);
export const IChat = (p: P) => (
  <I {...p}>
    <path d="M20.5 12a8 8 0 0 1-11.8 7L3.5 20.5 5 15.6A8 8 0 1 1 20.5 12Z" />
  </I>
);
export const ILock = (p: P) => (
  <I {...p}>
    <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
    <path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" />
  </I>
);
export const IShuffle = (p: P) => (
  <I {...p}>
    <path d="M16 3.5h4.5V8M4 20l16.5-16.5M20.5 16v4.5H16M15 15l5.5 5.5M4 4l5 5" />
  </I>
);
export const IClose = (p: P) => (
  <I {...p}>
    <path d="M6 6l12 12M18 6 6 18" />
  </I>
);
export const ICheck = (p: P) => (
  <I {...p}>
    <path d="m4.5 12.5 5 5 10-11" />
  </I>
);
export const ICopy = (p: P) => (
  <I {...p}>
    <rect x="8.5" y="8.5" width="12" height="12" rx="2.5" />
    <path d="M15.5 8.5V6a2.5 2.5 0 0 0-2.5-2.5H6A2.5 2.5 0 0 0 3.5 6v7A2.5 2.5 0 0 0 6 15.5h2.5" />
  </I>
);
export const IGear = (p: P) => (
  <I {...p}>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z" />
  </I>
);
export const IPlay = (p: P) => (
  <I {...p}>
    <path d="M7 4.5v15l12.5-7.5L7 4.5Z" fill="currentColor" />
  </I>
);
export const IDoor = (p: P) => (
  <I {...p}>
    <path d="M14 4h4.5A1.5 1.5 0 0 1 20 5.5v13a1.5 1.5 0 0 1-1.5 1.5H14M10 16l4-4-4-4M14 12H3.5" />
  </I>
);
export const ISmile = (p: P) => (
  <I {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M8 14.5s1.5 2 4 2 4-2 4-2M9 9.5h.01M15 9.5h.01" strokeWidth={2.4} />
  </I>
);
export const ICoin = (p: P) => (
  <I {...p}>
    <circle cx="12" cy="12" r="8.5" />
    <path d="M14.8 9.2A3.4 3.4 0 0 0 12 8c-1.6 0-2.8.9-2.8 2s1.2 1.6 2.8 2 2.8.9 2.8 2-1.2 2-2.8 2a3.4 3.4 0 0 1-2.8-1.2M12 6.5V8M12 16v1.5" />
  </I>
);
export const IStar = (p: P) => (
  <I {...p}>
    <path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9L12 3Z" fill="currentColor" />
  </I>
);
export const IPin = (p: P) => (
  <I {...p}>
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
    <circle cx="12" cy="10" r="2.4" />
  </I>
);
export const ILink = (p: P) => (
  <I {...p}>
    <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1" />
  </I>
);
export const IVolume = (p: P) => (
  <I {...p}>
    <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4ZM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11" />
  </I>
);
export const IArrowUp = (p: P) => (
  <I {...p}>
    <path d="M12 4 5 19l7-4 7 4-7-15Z" fill="currentColor" strokeWidth={1.5} />
  </I>
);
export const IGamepad = (p: P) => (
  <I {...p}>
    <path d="M7 7.5h10a5 5 0 0 1 4.8 6.2l-.8 3.3a2.3 2.3 0 0 1-3.9 1L15 15.5H9L6.9 18a2.3 2.3 0 0 1-3.9-1l-.8-3.3A5 5 0 0 1 7 7.5Z" />
    <path d="M7.5 10.5v3M6 12h3M15.5 11h.01M17.5 13h.01" />
  </I>
);
export const IHand = (p: P) => (
  <I {...p}>
    <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5M14 10.5V5.5a1.5 1.5 0 0 1 3 0V13M17 11a1.5 1.5 0 0 1 3 0v3a7 7 0 0 1-7 7h-1a7 7 0 0 1-5.5-2.7L4 15.5a1.5 1.5 0 0 1 2.3-2L8 15" />
  </I>
);
export const IJump = (p: P) => (
  <I {...p}>
    <path d="M12 19V6M6.5 11.5 12 6l5.5 5.5" strokeWidth={2.6} />
  </I>
);
export const IFist = (p: P) => (
  <I {...p}>
    <path d="M6 10.5V8a1.8 1.8 0 0 1 3.6 0v1M9.6 9V6.8a1.8 1.8 0 0 1 3.6 0V9M13.2 9V7.5a1.8 1.8 0 0 1 3.6 0V10M16.8 10a1.8 1.8 0 0 1 3.2 1.2v2.3a7 7 0 0 1-7 7h-1.5A6.5 6.5 0 0 1 5 14v-3.5a1.5 1.5 0 0 1 3 0" />
  </I>
);
export const ICrouch = (p: P) => (
  <I {...p}>
    <path d="M12 5v9M6.5 9.5 12 15l5.5-5.5M5 19.5h14" strokeWidth={2.4} />
  </I>
);
export const IBolt = (p: P) => (
  <I {...p}>
    <path d="M13 2.5 4.5 13.5H12l-1 8 8.5-11H12l1-8Z" fill="currentColor" strokeWidth={1.5} />
  </I>
);
export const IHelp = (p: P) => (
  <I {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M9.5 9.2a2.6 2.6 0 0 1 5 .9c0 1.8-2.5 2.2-2.5 3.9M12 17h.01" strokeWidth={2.4} />
  </I>
);
export const IClock = (p: P) => (
  <I {...p}>
    <circle cx="12" cy="12" r="9" />
    <path d="M12 7v5l3 2" />
  </I>
);
export const IGrab = (p: P) => (
  <I {...p}>
    <circle cx="12" cy="12" r="6.5" />
    <path d="M12 2.5v3M12 18.5v3M2.5 12h3M18.5 12h3" />
  </I>
);
