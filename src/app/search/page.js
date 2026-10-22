"use client";

import { useEffect, useMemo, useState } from "react";
import Navbar from "../../components/navbar";
import MovieCard from "../../components/MovieCard";
import { getMovies } from "../../lib/movies";

export default function SearchPage() {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState("Content");
  const [movies, setMovies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    async function fetchMovies() {
      try {
        const data = await getMovies();
        setMovies(data);
      } catch (error) {
        console.error("Failed to load movies:", error);
        setMovies([]);
      } finally {
        setLoading(false);
      }
    }

    fetchMovies();
  }, []);

  useEffect(() => {
    const searchText = query.trim();

    if (!searchText) {
      return;
    }

    const controller = new AbortController();

    const timeout = setTimeout(async () => {
      try {
        setSearching(true);

        const response = await fetch(
          `/api/tmdb/search?query=${encodeURIComponent(searchText)}`,
          {
            signal: controller.signal,
          }
        );

        const data = await response.json();

        if (!response.ok) {
          throw new Error(data?.error || "Search failed");
        }

        setMovies(Array.isArray(data) ? data : []);
      } catch (error) {
        if (error.name === "AbortError") {
          return;
        }

        console.warn("TMDB search temporarily failed:", error.message);
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 500);

    return () => {
      controller.abort();
      clearTimeout(timeout);
    };
  }, [query]);

  const tabs = ["Content", "Collections", "Cast & Crew", "Users"];

  const filteredMovies = useMemo(() => {
    return movies;
  }, [movies]);

  const handleClear = async () => {
    setQuery("");
    setSearching(true);

    try {
      const data = await getMovies();
      setMovies(data);
    } catch (error) {
      console.error("Failed to reload movies:", error);
      setMovies([]);
    } finally {
      setSearching(false);
    }
  };

  if (loading) {
    return (
      <main className="fr-page">
        <Navbar />
        <div className="fr-shell p-8">
          <p className="text-[#85858C]">Loading movies...</p>
        </div>
      </main>
    );
  }

  return (
    <main className="fr-page">
      <Navbar />

      <div className="fr-shell">
        <section className="px-2 pb-4 pt-12 sm:px-8">
          <span className="fr-label">Search Frame Rate</span>

          <h1 className="mt-4 text-4xl font-black tracking-tight text-[#F5F5F5] sm:text-5xl">
            Search the <span className="text-[#FF3B78]">archive.</span>
          </h1>

          <p className="mt-3 max-w-2xl text-base text-[#85858C]">
            Search movies and series by title, genre, platform, or year.
          </p>

          <div className="relative mt-8 max-w-3xl">
            <span className="absolute left-5 top-1/2 -translate-y-1/2 text-[#85858C]">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-4-4" />
              </svg>
            </span>

            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search movies, shows, cast & crew or users..."
              className="h-14 w-full rounded-full border border-[#252529] bg-[#080808] pl-14 pr-12 text-base text-[#F5F5F5] outline-none transition placeholder:text-[#55555C] focus:border-[#FF3B78] focus:ring-2 focus:ring-[#FF3B78]/20"
            />

            {query && (
              <button
                type="button"
                onClick={handleClear}
                className="absolute right-5 top-1/2 -translate-y-1/2 text-xs font-semibold text-[#85858C] transition hover:text-[#FF3B78]"
              >
                Clear
              </button>
            )}
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            {tabs.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => setTab(item)}
                className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
                  tab === item
                    ? "border-[#FF3B78] bg-[#FF3B78] text-white"
                    : "border-[#252529] text-[#85858C] hover:border-[#FF3B78]/50 hover:text-[#F5F5F5]"
                }`}
              >
                {item}
              </button>
            ))}
          </div>
        </section>

        {tab !== "Content" ? (
          <div className="fr-panel mt-10 rounded-2xl p-10 text-center">
            <p className="text-lg font-semibold text-[#F5F5F5]">
              No {tab.toLowerCase()} results yet.
            </p>

            <p className="mt-2 text-sm text-[#85858C]">
              Searching {tab} is coming soon — switch to Content to search
              movies and series.
            </p>
          </div>
        ) : (
          <div className="mt-14">
            <div className="mb-8 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-2xl font-black text-[#F5F5F5]">
                  {searching
                    ? "Searching..."
                    : query
                      ? "Search Results"
                      : "Popular on Frame Rate"}
                </h2>

                <p className="mt-1 text-sm text-[#85858C]">
                  {searching
                    ? "Finding movies from TMDB..."
                    : `${filteredMovies.length} result${
                        filteredMovies.length === 1 ? "" : "s"
                      }`}
                </p>
              </div>
            </div>

            {filteredMovies.length === 0 && !searching ? (
              <div className="fr-panel rounded-2xl p-16 text-center">
                <p className="text-lg font-semibold text-[#F5F5F5]">
                  No results found.
                </p>

                <p className="mt-2 text-sm text-[#85858C]">
                  Try another movie title.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-6 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
                {filteredMovies.map((movie) => (
                  <MovieCard key={movie.id} movie={movie} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </main>
  );
}