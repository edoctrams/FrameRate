import { tmdbFetch } from "./tmdb";
import { adaptTMDBMovie } from "./tmdbAdapter";

const GENRES = [
  { id: 28, title: "Action & Adventure" },
  { id: 878, title: "Science Fiction" },
  { id: 53, title: "Thrillers" },
  { id: 35, title: "Comedy" },
  { id: 27, title: "Horror" },
  { id: 10749, title: "Romance" },
  { id: 16, title: "Animation" },
];

const PROVIDERS = [
  { key: "netflix", title: "Netflix", match: /netflix/i },
  { key: "prime", title: "Amazon Prime Video", match: /prime video/i },
  { key: "hotstar", title: "JioHotstar", match: /jiohotstar|hotstar|disney.*hotstar/i },
];

async function getResults(endpoint) {
  try {
    const data = await tmdbFetch(endpoint);
    return (data?.results || [])
      .filter((movie) => movie && movie.id && movie.poster_path)
      .map((movie) =>
        adaptTMDBMovie({
          ...movie,
          media_type: "movie",
        })
      );
  } catch (error) {
    console.error(`TMDB dashboard request failed: ${endpoint}`, error);
    return [];
  }
}

async function getProviderSections() {
  try {
    const data = await tmdbFetch(
      "/watch/providers/movie?watch_region=IN&language=en-US"
    );

    const availableProviders = data?.results || [];

    return await Promise.all(
      PROVIDERS.map(async (provider) => {
        const match = availableProviders.find((item) =>
          provider.match.test(item.provider_name || "")
        );

        if (!match) {
          return {
            id: provider.key,
            title: `Streaming on ${provider.title}`,
            movies: [],
          };
        }

        const movies = await getResults(
          `/discover/movie?watch_region=IN&with_watch_providers=${match.provider_id}&with_watch_monetization_types=flatrate&sort_by=popularity.desc&page=1`
        );

        return {
          id: provider.key,
          title: `Streaming on ${provider.title}`,
          movies,
        };
      })
    );
  } catch (error) {
    console.error("TMDB provider lookup failed:", error);

    return PROVIDERS.map((provider) => ({
      id: provider.key,
      title: `Streaming on ${provider.title}`,
      movies: [],
    }));
  }
}

export async function getTMDBDashboardSections() {
  const [trending, newReleases, topRated, genreSections, providerSections] =
    await Promise.all([
      getResults("/trending/movie/week?page=1"),
      getResults("/movie/now_playing?region=IN&page=1"),
      getResults(
        "/movie/top_rated?region=IN&page=1"
      ),
      Promise.all(
        GENRES.map(async (genre) => ({
          id: `genre-${genre.id}`,
          title: genre.title,
          movies: await getResults(
            `/discover/movie?with_genres=${genre.id}&sort_by=popularity.desc&page=1`
          ),
        }))
      ),
      getProviderSections(),
    ]);

  return [
    { id: "trending", title: "Trending This Week", movies: trending },
    { id: "new-releases", title: "Now Playing in Cinemas", movies: newReleases },
    { id: "top-rated", title: "Highest Rated Movies", movies: topRated },
    ...providerSections,
    ...genreSections,
  ].filter((section) => section.movies.length > 0);
}