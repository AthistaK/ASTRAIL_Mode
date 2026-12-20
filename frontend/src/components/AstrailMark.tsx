import React from "react";

/** Crisp purple geometric A-rail emblem for ASTRAIL. */
export const AstrailMark: React.FC<{ className?: string }> = ({ className = "h-8 w-8" }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    aria-hidden="true"
    className={`shrink-0 ${className}`}
  >
    <rect width="64" height="64" rx="16" fill="#7053D6" />
    <path
      d="M32 14L17 48h7.2l3.1-7.4h9.4L39.8 48H47L32 14zm-2.3 20.4L32 28.5l2.3 5.9h-4.6z"
      fill="#FFFFFF"
    />
  </svg>
);
