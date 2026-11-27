"use client";

import { useState } from "react";
import MovieCard from "./MovieCard";

export default function MovieDiscoverySections({
  sections = [],
  loading = false,
  error = null,
  onRetry = null,
}) {
  const [expandedSections, setExpandedSections] = useState({});
  const [loadingSectionId, setLoadingSectionId] = useState(null);
  const [additionalMovies, setAdditionalMovies] = useState({});

  if (loading) {
    return (
      <div className="space-y-16">
        {[1, 2, 3].map((sectionIndex) => (
          <div key={sectionIndex} className="animate-pulse">
            <div className="mb-6">
              <div className="h-3 w-28 rounded bg-[#252529]" />
              <div className="mt-3 h-8 w-60 rounded bg-[#1c1c20]" />
              <div className="mt-2 h-4 w-36 rounded bg-[#18181c]" />
            </div>
            <div className="flex gap-4 overflow-hidden pb-4 sm:gap-5">
              {[1, 2, 3, 4, 5, 6].map((cardIndex) => (
                <div
                  key={cardIndex}
                  className="aspect-[2/3] w-[155px] flex-none rounded-lg border border-[#252529] bg-[#151518] sm:w-[185px] lg:w-[200px]"
                />
              ))}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-2xl border border-red-500/30 bg-red-500/10 p-8 text-center">
        <h3 className="text-lg font-bold text-red-400">
          Unable to load discovery sections
        </h3>
        <p className="mt-2 text-sm text-[#85858C]">{error}</p>
        {onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="fr-button mt-5 rounded-full"
          >
            Retry
          </button>
        )}
      </div>
    );
  }

  if (!sections?.length) {
    return (
      <div className="rounded-2xl border border-[#252529] bg-[#151518] p-12 text-center">
        <p className="text-lg font-semibold text-[#F5F5F5]">
          No discovery titles available
        </p>
        <p className="mt-2 text-sm text-[#85858C]">
          Check your network or try refreshing the page.
        </p>
      </div>
    );
  }

  async function handleLoadMore(section) {
    const currentMovies = [
      ...section.movies,
      ...(additionalMovies[section.id] || []),
    ];
    const nextPage = Math.floor(currentMovies.length / 20) + 1;

    try {
      setLoadingSectionId(section.id);
      const res = await fetch(
        `/api/tmdb/discovery?section=${encodeURIComponent(section.id)}&page=${nextPage}`
      );
      const data = await res.json();

      if (res.ok && Array.isArray(data?.movies) && data.movies.length > 0) {
        setAdditionalMovies((prev) => ({
          ...prev,
          [section.id]: [...(prev[section.id] || []), ...data.movies],
        }));
        setExpandedSections((prev) => ({ ...prev, [section.id]: true }));
      }
    } catch (err) {
      console.error(`Failed to load more for section ${section.id}:`, err);
    } finally {
      setLoadingSectionId(null);
    }
  }

  return (
    <div className="space-y-16">
      {sections.map((section) => {
        const extra = additionalMovies[section.id] || [];
        const allSectionMovies = [...(section.movies || []), ...extra];
        const isExpanded = Boolean(expandedSections[section.id]);
        const isSectionLoading = loadingSectionId === section.id;

        return (
          <section key={section.id} className="min-w-0">
            <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
              <div>
                <span className="fr-label">Discover / Curated</span>
                <h2 className="mt-2 text-2xl font-black tracking-tight text-[#F5F5F5] sm:text-3xl">
                  {section.title}
                </h2>
                <p className="mt-2 text-sm text-[#85858C]">
                  {allSectionMovies.length} title
                  {allSectionMovies.length === 1 ? "" : "s"} available
                </p>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    setExpandedSections((prev) => ({
                      ...prev,
                      [section.id]: !prev[section.id],
                    }))
                  }
                  className="rounded-full border border-[#252529] bg-[#101012] px-3.5 py-1.5 text-xs font-semibold text-[#85858C] transition hover:border-[#FF3B78]/60 hover:text-[#F5F5F5]"
                >
                  {isExpanded ? "Scroll View" : "Grid View"}
                </button>

                <button
                  type="button"
                  onClick={() => handleLoadMore(section)}
                  disabled={isSectionLoading}
                  className="rounded-full border border-[#FF3B78]/35 bg-[#FF3B78]/10 px-3.5 py-1.5 text-xs font-semibold text-[#FF3B78] transition hover:border-[#FF3B78] hover:bg-[#FF3B78] hover:text-white disabled:opacity-50"
                >
                  {isSectionLoading ? "Loading..." : "Load More"}
                </button>
              </div>
            </div>

            {isExpanded ? (
              <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                {allSectionMovies.map((movie) => (
                  <MovieCard key={`${section.id}-${movie.id}`} movie={movie} />
                ))}
              </div>
            ) : (
              <div className="flex gap-3.5 overflow-x-auto overscroll-x-contain pb-5 sm:gap-4">
                {allSectionMovies.map((movie) => (
                  <div
                    key={`${section.id}-${movie.id}`}
                    className="w-[130px] flex-none sm:w-[150px] lg:w-[160px] xl:w-[170px]"
                  >
                    <MovieCard movie={movie} />
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}