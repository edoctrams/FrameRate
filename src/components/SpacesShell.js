
"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabase } from "../lib/supabase";

import Navbar from "./navbar";
import MostInterested from "./MostInterested";
import DiscussionCard from "./DiscussionCard";
import DiscussionSuggestionCard from "./DiscussionSuggestionCard";
import SpacesContentCard from "./SpacesContentCard";
import SignInGate from "./SignInGate";

import { movies } from "../data/movies";
import { seededTrailers } from "../data/trailers-news";
import { getCurrentUser } from "../lib/auth";

import {
  SPACES_TABS,
  getTabByKey,
  getCommentCount,
  getInterestedCount,
  getSeedComments,
} from "../lib/spaces";

import {
  getSupabaseDiscussions,
  createSupabaseDiscussion,
  toggleSupabaseInterest,
} from "../lib/spacesSupabase";

const PURE_SEEDS = {
  trailer: seededTrailers,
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
  const router = useRouter();
  const tab = getTabByKey(tabKey);
  const copy = TAB_COPY[tab.key] || TAB_COPY.discussions;
  const isDiscussions = tab.type === "discussion";

  const isDynamicFeed = isDiscussions || tab.type === "trailer" || tab.type === "news";

  const [rows, setRows] = useState(() =>
    isDynamicFeed
      ? []
      : buildRows(tab.type, PURE_SEEDS[tab.type] || [])
  );

  const [discussionSubTab, setDiscussionSubTab] = useState("community");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [recSearchInput, setRecSearchInput] = useState("");
  const [debouncedRecQuery, setDebouncedRecQuery] = useState("");
  const [sortBy, setSortBy] = useState("trending");
  const [visibleCount, setVisibleCount] = useState(12);
  const [duplicateDiscussion, setDuplicateDiscussion] = useState(null);

  const [suggestions, setSuggestions] = useState([]);
  const suggestionsRequestId = useRef(0);
  const [suggestionsLoading, setSuggestionsLoading] = useState(isDiscussions);
  const [refreshingSuggestions, setRefreshingSuggestions] = useState(false);
  const [suggestionError, setSuggestionError] = useState("");
  const [suggestionNotice, setSuggestionNotice] = useState("");
  const [loading, setLoading] = useState(isDynamicFeed);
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

      const rawText = await response.text();
      let result = null;
      if (rawText) {
        try {
          result = JSON.parse(rawText);
        } catch {
          result = null;
        }
      }

      if (!response.ok || !result?.success) {
        throw new Error(
          result?.error || "Unable to load trailers."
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




// 3. Dynamic GNews loading for the common Spaces News feed.
if (tab.type === "news") {
  setLoading(true);
  setLoadError("");

  try {
    const response = await fetch("/api/spaces/news?limit=10", {
      cache: "no-store",
    });

    const result = await response.json().catch(() => ({}));

    if (!response.ok || !result.success) {
      throw new Error(
        result.error || "Unable to load entertainment news."
      );
    }

    const articles = Array.isArray(result.articles)
      ? result.articles
      : [];

    const newsRows = articles.map((article) => ({
      item: article,
      commentCount: 0,
      interested: 0,
    }));

    setRows(newsRows);
  } catch (error) {
    console.error("GNews Spaces loading error:", error);

    setLoadError(
      error.message || "Unable to load entertainment news."
    );

    setRows([]);
  } finally {
    setLoading(false);
  }

  return;
}

// Fallback for any other non-discussion content type.
setRows(
  buildRows(tab.type, PURE_SEEDS[tab.type] || [])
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

          const rawText = await response.text();
          let result = null;
          if (rawText) {
            try {
              result = JSON.parse(rawText);
            } catch {
              result = null;
            }
          }

          if (!response.ok || !result) {
            throw new Error(
              result?.error || "Unable to load trending suggestions."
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
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim().toLowerCase());
      setVisibleCount(12);
    }, 250);

    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedRecQuery(recSearchInput.trim().toLowerCase());
    }, 250);

    return () => clearTimeout(timer);
  }, [recSearchInput]);

  useEffect(() => {
    loadRows();

    if (isDiscussions) {
      loadSuggestions();
    }
  }, [loadRows, loadSuggestions, isDiscussions]);

  const filteredSuggestions = useMemo(() => {
    if (!debouncedRecQuery) return suggestions;

    return suggestions.filter((suggestion) => {
      const haystack = [
        suggestion.title,
        suggestion.content,
        suggestion.movie,
        suggestion.newsSource,
        suggestion.mediaType === "tv" ? "TV series" : suggestion.mediaType,
        suggestion.suggestionSource === "gnews" ? "news entertainment" : "tmdb trending",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();

      return haystack.includes(debouncedRecQuery);
    });
  }, [suggestions, debouncedRecQuery]);

  const filteredDiscussionRows = useMemo(() => {
    if (!isDiscussions) return rows;

    const matching = debouncedQuery
      ? rows.filter(({ item }) => {
          const haystack = [
            item.title,
            item.content,
            item.movie,
            item.author,
            item.authorUsername,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();

          return haystack.includes(debouncedQuery);
        })
      : rows;

    return [...matching].sort((a, b) => {
      if (sortBy === "most-interested") {
        if (b.interested !== a.interested) {
          return b.interested - a.interested;
        }
        return (b.item.trendingScore || 0) - (a.item.trendingScore || 0);
      }

      if (sortBy === "newest") {
        return (
          new Date(b.item.createdAt || 0).getTime() -
          new Date(a.item.createdAt || 0).getTime()
        );
      }

      if (sortBy === "most-discussed") {
        if (b.commentCount !== a.commentCount) {
          return b.commentCount - a.commentCount;
        }
        return (b.item.trendingScore || 0) - (a.item.trendingScore || 0);
      }

      return (b.item.trendingScore || 0) - (a.item.trendingScore || 0);
    });
  }, [isDiscussions, rows, debouncedQuery, sortBy]);

  const handleCardInterest = async (discussionId) => {
    const user = await getCurrentUser();
    if (!user) {
      setShowGate(true);
      return;
    }

    const { data, error } = await toggleSupabaseInterest(discussionId);
    if (!error && data) {
      setRows((prev) =>
        prev.map((row) =>
          Number(row.item.id) === Number(discussionId)
            ? {
                ...row,
                interested: data.count,
                item: { ...row.item, interested: data.count },
              }
            : row
        )
      );
    }
  };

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
    setDuplicateDiscussion(null);
    setShowCreate(true);
  };

  const closeCreate = () => {
    setShowCreate(false);
    setTitle("");
    setBody("");
    setSelectedMovie("");
    setSelectedSuggestion(null);
    setCreateError("");
    setDuplicateDiscussion(null);
  };

  const createDiscussion = async () => {
    if (!title.trim() || !body.trim() || saving) return;

    setSaving(true);
    setCreateError("");
    setDuplicateDiscussion(null);

    const { data, duplicate, error } = await createSupabaseDiscussion({
      title,
      content: body,
      tmdbId: selectedSuggestion?.tmdbId || null,
    });

    if (error) {
      setCreateError(error.message || "Unable to create discussion.");
      setDuplicateDiscussion(duplicate || null);
      setSaving(false);
      return;
    }

    if (data?.id) {
      const createdId = data.id;
      closeCreate();
      setSaving(false);
      router.push(`/spaces/discussions/${createdId}`);
      return;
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
              <div className="mt-8">
                {/* Sub-tabs separating Community Discussions from Recommended Topics */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#252529] pb-4">
                  <div className="inline-flex rounded-full border border-[#252529] bg-[#101012] p-1">
                    <button
                      type="button"
                      onClick={() => setDiscussionSubTab("community")}
                      className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                        discussionSubTab === "community"
                          ? "bg-[#FF3B78] text-[#F5F5F5]"
                          : "text-[#85858C] hover:text-[#F5F5F5]"
                      }`}
                    >
                      Community Discussions ({rows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscussionSubTab("recommended")}
                      className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                        discussionSubTab === "recommended"
                          ? "bg-[#FF3B78] text-[#F5F5F5]"
                          : "text-[#85858C] hover:text-[#F5F5F5]"
                      }`}
                    >
                      Recommended ({suggestions.length})
                    </button>
                  </div>

                  {discussionSubTab === "recommended" && (
                    <button
                      type="button"
                      onClick={() => loadSuggestions({ refresh: true })}
                      disabled={suggestionsLoading || refreshingSuggestions}
                      className="rounded-full border border-[#252529] bg-[#101012] px-4 py-1.5 text-xs font-semibold text-[#85858C] transition hover:border-[#FF3B78]/50 hover:text-[#FF3B78] disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {refreshingSuggestions ? "Refreshing..." : "↻ Refresh recommendations"}
                    </button>
                  )}
                </div>

                {discussionSubTab === "recommended" && (
                  <div className="mt-6">
                    <div className="relative">
                      <input
                        type="search"
                        value={recSearchInput}
                        onChange={(event) => setRecSearchInput(event.target.value)}
                        placeholder="Search recommended topics by title, movie/show or subject…"
                        className="w-full rounded-full border border-[#252529] bg-[#101012] py-2.5 pl-4 pr-10 text-sm text-[#F5F5F5] outline-none transition placeholder:text-[#55555C] focus:border-[#FF3B78]"
                      />
                      {recSearchInput && (
                        <button
                          type="button"
                          onClick={() => {
                            setRecSearchInput("");
                            setDebouncedRecQuery("");
                          }}
                          aria-label="Clear recommended search"
                          className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[#85858C] transition hover:text-[#FF3B78]"
                        >
                          ×
                        </button>
                      )}
                    </div>

                    {suggestionNotice && (
                      <div className="mt-4 rounded-xl border border-yellow-500/20 bg-yellow-500/5 px-4 py-3">
                        <p className="text-xs leading-5 text-yellow-400">
                          {suggestionNotice}
                        </p>
                      </div>
                    )}

                    {suggestionsLoading ? (
                      <p className="mt-6 text-sm text-[#85858C]">
                        Loading recommended topics...
                      </p>
                    ) : filteredSuggestions.length === 0 ? (
                      <div className="mt-6 rounded-2xl border border-[#252529] bg-[#151518] p-8 text-center">
                        <p className="text-base font-semibold text-[#F5F5F5]">
                          {debouncedRecQuery
                            ? "No matching recommended topics found."
                            : suggestionError || "No recommended topics available right now."}
                        </p>
                        {debouncedRecQuery ? (
                          <button
                            type="button"
                            onClick={() => {
                              setRecSearchInput("");
                              setDebouncedRecQuery("");
                            }}
                            className="mt-3 rounded-full border border-[#FF3B78]/40 bg-[#FF3B78]/10 px-4 py-1.5 text-xs font-semibold text-[#FF3B78]"
                          >
                            Clear search
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => loadSuggestions({ refresh: true })}
                            className="mt-3 text-sm font-semibold text-[#FF3B78]"
                          >
                            Try again
                          </button>
                        )}
                      </div>
                    ) : (
                      <div className="mt-6 grid grid-cols-1 gap-5 md:grid-cols-2">
                        {filteredSuggestions.map((suggestion) => (
                          <DiscussionSuggestionCard
                            key={suggestion.id}
                            suggestion={suggestion}
                            onStartDiscussion={openCreate}
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {discussionSubTab === "community" && (
                  <div className="mt-6">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="relative flex-1">
                        <input
                          type="search"
                          value={searchInput}
                          onChange={(event) => setSearchInput(event.target.value)}
                          placeholder="Search by title, topic, movie or author…"
                          className="w-full rounded-full border border-[#252529] bg-[#101012] py-2.5 pl-4 pr-10 text-sm text-[#F5F5F5] outline-none transition placeholder:text-[#55555C] focus:border-[#FF3B78]"
                        />
                        {searchInput && (
                          <button
                            type="button"
                            onClick={() => {
                              setSearchInput("");
                              setDebouncedQuery("");
                            }}
                            aria-label="Clear search"
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-[#85858C] transition hover:text-[#FF3B78]"
                          >
                            ×
                          </button>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-1.5">
                        {[
                          { key: "trending", label: "Trending" },
                          { key: "most-interested", label: "Most Interested" },
                          { key: "newest", label: "Newest" },
                          { key: "most-discussed", label: "Most Discussed" },
                        ].map((option) => (
                          <button
                            key={option.key}
                            type="button"
                            onClick={() => setSortBy(option.key)}
                            className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                              sortBy === option.key
                                ? "border-[#FF3B78] bg-[#FF3B78]/15 text-[#FF3B78]"
                                : "border-[#252529] bg-[#101012] text-[#85858C] hover:border-[#FF3B78]/40 hover:text-[#F5F5F5]"
                            }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {(!isDiscussions || discussionSubTab === "community") && (
              <>
                {loading ? (
              <p className="mt-8 text-sm text-[#85858C]">
                Loading {copy.heading.toLowerCase()}...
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
            ) : (isDiscussions ? filteredDiscussionRows : rows).length === 0 ? (
              <div className="mt-8 rounded-2xl border border-[#252529] bg-[#151518] p-10 text-center">
                <p className="text-lg font-semibold text-[#F5F5F5]">
                  {isDiscussions && debouncedQuery
                    ? "No matching discussions found."
                    : "Nothing here yet."}
                </p>

                <p className="mt-2 text-sm text-[#85858C]">
                  {isDiscussions && debouncedQuery
                    ? "Try a different keyword or clear your search."
                    : isDiscussions
                      ? "Start a discussion from one of the trending topics above."
                      : "New content is on the way."}
                </p>

                {isDiscussions && debouncedQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchInput("");
                      setDebouncedQuery("");
                    }}
                    className="mt-4 rounded-full border border-[#FF3B78]/40 bg-[#FF3B78]/10 px-4 py-2 text-xs font-semibold text-[#FF3B78] transition hover:border-[#FF3B78]"
                  >
                    Clear search
                  </button>
                )}
              </div>
            ) : (
              <>
                <div
                  className={
                    isDiscussions
                      ? "mt-6 grid grid-cols-1 gap-4 md:grid-cols-2"
                      : tab.type === "trailer"
                        ? "mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3"
                        : "mt-8 grid grid-cols-1 gap-5"
                  }
                >
                  {(isDiscussions
                    ? filteredDiscussionRows.slice(0, visibleCount)
                    : rows
                  ).map(({ item, commentCount, interested }, index) =>
                    isDiscussions ? (
                      <DiscussionCard
                        key={`discussion-${item.id}`}
                        discussion={item}
                        commentCount={commentCount}
                        interested={interested}
                        onToggleInterest={handleCardInterest}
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

                {isDiscussions && filteredDiscussionRows.length > visibleCount && (
                  <div className="mt-6 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + 12)}
                      className="rounded-full border border-[#252529] bg-[#151518] px-6 py-2.5 text-xs font-semibold text-[#F5F5F5] transition hover:border-[#FF3B78]/50 hover:text-[#FF3B78]"
                    >
                      Load more discussions ({filteredDiscussionRows.length - visibleCount} remaining)
                    </button>
                  </div>
                )}
              </>
            )}
              </>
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
              <div className="mt-4 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
                <p>{createError}</p>
                {duplicateDiscussion?.id && (
                  <Link
                    href={`/spaces/discussions/${duplicateDiscussion.id}`}
                    onClick={closeCreate}
                    className="mt-2 inline-block text-xs font-semibold text-[#FF3B78] underline underline-offset-4 hover:text-white"
                  >
                    Join the existing conversation →
                  </Link>
                )}
              </div>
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
