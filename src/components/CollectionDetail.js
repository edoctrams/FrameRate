"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import MovieCard from "./MovieCard";
import EmptyState from "./EmptyState";
import CollectionModal from "./CollectionModal";
import SignInGate from "./SignInGate";
import { getCurrentUser } from "../lib/auth";
import {
  addMovieToCollection,
  deleteCollection,
  removeItemFromCollection,
  toggleCollectionLike,
  updateCollection,
} from "../lib/collections";
import { tmdbPoster } from "../lib/tmdbImage";

const SEARCH_FILTERS = [
  { key: "all", label: "All" },
  { key: "movie", label: "Movies" },
  { key: "tv", label: "TV Shows" },
];

export default function CollectionDetail({ id }) {
  const router = useRouter();

  const [collection, setCollection] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionNotice, setActionNotice] = useState("");

  const [showGate, setShowGate] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState("");

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchType, setSearchType] = useState("all");
  const [searchResults, setSearchResults] = useState([]);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [hasSearched, setHasSearched] = useState(false);
  const [addingId, setAddingId] = useState(null);
  const [addModalNotice, setAddModalNotice] = useState("");

  const loadCollection = useCallback(async ({ silent = false } = {}) => {
    if (!silent) {
      setLoading(true);
    }
    setError("");
    try {
      const response = await fetch(`/api/collections/${id}`, {
        cache: "no-store",
      });

      const rawText = await response.text();
      let data = null;
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = null;
        }
      }

      if (response.status === 404) {
        setCollection(null);
        setLoading(false);
        return;
      }

      if (!response.ok) {
        throw new Error(data?.error || "Failed to load collection");
      }

      setCollection(data?.collection || null);
    } catch (err) {
      setError(err.message || "Failed to load collection");
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadCollection();
  }, [loadCollection]);

  useEffect(() => {
    if (!addModalOpen) return;
    const trimmed = searchQuery.trim();
    if (!trimmed) {
      setSearchResults([]);
      setSearchError("");
      setHasSearched(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      setSearchError("");
      try {
        const params = new URLSearchParams({
          query: trimmed,
          type: searchType,
        });
        const res = await fetch(`/api/tmdb/search?${params.toString()}`, {
          signal: controller.signal,
          cache: "no-store",
        });

        const rawText = await res.text();
        let json = null;
        if (rawText) {
          try {
            json = JSON.parse(rawText);
          } catch {
            json = null;
          }
        }

        if (!res.ok) {
          throw new Error(json?.error || "Unable to search TMDB right now.");
        }

        const list = Array.isArray(json)
          ? json
          : Array.isArray(json?.results)
            ? json.results
            : [];
        setSearchResults(list);
        setHasSearched(true);
      } catch (err) {
        if (err.name !== "AbortError") {
          setSearchResults([]);
          setSearchError(err.message || "Unable to search TMDB right now.");
          setHasSearched(false);
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, 300);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [addModalOpen, searchQuery, searchType]);

  const handleLike = async () => {
    if (!collection || collection.is_public === false) return;

    const user = await getCurrentUser();
    if (!user) {
      setShowGate(true);
      return;
    }

    setActionError("");
    const prevLiked = Boolean(collection.liked_by_me);
    const prevLikes = Number(collection.likes ?? 0);

    setCollection((prev) => ({
      ...prev,
      liked_by_me: !prevLiked,
      likes: Math.max(0, prevLikes + (prevLiked ? -1 : 1)),
    }));

    const { data, error: likeErr } = await toggleCollectionLike(collection.id);

    if (likeErr) {
      setCollection((prev) => ({
        ...prev,
        liked_by_me: prevLiked,
        likes: prevLikes,
      }));
      setActionError(likeErr.message || "Unable to update like.");
      return;
    }

    if (data) {
      setCollection((prev) => ({
        ...prev,
        liked_by_me: data.active,
        likes: data.count,
      }));
    }
  };

  const handleEditSubmit = async ({ name, description, isPublic }) => {
    setSavingEdit(true);
    setEditError("");
    setActionNotice("");

    const { error: updErr } = await updateCollection(collection.id, {
      name,
      description,
      isPublic,
    });

    if (updErr) {
      setEditError(updErr.message || "Unable to update collection.");
      setSavingEdit(false);
      return;
    }

    setSavingEdit(false);
    setEditOpen(false);
    setActionNotice("Collection updated.");
    await loadCollection({ silent: true });
  };

  const handleToggleVisibility = async () => {
    const nextPublic = collection.is_public === false;
    setActionError("");
    setActionNotice("");
    const { error: visErr } = await updateCollection(collection.id, {
      isPublic: nextPublic,
    });
    if (visErr) {
      setActionError(visErr.message || "Unable to update visibility.");
      return;
    }
    setCollection((prev) => ({ ...prev, is_public: nextPublic }));
    setActionNotice(
      nextPublic ? "Collection is now Public." : "Collection is now Private."
    );
  };

  const handleDeleteCollection = async () => {
    const confirmed = window.confirm(
      `Delete "${collection.name}"? This cannot be undone.`
    );
    if (!confirmed) return;

    const { error: delErr } = await deleteCollection(collection.id);
    if (delErr) {
      setActionError(delErr.message || "Unable to delete collection.");
      return;
    }

    router.push("/collections");
  };

  const handleRemoveItem = async (movie) => {
    setActionError("");
    setActionNotice("");
    const { error: remErr } = await removeItemFromCollection(
      collection.id,
      movie.tmdb_id || movie.id,
      movie.media_type
    );

    if (remErr) {
      setActionError(remErr.message || "Unable to remove item.");
      return;
    }

    setCollection((prev) => ({
      ...prev,
      movies: (prev.movies || []).filter(
        (m) =>
          !(
            Number(m.id) === Number(movie.id) &&
            (m.media_type || "movie") === (movie.media_type || "movie")
          )
      ),
    }));
  };

  const handleAddSearchResult = async (item) => {
    const mediaType =
      item.media_type === "tv" || item.type === "TV" ? "tv" : "movie";
    const key = `${mediaType}-${item.id}`;
    setAddingId(key);
    setSearchError("");
    setAddModalNotice("");

    const itemTitle = item.title || item.name || "Untitled";
    const posterPath = item.poster_path || item.poster || null;
    const releaseDate =
      item.release_date || item.first_air_date || (item.year ? String(item.year) : null);

    const { error: addErr } = await addMovieToCollection(collection.id, {
      id: item.id,
      media_type: mediaType,
      title: itemTitle,
      poster_path: posterPath,
      release_date: releaseDate,
    });

    setAddingId(null);

    if (addErr) {
      if (
        addErr.code === "23505" ||
        String(addErr.message || "").includes("duplicate")
      ) {
        setSearchError(`"${itemTitle}" is already in this collection.`);
      } else {
        setSearchError(addErr.message || "Unable to add title.");
      }
      return;
    }

    setAddModalNotice(`Added "${itemTitle}" to ${collection.name}.`);
    await loadCollection({ silent: true });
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
        <p className="mt-3 text-[#85858C]">{error}</p>
        <Link href="/collections" className="fr-button mt-6 inline-flex">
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
          This collection is private, removed, or does not exist.
        </p>
        <Link href="/collections" className="fr-button mt-6 inline-flex">
          Back to Collections
        </Link>
      </div>
    );
  }

  const collectionMovies = collection.movies || [];
  const isPublic = collection.is_public !== false;
  const likedByMe = Boolean(collection.liked_by_me);
  const existingKeys = new Set(
    collectionMovies.map((m) => `${m.media_type || "movie"}-${m.id}`)
  );
  const collagePosters = collectionMovies.slice(0, 4);

  return (
    <div className="fr-shell">
      <Link
        href="/collections"
        className="text-sm text-[#85858C] transition hover:text-[#FF3B78]"
      >
        ← Back to Collections
      </Link>

      <section className="mt-6 rounded-2xl border border-[#252529] bg-[#151518] p-6 sm:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start lg:justify-between">
          <div className="flex flex-col gap-6 sm:flex-row sm:items-start">
            {/* Auto-generated poster collage preview */}
            <div className="h-32 w-48 shrink-0 overflow-hidden rounded-xl border border-[#252529] bg-[#101012]">
              {collagePosters.length > 0 ? (
                <div
                  className={`grid h-full w-full gap-0.5 bg-[#080808] ${
                    collagePosters.length === 1
                      ? "grid-cols-1"
                      : collagePosters.length === 2
                        ? "grid-cols-2"
                        : collagePosters.length === 3
                          ? "grid-cols-3"
                          : "grid-cols-4"
                  }`}
                >
                  {collagePosters.map((movie, index) => (
                    <div
                      key={`header-poster-${movie.id}-${index}`}
                      className="h-full w-full overflow-hidden bg-[#151518]"
                    >
                      {tmdbPoster(movie.poster) ? (
                        <img
                          src={tmdbPoster(movie.poster)}
                          alt={movie.title || "Poster"}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <span className="flex h-full w-full items-center justify-center text-xs font-black text-[#85858C]">
                          {(movie.title || "F").charAt(0).toUpperCase()}
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-[linear-gradient(160deg,rgba(255,59,120,0.28),rgba(8,8,8,0.95))] text-[10px] font-bold uppercase tracking-[0.2em] text-[#FF3B78]">
                  Frame Rate
                </div>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] ${
                    isPublic
                      ? "border-[#FF3B78]/40 bg-[#FF3B78]/10 text-[#FF3B78]"
                      : "border-[#252529] bg-[#101012] text-[#85858C]"
                  }`}
                >
                  {isPublic ? "PUBLIC" : "PRIVATE"}
                </span>
                {collection.is_owner && (
                  <span className="rounded-full border border-[#252529] bg-[#101012] px-3 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#85858C]">
                    Owner
                  </span>
                )}
              </div>

              <h1 className="mt-3 text-3xl font-black tracking-tight text-[#F5F5F5] sm:text-4xl">
                {collection.name}
              </h1>

              <p className="mt-2.5 max-w-2xl text-sm leading-6 text-[#85858C] sm:text-base">
                {collection.description ||
                  "A curated list of movies and series on Frame Rate."}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#85858C]">
                <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#252529] bg-[#080808] text-[10px] font-bold text-[#FF3B78]">
                  {(collection.creator || "F").charAt(0).toUpperCase()}
                </span>
                <span className="font-semibold text-[#F5F5F5]">
                  {collection.creator}
                </span>
                {collection.creator_username && (
                  <span className="text-[#55555C]">
                    @{collection.creator_username}
                  </span>
                )}
                <span className="text-[#55555C]">·</span>
                <span>
                  {collectionMovies.length}{" "}
                  {collectionMovies.length === 1 ? "title" : "titles"}
                </span>
                {isPublic && (
                  <>
                    <span className="text-[#55555C]">·</span>
                    <span>{collection.likes || 0} likes</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 lg:justify-end">
            {isPublic && (
              <button
                type="button"
                onClick={handleLike}
                className={`rounded-full border px-4 py-2 text-xs font-semibold transition ${
                  likedByMe
                    ? "border-[#FF3B78] bg-[#FF3B78] text-[#F5F5F5]"
                    : "border-[#FF3B78]/40 bg-[#FF3B78]/10 text-[#FF3B78] hover:border-[#FF3B78]"
                }`}
              >
                {likedByMe ? "♥" : "♡"} {collection.likes || 0}{" "}
                {likedByMe ? "Liked" : "Like"}
              </button>
            )}

            {collection.is_owner && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSearchError("");
                    setAddModalNotice("");
                    setAddModalOpen(true);
                  }}
                  className="fr-button rounded-full"
                >
                  + Add Titles
                </button>
                <button
                  type="button"
                  onClick={() => setEditOpen(true)}
                  className="fr-button-secondary rounded-full"
                >
                  Edit Collection
                </button>
                <button
                  type="button"
                  onClick={handleToggleVisibility}
                  className="fr-button-secondary rounded-full"
                >
                  {isPublic ? "Make Private" : "Make Public"}
                </button>
                <button
                  type="button"
                  onClick={handleDeleteCollection}
                  className="rounded-full border border-red-500/30 bg-red-500/10 px-4 py-2 text-xs font-semibold text-red-400 transition hover:border-red-500"
                >
                  Delete
                </button>
              </>
            )}
          </div>
        </div>

        {actionNotice && (
          <div className="mt-4 rounded-xl border border-[#FF3B78]/40 bg-[#FF3B78]/10 px-4 py-2.5 text-xs font-semibold text-[#FF3B78]">
            {actionNotice}
          </div>
        )}

        {actionError && (
          <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-400">
            {actionError}
          </div>
        )}
      </section>

      {collectionMovies.length === 0 ? (
        <EmptyState
          title="No titles in this collection yet"
          description={
            collection.is_owner
              ? "Add movies or TV series using the Add Titles button or from any title detail page."
              : "The creator hasn't added any titles to this collection yet."
          }
          actionLabel={collection.is_owner ? "+ Add Titles" : "Explore Movies"}
          actionHref={collection.is_owner ? undefined : "/dashboard-new"}
          onAction={collection.is_owner ? () => setAddModalOpen(true) : null}
        />
      ) : (
        <div className="mt-10 grid grid-cols-2 gap-5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {collectionMovies.map((movie) => (
            <div
              key={`${movie.media_type || "movie"}-${movie.id}`}
              className="relative flex flex-col"
            >
              <MovieCard movie={movie} />
              {collection.is_owner && (
                <button
                  type="button"
                  onClick={() => handleRemoveItem(movie)}
                  className="mt-2 rounded-full border border-[#252529] bg-[#151518] px-3 py-1 text-[11px] font-medium text-[#85858C] transition hover:border-red-500/50 hover:text-red-400"
                >
                  Remove
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      <CollectionModal
        open={editOpen}
        mode="edit"
        initialCollection={collection}
        saving={savingEdit}
        error={editError}
        onClose={() => setEditOpen(false)}
        onSubmit={handleEditSubmit}
      />

      {/* Redesigned Premium Add Titles Modal */}
      {addModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 px-4 py-8 backdrop-blur-sm">
          <div className="w-full max-w-2xl rounded-2xl border border-[#252529] bg-[#151518] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.75)] sm:p-8">
            <div className="flex items-start justify-between gap-4 border-b border-[#252529] pb-5">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#FF3B78]">
                  Add Titles
                </span>
                <h2 className="mt-1.5 text-2xl font-black tracking-tight text-[#F5F5F5]">
                  {collection.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => {
                  setAddModalOpen(false);
                  setSearchQuery("");
                  setSearchResults([]);
                  setSearchError("");
                  setAddModalNotice("");
                  setHasSearched(false);
                }}
                aria-label="Close"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#252529] bg-[#101012] text-lg text-[#85858C] transition hover:border-[#FF3B78]/50 hover:text-[#FF3B78]"
              >
                ×
              </button>
            </div>

            <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#55555C]"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m20 20-3.5-3.5" />
                </svg>
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search movies or TV shows (e.g. Inception, Stranger Things)…"
                  autoFocus
                  className="w-full rounded-full border border-[#252529] bg-[#080808] py-3 pl-11 pr-10 text-sm text-[#F5F5F5] outline-none transition placeholder:text-[#55555C] focus:border-[#FF3B78] focus:ring-2 focus:ring-[#FF3B78]/20"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery("");
                      setSearchResults([]);
                      setSearchError("");
                      setHasSearched(false);
                    }}
                    aria-label="Clear search"
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-[#85858C] transition hover:text-[#FF3B78]"
                  >
                    ×
                  </button>
                )}
              </div>

              <div className="inline-flex shrink-0 rounded-full border border-[#252529] bg-[#080808] p-1">
                {SEARCH_FILTERS.map((filter) => (
                  <button
                    key={filter.key}
                    type="button"
                    onClick={() => setSearchType(filter.key)}
                    className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                      searchType === filter.key
                        ? "bg-[#FF3B78] text-white"
                        : "text-[#85858C] hover:text-[#F5F5F5]"
                    }`}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            </div>

            {addModalNotice && (
              <div className="mt-4 rounded-xl border border-[#FF3B78]/40 bg-[#FF3B78]/10 px-4 py-2.5 text-xs font-semibold text-[#FF3B78]">
                {addModalNotice}
              </div>
            )}

            {searchError && (
              <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-xs text-red-400">
                {searchError}
              </div>
            )}

            <div className="mt-4 max-h-[400px] space-y-2.5 overflow-y-auto pr-1">
              {searching ? (
                <p className="py-10 text-center text-sm text-[#85858C]">
                  Searching TMDB...
                </p>
              ) : !searchQuery.trim() ? (
                <div className="rounded-xl border border-[#252529] bg-[#101012] py-10 text-center">
                  <p className="text-sm font-semibold text-[#F5F5F5]">
                    Search TMDB
                  </p>
                  <p className="mt-1 text-xs text-[#85858C]">
                    Start typing a movie or TV series title to add it to this collection.
                  </p>
                </div>
              ) : hasSearched && searchResults.length === 0 && !searchError ? (
                <div className="rounded-xl border border-[#252529] bg-[#101012] py-10 text-center">
                  <p className="text-sm font-semibold text-[#F5F5F5]">
                    No matching titles found
                  </p>
                  <p className="mt-1 text-xs text-[#85858C]">
                    Try a different title or switch between Movies and TV Shows.
                  </p>
                </div>
              ) : (
                searchResults.slice(0, 20).map((item) => {
                  const mediaType =
                    item.media_type === "tv" || item.type === "TV" ? "tv" : "movie";
                  const key = `${mediaType}-${item.id}`;
                  const alreadyAdded = existingKeys.has(key);
                  const poster = tmdbPoster(item.poster_path || item.poster);
                  const year =
                    item.year ||
                    (item.release_date || item.first_air_date || "").slice(0, 4) ||
                    "N/A";
                  const titleText = item.title || item.name || "Untitled";

                  return (
                    <div
                      key={key}
                      className="flex items-center gap-4 rounded-xl border border-[#252529] bg-[#101012] p-3 transition hover:border-[#FF3B78]/40"
                    >
                      <div className="h-16 w-11 shrink-0 overflow-hidden rounded-md border border-[#252529] bg-[#151518]">
                        {poster ? (
                          <img
                            src={poster}
                            alt={titleText}
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : (
                          <span className="flex h-full w-full items-center justify-center text-xs font-black text-[#85858C]">
                            {titleText.charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>

                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-bold text-[#F5F5F5]">
                          {titleText}
                        </p>
                        <div className="mt-1 flex items-center gap-2 text-xs text-[#85858C]">
                          <span className="rounded-full border border-[#252529] bg-[#151518] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#FF3B78]">
                            {mediaType === "tv" ? "TV" : "Movie"}
                          </span>
                          <span>{year}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={alreadyAdded || addingId === key}
                        onClick={() => handleAddSearchResult(item)}
                        className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition ${
                          alreadyAdded
                            ? "border border-[#252529] bg-[#151518] text-[#85858C]"
                            : "bg-[#FF3B78] text-white hover:bg-[#d92d67] disabled:opacity-50"
                        }`}
                      >
                        {alreadyAdded
                          ? "✓ Added"
                          : addingId === key
                            ? "Adding..."
                            : "+ Add"}
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}

      <SignInGate
        open={showGate}
        action="like collections"
        onClose={() => setShowGate(false)}
      />
    </div>
  );
}
