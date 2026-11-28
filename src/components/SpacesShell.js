
"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

import Navbar from "./navbar";
import MostInterested from "./MostInterested";
import DiscussionCard from "./DiscussionCard";
import DiscussionSuggestionCard from "./DiscussionSuggestionCard";
import SpacesContentCard from "./SpacesContentCard";
import SignInGate from "./SignInGate";

import { movies } from "../data/movies";
import { seededTrailers, seededNews } from "../data/trailers-news";
import { getCurrentUser } from "../lib/auth";

import {
  SPACES_TABS,
  getTabByKey,
  getItemsByType,
  getCommentCount,
  getInterestedCount,
  getSeedComments,
  formatPostedAt,
} from "../lib/spaces";

import {
  getSupabaseDiscussions,
  createSupabaseDiscussion,
} from "../lib/spacesSupabase";

const PURE_SEEDS = {
  trailer: seededTrailers,
  news: seededNews,
};

const TAB_COPY = {
  discussions: {
    heading: "Discussions",
    description:
      "Trending conversations about movies, web series, endings, characters and everything worth debating.",
    cta: "Start a Discussion",
  },
  trailers: {
    heading: "Trailers",
    description:
      "Trailers, teasers and first looks picked by Frame Rate. Open one and tell everyone what you think.",
    cta: null,
  },
  news: {
    heading: "News",
    description:
      "Release dates, casting news and industry updates from the Frame Rate desk.",
    cta: null,
  },
};

function buildRows(type, items) {
  return items.map((item) => ({
    item,
    commentCount:
      Number(
        item.replies ??
          item.comments ??
          getSeedComments(type, item.id).length
      ) || 0,
    interested: Number(item.interested ?? 0) || 0,
  }));
}

