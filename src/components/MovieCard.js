"use client";

import Link from "next/link";

export default function MovieCard({ movie }) {
  const poster =
    movie.poster ||
    movie.poster_path ||
    movie.image ||
    movie.posterUrl ||
    null;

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
    sessionStorage.setItem(
      `movie-${movie.id}`,
      JSON.stringify(movie)
    );
  }

  return (
    <Link
      href={`/movies/${movie.id}?type=${mediaType}`}
      onClick={handleClick}
      className="group block"
    >
      <article>
        <div className="relative aspect-[2/3] overflow-hidden rounded-lg border border-[#252529] bg-[#151518]">
          {poster ? (
            <img
              src={poster}
              alt={title}
              className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
              loading="lazy"
              onError={(event) => {
                event.currentTarget.style.display = "none";
              }}
            />
          ) : null}

          {!poster && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-gradient-to-b from-[#24143F] to-[#101012]">
              <div className="flex h-8 w-8 items-center justify-center rounded-md border border-[#252529] bg-[#101012] text-sm font-black">
                F
              </div>

              <span className="mt-2 text-[7px] font-bold tracking-[0.35em] text-[#85858C]">
                FRAME RATE
              </span>
            </div>
          )}

          <div className="absolute right-2 top-2 rounded bg-[#101012]/90 px-2 py-1 text-[10px] font-bold text-[#FF3B78]">
            ★ {rating}
          </div>

          <div className="absolute bottom-2 left-2 rounded bg-[#FF3B78] px-2 py-1 text-[9px] font-black uppercase tracking-wider text-white">
            {rating >= 8
              ? "Perfect"
              : rating >= 7
                ? "Watchable"
                : rating >= 6
                  ? "Mixed"
                  : "Skip"}
          </div>
        </div>

        <div className="mt-3">
          <h3 className="line-clamp-2 text-sm font-bold text-[#F5F5F5] transition group-hover:text-[#FF3B78]">
            {title}
          </h3>

          <div className="mt-1 flex items-center gap-2 text-[10px] text-[#85858C]">
            <span>{year}</span>
            <span>•</span>
            <span>{type}</span>
          </div>

          <div className="mt-1 text-xs text-[#FF3B78]">
            ★ {rating} <span className="text-[#85858C]">/10</span>
          </div>
        </div>
      </article>
    </Link>
  );
}