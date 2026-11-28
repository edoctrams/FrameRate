
import "server-only";

import { createClient } from "@supabase/supabase-js";
import { tmdbFetch } from "./tmdb";
import { tmdbPoster, tmdbBackdrop } from "./tmdbImage";
import { supabaseAdmin } from "./supabaseAdmin";

const supabasePublicUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePublishableKey =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

const supabaseReadOnly =
  supabasePublicUrl && supabasePublishableKey
    ? createClient(supabasePublicUrl, supabasePublishableKey, {
        auth: {
          autoRefreshToken: false,
          persistSession: false,
          detectSessionInUrl: false,
        },
      })
    : null;

/*
  Frame Rate — Trailer Discovery Engine

  Responsibilities:
  1. Discover trending movies and TV shows from TMDB.
  2. Retrieve their YouTube trailer metadata.
  3. Prefer official trailers.
  4. Filter recently published trailers.
  5. Calculate a normalized ranking score.
  6. Synchronize trailer posts with Supabase.

  This module runs on the server because it uses the TMDB access token
  and the Supabase server secret key.
*/

const RECENT_TRAILER_DAYS = 180;
const MAX_CANDIDATES_PER_TYPE = 20;
const CONCURRENT_REQUESTS = 6;

const YOUTUBE_THUMBNAIL = "https://img.youtube.com/vi";

const RANKING_WEIGHTS = {
  popularity: 0.40,
  recency: 0.30,
  audience: 0.15,
  engagement: 0.15,
};

/* ---------------------------------------------------------- utilities --- */

function getTitle(item, mediaType) {
  return mediaType === "tv"
    ? item.name || item.original_name || "Unknown Title"
    : item.title || item.original_title || "Unknown Title";
}

function getReleaseDate(item, mediaType) {
  return mediaType === "tv"
    ? item.first_air_date || null
    : item.release_date || null;
}

function getDaysSince(dateString) {
  if (!dateString) return null;

  const timestamp = new Date(dateString).getTime();

  if (Number.isNaN(timestamp)) return null;

  return Math.max(
    0,
    (Date.now() - timestamp) / (1000 * 60 * 60 * 24)
  );
}

function normalize(values) {
  if (!values.length) return [];

  const min = Math.min(...values);
  const max = Math.max(...values);

  if (max === min) {
    return values.map(() => 1);
  }

  return values.map((value) => (value - min) / (max - min));
}

function getRecentTrailerVideos(videos) {
  const cutoff =
    Date.now() - RECENT_TRAILER_DAYS * 24 * 60 * 60 * 1000;

  return (videos || [])
    .filter((video) => {
      if (
        video.site !== "YouTube" ||
        !video.key ||
        !["Trailer", "Teaser"].includes(video.type)
      ) {
        return false;
      }

      if (!video.published_at) return false;

      const publishedTime = new Date(video.published_at).getTime();

      return (
        !Number.isNaN(publishedTime) &&
        publishedTime >= cutoff
      );
    })
    .sort((a, b) => {
      if (a.official !== b.official) {
        return Number(b.official) - Number(a.official);
      }

      if (a.type !== b.type) {
        return a.type === "Trailer" ? -1 : 1;
      }

      return (
        new Date(b.published_at).getTime() -
        new Date(a.published_at).getTime()
      );
    });
}

/* ------------------------------------------------------ video lookup --- */

async function fetchTitleVideos(item) {
  const mediaType = item.media_type;

  try {
    const response = await tmdbFetch(
      `/${mediaType}/${item.id}/videos?language=en-US`
    );

    const videos = getRecentTrailerVideos(response?.results);

    if (!videos.length) return null;

    const video = videos[0];
    const title = getTitle(item, mediaType);

    return {
      id: `${mediaType}-${item.id}-${video.key}`,
      tmdbId: item.id,
      mediaType,
      title: video.name || `${title} Official Trailer`,
      movie: title,
      movieId: item.id,

      videoKey: video.key,
      youtubeUrl: `https://www.youtube.com/watch?v=${video.key}`,
      thumbnail: `${YOUTUBE_THUMBNAIL}/${video.key}/hqdefault.jpg`,

      videoType: video.type,
      official: Boolean(video.official),
      distributor: video.site,

      publishedAt: video.published_at,
      releaseDate: getReleaseDate(item, mediaType),

      description:
        item.overview || `Watch the latest trailer for ${title}.`,

      poster: tmdbPoster(item.poster_path),
      backdrop: tmdbBackdrop(item.backdrop_path),

      tmdbPopularity: Number(item.popularity) || 0,
      tmdbRating: Number(item.vote_average) || 0,
      tmdbVoteCount: Number(item.vote_count) || 0,

      interested: 0,
      comments: 0,
      rankingScore: 0,
    };
  } catch (error) {
    console.error(
      `Unable to retrieve videos for ${getTitle(item, mediaType)}:`,
      error
    );

    return null;
  }
}

