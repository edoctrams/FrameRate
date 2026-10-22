"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import MovieCard from "../../components/MovieCard";
import { getCurrentUser } from "../../lib/auth";

export default function WatchlistPage() {
  const router = useRouter();

  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadWatchlist() {
    try {
      const res = await fetch("/api/watchlist");
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data?.error || "Failed to load watchlist");
      }

      if (Array.isArray(data)) {
        const formattedMovies = data
          .map((item) => {
            const movie = item.movies || item;

            return {
              ...movie,
              id: movie.id ?? item.movie_id,
            };
          })
          .filter((movie) => movie.id != null);

        setMovies(formattedMovies);
      } else {
        setMovies([]);
      }
    } catch (error) {
      console.error("Watchlist loading error:", error);
      setError("Unable to load your watchlist.");
    } finally {
      setLoading(false);
    }
  }

  async function removeMovie(movieId) {
    try {
      const res = await fetch("/api/watchlist", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          movie_id: movieId,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        console.error(data?.error);
        return;
      }

      setMovies((current) =>
        current.filter(
          (movie) => Number(movie.id) !== Number(movieId)
        )
      );
    } catch (error) {
      console.error("Remove watchlist error:", error);
    }
  }

  useEffect(() => {
    async function checkUser() {
      const user = await getCurrentUser();

      if (!user) {
        router.push("/login");
        return;
      }

      await loadWatchlist();
    }

    checkUser();
  }, []);

  if (loading) {
    return (
      <main className="min-h-screen bg-[#101012] px-8 py-10 text-[#F5F5F5]">
        <div className="mx-auto max-w-6xl">
          <h1 className="mb-8 text-3xl font-bold">
            My Watch Later
          </h1>

          <p className="text-[#85858C]">
            Loading your watchlist...
          </p>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="min-h-screen bg-[#101012] px-8 py-10 text-[#F5F5F5]">
        <div className="mx-auto max-w-6xl">
          <h1 className="mb-8 text-3xl font-bold">
            My Watch Later
          </h1>

          <p className="text-[#85858C]">
            {error}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#101012] px-8 py-10 text-[#F5F5F5]">
      <div className="mx-auto max-w-6xl">
        <div className="mb-8">
          <p className="text-xs uppercase tracking-[0.25em] text-[#FF3B78]">
            Your library
          </p>

          <h1 className="mt-2 text-3xl font-black">
            My Watch Later
          </h1>

          <p className="mt-2 text-sm text-[#85858C]">
            {movies.length}{" "}
            {movies.length === 1 ? "title" : "titles"} saved
          </p>
        </div>

        {movies.length === 0 ? (
          <div className="rounded-xl border border-[#252529] bg-[#151518] px-6 py-12 text-center">
            <p className="text-lg font-semibold">
              Your watchlist is empty.
            </p>

            <p className="mt-2 text-sm text-[#85858C]">
              Add movies and shows to Watch Later and they will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {movies.map((movie) => (
              <div key={movie.id}>
                <MovieCard movie={movie} />

                <button
                  type="button"
                  onClick={() => removeMovie(movie.id)}
                  className="mt-3 w-full rounded-md border border-[#252529] px-3 py-2 text-xs font-semibold text-[#85858C] transition hover:border-red-400 hover:text-red-400"
                >
                  Remove from Watch Later
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}