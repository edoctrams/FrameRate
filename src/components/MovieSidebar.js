import MovieCard from "./MovieCard";

/* Right-hand sidebar for the movie detail page. Every panel is optional and is
   hidden when the underlying TMDB data is missing, so nothing is invented. */
function Panel({ label, title, children, href, hrefLabel }) {
  return (
    <section className="fr-panel rounded-2xl p-6">
      <span className="fr-label">{label}</span>

      <div className="mt-3 flex items-baseline justify-between gap-3">
        <h2 className="text-lg font-black tracking-tight text-[#F5F5F5]">
          {title}
        </h2>

        {href && (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 text-xs font-semibold text-[#FF3B78] transition hover:text-[#F5F5F5]"
          >
            {hrefLabel || "TMDB"} ↗
          </a>
        )}
      </div>

      <div className="mt-5">{children}</div>
    </section>
  );
}

function ProviderList({ label, providers }) {
  if (!providers?.length) return null;

  return (
    <div className="mt-4 first:mt-0">
      <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#55555C]">
        {label}
      </p>

      <ul className="mt-3 flex flex-wrap gap-3">
        {providers.map((provider) => (
          <li
            key={`${label}-${provider.id}`}
            className="flex items-center gap-2 rounded-xl border border-[#252529] bg-[#101012] px-3 py-2"
          >
            {provider.logo ? (
              <img
                src={provider.logo}
                alt=""
                className="h-6 w-6 rounded"
                loading="lazy"
              />
            ) : null}
            <span className="text-xs font-medium text-[#F5F5F5]">
              {provider.name}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function MovieSidebar({ providers, recommendations = [] }) {
  const hasProviders = Boolean(providers);
  const hasRecommendations = recommendations.length > 0;

  if (!hasProviders && !hasRecommendations) {
    return null;
  }

  return (
    <aside className="space-y-6">
      {hasProviders && (
        <Panel
          label="Availability"
          title="Where to Watch"
          href={providers.link}
          hrefLabel={`TMDB · ${providers.region}`}
        >
          <p className="text-xs text-[#85858C]">
            Streaming options in {providers.regionLabel} ({providers.region}),
            reported by TMDB.
          </p>

          <div className="mt-5">
            <ProviderList label="Stream" providers={providers.stream} />
            <ProviderList label="Rent" providers={providers.rent} />
            <ProviderList label="Buy" providers={providers.buy} />
          </div>
        </Panel>
      )}

      {hasRecommendations && (
        <Panel label="Discover" title="More Like This">
          <div className="grid grid-cols-2 gap-4">
            {recommendations.map((movie) => (
              <MovieCard key={`${movie.id}-${movie.title}`} movie={movie} />
            ))}
          </div>
        </Panel>
      )}
    </aside>
  );
}