/* ---------------------------------------------------- concurrency --- */

// Process a limited number of titles simultaneously.

async function mapWithConcurrency(items, worker, limit) {
  const results = new Array(items.length);
  let nextIndex = 0;

  async function runWorker() {
    while (true) {
      const currentIndex = nextIndex++;

      if (currentIndex >= items.length) return;

      results[currentIndex] = await worker(items[currentIndex]);
    }
  }

  const workerCount = Math.min(limit, items.length);

  await Promise.all(
    Array.from({ length: workerCount }, () => runWorker())
  );

  return results;
}

/* ---------------------------------------------------- ranking --- */

function calculateRanking(trailers, engagementByTrailer = {}) {
  if (!trailers.length) return [];

  const popularityValues = trailers.map((trailer) =>
    Math.log1p(trailer.tmdbPopularity)
  );

  const audienceValues = trailers.map((trailer) =>
    Math.log1p(trailer.tmdbVoteCount) *
    (trailer.tmdbRating / 10)
  );

  const popularityScores = normalize(popularityValues);
  const audienceScores = normalize(audienceValues);

  const engagementValues = trailers.map((trailer) => {
    const engagement = engagementByTrailer[trailer.id] || {};

    const interested = Number(engagement.interested) || 0;
    const comments = Number(engagement.comments) || 0;

    return Math.log1p(interested + comments * 2);
  });

  const engagementScores = normalize(engagementValues);

  return trailers.map((trailer, index) => {
    const daysSincePublished = getDaysSince(trailer.publishedAt) ?? 180;

    const recencyScore = Math.exp(
      -daysSincePublished / 45
    );

    const rankingScore =
      popularityScores[index] * RANKING_WEIGHTS.popularity +
      recencyScore * RANKING_WEIGHTS.recency +
      audienceScores[index] * RANKING_WEIGHTS.audience +
      engagementScores[index] * RANKING_WEIGHTS.engagement;

    const engagement = engagementByTrailer[trailer.id] || {};

    return {
      ...trailer,
      interested: Number(engagement.interested) || 0,
      comments: Number(engagement.comments) || 0,
      rankingScore: Number(rankingScore.toFixed(5)),
    };
  });
}

/* --------------------------------------------- Supabase synchronization --- */

// Find or create the corresponding movie/series in the movies table.

async function syncMovieToSupabase(trailer) {
  const movieType =
    trailer.mediaType === "tv" ? "Series" : "Movie";

  const releaseYear = Number(
    trailer.releaseDate?.slice(0, 4)
  );

  // The movies table requires a valid year.
  if (!Number.isInteger(releaseYear) || releaseYear < 1800) {
    throw new Error(
      `Cannot sync ${trailer.movie}: TMDB release year is unavailable.`
    );
  }

  const moviePayload = {
    title: trailer.movie,
    type: movieType,
    year: releaseYear,
    rating: Math.max(
      0,
      Math.min(10, Number(trailer.tmdbRating) || 0)
    ),
    description: trailer.description,
    poster: trailer.poster,
  };

  const { data: existingMovie, error: lookupError } =
    await supabaseAdmin
      .from("movies")
      .select("id")
      .eq("tmdb_id", trailer.tmdbId)
      .eq("type", movieType)
      .maybeSingle();

  if (lookupError) throw lookupError;

  if (existingMovie) {
    const { data, error } = await supabaseAdmin
      .from("movies")
      .update(moviePayload)
      .eq("id", existingMovie.id)
      .select("id")
      .single();

    if (error) throw error;

    return data.id;
  }

  const { data: newMovie, error: insertError } =
    await supabaseAdmin
      .from("movies")
      .insert({
        ...moviePayload,
        tmdb_id: trailer.tmdbId,
      })
      .select("id")
      .single();

  if (!insertError) return newMovie.id;

  // Another request may have inserted this movie simultaneously.
  if (insertError.code === "23505") {
    const { data: duplicateMovie, error } = await supabaseAdmin
      .from("movies")
      .select("id")
      .eq("tmdb_id", trailer.tmdbId)
      .eq("type", movieType)
      .single();

    if (error) throw error;

    return duplicateMovie.id;
  }

  throw insertError;
}

