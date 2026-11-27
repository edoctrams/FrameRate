"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import Navbar from "../../components/navbar";
import MovieCard from "../../components/MovieCard";
import MovieDiscoverySections from "../../components/MovieDiscoverySections";
import CollectionCard from "../../components/CollectionCard";

const GENRES = [
  { id: "all", name: "All Genres" },
  { id: "28", name: "Action" },
  { id: "53", name: "Thriller" },
  { id: "9648", name: "Mystery" },
  { id: "878", name: "Sci-Fi" },
  { id: "35", name: "Comedy" },
  { id: "27", name: "Horror" },
  { id: "18", name: "Drama" },
  { id: "10749", name: "Romance" },
  { id: "16", name: "Animation" },
  { id: "80", name: "Crime" },
  { id: "12", name: "Adventure" },
];

const TABS = ["Content", "Collections", "Cast & Crew", "Users"];

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const initialTab = searchParams.get("tab") || "Content";
  const initialQuery = searchParams.get("q") || "";

  const [query, setQuery] = useState(initialQuery);
  const [activeTab, setActiveTab] = useState(
    TABS.includes(initialTab) ? initialTab : "Content"
  );

  // Content sub-filters
  const [mediaType, setMediaType] = useState("all"); // 'all' | 'movie' | 'tv'
  const [selectedGenre, setSelectedGenre] = useState("all");
  const [selectedYear, setSelectedYear] = useState("");
  const [contentPage, setContentPage] = useState(1);
  const [hasMoreContent, setHasMoreContent] = useState(false);

  // Results
  const [contentResults, setContentResults] = useState([]);
  const [collectionsResults, setCollectionsResults] = useState([]);
  const [peopleResults, setPeopleResults] = useState([]);
  const [usersResults, setUsersResults] = useState([]);

  // Discovery sections (shown on Content tab when query is empty)
  const [discoverySections, setDiscoverySections] = useState([]);
  const [loadingDiscovery, setLoadingDiscovery] = useState(true);
  const [discoveryError, setDiscoveryError] = useState(null);

  // Loading & error states
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState(null);

  // Person modal for Cast & Crew credits
  const [selectedPerson, setSelectedPerson] = useState(null);
  const [personCredits, setPersonCredits] = useState([]);
  const [loadingPersonCredits, setLoadingPersonCredits] = useState(false);

  const abortControllerRef = useRef(null);

  // 1. Fetch Discovery Sections when Content tab has no query
  async function loadDiscoverySections() {
    setLoadingDiscovery(true);
    setDiscoveryError(null);
    try {
      const res = await fetch("/api/tmdb/discovery");
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || "Failed to load discovery sections");
      }
      setDiscoverySections(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Discovery loading error:", err);
      setDiscoveryError(err.message || "Could not load discovery sections");
    } finally {
      setLoadingDiscovery(false);
    }
  }

  useEffect(() => {
    loadDiscoverySections();
  }, []);

  // 2. Perform search based on active tab and query
  async function executeSearch(pageToFetch = 1, append = false) {
    const searchText = query.trim();

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    if (!searchText) {
      if (activeTab === "Collections") {
        fetchDefaultCollections();
      } else if (activeTab === "Users") {
        fetchDefaultUsers();
      } else {
        setContentResults([]);
        setPeopleResults([]);
      }
      setSearching(false);
      return;
    }

    const controller = new AbortController();
    abortControllerRef.current = controller;
    setSearching(true);
    setSearchError(null);

    try {
      if (activeTab === "Content") {
        const params = new URLSearchParams({
          query: searchText,
          type: mediaType,
          page: String(pageToFetch),
        });
        if (selectedGenre && selectedGenre !== "all") {
          params.set("genre", selectedGenre);
        }
        if (selectedYear) {
          params.set("year", selectedYear);
        }

        const res = await fetch(`/api/tmdb/search?${params.toString()}`, {
          signal: controller.signal,
        });
        const data = await res.json();

        if (!res.ok) throw new Error(data?.error || "Search failed");

        const list = Array.isArray(data) ? data : [];
        if (append) {
          setContentResults((prev) => [...prev, ...list]);
        } else {
          setContentResults(list);
        }
        setHasMoreContent(list.length >= 20);
        setContentPage(pageToFetch);
      } else if (activeTab === "Collections") {
        const res = await fetch(
          `/api/collections/search?query=${encodeURIComponent(searchText)}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Search failed");
        setCollectionsResults(Array.isArray(data) ? data : []);
      } else if (activeTab === "Cast & Crew") {
        const res = await fetch(
          `/api/tmdb/person?query=${encodeURIComponent(searchText)}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Search failed");
        setPeopleResults(Array.isArray(data) ? data : []);
      } else if (activeTab === "Users") {
        const res = await fetch(
          `/api/users/search?query=${encodeURIComponent(searchText)}`,
          { signal: controller.signal }
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data?.error || "Search failed");
        setUsersResults(Array.isArray(data) ? data : []);
      }
    } catch (err) {
      if (err.name === "AbortError") return;
      console.error("Search error:", err);
      setSearchError(err.message || "An error occurred while searching");
    } finally {
      if (!controller.signal.aborted) {
        setSearching(false);
      }
    }
  }

  // Load default collections when switching to Collections tab without query
  async function fetchDefaultCollections() {
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch("/api/collections/search");
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setCollectionsResults(data);
      }
    } catch {
      setCollectionsResults([]);
    } finally {
      setSearching(false);
    }
  }

  // Load default users when switching to Users tab without query
  async function fetchDefaultUsers() {
    setSearching(true);
    setSearchError(null);
    try {
      const res = await fetch("/api/users/search");
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setUsersResults(data);
      }
    } catch {
      setUsersResults([]);
    } finally {
      setSearching(false);
    }
  }

  // Trigger search on debounce or tab/filter change
  useEffect(() => {
    const timeout = setTimeout(() => {
      executeSearch(1, false);
    }, 350);

    return () => clearTimeout(timeout);
  }, [query, activeTab, mediaType, selectedGenre, selectedYear]);

  // Load person credits when person modal is opened
  async function openPersonCredits(person) {
    setSelectedPerson(person);
    setLoadingPersonCredits(true);
    setPersonCredits([]);

    try {
      const res = await fetch(`/api/tmdb/person?id=${person.id}`);
      const data = await res.json();
      if (res.ok && data?.credits) {
        setPersonCredits(data.credits);
      }
    } catch (err) {
      console.error("Failed to load person credits:", err);
    } finally {
      setLoadingPersonCredits(false);
    }
  }

  function handleClear() {
    setQuery("");
    setContentResults([]);
    setPeopleResults([]);
    if (activeTab === "Collections") {
      fetchDefaultCollections();
    } else if (activeTab === "Users") {
      fetchDefaultUsers();
    }
  }

  function handleKeyDown(e) {
    if (e.key === "Enter") {
      e.preventDefault();
      executeSearch(1, false);
    }
  }

  const isQueryEmpty = !query.trim();

  return (
    <main className="fr-page">
      <Navbar />

      <div className="fr-shell">
        {/* Header */}
        <section className="px-2 pb-4 pt-12 sm:px-8">
          <span className="fr-label">Search Frame Rate</span>

          <h1 className="mt-4 text-4xl font-black tracking-tight text-[#F5F5F5] sm:text-5xl">
            Search the <span className="text-[#FF3B78]">archive.</span>
          </h1>

          <p className="mt-3 max-w-2xl text-base text-[#85858C]">
            Explore movies, series, community collections, cast & crew, and Frame Rate members.
          </p>

          {/* Search Input Bar */}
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
              onKeyDown={handleKeyDown}
              placeholder={
                activeTab === "Content"
                  ? "Search movies and TV series by title..."
                  : activeTab === "Collections"
                    ? "Search collections by title or description..."
                    : activeTab === "Cast & Crew"
                      ? "Search actors, directors, writers, creators..."
                      : "Search Frame Rate members by username..."
              }
              className="h-14 w-full rounded-full border border-[#252529] bg-[#080808] pl-14 pr-16 text-base text-[#F5F5F5] outline-none transition placeholder:text-[#55555C] focus:border-[#FF3B78] focus:ring-2 focus:ring-[#FF3B78]/20"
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

          {/* Tab Selector */}
          <div className="mt-6 flex flex-wrap items-center gap-2">
            {TABS.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => {
                  setActiveTab(item);
                  if (item === "Collections" && !query) {
                    fetchDefaultCollections();
                  } else if (item === "Users" && !query) {
                    fetchDefaultUsers();
                  }
                }}
                className={`rounded-full border px-5 py-2.5 text-xs font-semibold transition-all duration-200 ${
                  activeTab === item
                    ? "border-[#FF3B78] bg-[#FF3B78] text-white shadow-lg shadow-[#FF3B78]/25"
                    : "border-[#252529] bg-[#101012] text-[#85858C] hover:border-[#FF3B78]/50 hover:text-[#F5F5F5]"
                }`}
              >
                {item}
              </button>
            ))}
          </div>

          {/* Content Filters (when on Content Tab) */}
          {activeTab === "Content" && !isQueryEmpty && (
            <div className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-[#252529] bg-[#151518] p-4 text-xs">
              <span className="font-bold text-[#85858C]">Filters:</span>

              {/* Media Type Filter */}
              <div className="flex rounded-full border border-[#252529] bg-[#101012] p-0.5">
                {[
                  { key: "all", label: "All" },
                  { key: "movie", label: "Movies" },
                  { key: "tv", label: "Series" },
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setMediaType(t.key)}
                    className={`rounded-full px-3 py-1 font-medium transition ${
                      mediaType === t.key
                        ? "bg-[#FF3B78] text-white"
                        : "text-[#85858C] hover:text-[#F5F5F5]"
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {/* Genre Filter */}
              <select
                value={selectedGenre}
                onChange={(e) => setSelectedGenre(e.target.value)}
                className="rounded-full border border-[#252529] bg-[#101012] px-3.5 py-1.5 text-xs text-[#F5F5F5] outline-none focus:border-[#FF3B78]"
              >
                {GENRES.map((g) => (
                  <option key={g.id} value={g.id} className="bg-[#151518]">
                    {g.name}
                  </option>
                ))}
              </select>

              {/* Year Filter */}
              <input
                type="number"
                placeholder="Year (e.g. 2024)"
                value={selectedYear}
                onChange={(e) => setSelectedYear(e.target.value)}
                min="1900"
                max="2099"
                className="w-28 rounded-full border border-[#252529] bg-[#101012] px-3.5 py-1.5 text-xs text-[#F5F5F5] outline-none placeholder:text-[#55555C] focus:border-[#FF3B78]"
              />

              {/* Platform Note */}
              <span className="ml-auto text-[11px] text-[#55555C]">
                Platform streaming availability varies by region via TMDB
              </span>
            </div>
          )}
        </section>

        {/* Search Results / Discovery Area */}
        <section className="mt-10 px-2 sm:px-8">
          {searchError && (
            <div className="mb-8 rounded-xl border border-red-500/30 bg-red-500/10 p-5 text-sm text-red-400">
              {searchError}
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 1: CONTENT                                            */}
          {/* ========================================================= */}
          {activeTab === "Content" && (
            <>
              {isQueryEmpty ? (
                /* Dynamic discovery genre sections */
                <div>
                  <div className="mb-10">
                    <span className="fr-label">Dynamic Discovery</span>
                    <h2 className="mt-2 text-2xl font-black text-[#F5F5F5] sm:text-3xl">
                      Trending & Genre Collections
                    </h2>
                    <p className="mt-1 text-sm text-[#85858C]">
                      Real-time trending releases and genre showcases from TMDB.
                    </p>
                  </div>

                  <MovieDiscoverySections
                    sections={discoverySections}
                    loading={loadingDiscovery}
                    error={discoveryError}
                    onRetry={loadDiscoverySections}
                  />
                </div>
              ) : (
                /* Search Results */
                <div>
                  <div className="mb-8 flex items-center justify-between">
                    <div>
                      <h2 className="text-2xl font-black text-[#F5F5F5]">
                        {searching ? "Searching..." : `Results for "${query}"`}
                      </h2>
                      <p className="mt-1 text-sm text-[#85858C]">
                        {searching
                          ? "Querying TMDB archive..."
                          : `${contentResults.length} title${
                              contentResults.length === 1 ? "" : "s"
                            } found`}
                      </p>
                    </div>
                  </div>

                  {searching && contentResults.length === 0 ? (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => (
                        <div
                          key={i}
                          className="aspect-[2/3] animate-pulse rounded-lg border border-[#252529] bg-[#151518]"
                        />
                      ))}
                    </div>
                  ) : contentResults.length === 0 && !searching ? (
                    <div className="rounded-2xl border border-[#252529] bg-[#151518] p-16 text-center">
                      <p className="text-lg font-semibold text-[#F5F5F5]">
                        No titles match your search.
                      </p>
                      <p className="mt-2 text-sm text-[#85858C]">
                        Try searching for another movie or series title, or reset filters.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                        {contentResults.map((movie) => (
                          <MovieCard key={movie.id} movie={movie} />
                        ))}
                      </div>

                      {hasMoreContent && (
                        <div className="mt-12 text-center">
                          <button
                            type="button"
                            onClick={() => executeSearch(contentPage + 1, true)}
                            disabled={searching}
                            className="fr-button rounded-full px-8 py-3"
                          >
                            {searching ? "Loading..." : "Load More Titles"}
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}
            </>
          )}

          {/* ========================================================= */}
          {/* TAB 2: COLLECTIONS                                        */}
          {/* ========================================================= */}
          {activeTab === "Collections" && (
            <div>
              <div className="mb-8">
                <span className="fr-label">Community Lists</span>
                <h2 className="mt-2 text-2xl font-black text-[#F5F5F5]">
                  {isQueryEmpty
                    ? "Community Collections"
                    : `Collections matching "${query}"`}
                </h2>
                <p className="mt-1 text-sm text-[#85858C]">
                  Curated lists saved by Frame Rate members in Supabase.
                </p>
              </div>

              {searching ? (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3].map((i) => (
                    <div
                      key={i}
                      className="h-48 animate-pulse rounded-2xl border border-[#252529] bg-[#151518]"
                    />
                  ))}
                </div>
              ) : collectionsResults.length === 0 ? (
                <div className="rounded-2xl border border-[#252529] bg-[#151518] p-16 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#252529] bg-[#101012] text-lg font-black text-[#FF3B78]">
                    C
                  </div>
                  <p className="mt-4 text-lg font-semibold text-[#F5F5F5]">
                    No collections found.
                  </p>
                  <p className="mt-2 text-sm text-[#85858C]">
                    {isQueryEmpty
                      ? "No public collections have been created yet. Create one from any movie page!"
                      : `No collection matched "${query}". Try another search term.`}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                  {collectionsResults.map((col) => (
                    <CollectionCard key={col.id} collection={col} />
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 3: CAST & CREW                                        */}
          {/* ========================================================= */}
          {activeTab === "Cast & Crew" && (
            <div>
              <div className="mb-8">
                <span className="fr-label">The People</span>
                <h2 className="mt-2 text-2xl font-black text-[#F5F5F5]">
                  {isQueryEmpty
                    ? "Cast & Crew Directory"
                    : `People matching "${query}"`}
                </h2>
                <p className="mt-1 text-sm text-[#85858C]">
                  Search actors, directors, writers, and crew members from TMDB.
                </p>
              </div>

              {isQueryEmpty ? (
                <div className="rounded-2xl border border-[#252529] bg-[#151518] p-16 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#252529] bg-[#101012] text-lg font-black text-[#FF3B78]">
                    P
                  </div>
                  <p className="mt-4 text-lg font-semibold text-[#F5F5F5]">
                    Search for an actor or filmmaker.
                  </p>
                  <p className="mt-2 text-sm text-[#85858C]">
                    Type a name in the search bar above to view credits and filmography.
                  </p>
                </div>
              ) : searching ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div
                      key={i}
                      className="aspect-[2/3] animate-pulse rounded-lg border border-[#252529] bg-[#151518]"
                    />
                  ))}
                </div>
              ) : peopleResults.length === 0 ? (
                <div className="rounded-2xl border border-[#252529] bg-[#151518] p-16 text-center">
                  <p className="text-lg font-semibold text-[#F5F5F5]">
                    No people found matching &quot;{query}&quot;.
                  </p>
                  <p className="mt-2 text-sm text-[#85858C]">
                    Check spelling or try searching by partial name.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
                  {peopleResults.map((person) => (
                    <div
                      key={person.id}
                      onClick={() => openPersonCredits(person)}
                      className="group cursor-pointer rounded-xl border border-[#252529] bg-[#151518] p-3 transition duration-300 hover:-translate-y-1 hover:border-[#FF3B78]/60"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-[#252529] bg-[#101012]">
                        {person.photo ? (
                          <img
                            src={person.photo}
                            alt={person.name}
                            loading="lazy"
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-gradient-to-b from-[#1c1c22] to-[#0c0c0e] text-xl font-black text-[#FF3B78]">
                            {person.name
                              ?.split(" ")
                              .map((n) => n[0])
                              .slice(0, 2)
                              .join("")}
                          </div>
                        )}
                      </div>

                      <div className="mt-3">
                        <h3 className="truncate text-sm font-bold text-[#F5F5F5] group-hover:text-[#FF3B78]">
                          {person.name}
                        </h3>
                        <p className="mt-0.5 text-[11px] uppercase tracking-wider text-[#FF3B78]">
                          {person.knownForDepartment}
                        </p>

                        {person.knownFor?.length > 0 && (
                          <p className="mt-2 line-clamp-1 text-[11px] text-[#85858C]">
                            Known for: {person.knownFor.map((k) => k.title).join(", ")}
                          </p>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ========================================================= */}
          {/* TAB 4: USERS                                              */}
          {/* ========================================================= */}
          {activeTab === "Users" && (
            <div>
              <div className="mb-8">
                <span className="fr-label">Frame Rate Members</span>
                <h2 className="mt-2 text-2xl font-black text-[#F5F5F5]">
                  {isQueryEmpty
                    ? "Community Members"
                    : `Members matching "${query}"`}
                </h2>
                <p className="mt-1 text-sm text-[#85858C]">
                  Find fellow movie lovers, explore their collections and reviews.
                </p>
              </div>

              {searching ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div
                      key={i}
                      className="h-24 animate-pulse rounded-xl border border-[#252529] bg-[#151518]"
                    />
                  ))}
                </div>
              ) : usersResults.length === 0 ? (
                <div className="rounded-2xl border border-[#252529] bg-[#151518] p-16 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-[#252529] bg-[#101012] text-lg font-black text-[#FF3B78]">
                    U
                  </div>
                  <p className="mt-4 text-lg font-semibold text-[#F5F5F5]">
                    No members found.
                  </p>
                  <p className="mt-2 text-sm text-[#85858C]">
                    {isQueryEmpty
                      ? "No public profiles found."
                      : `No user matches "${query}". Try searching by username or display name.`}
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                  {usersResults.map((user) => (
                    <Link
                      key={user.id}
                      href={`/profile?id=${encodeURIComponent(user.id)}`}
                      className="group flex items-center justify-between gap-4 rounded-xl border border-[#252529] bg-[#151518] p-5 transition duration-300 hover:border-[#FF3B78]/60 hover:bg-[#1a1a1f]"
                    >
                      <div className="flex min-w-0 items-center gap-4">
                        <div className="relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#252529] bg-[#101012] text-lg font-black text-[#FF3B78] shadow-md">
                          {(user.display_name || user.username || "U")
                            .charAt(0)
                            .toUpperCase()}
                        </div>

                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#F5F5F5] group-hover:text-[#FF3B78]">
                            {user.display_name}
                          </p>
                          <p className="truncate text-xs text-[#85858C]">
                            @{user.username}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-3 text-right">
                        <div>
                          <p className="text-xs font-bold text-[#F5F5F5]">
                            {user.reviews_count}
                          </p>
                          <p className="text-[10px] uppercase tracking-wider text-[#55555C]">
                            Reviews
                          </p>
                        </div>
                        <div>
                          <p className="text-xs font-bold text-[#F5F5F5]">
                            {user.collections_count}
                          </p>
                          <p className="text-[10px] uppercase tracking-wider text-[#55555C]">
                            Lists
                          </p>
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      </div>

      {/* Cast & Crew Person Detail Modal */}
      {selectedPerson && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm">
          <div className="relative flex max-h-[90vh] w-full max-w-4xl flex-col rounded-2xl border border-[#252529] bg-[#101012] shadow-2xl">
            {/* Modal Header */}
            <div className="flex items-start justify-between border-b border-[#252529] p-6">
              <div className="flex items-center gap-4">
                <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border border-[#252529] bg-[#151518]">
                  {selectedPerson.photo ? (
                    <img
                      src={selectedPerson.photo}
                      alt={selectedPerson.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center text-xl font-black text-[#FF3B78]">
                      {selectedPerson.name?.charAt(0)}
                    </div>
                  )}
                </div>
                <div>
                  <h3 className="text-2xl font-black text-[#F5F5F5]">
                    {selectedPerson.name}
                  </h3>
                  <p className="text-xs uppercase tracking-wider text-[#FF3B78]">
                    {selectedPerson.knownForDepartment}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setSelectedPerson(null)}
                className="rounded-full border border-[#252529] bg-[#151518] p-2 text-[#85858C] transition hover:border-[#FF3B78] hover:text-white"
                aria-label="Close"
              >
                ✕
              </button>
            </div>

            {/* Modal Body - Filmography & Credits */}
            <div className="flex-1 overflow-y-auto p-6">
              <h4 className="mb-4 text-xs uppercase tracking-[0.2em] text-[#85858C]">
                Filmography & Credits ({personCredits.length})
              </h4>

              {loadingPersonCredits ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                  {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
                    <div
                      key={i}
                      className="aspect-[2/3] animate-pulse rounded-lg border border-[#252529] bg-[#151518]"
                    />
                  ))}
                </div>
              ) : personCredits.length === 0 ? (
                <p className="text-sm text-[#85858C]">
                  No credits found for this person.
                </p>
              ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {personCredits.map((credit, idx) => (
                    <Link
                      key={`${credit.id}-${credit.job || credit.character || idx}`}
                      href={`/movies/${credit.id}?type=${credit.media_type}`}
                      onClick={() => setSelectedPerson(null)}
                      className="group block"
                    >
                      <div className="relative aspect-[2/3] w-full overflow-hidden rounded-lg border border-[#252529] bg-[#151518]">
                        {credit.poster ? (
                          <img
                            src={credit.poster}
                            alt={credit.title}
                            className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center p-3 text-center text-xs text-[#85858C]">
                            <span className="font-bold text-[#F5F5F5]">
                              {credit.title}
                            </span>
                          </div>
                        )}

                        {credit.rating > 0 && (
                          <div className="absolute right-2 top-2 rounded bg-[#101012]/90 px-2 py-0.5 text-[10px] font-bold text-[#FF3B78]">
                            ★ {credit.rating}
                          </div>
                        )}
                      </div>

                      <div className="mt-2">
                        <p className="line-clamp-1 text-xs font-bold text-[#F5F5F5] group-hover:text-[#FF3B78]">
                          {credit.title}
                        </p>
                        <p className="line-clamp-1 text-[10px] text-[#85858C]">
                          {credit.character || credit.job || credit.type} {credit.year !== "N/A" ? `(${credit.year})` : ""}
                        </p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

export default function SearchPage() {
  return (
    <Suspense
      fallback={
        <main className="fr-page">
          <Navbar />
          <div className="fr-shell p-8">
            <p className="text-[#85858C]">Loading search...</p>
          </div>
        </main>
      }
    >
      <SearchContent />
    </Suspense>
  );
}