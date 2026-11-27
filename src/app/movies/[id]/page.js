import Link from "next/link";
import Navbar from "../../../components/navbar";
import MovieActions from "../../../components/MovieActions";
import MovieCredits from "../../../components/MovieCredits";
import MovieSidebar from "../../../components/MovieSidebar";
import ReviewSection from "../../../components/ReviewSection";
import TrailerPlayer from "../../../components/TrailerPlayer";
import { getTMDBTitleDetails } from "../../../lib/tmdbDetails";
import NewsSection from "../../../components/NewsSection";

/* Frame Rate title detail route: /movies/[id]?type=movie|tv
   TMDB supplies the payload (backdrop, poster, synopsis, metadata, cast, crew,
   trailer, providers, recommendations). Frame Rate's own ratings and reviews
   live in ReviewSection, which stays behind the auth gate. */
export const dynamic = "force-dynamic";

function StatePanel({ label, title, description, actionHref, actionLabel }) {
  return (
    <main className="fr-page">
      <Navbar />

      <div className="mx-auto flex min-h-[70vh] max-w-3xl items-center justify-center px-6 text-center">
        <div className="fr-panel w-full rounded-2xl p-10">
          <span className="fr-label">{label}</span>
          <h1 className="mt-5 text-3xl font-black tracking-tight text-[#F5F5F5]">
            {title}
          </h1>
          <p className="mt-3 text-sm leading-7 text-[#85858C]">{description}</p>

          <Link href={actionHref} className="fr-button mt-7 inline-flex rounded-full">
            {actionLabel}
          </Link>
        </div>
      </div>
    </main>
  );
}

