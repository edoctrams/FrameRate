import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../../lib/supabaseServer";
import { tmdbFetch } from "../../../../lib/tmdb";
import { tmdbPoster } from "../../../../lib/tmdbImage";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  try {
    const { id } = await params;
    const numericId = Number(id);

    if (!Number.isSafeInteger(numericId) || numericId <= 0) {
      return NextResponse.json({ error: "Invalid collection ID." }, { status: 400 });
    }

    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const { data: collection, error: collectionError } = await supabase
      .from("collections")
      .select("*")
      .eq("id", numericId)
      .maybeSingle();

    if (collectionError) {
      return NextResponse.json(
        { error: collectionError.message },
        { status: 500 }
      );
    }

    // Strict server-side privacy guard: if missing or private and not owner -> 404
    if (
      !collection ||
      (collection.is_public === false &&
        (!user || collection.creator_id !== user.id))
    ) {
      return NextResponse.json(
        { error: "Collection not found." },
        { status: 404 }
      );
    }

    const [creatorResult, itemsResult, likesResult] = await Promise.all([
      collection.creator_id
        ? supabase
            .from("profiles")
            .select("id, username, display_name")
            .eq("id", collection.creator_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
      supabase
        .from("collection_movies")
        .select("*")
        .eq("collection_id", numericId)
        .order("added_at", { ascending: false }),
      supabase
        .from("collection_likes")
        .select("user_id")
        .eq("collection_id", numericId),
    ]);

    const rawItems = itemsResult.data || [];

    // Resolve legacy movie_id entries if tmdb_id is null
    const legacyMovieIds = [
      ...new Set(
        rawItems
          .filter((row) => !row.tmdb_id && row.movie_id)
          .map((row) => Number(row.movie_id))
      ),
    ];

    let legacyMovieMap = new Map();
    if (legacyMovieIds.length > 0) {
      const { data: legacyMovies } = await supabase
        .from("movies")
        .select("id, tmdb_id, title, type, year, rating, poster, description")
        .in("id", legacyMovieIds);

      legacyMovieMap = new Map(
        (legacyMovies || []).map((m) => [Number(m.id), m])
      );
    }

    // Fetch TMDB details for items that have tmdb_id
    const tmdbItems = await Promise.all(
      rawItems.map(async (row) => {
        if (!row.tmdb_id) {
          const legacy = legacyMovieMap.get(Number(row.movie_id));
          if (!legacy) return null;
          return {
            id: legacy.tmdb_id || legacy.id,
            tmdb_id: legacy.tmdb_id || legacy.id,
            media_type: legacy.type === "Series" ? "tv" : "movie",
            type: legacy.type === "Series" ? "TV" : "Movie",
            title: legacy.title,
            poster: tmdbPoster(legacy.poster),
            year: legacy.year ? String(legacy.year) : "N/A",
            rating: Number(legacy.rating || 0),
            added_at: row.added_at,
          };
        }

        const mediaType = row.media_type === "tv" ? "tv" : "movie";
        try {
          const tmdb = await tmdbFetch(`/${mediaType}/${row.tmdb_id}`);
          const releaseDate =
            mediaType === "tv"
              ? tmdb?.first_air_date || row.release_date
              : tmdb?.release_date || row.release_date;

          return {
            id: Number(row.tmdb_id),
            tmdb_id: Number(row.tmdb_id),
            media_type: mediaType,
            type: mediaType === "tv" ? "TV" : "Movie",
            title: tmdb?.title || tmdb?.name || row.title || "Unknown Title",
            poster: tmdbPoster(tmdb?.poster_path || row.poster_path),
            year: releaseDate ? String(releaseDate).slice(0, 4) : "N/A",
            rating:
              typeof tmdb?.vote_average === "number"
                ? Number(tmdb.vote_average.toFixed(1))
                : 0,
            added_at: row.added_at,
          };
        } catch {
          return {
            id: Number(row.tmdb_id),
            tmdb_id: Number(row.tmdb_id),
            media_type: mediaType,
            type: mediaType === "tv" ? "TV" : "Movie",
            title: row.title || "Unknown Title",
            poster: tmdbPoster(row.poster_path),
            year: row.release_date ? String(row.release_date).slice(0, 4) : "N/A",
            rating: 0,
            added_at: row.added_at,
          };
        }
      })
    );

    const likesRows = likesResult.data || [];
    const likedByMe = Boolean(
      user && likesRows.some((row) => row.user_id === user.id)
    );
    const creator = creatorResult.data;

    return NextResponse.json({
      collection: {
        id: collection.id,
        name: collection.name,
        description: collection.description || "",
        is_public: collection.is_public !== false,
        cover_image: collection.cover_image || null,
        creator_id: collection.creator_id,
        creator:
          creator?.display_name || creator?.username || "Frame Rate Member",
        creator_username: creator?.username || null,
        created_at: collection.created_at,
        likes: likesRows.length,
        liked_by_me: likedByMe,
        is_owner: Boolean(user && collection.creator_id === user.id),
        movies: tmdbItems.filter(Boolean),
      },
    });
  } catch (error) {
    console.error("Collection detail GET error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to load collection" },
      { status: 500 }
    );
  }
}

export async function PATCH(request, { params }) {
  try {
    const { id } = await params;
    const numericId = Number(id);

    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const updates = { updated_at: new Date().toISOString() };
    if (body?.name !== undefined) updates.name = String(body.name).trim();
    if (body?.description !== undefined) updates.description = String(body.description).trim();
    if (body?.is_public !== undefined) updates.is_public = Boolean(body.is_public);
    if (body?.cover_image !== undefined) {
      updates.cover_image = body.cover_image ? String(body.cover_image).trim() : null;
    }

    if (updates.name !== undefined && !updates.name) {
      return NextResponse.json(
        { error: "Collection name cannot be empty." },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from("collections")
      .update(updates)
      .eq("id", numericId)
      .eq("creator_id", user.id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ collection: data });
  } catch (error) {
    console.error("Collection PATCH error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to update collection" },
      { status: 500 }
    );
  }
}

export async function DELETE(_request, { params }) {
  try {
    const { id } = await params;
    const numericId = Number(id);

    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { error } = await supabase
      .from("collections")
      .delete()
      .eq("id", numericId)
      .eq("creator_id", user.id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ deleted: true });
  } catch (error) {
    console.error("Collection DELETE error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to delete collection" },
      { status: 500 }
    );
  }
}