// Find or create the trailer post linked to its movie.

async function syncTrailerPostToSupabase(trailer, movieDatabaseId) {
  const postPayload = {
    type: "trailer",
    movie_id: movieDatabaseId,
    title: trailer.title,
    description: trailer.description,
    release: trailer.releaseDate,
    meta: trailer.videoType,
    distributor: trailer.distributor,
    date: trailer.publishedAt,
    tmdb_video_key: trailer.videoKey,
  };

  const { data: existingPost, error: lookupError } =
    await supabaseAdmin
      .from("spaces_items")
      .select("id")
      .eq("type", "trailer")
      .eq("movie_id", movieDatabaseId)
      .maybeSingle();

  if (lookupError) throw lookupError;

  if (existingPost) {
    const { data, error } = await supabaseAdmin
      .from("spaces_items")
      .update(postPayload)
      .eq("id", existingPost.id)
      .select("id")
      .single();

    if (error) throw error;

    return data.id;
  }

  const { data: newPost, error: insertError } =
    await supabaseAdmin
      .from("spaces_items")
      .insert(postPayload)
      .select("id")
      .single();

  if (!insertError) return newPost.id;

  // Handle simultaneous requests for the same movie trailer.
  if (insertError.code === "23505") {
    const { data: duplicatePost, error } = await supabaseAdmin
      .from("spaces_items")
      .select("id")
      .eq("type", "trailer")
      .eq("movie_id", movieDatabaseId)
      .single();

    if (error) throw error;

    const { data: updatedPost, error: updateError } =
      await supabaseAdmin
        .from("spaces_items")
        .update(postPayload)
        .eq("id", duplicatePost.id)
        .select("id")
        .single();

    if (updateError) throw updateError;

    return updatedPost.id;
  }

  throw insertError;
}


/* ------------------------------------------ community engagement lookup --- */

// Read real comment and Interested counts from Supabase.
// The result is keyed by the original TMDB trailer ID,
// because calculateRanking() uses trailer.id as its lookup key.

async function getTrailerEngagementFromSupabase(trailers) {
  const client = supabaseAdmin || supabaseReadOnly;
  if (!client || trailers.length === 0) return {};

  try {
    const databaseIds = trailers
      .map((trailer) => Number(trailer.spacesItemId))
      .filter((id) => Number.isSafeInteger(id) && id > 0);

    let data = [];

    if (databaseIds.length > 0) {
      const result = await client
        .from("spaces_items")
        .select(`
          id,
          tmdb_video_key,
          spaces_comments(count),
          spaces_interests(count)
        `)
        .eq("type", "trailer")
        .in("id", databaseIds);

      if (result.error) {
        throw result.error;
      }

      data = result.data || [];
    } else {
      const videoKeys = trailers
        .map((trailer) => trailer.videoKey)
        .filter(Boolean);

      if (videoKeys.length === 0) return {};

      const result = await client
        .from("spaces_items")
        .select(`
          id,
          tmdb_video_key,
          spaces_comments(count),
          spaces_interests(count)
        `)
        .eq("type", "trailer")
        .in("tmdb_video_key", videoKeys);

      if (result.error) {
        throw result.error;
      }

      data = result.data || [];
    }

    const engagementByDatabaseId = new Map();
    const engagementByVideoKey = new Map();

    for (const post of data) {
      const entry = {
        spacesItemId: Number(post.id),
        comments: Number(post.spaces_comments?.[0]?.count || 0),
        interested: Number(post.spaces_interests?.[0]?.count || 0),
      };
      engagementByDatabaseId.set(Number(post.id), entry);
      if (post.tmdb_video_key) {
        engagementByVideoKey.set(post.tmdb_video_key, entry);
      }
    }

    const engagementByTrailer = {};

    for (const trailer of trailers) {
      const engagement =
        engagementByDatabaseId.get(Number(trailer.spacesItemId)) ||
        engagementByVideoKey.get(trailer.videoKey);

      if (engagement) {
        if (!trailer.spacesItemId && engagement.spacesItemId) {
          trailer.spacesItemId = engagement.spacesItemId;
        }
        engagementByTrailer[trailer.id] = {
          comments: engagement.comments,
          interested: engagement.interested,
        };
      }
    }

    return engagementByTrailer;
  } catch (error) {
    console.warn(
      "Unable to load trailer engagement from Supabase:",
      error?.message || error
    );
    return {};
  }
}


