"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import MovieActions from "../../../components/MovieActions";

export default function MoviePage({ params }) {
  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function loadMovie() {
      const { id } = await params;

      const storedMovie = sessionStorage.getItem(
        `movie-${id}`
      );

      if (storedMovie) {
        try {
          setMovie(JSON.parse(storedMovie));
          setLoading(false);
          return;
        } catch {
          sessionStorage.removeItem(`movie-${id}`);
        }
      }

      setLoading(false);
    }

    loadMovie();
  }, [params]);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#101012] p-10 text-white">
        Loading...
      </main>
    );
  }

  if (!movie) {
    return (
      <main className="min-h-screen bg-[#101012] p-10 text-white">
        <p>Movie or show not found</p>

        <Link
          href="/search"
          className="mt-4 inline-block text-[#FF3B78]"
        >
          ← Back to Search
        </Link>
      </main>
    );
  }

  const isTV =
    movie.type === "TV" ||
    movie.media_type === "tv";

  const genres = Array.isArray(movie.genre)
    ? movie.genre
    : [];

  return (
    <main className="min-h-screen bg-[#101012] text-[#F5F5F5]">
      <section
        className="relative min-h-[650px] bg-cover bg-center"
        style={{
          backgroundImage: movie.backdrop
            ? `url(${movie.backdrop})`
            : movie.poster
              ? `url(${movie.poster})`
              : "none",
        }}
      >
        <div className="absolute inset-0 bg-[#101012]/90 backdrop-blur-sm" />

        <div className="relative mx-auto flex max-w-6xl gap-10 px-8 py-20">
          <div className="hidden w-[300px] shrink-0 overflow-hidden rounded-xl border border-[#252529] md:block">
            {movie.poster ? (
              <img
                src={movie.poster}
                alt={movie.title}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full min-h-[450px] items-center justify-center text-[#85858C]">
                No poster
              </div>
            )}
          </div>

          <div className="max-w-3xl">
            <div className="mb-4 flex flex-wrap gap-2">
              <span className="rounded-full bg-[#FF3B78]/15 px-3 py-1 text-xs font-semibold text-[#FF3B78]">
                {isTV ? "TV Series" : "Movie"}
              </span>
            </div>

            <h1 className="text-5xl font-black">
              {movie.title || movie.name}
            </h1>

            <div className="mt-4 flex flex-wrap gap-4 text-[#85858C]">
              <span>{movie.year || "N/A"}</span>

              <span>•</span>

              <span>
                {movie.duration || "N/A"}
              </span>

              <span>•</span>

              <span>TMDB</span>
            </div>

            <p className="mt-5 text-xl">
              ⭐ {movie.rating || 0}
            </p>

            {genres.length > 0 && (
              <div className="mt-6 flex flex-wrap gap-3">
                {genres.map((genre) => (
                  <span
                    key={String(genre)}
                    className="rounded-full bg-[#252529] px-4 py-2 text-sm"
                  >
                    {typeof genre === "string"
                      ? genre
                      : String(genre)}
                  </span>
                ))}
              </div>
            )}

            <div className="mt-8">
              <MovieActions movie={movie} />
            </div>

            <div className="mt-8">
              <h2 className="text-xl font-bold">
                Description
              </h2>

              <p className="mt-3 leading-7 text-[#85858C]">
                {movie.description ||
                  "No description available."}
              </p>
            </div>

            <p className="mt-8 text-[#85858C]">
              Data provided by{" "}
              <span className="text-[#F5F5F5]">
                TMDB
              </span>
            </p>
          </div>
        </div>
      </section>

      <div className="px-8 py-8">
        <Link
          href="/search"
          className="text-[#FF3B78]"
        >
          ← Back to Search
        </Link>
      </div>
    </main>
  );
}