
"use client";

import { useState } from "react";
import Link from "next/link";
import { formatCount, getTabByType } from "../lib/spaces";
import TrailerPlayer from "./TrailerPlayer";

/* Card used for Frame Rate provided content inside Spaces (Trailers + News). */

const gradients = [
  "linear-gradient(150deg, rgba(255,59,120,0.42), rgba(90,20,50,0.45) 50%, rgba(8,8,8,0.95))",
  "linear-gradient(150deg, rgba(120,60,200,0.38), rgba(40,15,70,0.45) 50%, rgba(8,8,8,0.95))",
  "linear-gradient(150deg, rgba(20,140,150,0.34), rgba(10,50,60,0.45) 50%, rgba(8,8,8,0.95))",
  "linear-gradient(150deg, rgba(200,90,40,0.38), rgba(70,25,10,0.45) 50%, rgba(8,8,8,0.95))",
  "linear-gradient(150deg, rgba(181,47,103,0.42), rgba(60,12,35,0.45) 50%, rgba(8,8,8,0.95))",
];

export default function SpacesContentCard({
  item,
  type,
  index = 0,
  commentCount,
  interested,
}) {
  const [imgError, setImgError] = useState(false);

  const tab = getTabByType(type);
  const href = `${tab.href}/${item.id}`;

  const isTrailer = type === "trailer";

  // GNews articles open their original publisher URL.
  const isExternalNews =
    type === "news" && Boolean(item.sourceUrl);

  // External GNews articles use normal anchors.
  // Existing Frame Rate content continues using Next.js Link.
  const CardLink = isExternalNews ? "a" : Link;

  const title = isTrailer ? item.title : item.headline;

  const comments = Number(commentCount ?? item.comments ?? 0);
  const votes = Number(interested ?? item.interested ?? 0);

  const releaseInfo = isTrailer
    ? item.releaseDate ||
      item.release ||
      item.publishedAt?.slice(0, 10)
    : item.date;

  const metadata = isTrailer
    ? item.videoType || item.meta || "Trailer"
    : item.distributor || "Frame Rate Desk";

  const artwork = isTrailer
    ? item.poster || item.backdrop || item.thumbnail || null
    : item.poster || null;

  const showFallback = !artwork || imgError;

  // --------------------------------------------------
  // TRAILER CARD — Preserve teammate's latest design.
  // --------------------------------------------------

  if (isTrailer) {
    const movieTitle = item.movie || title;

    const rankScore =
      typeof item.rankingScore === "number" &&
      item.rankingScore > 0
        ? item.rankingScore.toFixed(2)
        : null;

    return (
      <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#252529] bg-[#151518] transition duration-300 hover:border-[#FF3B78]/50 hover:shadow-[0_20px_45px_rgba(0,0,0,0.35)]">

        {/* Trailer poster and movie details */}
        <Link href={href} className="block">
          <div className="relative aspect-[2/3] w-full overflow-hidden border-b border-[#252529] bg-[#101012]">

            {artwork && !imgError && (
              <img
                src={artwork}
                alt={`${movieTitle} poster`}
                className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                loading="lazy"
                onError={() => setImgError(true)}
              />
            )}

            {showFallback && (
              <div
                className="absolute inset-0 flex flex-col items-center justify-center p-4 text-center"
                style={{
                  background: gradients[index % gradients.length],
                }}
              >
                <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#2e2e34] bg-[#101012]/90 text-lg font-black text-[#FF3B78]">
                  ▶
                </div>

                <p className="mt-3 line-clamp-2 text-sm font-bold text-[#F5F5F5]">
                  {movieTitle}
                </p>
              </div>
            )}

            <div className="absolute inset-0 bg-gradient-to-t from-[#080808]/80 via-transparent to-transparent opacity-80" />

            <span className="absolute left-3 top-3 z-10 rounded-full border border-[#252529] bg-[#101012]/90 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#FF3B78] backdrop-blur-sm">
              {metadata}
            </span>

            {rankScore && (
              <span className="absolute right-3 top-3 z-10 rounded-full border border-[#252529] bg-[#101012]/90 px-2 py-0.5 text-[10px] font-bold text-[#F5F5F5] backdrop-blur-sm">
                ★ {rankScore}
              </span>
            )}

            <span className="absolute bottom-3 right-3 z-10 rounded-full bg-[#101012]/85 px-2.5 py-1 text-[11px] font-semibold text-[#F5F5F5] opacity-0 transition duration-300 group-hover:opacity-100">
              Open →
            </span>
          </div>
        </Link>

        {/* Trailer information */}
        <div className="flex flex-1 flex-col p-4">
          <Link href={href} className="block">
            <h2 className="line-clamp-1 text-base font-black tracking-tight text-[#F5F5F5] transition-colors duration-200 group-hover:text-[#FF3B78]">
              {movieTitle}
            </h2>

            <p className="mt-1 line-clamp-1 text-xs font-semibold text-[#B52F67]">
              {metadata} · {title}
            </p>
          </Link>

          <p className="mt-2.5 line-clamp-2 text-xs leading-5 text-[#85858C]">
            {item.description}
          </p>

          <div className="mt-auto pt-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#252529] pt-3 text-[11px] text-[#85858C]">
              {releaseInfo && <span>{releaseInfo}</span>}

              <span className="flex items-center gap-1 font-semibold text-[#FF3B78]">
                <span aria-hidden>▲</span>
                {formatCount(votes)}
              </span>

              <span className="flex items-center gap-1">
                <span aria-hidden>◆</span>
                {comments}
              </span>
            </div>

            {/* Existing YouTube trailer player */}
            {item.videoKey ? (
              <div className="mt-3">
                <TrailerPlayer
                  trailer={{
                    key: item.videoKey,
                    name: item.title,
                  }}
                  title={movieTitle}
                />
              </div>
            ) : null}
          </div>
        </div>
      </article>
    );
  }

  // --------------------------------------------------
  // NEWS CARD — GNews integration.
  // --------------------------------------------------

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#252529] bg-[#151518] transition duration-300 hover:border-[#FF3B78]/50 hover:shadow-[0_20px_45px_rgba(0,0,0,0.35)]">

      <CardLink
        href={isExternalNews ? item.sourceUrl : href}
        target={isExternalNews ? "_blank" : undefined}
        rel={isExternalNews ? "noopener noreferrer" : undefined}
        className="flex flex-1 flex-col p-6"
      >
        <div className="flex gap-5">
          <span
            className="relative flex h-24 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#252529] bg-[#101012]"
            style={{
              background: showFallback
                ? gradients[index % gradients.length]
                : undefined,
            }}
          >
            {artwork && !imgError ? (
              <img
                src={artwork}
                alt={`${title} news thumbnail`}
                className="absolute inset-0 h-full w-full object-cover"
                loading="lazy"
                onError={() => setImgError(true)}
              />
            ) : (
              <span className="text-sm font-black text-[#F5F5F5]/75">
                N
              </span>
            )}
          </span>

          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#B52F67]">
              News
            </span>

            <h2 className="mt-2 text-lg font-black leading-6 tracking-tight text-[#F5F5F5] transition-colors duration-300 group-hover:text-[#FF3B78]">
              {title}
            </h2>

            {item.movie ? (
              <p className="mt-2 text-xs uppercase tracking-[0.16em] text-[#85858C]">
                {item.movie}
              </p>
            ) : null}
          </div>
        </div>

        <p className="mt-5 line-clamp-3 text-sm leading-6 text-[#85858C]">
          {item.description}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[#85858C]">
          {releaseInfo ? (
            <span className="rounded-full border border-[#252529] bg-[#101012] px-2.5 py-1">
              {releaseInfo}
            </span>
          ) : null}

          <span className="rounded-full border border-[#252529] bg-[#101012] px-2.5 py-1 text-[#85858C]">
            {metadata}
          </span>
        </div>

        <div className="mt-auto flex items-center justify-between gap-4 border-t border-[#252529] pt-5">
          <div className="flex items-center gap-4 text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-[#FF3B78]">
              <span aria-hidden>▲</span>
              {formatCount(votes)}

              <span className="font-normal uppercase tracking-[0.12em] text-[#85858C]">
                Interested
              </span>
            </span>

            <span className="flex items-center gap-1.5 text-[#85858C]">
              <span aria-hidden>◆</span>
              {comments}

              <span className="uppercase tracking-[0.12em] text-[#85858C]">
                {comments === 1 ? "Comment" : "Comments"}
              </span>
            </span>
          </div>

          <span className="text-sm font-semibold text-[#B52F67] opacity-0 transition-all duration-300 group-hover:translate-x-0.5 group-hover:opacity-100">
            {isExternalNews ? "Read Article ↗" : "Open →"}
          </span>
        </div>
      </CardLink>
    </div>
  );
}
