"use client";

import { useEffect, useState } from "react";

/* Hero trailer button + modal. Renders nothing when TMDB has no YouTube
   trailer, so the hero degrades gracefully. */
export default function TrailerPlayer({ trailer, title }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return undefined;

    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("keydown", onKeyDown);

    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  if (!trailer?.key) {
    return null;
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="group inline-flex items-center gap-3 rounded-full border border-[#252529] bg-[#080808]/70 py-2 pl-2 pr-5 backdrop-blur transition hover:border-[#FF3B78]/60"
        aria-label={`Play trailer for ${title}`}
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-[#FF3B78] text-[#F5F5F5] transition group-hover:bg-[#ff5c92]">
          <svg
            viewBox="0 0 24 24"
            aria-hidden="true"
            className="ml-0.5 h-4 w-4 fill-current"
          >
            <path d="M8 5v14l11-7z" />
          </svg>
        </span>
        <span className="text-sm font-semibold text-[#F5F5F5]">
          Play Trailer
        </span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 px-4 py-10"
          role="dialog"
          aria-modal="true"
          aria-label={`${title} trailer`}
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-4xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-4 pb-4">
              <p className="min-w-0 truncate text-sm text-[#85858C]">
                {title}
                <span className="mx-2 text-[#252529]">·</span>
                {trailer.name}
              </p>

              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#252529] text-lg text-[#85858C] transition hover:border-[#FF3B78]/50 hover:text-[#FF3B78]"
                aria-label="Close trailer"
              >
                ×
              </button>
            </div>

            <div className="aspect-video w-full overflow-hidden rounded-2xl border border-[#252529] bg-black shadow-[0_24px_60px_rgba(0,0,0,0.6)]">
              <iframe
                src={`https://www.youtube.com/embed/${trailer.key}?autoplay=1&rel=0`}
                title={`${title} — ${trailer.name}`}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="h-full w-full"
              />
            </div>
          </div>
        </div>
      )}
    </>
  );
}