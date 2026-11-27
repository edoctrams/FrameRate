import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../../lib/supabaseServer";

/* Reviews are stored against public.movies.id because reviews.movie_id carries
   the reviews_movie_id_fkey foreign key. The request carries the TMDB id from
   the /movies/[movieId] URL, so it is resolved through public.movies.tmdb_id
   (added by supabase/migrations/202610240001_reviews_tmdb_movie_mapping.sql)
   before the reviews are read. */

const NO_STORE = { "Cache-Control": "private, no-store" };

function databaseMessage(error) {
  const code = error?.code || "";
  const message = error?.message || "";

  if (code === "42703" && message.includes("tmdb_id")) {
    return "Frame Rate is missing the movies.tmdb_id column. Run supabase/migrations/202610240001_reviews_tmdb_movie_mapping.sql in Supabase, then reload this page.";
  }

  return message || "Reviews could not be loaded.";
}

export async function GET(request, { params }) {
  const supabase = await createServerSupabase();
  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError || !user) {
    return NextResponse.json({ error: "Sign in to read reviews." }, {
      status: 401,
      headers: NO_STORE,
    });
  }

  const { movieId } = await params;
  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") === "tv" ? "TV" : "Movie";
  const tmdbId = Number(movieId);
  const title = searchParams.get("title");
  const year = Number(searchParams.get("year"));

  if (!Number.isFinite(tmdbId)) {
    return NextResponse.json({ error: "A valid TMDB id is required." }, {
      status: 400,
      headers: NO_STORE,
    });
  }

  // Map the TMDB id onto the internal public.movies row that reviews point at.
  let { data: movieRow, error: movieError } = await supabase
    .from("movies")
    .select("id")
    .eq("tmdb_id", tmdbId)
    .eq("type", type)
    .maybeSingle();

  // Rows created before TMDB ids were added can still be matched to an exact
  // catalogue title and year. This lookup is read-only and never inserts data.
  if (!movieRow && !movieError && title) {
    let legacyQuery = supabase
      .from("movies")
      .select("id")
      .eq("title", title)
      .eq("type", type);
    if (Number.isFinite(year) && year > 0) legacyQuery = legacyQuery.eq("year", year);
    const legacyResult = await legacyQuery
      .order("id", { ascending: true })
      .limit(1)
      .maybeSingle();
    movieRow = legacyResult.data;
    movieError = legacyResult.error;
  }

  if (movieError) {
    return NextResponse.json({ error: databaseMessage(movieError) }, {
      status: 500,
      headers: NO_STORE,
    });
  }

  // The title has no reviews yet because it has not been written to yet.
  if (!movieRow) {
    return NextResponse.json([], { headers: NO_STORE });
  }

  const { data, error } = await supabase
    .from("reviews")
    .select("*")
    .eq("movie_id", movieRow.id)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: databaseMessage(error) }, {
      status: 500,
      headers: NO_STORE,
    });
  }

  const userIds = [...new Set((data || []).map((review) => review.user_id))];
  let profiles = [];
  if (userIds.length) {
    const result = await supabase.from("profiles").select("id, username, display_name").in("id", userIds);
    profiles = result.data || [];
  }
  const profileMap = Object.fromEntries(profiles.map((profile) => [profile.id, profile]));

  return NextResponse.json((data || []).map((review) => ({
    id: review.id,
    // Internal public.movies.id: required for owner-scoped updates and deletes.
    movieId: String(review.movie_id),
    // TMDB id: what the detail page and the review form work with.
    tmdbId: String(tmdbId),
    mediaType: type,
    userId: review.user_id,
    username: profileMap[review.user_id]?.username || profileMap[review.user_id]?.display_name || "User",
    overallRating: Number(review.overall_rating),
    text: review.body,
    containsSpoilers: review.contains_spoilers,
    hasAdvancedReview: review.has_advanced_review,
    advancedRatings: review.advanced_ratings,
    createdAt: review.created_at,
  })), { headers: NO_STORE });
}
