"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import MovieCard from "./MovieCard";
import EmptyState from "./EmptyState";
import { safeGetItem, safeSetItem } from "../lib/storage";
import { tmdbPoster } from "../lib/tmdbImage";

export default function CollectionDetail({ id }) {
  const [collection, setCollection] = useState(null);
  const [hasVoted, setHasVoted] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadCollection() {
      try {
        const response = await fetch("/api/collections");
        const data = await response.json();

        if (!response.ok) {
          throw new Error(
            data?.error || "Failed to load collection"
          );
        }

        const found = data.find(
          (item) => String(item.id) === String(id)
        );

        setCollection(found || null);

        const voted = safeGetItem(
          `collection-voted-${id}`,
          false
        );

        setHasVoted(voted === true);
      } catch (error) {
        console.error("Collection loading error:", error);
        setError(
          error.message || "Failed to load collection"
        );
      } finally {
        setLoading(false);
      }
    }

    loadCollection();
  }, [id]);

  const toggleLike = () => {
    if (!collection || hasVoted) {
      return;
    }

    const votedKey = `collection-voted-${id}`;

    safeSetItem(votedKey, true);

    setHasVoted(true);

    setCollection((current) => ({
      ...current,
      likes: (current.likes || 0) + 1,
    }));
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-20 text-center text-[#85858C]">
        Loading collection...
      </div>
    );
  }

  if (error) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-20 text-center">
        <h1 className="text-3xl font-black text-[#F5F5F5]">
          Failed to load collection
        </h1>

        <p className="mt-3 text-[#85858C]">
          {error}
        </p>

        <Link
          href="/collections"
          className="fr-button mt-6 inline-flex"
        >
          Back to Collections
        </Link>
      </div>
    );
  }

  if (!collection) {
    return (
      <div className="mx-auto max-w-4xl px-6 py-20 text-center">
        <h1 className="text-3xl font-black text-[#F5F5F5]">
          Collection not found
        </h1>

        <p className="mt-3 text-[#85858C]">
          This collection may have been removed or never existed.
        </p>

        <Link
          href="/collections"
          className="fr-button mt-6 inline-flex"
        >
          Back to Collections
        </Link>
      </div>
    );
  }

  const collectionMovies = collection.movies || [];

  return (
    <div className="fr-shell">
      <Link
        href="/collections"
        className="text-sm text-[#85858C] transition hover:text-[#FF3B78]"
      >
        ← Back to Collections
      </Link>

      <section className="mt-8 border-b border-[#252529] pb-12">
        <div className="flex flex-col gap-8 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-3xl">
            <span className="fr-label">
              Community Collection
            </span>

            <h1 className="mt-5 text-4xl font-black tracking-tight text-[#F5F5F5] sm:text-6xl">
              {collection.name}
            </h1>

            <p className="mt-5 text-base leading-7 text-[#85858C]">
              {collection.description ||
                "A hand-picked run of films curated by a Frame Rate member."}
            </p>

            <p className="mt-6 text-xs uppercase tracking-[0.18em] text-[#55555C]">
              Curated by Frame Rate · {collectionMovies.length}{" "}
              {collectionMovies.length === 1 ? "film" : "films"} ·{" "}
              {collection.likes || 0} likes
            </p>
          </div>

          <button
            type="button"
            onClick={toggleLike}
            disabled={hasVoted}
            className={`fr-button-secondary shrink-0 rounded-full ${
              hasVoted
                ? "cursor-not-allowed opacity-60"
                : ""
            }`}
          >
            ♥ {collection.likes || 0}{" "}
            {hasVoted ? "Liked" : "Like"}
          </button>
        </div>

        {collectionMovies.length > 0 && (
          <div className="mt-10 flex gap-3 overflow-hidden">
            {collectionMovies.slice(0, 5).map((movie, index) => (
              <Link
                key={movie.id}
                href={`/movies/${movie.id}`}
                className="relative h-24 w-16 shrink-0 overflow-hidden rounded-lg border border-[#252529] transition hover:border-[#FF3B78]"
              >
                {tmdbPoster(movie.poster) ? (
                  <img
                    src={tmdbPoster(movie.poster)}
                    alt={movie.title || "Movie preview"}
                    className="h-full w-full object-cover"
                    loading="lazy"
                    onError={(e) => {
                      e.currentTarget.style.display = "none";
                    }}
                  />
                ) : (
                  <span
                    className="absolute inset-0 flex items-center justify-center text-xs font-black text-[#F5F5F5]/70"
                    style={{
                      background:
                        index % 3 === 0
                          ? "linear-gradient(160deg, rgba(255,59,120,0.35), rgba(8,8,8,0.95))"
                          : index % 3 === 1
                            ? "linear-gradient(160deg, rgba(120,60,200,0.35), rgba(8,8,8,0.95))"
                            : "linear-gradient(160deg, rgba(20,140,150,0.32), rgba(8,8,8,0.95))",
                    }}
                  >
                    F
                  </span>
                )}
              </Link>
            ))}
          </div>
        )}
      </section>

      {collectionMovies.length === 0 ? (
        <EmptyState
          title="No movies in this collection yet"
          description="Add movies to this collection from a movie page."
          actionLabel="Explore Movies"
          actionHref="/dashboard-new"
        />
      ) : (
        <div className="mt-10 grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {collectionMovies.map((movie) => (
            <MovieCard
              key={movie.id}
              movie={movie}
            />
          ))}
        </div>
      )}
    </div>
  );
}