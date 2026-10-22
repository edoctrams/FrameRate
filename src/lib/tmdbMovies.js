import { tmdbFetch } from "./tmdb";
import { adaptTMDBMovie } from "./tmdbAdapter";

export async function getTMDBMovies() {
  try {
    const data = await tmdbFetch("/trending/movie/week");

    if (!data?.results) {
      return [];
    }

    return data.results.map((movie) =>
      adaptTMDBMovie({
        ...movie,
        media_type: "movie",
      })
    );
  } catch (error) {
    console.error("TMDB trending movies failed:", error);
    return [];
  }
}

export async function getTMDBMovie(id, type = "movie") {
  console.log("GET MOVIE DETAILS:", {
    id,
    type,
    endpoint:
      type === "tv"
        ? `/tv/${id}`
        : `/movie/${id}`,
  });

  try {
    if (type === "tv") {
      const tv = await tmdbFetch(`/tv/${id}`);

      console.log("TMDB TV RESPONSE:", tv);

      if (!tv) {
        return null;
      }

      return {
        ...adaptTMDBMovie({
          ...tv,
          media_type: "tv",
        }),
        genre:
          tv.genres?.map((genre) => genre.name) || [],
        duration:
          tv.number_of_seasons || tv.number_of_episodes
            ? `${tv.number_of_seasons || 0} season${
                tv.number_of_seasons === 1 ? "" : "s"
              }`
            : "N/A",
        type: "TV",
        seasons: tv.number_of_seasons || 0,
        episodes: tv.number_of_episodes || 0,
        status: tv.status || "Unknown",
      };
    }

    const movie = await tmdbFetch(`/movie/${id}`);

    console.log("TMDB MOVIE RESPONSE:", movie);

    if (!movie) {
      return null;
    }

    return {
      ...adaptTMDBMovie({
        ...movie,
        media_type: "movie",
      }),
      genre:
        movie.genres?.map((genre) => genre.name) || [],
      duration: movie.runtime
        ? `${movie.runtime} min`
        : "N/A",
      type: "Movie",
    };
  } catch (error) {
    console.error("TMDB DETAIL ERROR:", error);
    throw error;
  }
}