// Synchronize one trailer and return its permanent database ID.

let hasWarnedMissingAdmin = false;

async function syncTrailerToSupabase(trailer) {
  if (!supabaseAdmin) {
    if (!hasWarnedMissingAdmin) {
      hasWarnedMissingAdmin = true;
      console.warn(
        "SUPABASE_SECRET_KEY is not configured; skipping Supabase trailer sync and using read-only lookup."
      );
    }

    return {
      ...trailer,
      spacesItemId: null,
    };
  }

  try {
    const movieDatabaseId = await syncMovieToSupabase(trailer);

    const spacesItemId = await syncTrailerPostToSupabase(
      trailer,
      movieDatabaseId
    );

    return {
      ...trailer,
      spacesItemId,
    };
  } catch (error) {
    console.error(
      `Unable to sync trailer "${trailer.movie}" with Supabase:`,
      error
    );

    // Keep the trailer visible even if database synchronization fails.
    return {
      ...trailer,
      spacesItemId: null,
    };
  }
}

/* ---------------------------------------------------- main discovery --- */


export async function getRecentTMDBTrailers({
  limit = 30,
  engagementByTrailer = {},
} = {}) {
  try {
    // Fetch trending movies and TV shows in parallel.
    const [movieResponse, tvResponse] = await Promise.all([
      tmdbFetch("/trending/movie/week"),
      tmdbFetch("/trending/tv/week"),
    ]);

    const movies = (movieResponse?.results || [])
      .slice(0, MAX_CANDIDATES_PER_TYPE)
      .map((item) => ({
        ...item,
        media_type: "movie",
      }));

    const shows = (tvResponse?.results || [])
      .slice(0, MAX_CANDIDATES_PER_TYPE)
      .map((item) => ({
        ...item,
        media_type: "tv",
      }));

    const candidates = [...movies, ...shows];

    // Retrieve trailers without overwhelming TMDB.
    const trailerResults = await mapWithConcurrency(
      candidates,
      fetchTitleVideos,
      CONCURRENT_REQUESTS
    );

    const trailers = trailerResults.filter(Boolean);

    // Synchronize discovered trailers so each has a database ID.
    const syncedTrailers = await mapWithConcurrency(
      trailers,
      syncTrailerToSupabase,
      CONCURRENT_REQUESTS
    );

    // Read actual community engagement from Supabase.
    const databaseEngagement =
      await getTrailerEngagementFromSupabase(syncedTrailers);

    // Combine database engagement with any supplied engagement.
    const combinedEngagement = {
      ...engagementByTrailer,
      ...databaseEngagement,
    };

    // Calculate ranking using real community engagement.
    const rankedTrailers = calculateRanking(
      syncedTrailers,
      combinedEngagement
    );

    return rankedTrailers
      .sort((a, b) => {
        // Higher ranking score comes first.
        if (b.rankingScore !== a.rankingScore) {
          return b.rankingScore - a.rankingScore;
        }

        // Break ties using publication date.
        return (
          new Date(b.publishedAt).getTime() -
          new Date(a.publishedAt).getTime()
        );
      })
      .slice(0, limit);
  } catch (error) {
    console.error("TMDB trailer discovery failed:", error);
    throw error;
  }
}

