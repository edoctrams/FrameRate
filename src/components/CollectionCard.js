"use client";

import Link from "next/link";
import { tmdbPoster } from "../lib/tmdbImage";

const gradients = [
  "linear-gradient(160deg, rgba(255,59,120,0.35), rgba(90,20,50,0.55) 45%, rgba(8,8,8,0.95))",
  "linear-gradient(160deg, rgba(120,60,200,0.35), rgba(40,15,70,0.55) 45%, rgba(8,8,8,0.95))",
  "linear-gradient(160deg, rgba(20,140,150,0.32), rgba(10,50,60,0.55) 45%, rgba(8,8,8,0.95))",
  "linear-gradient(160deg, rgba(40,90,200,0.32), rgba(15,30,70,0.55) 45%, rgba(8,8,8,0.95))",
];

export default function CollectionCard({
  collection,
  onLike = null,
  showVisibility = false,
  onEdit = null,
  onDelete = null,
  onToggleVisibility = null,
}) {
  const resolvedMovies = collection.movies || [];
  const itemCount =
    typeof collection.item_count === "number"
      ? collection.item_count
      : resolvedMovies.length;
  const collageMovies = resolvedMovies.slice(0, 4);
  const isPublic = collection.is_public !== false;
  const likedByMe = Boolean(collection.liked_by_me);

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#252529] bg-[#151518] transition duration-300 hover:-translate-y-1 hover:border-[#FF3B78]/50 hover:shadow-[0_20px_45px_rgba(0,0,0,0.35)]">
      {/* Visual Cover Collage */}
      <Link href={`/collections/${collection.id}`} className="block">
        <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-[#252529] bg-[#101012]">
          {collageMovies.length > 0 ? (
            <div
              className={`grid h-full w-full gap-0.5 bg-[#080808] ${
                collageMovies.length === 1
                  ? "grid-cols-1"
                  : collageMovies.length === 2
                    ? "grid-cols-2"
                    : collageMovies.length === 3
                      ? "grid-cols-3"
                      : "grid-cols-4"
              }`}
            >
              {collageMovies.map((movie, index) => {
                const poster = tmdbPoster(movie.poster);
                return (
                  <div
                    key={`collage-${collection.id}-${movie.id ?? index}-${index}`}
                    className="relative h-full w-full overflow-hidden"
                    style={{ background: gradients[index % gradients.length] }}
                  >
                    {poster ? (
                      <img
                        src={poster}
                        alt={movie.title || "Poster"}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        loading="lazy"
                      />
                    ) : (
                      <span className="flex h-full w-full items-center justify-center text-xs font-black text-[#F5F5F5]/70">
                        {(movie.title || "F").charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div
              className="flex h-full w-full flex-col items-center justify-center p-4 text-center"
              style={{ background: gradients[0] }}
            >
              <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#FF3B78]">
                Empty Collection
              </span>
              <span className="mt-1 text-xs text-[#85858C]">
                Add movies or series to build this list
              </span>
            </div>
          )}

          <div className="absolute inset-0 bg-gradient-to-t from-[#080808]/70 via-transparent to-transparent" />

          {showVisibility && (
            <span
              className={`absolute left-3 top-3 z-10 rounded-full border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] backdrop-blur-sm ${
                isPublic
                  ? "border-[#FF3B78]/40 bg-[#101012]/85 text-[#FF3B78]"
                  : "border-[#252529] bg-[#101012]/90 text-[#85858C]"
              }`}
            >
              {isPublic ? "PUBLIC" : "PRIVATE"}
            </span>
          )}

          <span className="absolute bottom-3 left-3 z-10 rounded-full border border-[#252529] bg-[#101012]/85 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.12em] text-[#F5F5F5] backdrop-blur-sm">
            {itemCount} {itemCount === 1 ? "Title" : "Titles"}
          </span>
        </div>
      </Link>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 flex-1">
            <Link href={`/collections/${collection.id}`}>
              <h2 className="line-clamp-1 text-lg font-black tracking-tight text-[#F5F5F5] transition-colors group-hover:text-[#FF3B78]">
                {collection.name}
              </h2>
            </Link>

            <div className="mt-1.5 flex items-center gap-2 text-xs text-[#85858C]">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#252529] bg-[#080808] text-[9px] font-bold text-[#FF3B78]">
                {(collection.creator || "F").charAt(0).toUpperCase()}
              </span>
              <span className="truncate">
                {collection.creator ?? "Frame Rate"}
              </span>
              {collection.creator_username && (
                <span className="truncate text-[#55555C]">
                  @{collection.creator_username}
                </span>
              )}
            </div>
          </div>

          {isPublic && onLike ? (
            <button
              type="button"
              onClick={() => onLike(collection.id)}
              className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                likedByMe
                  ? "border-[#FF3B78] bg-[#FF3B78]/15 text-[#FF3B78]"
                  : "border-[#252529] bg-[#101012] text-[#85858C] hover:border-[#FF3B78]/50 hover:text-[#FF3B78]"
              }`}
            >
              {likedByMe ? "♥" : "♡"} {collection.likes ?? 0}
            </button>
          ) : (
            <span className="shrink-0 rounded-full border border-[#252529] bg-[#101012] px-3 py-1 text-xs text-[#85858C]">
              ♥ {collection.likes ?? 0}
            </span>
          )}
        </div>

        <p className="mt-3 line-clamp-2 text-xs leading-5 text-[#85858C]">
          {collection.description || "A curated Frame Rate watchlist."}
        </p>

        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-[#252529] pt-4">
          <div className="flex items-center gap-2 text-xs">
            {onEdit && (
              <button
                type="button"
                onClick={() => onEdit(collection)}
                className="font-medium text-[#85858C] transition hover:text-[#F5F5F5]"
              >
                Edit
              </button>
            )}
            {onToggleVisibility && (
              <button
                type="button"
                onClick={() => onToggleVisibility(collection)}
                className="font-medium text-[#85858C] transition hover:text-[#FF3B78]"
              >
                {isPublic ? "Make Private" : "Make Public"}
              </button>
            )}
            {onDelete && (
              <button
                type="button"
                onClick={() => onDelete(collection)}
                className="font-medium text-[#85858C] transition hover:text-red-400"
              >
                Delete
              </button>
            )}
          </div>

          <Link
            href={`/collections/${collection.id}`}
            className="ml-auto text-xs font-semibold text-[#FF3B78] transition hover:text-[#F5F5F5]"
          >
            View collection →
          </Link>
        </div>
      </div>
    </article>
  );
}