export default function SpacesShell({ tabKey = "discussions" }) {
  const tab = getTabByKey(tabKey);
  const copy = TAB_COPY[tab.key] || TAB_COPY.discussions;
  const isDiscussions = tab.type === "discussion";

  const [rows, setRows] = useState(() =>
    buildRows(tab.type, PURE_SEEDS[tab.type] || [])
  );

  const [suggestions, setSuggestions] = useState([]);
  const suggestionsRequestId = useRef(0);
  const [suggestionsLoading, setSuggestionsLoading] = useState(isDiscussions);
  const [refreshingSuggestions, setRefreshingSuggestions] = useState(false);
  const [suggestionError, setSuggestionError] = useState("");
  const [suggestionNotice, setSuggestionNotice] = useState("");
  const [loading, setLoading] = useState(isDiscussions);
  const [loadError, setLoadError] = useState("");

  const [showCreate, setShowCreate] = useState(false);
  const [showGate, setShowGate] = useState(false);

  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [selectedMovie, setSelectedMovie] = useState("");
  const [selectedSuggestion, setSelectedSuggestion] = useState(null);
  const [saving, setSaving] = useState(false);
  const [createError, setCreateError] = useState("");

  
const loadRows = useCallback(async () => {
  // 1. Existing Discussions loading — unchanged.
  if (isDiscussions) {
    setLoading(true);
    setLoadError("");

    const { data, error } = await getSupabaseDiscussions();

    if (error) {
      setLoadError(error.message || "Unable to load discussions.");
      setRows([]);
    } else {
      setRows(buildRows("discussion", data || []));
    }

    setLoading(false);
    return;
  }

  // 2. New dynamic Trailers loading.
  
  // 2. Dynamic Trailers loading with persistent Supabase engagement.
  if (tab.type === "trailer") {
    setLoading(true);
    setLoadError("");

    try {
      const response = await fetch("/api/spaces/trailers?limit=30", {
        cache: "no-store",
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.error || "Unable to load trailers."
        );
      }

      const trailers = result.trailers || [];

      const databaseIds = trailers
        .map((trailer) => Number(trailer.spacesItemId))
        .filter((id) => Number.isSafeInteger(id) && id > 0);

      let engagementById = new Map();

      // Fetch comment and Interested counts for all trailer posts
      // in one Supabase query.
      if (databaseIds.length > 0) {
        const { data: engagementRows, error: engagementError } =
          await supabase
            .from("spaces_items")
            .select(`
              id,
              spaces_comments(count),
              spaces_interests(count)
            `)
            .eq("type", "trailer")
            .in("id", databaseIds);

        if (engagementError) {
          throw engagementError;
        }

        engagementById = new Map(
          (engagementRows || []).map((post) => [
            Number(post.id),
            {
              comments: Number(
                post.spaces_comments?.[0]?.count || 0
              ),
              interested: Number(
                post.spaces_interests?.[0]?.count || 0
              ),
            },
          ])
        );
      }

      const trailerRows = buildRows("trailer", trailers).map((row) => {
        const databaseId = Number(row.item.spacesItemId);
        const engagement = engagementById.get(databaseId);

        return {
          ...row,
          commentCount: engagement
            ? engagement.comments
            : getCommentCount("trailer", row.item.id),
          interested: engagement
            ? engagement.interested
            : getInterestedCount("trailer", row.item.id),
        };
      });

      setRows(trailerRows);
    } catch (error) {
      console.error("Trailer loading error:", error);
      setLoadError(error.message || "Unable to load trailers.");
      setRows([]);
    } finally {
      setLoading(false);
    }

    return;
  }


  // 3. Existing News loading — unchanged.
  setRows(
    buildRows(tab.type, getItemsByType(tab.type)).map((row) => ({
      ...row,
      commentCount: getCommentCount(tab.type, row.item.id),
      interested: getInterestedCount(tab.type, row.item.id),
    }))
  );
}, [isDiscussions, tab.type]);


  

  // Load TMDB and GNews discussion suggestions with automatic retries.
  const loadSuggestions = useCallback(async ({ refresh = false } = {}) => {
    const requestId = ++suggestionsRequestId.current;

    if (refresh) {
      setRefreshingSuggestions(true);
    }

    setSuggestionError("");
    setSuggestionNotice("");

    const MAX_ATTEMPTS = 3;
    const RETRY_DELAY = 1500;

    let lastError = null;
    let finalResult = null;

    try {
      for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
        // A newer request takes priority over this one.
        if (requestId !== suggestionsRequestId.current) {
          return;
        }

        try {
          const response = await fetch("/api/discussions/suggestions", {
            cache: "no-store",
          });

          const result = await response.json();

          if (!response.ok) {
            throw new Error(
              result.error || "Unable to load trending suggestions."
            );
          }

          finalResult = result;

          // Retry when GNews did not succeed, even if TMDB did.
          if (result.sourceStatus?.gnews === true) {
            lastError = null;
            break;
          }

          lastError = new Error("GNews is temporarily unavailable.");
        } catch (error) {
          lastError = error;
        }

        if (attempt < MAX_ATTEMPTS) {
          await new Promise((resolve) =>
            setTimeout(resolve, RETRY_DELAY * attempt)
          );
        }
      }

      // Ignore results from an older request.
      if (requestId !== suggestionsRequestId.current) {
        return;
      }

      if (!finalResult) {
        throw lastError || new Error("Unable to load suggestions.");
      }

      const receivedSuggestions = finalResult.suggestions || [];

      // Keep GNews articles ahead of TMDB suggestions.
      const orderedSuggestions = [...receivedSuggestions].sort(
        (a, b) =>
          Number(b.suggestionSource === "gnews") -
          Number(a.suggestionSource === "gnews")
      );

      setSuggestions(orderedSuggestions);

      const status = finalResult.sourceStatus;

      if (status) {
        const failedSources = [];

        if (!status.tmdbMovies) {
          failedSources.push("TMDB movies");
        }

        if (!status.tmdbTv) {
          failedSources.push("TMDB TV shows");
        }

        if (!status.gnews) {
          failedSources.push("entertainment news");
        }

        if (failedSources.length > 0) {
          setSuggestionNotice(
            `${failedSources.join(" and ")} temporarily unavailable after automatic retries. Showing suggestions from the available sources.`
          );
        } else {
          setSuggestionNotice("");
        }
      }

      if (!status?.gnews && lastError) {
        console.warn(
          "GNews unavailable after automatic retries:",
          lastError
        );
      }
    } catch (error) {
      if (requestId !== suggestionsRequestId.current) {
        return;
      }

      console.error("Suggestion loading error:", error);

      setSuggestionError(
        error.message || "Unable to load suggestions."
      );
    } finally {
      if (requestId === suggestionsRequestId.current) {
        setSuggestionsLoading(false);
        setRefreshingSuggestions(false);
      }
    }
  }, []);



  useEffect(() => {
    loadRows();

    if (isDiscussions) {
      loadSuggestions();
    }
  }, [loadRows, loadSuggestions, isDiscussions]);

  const openCreate = async (suggestion = null) => {
    const user = await getCurrentUser();

    if (!user) {
      setShowGate(true);
      return;
    }

    setSelectedSuggestion(suggestion);
    setTitle(suggestion?.title || "");
    setBody(suggestion?.content || "");
    setSelectedMovie("");
    setCreateError("");
    setShowCreate(true);
  };

  const closeCreate = () => {
    setShowCreate(false);
    setTitle("");
    setBody("");
    setSelectedMovie("");
    setSelectedSuggestion(null);
    setCreateError("");
  };

  const createDiscussion = async () => {
    if (!title.trim() || !body.trim() || saving) return;

    setSaving(true);
    setCreateError("");

    const { data, error } = await createSupabaseDiscussion({
      title,
      content: body,
      tmdbId: selectedSuggestion?.tmdbId || null,
    });

    if (error) {
      setCreateError(error.message || "Unable to create discussion.");
      setSaving(false);
      return;
    }

    if (data) {
      await loadRows();
      closeCreate();
    }

    setSaving(false);
  };

  return (
    <main className="fr-page">
      <Navbar />

      <div className="fr-shell">
        <header className="px-2 sm:px-8">
          <span className="fr-label">Frame Rate / Community</span>

          <h1 className="mt-5 text-4xl font-black tracking-tight text-[#F5F5F5] sm:text-5xl lg:text-6xl">
            Spaces<span className="text-[#FF3B78]">.</span>
          </h1>

          <p className="mt-4 max-w-2xl text-base leading-7 text-[#85858C]">
            Discussions, trailers and news — one place for everything
            happening around the films you care about.
          </p>
        </header>

        <div className="mt-10 grid grid-cols-1 gap-10 xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 px-2 sm:px-8 xl:px-0">
            <div className="flex flex-col gap-5 border-b border-[#252529] pb-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex overflow-x-auto rounded-full border border-[#252529] bg-[#101012] p-1.5">
                {SPACES_TABS.map((item) => (
                  <Link
                    key={item.key}
                    href={item.href}
                    className={`shrink-0 rounded-full px-5 py-2 text-sm font-medium transition-all duration-300 ${
                      item.key === tab.key
                        ? "bg-[#FF3B78] text-[#F5F5F5]"
                        : "text-[#85858C] hover:text-[#F5F5F5]"
                    }`}
                  >
                    {item.label}
                  </Link>
                ))}
              </div>

              {copy.cta ? (
                <button
                  type="button"
                  onClick={() => openCreate()}
                  className="fr-button shrink-0 rounded-full"
                >
                  + {copy.cta}
                </button>
              ) : (
                <span className="text-[10px] uppercase tracking-[0.2em] text-[#55555C]">
                  Curated by Frame Rate
                </span>
              )}
            </div>

            <div className="mt-6">
              <h2 className="text-2xl font-black tracking-tight text-[#F5F5F5]">
                {copy.heading}
              </h2>

              <p className="mt-2 max-w-xl text-sm leading-6 text-[#85858C]">
                {copy.description}
              </p>
            </div>

            {isDiscussions && (
              <>
                <div className="mt-10">
                  <div className="flex flex-wrap items-center justify-between gap-3">
  <h3 className="text-lg font-bold text-[#F5F5F5]">
    Trending topics
  </h3>

  <button
    type="button"
    onClick={() => loadSuggestions({ refresh: true })}
    disabled={suggestionsLoading || refreshingSuggestions}
    className="rounded-full border border-[#252529] bg-[#101012] px-4 py-2 text-xs font-semibold text-[#85858C] transition hover:border-[#FF3B78]/50 hover:text-[#FF3B78] disabled:cursor-not-allowed disabled:opacity-50"
  >
    {refreshingSuggestions ? "Refreshing..." : "↻ Refresh suggestions"}
  </button>
</div>

              {suggestionNotice && (
  <div className="mt-4 rounded-xl border border-yellow-500/20 bg-yellow-500/5 px-4 py-3">
    <p className="text-xs leading-5 text-yellow-400">
      {suggestionNotice}

    </p>
  </div>
)}

                  {suggestionsLoading ? (
  <p className="mt-4 text-sm text-[#85858C]">
    Loading trending suggestions...
  </p>
) : suggestions.length === 0 ? (
  <div className="mt-4">
    <p className="text-sm text-[#85858C]">
      {suggestionError || "No trending suggestions available right now."}
    </p>

    <button
      type="button"
      onClick={() => loadSuggestions({ refresh: true })}
      className="mt-3 text-sm font-semibold text-[#FF3B78]"
    >
      Try again
    </button>
  </div>
) : (
                    <div className="mt-5 grid grid-cols-1 gap-5">
                      {suggestions.map((suggestion) => (
                        <DiscussionSuggestionCard
                          key={suggestion.id}
                          suggestion={suggestion}
                          onStartDiscussion={openCreate}
                        />
                      ))}
                    </div>
                  )}
                </div>

                <div className="mt-12 border-t border-[#252529] pt-8">
                  <h3 className="text-lg font-bold text-[#F5F5F5]">
                    Community discussions
                  </h3>
                  <p className="mt-2 text-sm text-[#85858C]">
                    Conversations started by Frame Rate members.
                  </p>
                </div>
              </>
            )}

            {loading ? (
              <p className="mt-8 text-sm text-[#85858C]">
                Loading discussions...
              </p>
            ) : loadError ? (
              <div className="mt-8 rounded-2xl border border-red-500/30 bg-red-500/5 p-6">
                <p className="text-sm text-red-400">{loadError}</p>
                <button
                  type="button"
                  onClick={loadRows}
                  className="mt-3 text-sm font-semibold text-[#FF3B78]"
                >
                  Try again
                </button>
              </div>
            ) : rows.length === 0 ? (
              <div className="mt-8 rounded-2xl border border-[#252529] bg-[#151518] p-10 text-center">
                <p className="text-lg font-semibold text-[#F5F5F5]">
                  Nothing here yet.
                </p>

                <p className="mt-2 text-sm text-[#85858C]">
                  {isDiscussions
                    ? "Start a discussion from one of the trending topics above."
                    : "New content is on the way."}
                </p>
              </div>
            ) : (
              <div className="mt-8 grid grid-cols-1 gap-5">
                {rows.map(({ item, commentCount, interested }, index) =>
                  isDiscussions ? (
                    <DiscussionCard
                      key={`discussion-${item.id}`}
                      discussion={item}
                      commentCount={commentCount}
                      interested={interested}
                    />
                  ) : (
                    <SpacesContentCard
                      key={`${tab.type}-${item.id}`}
                      item={item}
                      type={tab.type}
                      index={index}
                      commentCount={commentCount}
                      interested={interested}
                    />
                  )
                )}
              </div>
            )}
          </div>

          <aside className="px-2 sm:px-8 xl:sticky xl:top-28 xl:self-start xl:px-0">
            <MostInterested activeTab={tab.key} />
          </aside>
        </div>
      </div>

      {showCreate && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 px-4 py-10">
          <div className="w-full max-w-xl rounded-2xl border border-[#252529] bg-[#151518] p-6 shadow-[0_24px_60px_rgba(0,0,0,0.6)] sm:p-8">
            <div className="flex items-start justify-between gap-4 border-b border-[#252529] pb-5">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#FF3B78]">
                  Spaces / Discussions
                </span>

                <h2 className="mt-2 text-2xl font-black tracking-tight text-[#F5F5F5]">
                  Start a Discussion
                </h2>
              </div>

              <button
                type="button"
                onClick={closeCreate}
                aria-label="Close"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#252529] text-xl text-[#85858C] transition hover:border-[#FF3B78]/50 hover:text-[#FF3B78]"
              >
                ×
              </button>
            </div>

            <div className="mt-6">
              <label
                htmlFor="discussion-title"
                className="text-sm font-medium text-[#85858C]"
              >
                Discussion title
              </label>

              <input
                id="discussion-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="What do you want to talk about?"
                className="mt-2 w-full rounded-lg border border-[#252529] bg-[#080808] px-4 py-3 text-[#F5F5F5] outline-none transition placeholder:text-[#55555C] focus:border-[#FF3B78] focus:ring-2 focus:ring-[#FF3B78]/20"
              />
            </div>

            <div className="mt-5">
              <label
                htmlFor="discussion-body"
                className="text-sm font-medium text-[#85858C]"
              >
                Discussion content
              </label>

              <textarea
                id="discussion-body"
                value={body}
                onChange={(event) => setBody(event.target.value)}
                rows={6}
                placeholder="Share the take, question or theory you want the community to weigh in on."
                className="mt-2 w-full resize-none rounded-lg border border-[#252529] bg-[#080808] px-4 py-3 text-[#F5F5F5] outline-none transition placeholder:text-[#55555C] focus:border-[#FF3B78] focus:ring-2 focus:ring-[#FF3B78]/20"
              />
            </div>

            {!selectedSuggestion && (
              <div className="mt-5">
                <label
                  htmlFor="discussion-movie"
                  className="text-sm font-medium text-[#85858C]"
                >
                  Tag a movie or series{" "}
                  <span className="text-[#55555C]">(optional)</span>
                </label>

                <select
                  id="discussion-movie"
                  value={selectedMovie}
                  onChange={(event) => setSelectedMovie(event.target.value)}
                  className="mt-2 w-full rounded-lg border border-[#252529] bg-[#080808] px-4 py-3 text-[#F5F5F5] outline-none transition focus:border-[#FF3B78] focus:ring-2 focus:ring-[#FF3B78]/20"
                >
                  <option value="">No movie tag</option>

                  {movies.map((movie) => (
                    <option key={movie.id} value={movie.id}>
                      {movie.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {createError && (
              <p className="mt-4 text-sm text-red-400">{createError}</p>
            )}

            <div className="mt-7 flex justify-end gap-3">
              <button
                type="button"
                onClick={closeCreate}
                className="fr-button-secondary"
                disabled={saving}
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={createDiscussion}
                disabled={!title.trim() || !body.trim() || saving}
                className="fr-button disabled:cursor-not-allowed disabled:opacity-50"
              >
                {saving ? "Publishing..." : "Create Discussion"}
              </button>
            </div>
          </div>
        </div>
      )}

      <SignInGate
        open={showGate}
        action="start a discussion"
        onClose={() => setShowGate(false)}
      />
    </main>
  );
}
