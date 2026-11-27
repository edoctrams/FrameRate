import { tmdbBackdrop, tmdbPoster } from "./tmdbImage.js";

export function adaptTMDBMovie(movie) {
  if (!movie) {
    return null;
  }

  const isTV =
    movie.media_type === "tv" ||
    movie.type === "TV" ||
    Boolean(movie.first_air_date);

  const title =
    movie.title ||
    movie.name ||
    "Unknown Title";

  const date =
    movie.release_date ||
    movie.first_air_date ||
    "";

  const rawPoster = movie.poster || movie.poster_path || null;
  const rawBackdrop = movie.backdrop || movie.backdrop_path || null;

  return {
    id: movie.id,
    title,
    year: date ? date.split("-")[0] : movie.year || "N/A",
    rating:
      typeof movie.vote_average === "number"
        ? Number(movie.vote_average.toFixed(1))
        : typeof movie.rating === "number"
          ? movie.rating
          : 0,
    genre: Array.isArray(movie.genre_ids)
      ? movie.genre_ids
      : Array.isArray(movie.genres)
        ? movie.genres.map((g) => (typeof g === "string" ? g : g.name || g.id))
        : Array.isArray(movie.genre)
          ? movie.genre
          : [],
    duration: movie.runtime
      ? `${movie.runtime} min`
      : movie.duration || "N/A",
    platform: movie.platform || "TMDB",
    type: isTV ? "TV" : "Movie",
    media_type: isTV ? "tv" : "movie",
    description:
      movie.overview ||
      movie.description ||
      "No description available.",
    poster: tmdbPoster(rawPoster),
    backdrop: tmdbBackdrop(rawBackdrop, "w1280"),
    voteCount: movie.vote_count || movie.voteCount || 0,
    originalTitle:
      movie.original_title ||
      movie.original_name ||
      movie.originalTitle ||
      title,
    popularity:
      typeof movie.popularity === "number"
        ? movie.popularity
        : 0,
  };
}