export default async function MoviePage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const mediaType = query?.type === "tv" ? "tv" : "movie";

  const { details, error, notFound } = await getTMDBTitleDetails(id, mediaType);

  if (!details) {
    return (
      <StatePanel
        label={notFound ? "Not Found" : "Upstream Error"}
        title={
          notFound
            ? "We could not find that title."
            : "This title is unavailable right now."
        }
        description={
          error?.message ||
          "Frame Rate could not load this title from TMDB. Please try again."
        }
        actionHref="/dashboard-new"
        actionLabel="Back to Explore"
      />
    );
  }

  const isTV = mediaType === "tv";

  return (
    <main className="fr-page">
      <Navbar />

      {/* 1. Cinematic hero */}
      <section className="relative isolate">
        <div className="absolute inset-0 -z-10 overflow-hidden">
          {details.backdrop ? (
            <img
              src={details.backdrop}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover object-center"
            />
          ) : (
            <div className="h-full w-full bg-[radial-gradient(circle_at_20%_20%,rgba(255,59,120,0.28),transparent_60%)]" />
          )}

          <div className="absolute inset-0 bg-gradient-to-b from-[#080808]/75 via-[#080808]/85 to-[#080808]" />
          <div className="absolute inset-0 bg-gradient-to-r from-[#080808] via-[#080808]/65 to-transparent" />
        </div>

        <div className="relative mx-auto max-w-[1800px] px-6 pb-20 pt-10 lg:px-16 lg:pb-24 lg:pt-16">
          <Link
            href="/dashboard-new"
            className="text-sm text-[#85858C] transition hover:text-[#FF3B78]"
          >
            ← Back to Explore
          </Link>

          <div className="mt-8 flex flex-col gap-8 lg:flex-row lg:items-start lg:gap-12">
            {/* Poster overlapping the lower-left edge of the hero */}
            <div className="relative z-10 w-[170px] shrink-0 sm:w-[220px] lg:-mb-24 lg:w-[280px]">
              {details.poster ? (
                <img
                  src={details.poster}
                  alt={details.title}
                  className="w-full rounded-2xl border border-[#252529] shadow-[0_28px_70px_rgba(0,0,0,0.6)]"
                />
              ) : (
                <div className="flex aspect-[2/3] w-full items-center justify-center rounded-2xl border border-[#252529] bg-gradient-to-b from-[#1c1c22] via-[#141418] to-[#0c0c0e]">
                  <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-[#2e2e34] bg-[#101012] text-2xl font-black text-[#FF3B78]">
                    {details.title.charAt(0).toUpperCase()}
                  </div>
                </div>
              )}
            </div>
<div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-3">
                <span className="rounded-full bg-[#FF3B78]/15 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.18em] text-[#FF3B78]">
                  {isTV ? "TV Series" : "Movie"}
                </span>

                <span className="text-sm text-[#85858C]">{details.year}</span>

                {details.durationLabel !== "N/A" && (
                  <>
                    <span className="text-[#252529]">•</span>
                    <span className="text-sm text-[#85858C]">
                      {details.durationLabel}
                    </span>
                  </>
                )}

                {isTV && details.episodes > 0 && (
                  <>
                    <span className="text-[#252529]">•</span>
                    <span className="text-sm text-[#85858C]">
                      {details.episodes}{" "}
                      {details.episodes === 1 ? "Episode" : "Episodes"}
                    </span>
                  </>
                )}

                {details.language && (
                  <>
                    <span className="text-[#252529]">•</span>
                    <span className="text-sm text-[#85858C]">{details.language}</span>
                  </>
                )}
              </div>

              <h1 className="mt-4 text-4xl font-black leading-tight tracking-tight text-[#F5F5F5] sm:text-5xl lg:text-6xl">
                {details.title}
              </h1>

              {details.tagline && (
                <p className="mt-3 max-w-2xl text-base italic text-[#85858C]">
                  {details.tagline}
                </p>
              )}

              {details.genres.length > 0 && (
                <div className="mt-5 flex flex-wrap gap-2">
                  {details.genres.map((genre) => (
                    <span
                      key={genre}
                      className="rounded-full border border-[#252529] bg-[#080808]/60 px-3 py-1.5 text-xs text-[#85858C] backdrop-blur"
                    >
                      {genre}
                    </span>
                  ))}
                </div>
              )}

              {/* TMDB score, labelled so it is never confused with Frame Rate reviews */}
              <div className="mt-7 inline-flex flex-wrap items-center gap-x-5 gap-y-2 rounded-2xl border border-[#252529] bg-[#080808]/70 px-5 py-4 backdrop-blur">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#85858C]">
                    TMDB Rating
                  </p>
                  <p className="mt-1 text-2xl font-black text-[#F5F5F5]">
                    ★ {details.rating.toFixed(1)}
                    <span className="text-sm font-normal text-[#85858C]">
                      {" "}
                      / 10
                    </span>
                  </p>
                </div>

                {details.voteCount > 0 && (
                  <p className="text-xs text-[#85858C]">
                    {details.voteCount.toLocaleString("en-US")} TMDB votes
                  </p>
                )}
              </div>

              <div className="mt-9 flex flex-wrap items-center gap-4">
                <TrailerPlayer trailer={details.trailer} title={details.title} />

                {/* MovieActions keeps its Watch Later + Collections behaviour;
                    the wrapper neutralises its own top margin inside this row. */}
                <div className="[&>div]:mt-0">
                  <MovieActions movie={details.movie} />
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2-5. Overview, cast and crew, Frame Rate ratings and reviews,
              with the sidebar aligned beside them on desktop */}
      <div className="mx-auto max-w-[1800px] px-6 pt-16 pb-24 lg:px-16 lg:pt-28">
        <div className="grid grid-cols-1 gap-14 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
            {/* 2. Overview and metadata */}
            <section className="fr-panel rounded-2xl p-6 sm:p-8">
              <span className="fr-label">The Story</span>
              <h2 className="mt-4 text-3xl font-black tracking-tight text-[#F5F5F5] sm:text-4xl">
                Overview
              </h2>

              <p className="mt-5 text-base leading-8 text-[#85858C]">
                {details.overview}
              </p>

              {details.metadata.length > 0 && (
                <dl className="mt-8 grid grid-cols-1 gap-x-12 gap-y-5 border-t border-[#252529] pt-8 sm:grid-cols-2">
                  {details.metadata.map((entry) => (
                    <div
                      key={entry.label}
                      className="flex items-baseline justify-between gap-6"
                    >
                      <dt className="text-[10px] font-semibold uppercase tracking-[0.16em] text-[#55555C]">
                        {entry.label}
                      </dt>
                      <dd className="text-right text-sm text-[#F5F5F5]">
                        {entry.value}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </section>
            {/* 3. Latest News */}
            <div className="mt-14">
              <NewsSection title={details.title} />
            </div>

            {/* 4. Cast and crew */}
            <div className="mt-14">
              <MovieCredits cast={details.cast} crew={details.crew} />
            </div>

            {/* 5. Frame Rate ratings + community reviews (auth gated) */}
            <ReviewSection
              movieId={String(details.id)}
              type={mediaType}
              movieTitle={details.title}
              movieMeta={details.movie}
            />
          </div>

          {/* 4. Right sidebar */}
          <MovieSidebar
            providers={details.providers}
            recommendations={details.recommendations}
          />
        </div>
      </div>
    </main>
  );
}