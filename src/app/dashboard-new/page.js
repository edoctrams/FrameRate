import { getTMDBDashboardSections } from "../../lib/tmdbDashboard";
import MovieDiscoverySections from "../../components/MovieDiscoverySections";
import { getTMDBMovies } from "../../lib/tmdbMovies";
import Navbar from "../../components/navbar";
import Link from "next/link";
import MovieCard from "../../components/MovieCard";
import MostInterested from "../../components/MostInterested";
import CinematicHeroBackground from "../../components/CinematicHeroBackground";

export const dynamic = "force-dynamic";
export const revalidate = 0;

function TrendingRow({ index, movie, interested }) {
  const mediaType = movie.type === "TV" || movie.media_type === "tv" ? "tv" : "movie";

  return (
    <Link
      href={`/movies/${movie.id}?type=${mediaType}`}
      className="group flex items-center gap-3 rounded-xl border border-transparent px-3 py-2.5 transition-colors duration-300 hover:border-[#252529] hover:bg-[#101012] sm:gap-4 sm:px-4"
    >
      <span className="w-7 text-lg font-black leading-none text-[#55555C] transition-colors duration-300 group-hover:text-[#FF3B78] sm:text-xl">
        {String(index + 1).padStart(2, "0")}
      </span>

      <span className="min-w-0 flex-1 truncate text-sm font-semibold text-[#F5F5F5] sm:text-[15px]">
        {movie.title}

        {movie.genre && movie.genre.length > 0 && (
          <span className="ml-2 hidden text-xs font-normal text-[#85858C] md:inline">
            {movie.genre.slice(0, 2).join(" · ")}
          </span>
        )}
      </span>

      <span className="text-xs font-bold text-[#85858C] transition-colors duration-300 group-hover:text-[#FF3B78] sm:text-sm">
        {interested}

        <span className="ml-1.5 hidden text-[0.6rem] font-semibold uppercase tracking-[0.16em] text-[#55555C] sm:inline">
          Interested
        </span>
      </span>

      <span className="text-sm text-[#FF3B78] opacity-0 transition-all duration-300 group-hover:translate-x-0.5 group-hover:opacity-100">
        →
      </span>
    </Link>
  );
}

export default async function DashboardPage() {
  const [movies, discoverySections] = await Promise.all([
    getTMDBMovies(),
    getTMDBDashboardSections(),
  ]);

  const interestedCounts = ["22.1K", "18.8K", "18.4K"];

  const trending = (movies || []).slice(0, 3).map((movie, index) => ({
    movie,
    interested: interestedCounts[index] || "15.4K",
  }));

  return (
    <main className="fr-page">
      <Navbar />

      <div className="fr-shell">
        {/* Opening Hero Banner with Cinematic Animation */}
        <section className="relative overflow-hidden px-2 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-14 min-h-[460px] flex flex-col justify-center">
          <CinematicHeroBackground movies={movies} />

          <div className="relative z-10 max-w-2xl">
            <span className="fr-label">Frame Rate / 001</span>

            <h1 className="mt-6 max-w-5xl text-4xl font-black leading-[1.08] tracking-tight text-[#F5F5F5] sm:text-5xl lg:text-6xl">
              A better way to find
              <br />
              <span className="text-[#FF3B78]">your next favorite</span>
              <br />
              film.
            </h1>

            <p className="mt-5 max-w-2xl text-base leading-7 text-[#85858C] sm:text-lg sm:leading-8">
              Frame Rate scores films the way they deserve — frame by frame.
              Discover, rate, and talk about the movies worth your time.
            </p>

            <div className="mt-8 flex flex-wrap gap-4 sm:mt-10">
              <Link href="/search" className="fr-button rounded-full">
                Explore Movies
              </Link>

              <Link
                href="/spaces/discussions"
                className="fr-button-secondary rounded-full"
              >
                Start a Discussion
              </Link>
            </div>
          </div>
        </section>

        {/* Two-Column Dashboard Content Layout */}
        <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_350px] 2xl:grid-cols-[minmax(0,1fr)_380px] xl:gap-10">
          {/* Main Content Column (approx 72–76% width on desktop) */}
          <div className="min-w-0 space-y-12">
            {/* Trending Now — Compact Section */}
            <section className="rounded-2xl border border-[#252529] bg-[#151518] p-5 sm:p-6 shadow-[0_18px_45px_rgba(0,0,0,0.22)]">
              <div className="mb-4 flex items-end justify-between gap-4">
                <div>
                  <span className="fr-label">Most Interested</span>
                  <h2 className="mt-2 text-xl font-black tracking-tight text-[#F5F5F5]">
                    Trending Now
                  </h2>
                </div>

                <p className="hidden text-xs text-[#55555C] sm:block">
                  The titles everyone is talking about.
                </p>
              </div>

              <div className="flex flex-col gap-1">
                {trending.map((row, i) => (
                  <TrendingRow
                    key={row.movie.id}
                    index={i}
                    movie={row.movie}
                    interested={row.interested}
                  />
                ))}
              </div>
            </section>

            {/* Explore the signal — Compact Movie Cards Grid */}
            <section className="pt-2">
              <div className="mb-6">
                <span className="fr-label">Freshly Indexed</span>
                <h2 className="mt-2 text-3xl font-black tracking-tight text-[#F5F5F5] sm:text-4xl">
                  Explore the signal
                </h2>
                <p className="mt-1 text-xs text-[#85858C] sm:text-sm">
                  Trending films and active watches ranked by popularity.
                </p>
              </div>

              {movies && movies.length > 0 ? (
                <div className="grid grid-cols-2 gap-3.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
                  {movies.slice(0, 18).map((movie) => (
                    <MovieCard key={movie.id} movie={movie} />
                  ))}
                </div>
              ) : (
                <p className="text-sm text-[#85858C]">
                  No movies could be loaded right now.
                </p>
              )}
            </section>

            {/* Additional Discovery Sections */}
            <section className="border-t border-[#252529] pt-12">
              <div className="mb-8">
                <span className="fr-label">Your next watch starts here</span>
                <h2 className="mt-2 text-3xl font-black tracking-tight text-[#F5F5F5] sm:text-4xl">
                  Find your next favorite
                </h2>
                <p className="mt-2 max-w-2xl text-sm leading-6 text-[#85858C]">
                  Explore what&apos;s trending, discover acclaimed films, browse genres,
                  and find movies available on your streaming services.
                </p>
              </div>

              <MovieDiscoverySections sections={discoverySections} />
            </section>
          </div>

          {/* Right Sidebar — Approximately 24–28% width */}
          <aside className="lg:sticky lg:top-24 lg:self-start">
            <MostInterested activeTab="discussions" limit={5} />
          </aside>
        </div>
      </div>
    </main>
  );
}
