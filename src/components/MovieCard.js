"use client";

import { useState } from "react";
import Link from "next/link";
import { tmdbPoster } from "../lib/tmdbImage";

export default function MovieCard({ movie }) {
  const [imgError, setImgError] = useState(false);

  if (!movie) {
    return null;
  }

  const rawPoster =
    movie.poster ||
    movie.poster_path ||
    movie.image ||
    movie.posterUrl ||
    null;

  const poster = tmdbPoster(rawPoster);

  const title =
    movie.title ||
    movie.name ||
    "Unknown Title";

  const year =
    movie.year ||
    movie.release_date?.split("-")[0] ||
    movie.first_air_date?.split("-")[0] ||
    "N/A";

  const rating =
    typeof movie.rating === "number"
      ? movie.rating
      : typeof movie.vote_average === "number"
        ? Number(movie.vote_average.toFixed(1))
        : 0;

  const type =
    movie.type ||
    (movie.media_type === "tv" ? "TV" : "Movie");

  const mediaType =
    type === "TV" || movie.media_type === "tv"
      ? "tv"
      : "movie";

  function handleClick() {
    try {
      sessionStorage.setItem(
        `movie-${movie.id}`,
        JSON.stringify(movie)
      );
    } catch {
      // Ignore sessionStorage issues
    }
  }

  const showFallback = !poster || imgError;

  return (
    <Link
      href={`/movies/${movie.id}?type=${mediaType}`}
      onClick={handleClick}
      className="group block"
    >
      <article>
        <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-[#252529] bg-[#151518]">
          {poster && !imgError && (
            <img
              src={poster}
              alt={title}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              loading="lazy"
              onError={() => {
                setImgError(true);
              }}
            />
          )}

          {showFallback && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#1c1c22] via-[#141418] to-[#0c0c0e] p-3 text-center">
              <div className="relative flex h-10 w-10 items-center justify-center overflow-hidden rounded-lg border border-[#2e2e34] bg-[#101012] text-sm font-black text-[#F5F5F5] shadow-lg">
                <span className="absolute bottom-0 left-0 right-0 h-1 bg-[#FF3B78]" />
                <span className="relative">F</span>
              </div>

              <p className="mt-2.5 line-clamp-2 text-xs font-bold leading-tight text-[#D5D5DC]">
                {title}
              </p>

              <span className="mt-1 text-[9px] uppercase tracking-[0.2em] text-[#85858C]">
                {year} · {type}
              </span>
            </div>
          )}

          <div className="absolute right-2 top-2 z-10 rounded bg-[#101012]/90 px-1.5 py-0.5 text-[10px] font-bold text-[#FF3B78] backdrop-blur-sm">
            ★ {rating}
          </div>

          {rating > 0 && (
            <div className="absolute bottom-2 left-2 z-10 rounded bg-[#FF3B78] px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-white shadow-md">
              {rating >= 8
                ? "Perfect"
                : rating >= 7
                  ? "Watchable"
                  : rating >= 6
                    ? "Mixed"
                    : "Skip"}
            </div>
          )}
        </div>

        <div className="mt-2 sm:mt-2.5">
          <h3 className="line-clamp-2 text-sm sm:text-[15px] font-semibold leading-snug text-[#F5F5F5] transition duration-200 group-hover:text-[#FF3B78]">
            {title}
          </h3>

          <div className="mt-1 flex items-center gap-1.5 text-[11px] text-[#85858C]">
            <span>{year}</span>
            <span>•</span>
            <span>{type}</span>
          </div>

          <div className="mt-1 text-xs font-semibold text-[#FF3B78]">
            ★ {rating} <span className="text-[10px] font-normal text-[#85858C]">/10</span>
          </div>
        </div>
      </article>
    </Link>
  );
}