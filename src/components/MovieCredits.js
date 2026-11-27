"use client";

/* Cast and crew rows for the movie detail page. Presentational only: the page
   fetches TMDB credits. Missing profile photos fall back to a Frame Rate
   monogram tile. */
function initials(name) {
  return (name || "?")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join("");
}

import { useState } from "react";
import { tmdbProfile } from "../lib/tmdbImage";

function CastCard({ member }) {
  const [photoError, setPhotoError] = useState(false);
  const photoUrl = tmdbProfile(member.photo || member.profile_path);

  return (
    <div className="w-[130px] flex-none sm:w-[145px]">
      <div className="relative aspect-[2/3] overflow-hidden rounded-xl border border-[#252529] bg-[#151518]">
        {photoUrl && !photoError ? (
          <img
            src={photoUrl}
            alt={member.name}
            loading="lazy"
            className="h-full w-full object-cover"
            onError={() => {
              setPhotoError(true);
            }}
          />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#1c1c22] via-[#141418] to-[#0c0c0e] text-lg font-black text-[#FF3B78]">
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#252529] bg-[#101012]">
              {initials(member.name)}
            </div>
          </div>
        )}
      </div>

      <p className="mt-3 line-clamp-2 text-sm font-semibold text-[#F5F5F5]">
        {member.name}
      </p>

      {member.character && (
        <p className="mt-1 line-clamp-2 text-xs text-[#85858C]">
          {member.character}
        </p>
      )}
    </div>
  );
}


export default function MovieCredits({ cast = [], crew = [] }) {
  const hasCast = cast.length > 0;
  const hasCrew = crew.length > 0;

  if (!hasCast && !hasCrew) {
    return null;
  }

  return (
    <section className="border-t border-[#252529] pt-12">
      <span className="fr-label">The People</span>

      {hasCast && (
        <>
          <div className="mt-4 flex items-end justify-between gap-4">
            <h2 className="text-2xl font-black tracking-tight text-[#F5F5F5] sm:text-3xl">
              Top Billed Cast
            </h2>
            <p className="hidden text-xs uppercase tracking-[0.18em] text-[#55555C] sm:block">
              {cast.length} credited
            </p>
          </div>

          <div className="mt-6 flex gap-4 overflow-x-auto overscroll-x-contain pb-4">
            {cast.map((member) => (
              <CastCard key={`${member.id}-${member.character || ""}`} member={member} />
            ))}
          </div>
        </>
      )}

      {hasCrew && (
        <div className="mt-10">
          <h3 className="text-sm font-semibold uppercase tracking-[0.2em] text-[#85858C]">
            Crew
          </h3>

          <div className="mt-5 grid grid-cols-1 gap-x-10 gap-y-4 sm:grid-cols-2 lg:grid-cols-3">
            {crew.map((entry) => (
              <div
                key={`${entry.role}-${entry.name}`}
                className="flex items-baseline justify-between gap-4 border-b border-[#1c1c20] pb-3"
              >
                <span className="text-sm text-[#F5F5F5]">{entry.name}</span>
                <span className="shrink-0 text-[10px] font-semibold uppercase tracking-[0.16em] text-[#FF3B78]">
                  {entry.role}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
