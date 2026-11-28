
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import {
  formatCount,
  getMostInterested,
  getSeedMostInterested,
  getTabByType,
} from "../lib/spaces";

import {
  getSupabaseDiscussions,
  normalizeDiscussionTopic,
} from "../lib/spacesSupabase";

const thumbGradients = [
  "linear-gradient(160deg, rgba(255,59,120,0.5), rgba(90,20,50,0.4) 55%, rgba(8,8,8,0.95))",
  "linear-gradient(160deg, rgba(181,47,103,0.5), rgba(60,12,35,0.45) 55%, rgba(8,8,8,0.95))",
  "linear-gradient(160deg, rgba(120,60,200,0.42), rgba(40,15,70,0.45) 55%, rgba(8,8,8,0.95))",
  "linear-gradient(160deg, rgba(20,140,150,0.38), rgba(10,50,60,0.45) 55%, rgba(8,8,8,0.95))",
  "linear-gradient(160deg, rgba(200,90,40,0.42), rgba(70,25,10,0.45) 55%, rgba(8,8,8,0.95))",
];

export default function MostInterested({
  limit = 5,
  activeTab = null,
  items = null,
  title = "Most Interested",
  subtitle = "What people are tracking",
}) {
  const isDynamicTab =
    !items && (activeTab === "discussions" || activeTab === "trailers");

  const [internalRows, setInternalRows] = useState(
    () => items || (isDynamicTab ? [] : getSeedMostInterested(limit))
  );

  const [loading, setLoading] = useState(isDynamicTab);
  const [loadError, setLoadError] = useState(false);

  useEffect(() => {
    let cancelled = false;

    async function loadRankings() {
      if (items) {
        setInternalRows(items);
        return;
      }

      // Discussions retain their existing Supabase ranking.
      if (activeTab === "discussions") {
        setLoading(true);
        setLoadError(false);

        const { data, error } = await getSupabaseDiscussions();

        if (cancelled) return;

        if (error) {
          console.error("Most Interested loading error:", error);
          setLoadError(true);
          setInternalRows([]);
        } else {
          const uniqueDiscussions = Array.from(
            new Map(
              (data || []).map((discussion) => [
                normalizeDiscussionTopic(discussion.title) ||
                  `id-${discussion.id}`,
                discussion,
              ])
            ).values()
          );

          const ranked = uniqueDiscussions
            .sort((a, b) => {
              if (b.interested !== a.interested) {
                return b.interested - a.interested;
              }

              return b.trendingScore - a.trendingScore;
            })
            .slice(0, limit)
            .map((discussion) => ({
              ...discussion,
              type: "discussion",
              href: `${getTabByType("discussion").href}/${discussion.id}`,
              tabKey: "discussions",
            }));

          setInternalRows(ranked);
        }

        setLoading(false);
        return;
      }

      // Trailers use the same TMDB ranking engine as the main feed.
      if (activeTab === "trailers") {
        setLoading(true);
        setLoadError(false);

        try {
          const response = await fetch(
            `/api/spaces/trailers?limit=${limit}`,
            { cache: "no-store" }
          );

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
              result?.error || "Unable to load trailer rankings."
            );
          }

          const rankedTrailers = (result.trailers || []).map(
            (trailer) => ({
              ...trailer,
              type: "trailer",
              title: trailer.movie || trailer.title,
              movie: trailer.title,
              href: `${getTabByType("trailer").href}/${trailer.id}`,
              tabKey: "trailers",
              tabLabel: "Trailers",
            })
          );

          if (!cancelled) {
            setInternalRows(rankedTrailers);
          }
        } catch (error) {
          console.warn("Trailer ranking loading warning:", error?.message || error);

          if (!cancelled) {
            setLoadError(true);
            setInternalRows([]);
          }
        } finally {
          if (!cancelled) {
            setLoading(false);
          }
        }

        return;
      }

      // Preserve the existing local ranking for News.
      setInternalRows(getMostInterested(limit));
    }

    loadRankings();

    return () => {
      cancelled = true;
    };
  }, [activeTab, items, limit]);

  const displayRows = items || internalRows;
  const isTrailerRanking = activeTab === "trailers";

  return (
    <section className="rounded-2xl border border-[#252529] bg-[#151518] p-6 shadow-[0_18px_45px_rgba(0,0,0,0.22)]">
      <div className="flex items-center justify-between gap-3">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-[#FF3B78]">
            {title}
          </span>

          <h2 className="mt-2 text-lg font-black tracking-tight text-[#F5F5F5]">
            {isTrailerRanking ? "Top 5 Trending Trailers" : subtitle}
          </h2>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-1">
        {loading && (
          <p className="text-sm text-[#85858C]">
            Loading rankings...
          </p>
        )}

        {loadError && (
          <p className="text-sm text-red-400">
            Unable to load rankings.
          </p>
        )}

        {!loading && !loadError && displayRows.length === 0 && (
          <p className="text-sm text-[#85858C]">
            Nothing ranked yet.
          </p>
        )}

        {!loading &&
          !loadError &&
          displayRows.map((row, index) => {
            const isHighlighted = activeTab
              ? row.tabKey === activeTab
              : index === 0;

            return (
              <Link
                key={`${row.type || "item"}-${row.id || index}`}
                href={row.href || `/movies/${row.id}`}
                className="group flex items-center gap-3 rounded-xl border border-transparent px-2.5 py-3 transition duration-300 hover:border-[#252529] hover:bg-[#101012]"
              >
                <span
                  className={`w-8 shrink-0 text-2xl font-black leading-none tracking-tighter transition-colors duration-300 ${
                    isHighlighted
                      ? "text-[#FF3B78]"
                      : "text-[#2E2E34] group-hover:text-[#B52F67]"
                  }`}
                >
                  {String(index + 1).padStart(2, "0")}
                </span>

                <span
                  aria-hidden
                  className="relative flex h-14 w-10 shrink-0 items-center justify-center overflow-hidden rounded-md border border-[#252529] bg-[#101012]"
                  style={{
                    background:
                      thumbGradients[index % thumbGradients.length],
                  }}
                >
                  {row.poster ? (
                    <img
                      src={row.poster}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <span className="text-[10px] font-black text-[#F5F5F5]/70">
                      F
                    </span>
                  )}
                </span>

                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 block text-sm font-semibold leading-5 text-[#F5F5F5] transition-colors duration-300 group-hover:text-[#FF3B78]">
                    {row.title}
                  </span>

                  <span className="mt-1 block truncate text-[11px] uppercase tracking-[0.14em] text-[#55555C]">
                    {row.movie || row.tabLabel}
                  </span>
                </span>

                <span className="shrink-0 text-right">
                  {isTrailerRanking ? (
                    <>
                      <span className="block text-sm font-bold text-[#F5F5F5]">
                        {Number(row.rankingScore || 0).toFixed(3)}
                      </span>

                      <span className="block text-[10px] uppercase tracking-[0.14em] text-[#55555C]">
                        Rank score
                      </span>
                    </>
                  ) : (
                    <>
                      <span className="block text-sm font-bold text-[#F5F5F5]">
                        {formatCount(row.interested)}
                      </span>

                      <span className="block text-[10px] uppercase tracking-[0.14em] text-[#55555C]">
                        Interested
                      </span>
                    </>
                  )}
                </span>
              </Link>
            );
          })}
      </div>

      <div className="mt-5 flex items-center justify-between gap-3 border-t border-[#252529] pt-4">
        <span className="text-[10px] uppercase tracking-[0.18em] text-[#55555C]">
          {activeTab === "discussions"
            ? "Ranked by community votes"
            : isTrailerRanking
              ? "TMDB popularity + recency + audience + engagement"
              : items
                ? "Ranked by interest"
                : "Ranked across Spaces"}
        </span>

        <span className="text-[10px] uppercase tracking-[0.18em] text-[#B52F67]">
          {activeTab === "discussions"
            ? "Community data"
            : isTrailerRanking
              ? "TMDB ranking"
              : "Live now"}
        </span>
      </div>
    </section>
  );
}
