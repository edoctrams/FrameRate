import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../../lib/supabaseServer";
import { tmdbFetch } from "../../../../lib/tmdb";
import { tmdbPoster } from "../../../../lib/tmdbImage";

export const dynamic = "force-dynamic";

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("query")?.trim() || "";

    const supabase = await createServerSupabase();

    let collectionsQuery = supabase
      .from("collections")
      .select("id, name, description, creator_id, created_at, is_public")
      .eq("is_public", true)
      .order("created_at", { ascending: false })
      .limit(30);

    if (query) {
      // Search by collection name or description
      collectionsQuery = collectionsQuery.or(
        `name.ilike.%${query}%,description.ilike.%${query}%`
      );
    }

    let { data: collections, error: collectionsError } =
      await collectionsQuery;

    if (
      collectionsError &&
      (collectionsError.code === "42703" ||
        collectionsError.code === "PGRST204" ||
        String(collectionsError.message || "").includes("is_public"))
    ) {
      let fallbackQuery = supabase
        .from("collections")
        .select("id, name, description, creator_id, created_at")
        .order("created_at", { ascending: false })
        .limit(30);

      if (query) {
        fallbackQuery = fallbackQuery.or(
          `name.ilike.%${query}%,description.ilike.%${query}%`
        );
      }

      const fallback = await fallbackQuery;
      collections = fallback.data;
      collectionsError = fallback.error;
    }

    if (collectionsError) {
      console.error("Collections search database error:", collectionsError);
      return NextResponse.json(
        { error: collectionsError.message },
        { status: 500 }
      );
    }

    if (!collections || collections.length === 0) {
      return NextResponse.json([]);
    }

    const collectionIds = collections.map((c) => c.id);
    const creatorIds = [
      ...new Set(collections.map((c) => c.creator_id).filter(Boolean)),
    ];

    // Fetch creator profiles
    let profilesMap = new Map();
    if (creatorIds.length > 0) {
      const { data: profiles } = await supabase
        .from("profiles")
        .select("id, username, display_name")
        .in("id", creatorIds);

      if (profiles) {
        profiles.forEach((p) => profilesMap.set(p.id, p));
      }
    }

    // Fetch movie mappings for each collection
    const { data: collectionMovies } = await supabase
      .from("collection_movies")
      .select("collection_id, tmdb_id")
      .in("collection_id", collectionIds);

    const moviesByCollection = new Map();
    (collectionMovies || []).forEach((row) => {
      if (!moviesByCollection.has(row.collection_id)) {
        moviesByCollection.set(row.collection_id, []);
      }
      moviesByCollection.get(row.collection_id).push(row.tmdb_id);
    });

    // Fetch posters for top preview movies (up to 4 unique TMDB IDs per collection)
    const previewTmdbIds = [
      ...new Set(
        collections.flatMap((c) =>
          (moviesByCollection.get(c.id) || []).slice(0, 4)
        )
      ),
    ];

    const posterMap = new Map();
    await Promise.all(
      previewTmdbIds.map(async (id) => {
        try {
          const movie = await tmdbFetch(`/movie/${id}`);
          if (movie?.poster_path) {
            posterMap.set(Number(id), tmdbPoster(movie.poster_path));
          }
        } catch {
          // Ignore individual fetch failure
        }
      })
    );

    const result = collections.map((col) => {
      const movieIds = moviesByCollection.get(col.id) || [];
      const creator = profilesMap.get(col.creator_id);
      const creatorName =
        creator?.display_name || creator?.username || "Frame Rate Member";

      const previewPosters = movieIds
        .slice(0, 4)
        .map((tmdbId) => ({
          id: tmdbId,
          poster: posterMap.get(Number(tmdbId)) || null,
        }));

      return {
        id: col.id,
        name: col.name,
        description: col.description || "",
        created_at: col.created_at,
        creator: creatorName,
        creator_username: creator?.username || null,
        movie_count: movieIds.length,
        movies: previewPosters,
      };
    });

    return NextResponse.json(result);
  } catch (error) {
    console.error("Collections search error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to search collections" },
      { status: 500 }
    );
  }
}
