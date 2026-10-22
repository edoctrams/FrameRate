import MovieCard from "./MovieCard";

export default function MovieDiscoverySections({ sections }) {
  if (!sections?.length) {
    return null;
  }

  return (
    <div className="space-y-16">
      {sections.map((section) => (
        <section key={section.id} className="min-w-0">
          <div className="mb-6 flex items-end justify-between gap-4">
            <div>
              <span className="fr-label">Discover / Collection</span>
              <h2 className="mt-2 text-2xl font-black tracking-tight text-[#F5F5F5] sm:text-3xl">
                {section.title}
              </h2>
              <p className="mt-2 text-sm text-[#85858C]">
                {section.movies.length} movies to explore
              </p>
            </div>
          </div>

          <div className="flex gap-4 overflow-x-auto overscroll-x-contain pb-5 sm:gap-5">
            {section.movies.map((movie) => (
              <div
                key={movie.id}
                className="w-[155px] flex-none sm:w-[185px] lg:w-[200px]"
              >
                <MovieCard movie={movie} />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}