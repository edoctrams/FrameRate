
import { supabase } from "./supabase";

export const CURRENT_USER = "Parth";

// Database types are "Movie" and "Series".
export function movieTypeLabel(type) {
  return String(type).toLowerCase() === "tv" ||
    String(type).toLowerCase() === "series"
    ? "TV"
    : "Movie";
}

function databaseMovieType(type) {
  return movieTypeLabel(type) === "TV" ? "Series" : "Movie";
}

export function normalizeMovieId(movieId) {
  if (movieId === null || movieId === undefined || movieId === "") {
    return null;
  }

  const numeric = Number(movieId);
  return Number.isSafeInteger(numeric) && numeric > 0 ? numeric : null;
}

function extractYear(meta) {
  const candidates = [
    meta?.year,
    meta?.release_date,
    meta?.releaseDate,
    meta?.first_air_date,
    meta?.firstAirDate,
  ];

  for (const candidate of candidates) {
    if (candidate === null || candidate === undefined || candidate === "") {
      continue;
    }

    const match = String(candidate).match(/^(\d{4})/);
    if (match) {
      const year = Number(match[1]);
      if (year > 0) return year;
    }
  }

  return null;
}

export function describeDatabaseError(error, fallback) {
  if (!error) return null;

  const code = error.code || "";
  const message = error.message || "";

  if (code === "PGRST202" || message.includes("frame_rate_ensure_movie")) {
    return new Error(
      "The movie-mapping database function is missing. Apply the Frame Rate movie-mapping migration in Supabase."
    );
  }

  if (code === "42703" || message.includes("tmdb_id")) {
    return new Error(
      "The movies.tmdb_id column is missing. Apply the Frame Rate movie-mapping migration in Supabase."
    );
  }

  if (code === "23503" || message.includes("reviews_movie_id_fkey")) {
    return new Error(
      "The review could not be linked to a Frame Rate catalogue entry. Please try again."
    );
  }

  if (message.includes("release year is required")) {
    return new Error(
      "The release year for this title could not be determined. Please try another title or check its TMDB release information."
    );
  }

  return new Error(message || fallback || "Something went wrong.");
}

/**
 * Map a TMDB title to public.movies and return the INTERNAL movies.id.
 * Requires the frame_rate_ensure_movie RPC migration to be applied.
 */
export async function ensureMovieRecord({ tmdbId, type, meta = {} }) {
  const numericId = normalizeMovieId(tmdbId);

  if (numericId === null) {
    return {
      movieId: null,
      error: new Error("This title does not have a valid TMDB ID."),
    };
  }

  const year = extractYear(meta);

  if (year === null) {
    return {
      movieId: null,
      error: new Error(
        "The release year is missing. The title cannot be registered until its release year is available."
      ),
    };
  }

  const genre = Array.isArray(meta.genre)
    ? meta.genre.filter(
        (entry) => typeof entry === "string" && entry.trim() !== ""
      )
    : [];

  const { data, error } = await supabase.rpc("frame_rate_ensure_movie", {
    p_tmdb_id: numericId,
    p_type: databaseMovieType(type),
    p_title: meta.title || meta.name || "Unknown Title",
    p_year: year,
    p_rating:
      meta.rating !== undefined &&
      meta.rating !== null &&
      Number.isFinite(Number(meta.rating))
        ? Number(meta.rating)
        : null,
    p_genre: genre,
    p_duration: meta.duration || null,
    p_platform: meta.platform || null,
    p_description: meta.description || meta.overview || null,
    p_poster: meta.poster || meta.poster_path || null,
  });

  if (error) {
    console.error("Error mapping TMDB title to public.movies:", error);
    return {
      movieId: null,
      error: describeDatabaseError(
        error,
        "The title could not be registered in Frame Rate."
      ),
    };
  }

  const internalId = normalizeMovieId(data);

  if (internalId === null) {
    return {
      movieId: null,
      error: new Error(
        "The database did not return a valid Frame Rate movie ID."
      ),
    };
  }

  return { movieId: internalId, error: null };
}

/**
 * Get reviews for a TMDB title through the existing API route.
 * Signed-out visitors must not receive private review data.
 */
export async function getReviewsForMovie(
  movieId,
  type = "movie",
  meta = null
) {
  const normalizedId = normalizeMovieId(movieId);

  if (normalizedId === null) {
    return {
      reviews: [],
      error: new Error("This title has an invalid TMDB ID."),
      unauthenticated: false,
    };
  }

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    return {
      reviews: [],
      error: new Error("Could not verify your session. Please sign in again."),
      unauthenticated: false,
    };
  }

  if (!user) {
    return { reviews: [], error: null, unauthenticated: true };
  }

  const params = new URLSearchParams({
    type: String(type).toLowerCase() === "tv" ||
      String(type).toLowerCase() === "series"
      ? "tv"
      : "movie",
  });

  if (meta?.title || meta?.name) {
    params.set("title", meta.title || meta.name);
  }

  const year = extractYear(meta);
  if (year !== null) params.set("year", String(year));

  try {
    const response = await fetch(
      `/api/reviews/${encodeURIComponent(normalizedId)}?${params.toString()}`,
      { cache: "no-store" }
    );

    if (response.status === 401) {
      return { reviews: [], error: null, unauthenticated: true };
    }

    if (!response.ok) {
      let message = "Could not load reviews. Please try again.";

      try {
        const body = await response.json();
        if (body?.error) message = body.error;
      } catch {
        // Keep the default error.
      }

      return {
        reviews: [],
        error: new Error(message),
        unauthenticated: false,
      };
    }

    const reviews = await response.json();

    return {
      reviews: Array.isArray(reviews) ? reviews : [],
      error: null,
      unauthenticated: false,
    };
  } catch (error) {
    console.error("Error fetching reviews:", error);

    return {
      reviews: [],
      error: new Error("Could not reach the reviews service. Please try again."),
      unauthenticated: false,
    };
  }
}

