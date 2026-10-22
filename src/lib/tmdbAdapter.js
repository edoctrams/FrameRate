const TMDB_IMAGE_BASE_URL =
  "https://image.tmdb.org/t/p/w500";

export function adaptTMDBMovie(movie) {
  const isTV =
    movie.media_type === "tv" ||
    Boolean(movie.first_air_date);

  const title =
    movie.title ||
    movie.name ||
    "Unknown Title";

  const date =
    movie.release_date ||
    movie.first_air_date ||
    "";

  return {
    id: movie.id,
    title,
    year: date ? date.split("-")[0] : "N/A",
    rating:
      typeof movie.vote_average === "number"
        ? Number(movie.vote_average.toFixed(1))
        : 0,
    genre: Array.isArray(movie.genre_ids)
      ? movie.genre_ids
      : [],
    duration: movie.runtime
      ? `${movie.runtime} min`
      : "N/A",
    platform: "TMDB",
    type: isTV ? "TV" : "Movie",
    description:
      movie.overview ||
      "No description available.",
    poster: movie.poster_path
      ? `${TMDB_IMAGE_BASE_URL}${movie.poster_path}`
      : null,
    backdrop: movie.backdrop_path
      ? `https://image.tmdb.org/t/p/w1280${movie.backdrop_path}`
      : null,
    voteCount: movie.vote_count || 0,
    originalTitle:
      movie.original_title ||
      movie.original_name ||
      title,
    popularity:
      typeof movie.popularity === "number"
        ? movie.popularity
        : 0,
  };
}