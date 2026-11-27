"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Navbar from "../../components/navbar";
import MovieCard from "../../components/MovieCard";
import { supabase } from "../../lib/supabase";

export default function WatchlistPage() {
  const router = useRouter();

  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  async function loadWatchlist() {
    try {
      const res = await fetch("/api/watchlist");
      const data = await res.json();

      if (res.status === 401) {
        router.replace("/login?next=%2Fwatchlist");
        return;
      }
      if (!res.ok) {
        throw new Error(data?.error || "Failed to load watchlist");
      }

      if (Array.isArray(data)) {
        const formattedMovies = data
          .map((item) => {
            const movie = item.movies || item;

            return {
              ...movie,
              id: item.movie_id ?? movie.movie_id ?? movie.id,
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
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session?.user) {
        setMovies([]);
        router.replace("/login?next=%2Fwatchlist");
      } else {
        setError("");
        setLoading(true);
        loadWatchlist();
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  if (loading) {
    return (
      <main className="fr-page">
        <Navbar />
        <div className="fr-shell">
          <div className="mb-8">
            <span className="fr-label">Your library</span>
            <h1 className="mt-4 text-4xl font-black tracking-tight text-[#F5F5F5] sm:text-5xl">
              My Watch Later<span className="text-[#FF3B78]">.</span>
            </h1>
            <p className="mt-3 text-sm text-[#85858C]">
              Loading your watchlist...
            </p>
          </div>
          <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {[1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="aspect-[2/3] animate-pulse rounded-lg border border-[#252529] bg-[#151518]"
              />
            ))}
          </div>
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="fr-page">
        <Navbar />
        <div className="fr-shell">
          <div className="mb-8">
            <span className="fr-label">Your library</span>
            <h1 className="mt-4 text-4xl font-black tracking-tight text-[#F5F5F5] sm:text-5xl">
              My Watch Later<span className="text-[#FF3B78]">.</span>
            </h1>
            <div className="mt-6 rounded-xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-400">
              {error}
            </div>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="fr-page">
      <Navbar />

      <div className="fr-shell">
        <section className="mb-10 px-2 sm:px-0">
          <span className="fr-label">Your library</span>

          <h1 className="mt-4 text-4xl font-black tracking-tight text-[#F5F5F5] sm:text-5xl">
            My Watch Later<span className="text-[#FF3B78]">.</span>
          </h1>

          <p className="mt-3 text-sm text-[#85858C]">
            {movies.length}{" "}
            {movies.length === 1 ? "title" : "titles"} saved for later
          </p>
        </section>

        {movies.length === 0 ? (
          <div className="rounded-2xl border border-[#252529] bg-[#151518] px-6 py-16 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#252529] bg-[#101012] text-lg font-black text-[#FF3B78]">
              W
            </div>
            <p className="mt-4 text-lg font-semibold text-[#F5F5F5]">
              Your watchlist is empty.
            </p>
            <p className="mt-2 text-sm text-[#85858C]">
              Add movies and shows to Watch Later from any title card or detail page and they will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {movies.map((movie) => (
              <div key={movie.id} className="flex flex-col">
                <MovieCard movie={movie} />

                <button
                  type="button"
                  onClick={() => removeMovie(movie.id)}
                  className="mt-3 w-full rounded-md border border-[#252529] bg-[#101012] px-3 py-2 text-xs font-semibold text-[#85858C] transition hover:border-red-500/60 hover:text-red-400"
                >
                  Remove
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </main>
  );
}

