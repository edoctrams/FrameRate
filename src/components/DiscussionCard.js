import Link from "next/link";
import { formatCount, formatPostedAt, getTabByType } from "../lib/spaces";

export default function DiscussionCard({
  discussion,
  commentCount,
  interested,
  onToggleInterest = null,
}) {
  const comments = Number(commentCount ?? discussion.replies ?? 0);
  const votes = Number(interested ?? discussion.interested ?? 0);
  const href = `${getTabByType("discussion").href}/${discussion.id}`;

  const handleInterestClick = (event) => {
    if (!onToggleInterest) return;
    event.preventDefault();
    event.stopPropagation();
    onToggleInterest(discussion.id);
  };

  return (
    <Link
      href={href}
      className="group flex h-full flex-col rounded-2xl border border-[#252529] bg-[#151518] p-4 transition duration-300 hover:border-[#FF3B78]/50 hover:shadow-[0_16px_36px_rgba(0,0,0,0.35)] sm:p-5"
    >
      <div className="flex items-start gap-3.5">
        {discussion.moviePoster && (
          <div className="h-16 w-11 shrink-0 overflow-hidden rounded-md border border-[#252529] bg-[#101012]">
            <img
              src={discussion.moviePoster}
              alt={discussion.movie || discussion.title}
              className="h-full w-full object-cover"
              loading="lazy"
            />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[10px] font-bold uppercase tracking-[0.14em] text-[#FF3B78]">
              {discussion.movie || "General"}
            </span>
            <span className="shrink-0 text-[11px] text-[#55555C]">
              {formatPostedAt(discussion)}
            </span>
          </div>

          <h2 className="mt-1.5 line-clamp-2 text-base font-black leading-snug tracking-tight text-[#F5F5F5] transition-colors duration-300 group-hover:text-[#FF3B78]">
            {discussion.title}
          </h2>
        </div>
      </div>

      {discussion.content ? (
        <p className="mt-3 line-clamp-2 text-xs leading-5 text-[#85858C]">
          {discussion.content}
        </p>
      ) : null}

      <div className="mt-auto flex items-center justify-between gap-3 border-t border-[#252529] pt-3.5 text-xs">
        <div className="flex min-w-0 items-center gap-3">
          {onToggleInterest ? (
            <button
              type="button"
              onClick={handleInterestClick}
              className="inline-flex items-center gap-1 rounded-full border border-[#FF3B78]/30 bg-[#FF3B78]/10 px-2.5 py-1 font-semibold text-[#FF3B78] transition hover:border-[#FF3B78] hover:bg-[#FF3B78]/20"
            >
              <span aria-hidden>▲</span>
              <span>{formatCount(votes)}</span>
            </button>
          ) : (
            <span className="flex items-center gap-1 font-semibold text-[#FF3B78]">
              <span aria-hidden>▲</span>
              {formatCount(votes)}
            </span>
          )}

          <span className="flex items-center gap-1 text-[#85858C]">
            <span aria-hidden>◆</span>
            {comments}
          </span>

          <span className="truncate text-[11px] text-[#55555C]">
            by {discussion.author}
          </span>
        </div>

        <span className="shrink-0 text-xs font-semibold text-[#B52F67] opacity-0 transition-all duration-300 group-hover:translate-x-0.5 group-hover:opacity-100">
          Open →
        </span>
      </div>
    </Link>
  );
}
