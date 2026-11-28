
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
  const tab = getTabByType(type);
  const href = `${tab.href}/${item.id}`;
  const isTrailer = type === "trailer";

  const title = isTrailer ? item.title : item.headline;
  const comments = Number(commentCount ?? item.comments ?? 0);
  const votes = Number(interested ?? item.interested ?? 0);

  const releaseInfo = isTrailer
    ? item.releaseDate || item.release || item.publishedAt
    : item.date;

  const metadata = isTrailer
    ? item.meta || item.videoType || "Trailer"
    : item.distributor || "Frame Rate Desk";

  // Prefer the actual YouTube thumbnail, then the movie poster.
  const artwork = isTrailer
  ? item.poster || item.backdrop || item.thumbnail || null
  : item.poster || null;

  return (
    <div className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[#252529] bg-[#151518] transition duration-300 hover:border-[#FF3B78]/50 hover:shadow-[0_20px_45px_rgba(0,0,0,0.35)]">

      {/* Clicking the card content opens its detail page. */}
      <Link href={href} className="flex flex-1 flex-col p-6">
        <div className="flex gap-5">
          <span
            className="relative flex h-24 w-16 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-[#252529] bg-[#101012]"
            style={{
              background: artwork
                ? undefined
                : gradients[index % gradients.length],
            }}
          >
            {artwork ? (
              <img
                src={artwork}
                alt={`${item.movie || title} poster`}
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <span className="text-sm font-black text-[#F5F5F5]/75">
                {isTrailer ? "▶" : "N"}
              </span>
            )}

            {isTrailer && (
              <span className="absolute inset-0 flex items-center justify-center bg-black/25 text-lg text-white transition group-hover:bg-black/45">
                ▶
              </span>
            )}
          </span>

          <div className="min-w-0 flex-1">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#B52F67]">
              {isTrailer ? "Trailer" : "News"}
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
            Open →
          </span>
        </div>
      </Link>

      {/* Separate Play button — opens the existing YouTube player. */}
      {isTrailer && item.videoKey ? (
        <div className="border-t border-[#252529] px-6 py-4">
          <TrailerPlayer
            trailer={{
              key: item.videoKey,
              name: item.title,
            }}
            title={item.movie || item.title}
          />
        </div>
      ) : null}
    </div>
  );
}
