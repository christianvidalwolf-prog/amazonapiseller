const PATHS = {
  home: ["M3 10.5 12 3l9 7.5", "M5 9v11h14V9", "M10 20v-6h4v6"],
  chart: ["M4 20V4", "M4 20h16", "M8 16v-4", "M12 16V8", "M16 16v-6"],
  coins: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18", "M15 8.5a4 4 0 1 0 0 7", "M7.5 11h5", "M7.5 13.5h5"],
  megaphone: ["M4 10v4h3l9 4V6l-9 4z", "M19 10a3 3 0 0 1 0 4", "M8 14.5V19h3v-3"],
  funnel: ["M4 5h16l-6 7.5V19l-4-2v-4.5z"],
  tag: ["M4 4h8l8 8-8 8-8-8z", "M8.5 8.5h.01"],
  trending: ["M4 17l6-6 4 4 6-8", "M15 7h5v5"],
  badge: ["M12 3l7 3v5c0 5-3 8-7 10-4-2-7-5-7-10V6z", "M9 12l2 2 4-4"],
  box: ["M12 3l8 4.5v9L12 21l-8-4.5v-9z", "M4 7.5l8 4.5 8-4.5", "M12 12v9"],
  refill: ["M12 4v10", "M8 10l4 4 4-4", "M4 16v4h16v-4"],
  truck: ["M3 6h11v10H3z", "M14 10h4l3 3v3h-7", "M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4", "M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4"],
  receipt: ["M6 3h12v18l-3-2-3 2-3-2-3 2z", "M9 8h6", "M9 12h6"],
  heart: ["M3 12h4l2-5 4 10 2-5h6"],
  chat: ["M4 5h16v11H9l-5 4z", "M8 9h8", "M8 12.5h5"],
  sync: ["M20 11a8 8 0 0 0-14-4L4 9", "M4 4v5h5", "M4 13a8 8 0 0 0 14 4l2-2", "M20 20v-5h-5"],
  eye: ["M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6"],
  eyeOff: ["M4 4l16 16", "M9.5 5.4A10 10 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3 3.7", "M6 7.5A17 17 0 0 0 2 12s4 7 10 7a10 10 0 0 0 4-.9"],
  panel: ["M4 4h16v16H4z", "M9 4v16"],
  menu: ["M4 7h16", "M4 12h16", "M4 17h16"],
  close: ["M6 6l12 12", "M18 6L6 18"],
  chevron: ["M9 6l6 6-6 6"],
} as const;

export type IconName = keyof typeof PATHS;

export function NavIcon({ name, className = "h-4 w-4" }: { name: IconName; className?: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${className}`}
    >
      {PATHS[name].map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
