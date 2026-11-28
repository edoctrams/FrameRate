
export default function DiscussionSuggestionCard({
  suggestion,
  onStartDiscussion,
}) {
  const isNews = suggestion.suggestionSource === "gnews";

  const imageSrc = suggestion.image || suggestion.poster || null;

  const formattedDate = suggestion.publishedAt
    ? new Date(suggestion.publishedAt).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : null;

  return (
    <article className="group rounded-2xl border border-[#252529] bg-[#151518] p-6 transition duration-300 hover:border-[#FF3B78]/50">
      <div className="flex items-start justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full border border-[#FF3B78]/30 bg-[#FF3B78]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#FF3B78]">
            {isNews ? "News topic" : "Trending topic"}
          </span>

          <span className="rounded-full border border-[#252529] bg-[#101012] px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#85858C]">
            {isNews
              ? "Entertainment News"
              : suggestion.mediaType === "tv"
                ? "TV Series"
                : "Movie"}
          </span>
        </div>

        <span className="text-xs text-[#55555C]">
          {isNews ? "GNews" : "TMDB Trending"}
        </span>
      </div>

      {imageSrc && (
        <div className="mt-5 flex aspect-video w-full items-center justify-center overflow-hidden rounded-xl border border-[#252529] bg-[#101012]">
          <img
            src={imageSrc}
            alt={
              isNews
                ? suggestion.title
                : `${suggestion.movie} image`
            }
            loading="lazy"
            className="h-full w-full object-contain"
          />
        </div>
      )}

      <h2 className="mt-5 text-lg font-black leading-6 tracking-tight text-[#F5F5F5] transition-colors group-hover:text-[#FF3B78]">
        {suggestion.title}
      </h2>

      <p className="mt-3 text-sm font-medium text-[#FF3B78]">
        {isNews
          ? suggestion.newsSource || "Entertainment News"
          : suggestion.movie}
      </p>

      {suggestion.content && (
        <p className="mt-3 line-clamp-3 text-sm leading-6 text-[#85858C]">
          {suggestion.content}
        </p>
      )}

      {isNews && formattedDate && (
        <p className="mt-3 text-xs text-[#55555C]">
          Published {formattedDate}
        </p>
      )}

      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-[#252529] pt-5">
        {isNews && suggestion.newsUrl ? (
          <a
            href={suggestion.newsUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs font-semibold text-[#FF3B78] transition hover:text-white"
          >
            Read original article ↗
          </a>
        ) : (
          <span className="text-xs text-[#55555C]">
            Suggested from trending content
          </span>
        )}

        <button
          type="button"
          onClick={() => onStartDiscussion(suggestion)}
          className="shrink-0 rounded-full bg-[#FF3B78] px-4 py-2 text-xs font-bold text-white transition hover:bg-[#D92D67]"
        >
          Start this discussion →
        </button>
      </div>
    </article>
  );
}