/**
 * Save a review. The review form supplies the TMDB ID; the database insert
 * must use the internal public.movies.id returned by ensureMovieRecord().
 */
export async function saveReview(review) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    return {
      data: null,
      error: new Error("Could not verify your session. Please sign in again."),
    };
  }

  if (!user) {
    return { data: null, error: new Error("You must be signed in.") };
  }

  const tmdbId = normalizeMovieId(review?.movieId);
  const overallRating = Number(review?.overallRating);
  const body = typeof review?.text === "string" ? review.text.trim() : "";

  if (tmdbId === null) {
    return {
      data: null,
      error: new Error("This title does not have a valid TMDB ID."),
    };
  }

  if (
    !Number.isFinite(overallRating) ||
    overallRating < 1 ||
    overallRating > 10
  ) {
    return {
      data: null,
      error: new Error("Choose a rating between 1 and 10."),
    };
  }

  if (!body) {
    return {
      data: null,
      error: new Error("Write a few words before submitting your review."),
    };
  }

  const meta = {
    ...(review?.movie || {}),
    title:
      review?.movie?.title ||
      review?.movie?.name ||
      review?.movieTitle ||
      review?.movie?.original_title ||
      review?.movie?.original_name,
  };

  // Always resolve the TMDB ID to a database movie ID. Do not trust an
  // internalMovieId supplied by the client for a new or edited review.
  const ensured = await ensureMovieRecord({
    tmdbId,
    type: review?.type,
    meta,
  });

  if (ensured.error || ensured.movieId === null) {
    return {
      data: null,
      error: ensured.error || new Error("Could not identify this movie."),
    };
  }

  const internalMovieId = ensured.movieId;

  const reviewData = {
    user_id: user.id,
    movie_id: internalMovieId,
    overall_rating: overallRating,
    body,
    contains_spoilers: Boolean(review?.containsSpoilers),
    has_advanced_review: Boolean(review?.hasAdvancedReview),
    advanced_ratings: review?.hasAdvancedReview
      ? review.advancedRatings
      : null,
  };

  if (review?.id) {
    const result = await supabase
      .from("reviews")
      .update(reviewData)
      .eq("id", review.id)
      .eq("user_id", user.id)
      .eq("movie_id", internalMovieId)
      .select()
      .single();

    if (result.error) {
      console.error("Error updating review:", result.error);
    }

    return {
      data: result.data,
      error: describeDatabaseError(
        result.error,
        "Your review could not be updated."
      ),
    };
  }

  const result = await supabase
    .from("reviews")
    .insert(reviewData)
    .select()
    .single();

  if (!result.error) {
    return { data: result.data, error: null };
  }

  // If this user already reviewed this movie, update that review instead.
  if (result.error.code === "23505") {
    const existing = await supabase
      .from("reviews")
      .update(reviewData)
      .eq("user_id", user.id)
      .eq("movie_id", internalMovieId)
      .select()
      .single();

    if (existing.error) {
      console.error("Error updating existing review:", existing.error);
    }

    return {
      data: existing.data,
      error: describeDatabaseError(
        existing.error,
        "Your review could not be saved."
      ),
    };
  }

  console.error("Error saving review:", result.error);

  return {
    data: null,
    error: describeDatabaseError(
      result.error,
      "Your review could not be saved."
    ),
  };
}

/**
 * Delete a review using the internal public.movies.id returned by the API.
 */
export async function deleteReview(movieId, reviewId) {
  const normalizedId = normalizeMovieId(movieId);

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    return { error: new Error("Could not verify your session.") };
  }

  if (!user) {
    return { error: new Error("You must be signed in.") };
  }

  if (normalizedId === null) {
    return {
      error: new Error("This review has an invalid catalogue movie ID."),
    };
  }

  const { error } = await supabase
    .from("reviews")
    .delete()
    .eq("id", reviewId)
    .eq("user_id", user.id)
    .eq("movie_id", normalizedId);

  if (error) {
    console.error("Error deleting review:", error);
  }

  return {
    error: describeDatabaseError(error, "That review could not be deleted."),
  };
}

export async function getReviewStats(movieId, type = "movie", meta = null) {
  const result = await getReviewsForMovie(movieId, type, meta);

  if (result.error || result.unauthenticated || result.reviews.length === 0) {
    return null;
  }

  const total = result.reviews.reduce(
    (sum, review) => sum + Number(review.overallRating ?? review.overall_rating ?? 0),
    0
  );

  return {
    average: total / result.reviews.length,
    count: result.reviews.length,
  };
}

export async function reportReview(reviewId, reason) {
  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError) {
    return { error: new Error("Could not verify your session.") };
  }

  if (!user) {
    return { error: new Error("You must be signed in.") };
  }

  const { error } = await supabase.from("review_reports").insert({
    review_id: reviewId,
    reporter_id: user.id,
    reason,
  });

  if (error) {
    console.error("Error reporting review:", error);
  }

  return { error };
}
