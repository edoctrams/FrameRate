import { NextResponse } from "next/server";
import { createServerSupabase } from "../../../lib/supabaseServer";
import { tmdbFetch } from "../../../lib/tmdb";
import { tmdbPoster } from "../../../lib/tmdbImage";

export const dynamic = "force-dynamic";

function isMissingColumnError(error, columnName) {
  if (!error) return false;
  const msg = String(error.message || "");
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    msg.includes(columnName)
  );
}

export async function GET(request) {
  try {
    const { searchParams } = new URL(request.url);
    const scope = searchParams.get("scope") || "discover";
    const query = (searchParams.get("query") || "").trim().toLowerCase();
    const sort = searchParams.get("sort") || "most-liked";
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.min(30, Math.max(1, Number(searchParams.get("limit")) || 12));

    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if ((scope === "mine" || scope === "liked") && !user) {
      return NextResponse.json(
        { error: "Unauthorized", collections: [], total: 0, page, hasMore: false },
        { status: 401 }
      );
    }

    let baseQuery = supabase
      .from("collections")
      .select("*")
      .order("created_at", { ascending: false });

    if (scope === "mine") {
      baseQuery = baseQuery.eq("creator_id", user.id);
    } else if (scope === "discover") {
      baseQuery = baseQuery.eq("is_public", true);
    } else if (scope === "liked") {
      const { data: likedRows, error: likedErr } = await supabase
        .from("collection_likes")
        .select("collection_id")
        .eq("user_id", user.id);

      if (likedErr) {
        return NextResponse.json({ error: likedErr.message }, { status: 500 });
      }

      const likedIds = (likedRows || []).map((row) => row.collection_id);
      if (likedIds.length === 0) {
        return NextResponse.json({
          collections: [],
          total: 0,
          page,
          hasMore: false,
        });
      }

      baseQuery = baseQuery.in("id", likedIds).eq("is_public", true);
    }

    let { data: collections, error: collectionsError } = await baseQuery;

    // Graceful fallback if is_public hasn't been migrated yet
    if (collectionsError && isMissingColumnError(collectionsError, "is_public")) {
      const fallbackQuery =
        scope === "mine"
          ? supabase
              .from("collections")
              .select("*")
              .eq("creator_id", user.id)
              .order("created_at", { ascending: false })
          : supabase
              .from("collections")
              .select("*")
              .order("created_at", { ascending: false });

      const fallback = await fallbackQuery;
      collections = fallback.data;
      collectionsError = fallback.error;
    }

    if (collectionsError) {
      return NextResponse.json(
        { error: collectionsError.message },
        { status: 500 }
      );
    }

    if (!collections || collections.length === 0) {
      return NextResponse.json({
        collections: [],
        total: 0,
        page,
        hasMore: false,
      });
    }

    // Extra server-side privacy guard: never expose private collections to non-owners
    const safeCollections = collections.filter(
      (col) => col.is_public !== false || (user && col.creator_id === user.id)
    );

    const collectionIds = safeCollections.map((c) => c.id);
    const creatorIds = [
      ...new Set(safeCollections.map((c) => c.creator_id).filter(Boolean)),
    ];

    const [profilesResult, itemsResult, likesResult] = await Promise.all([
      creatorIds.length > 0
        ? supabase
            .from("profiles")
            .select("id, username, display_name")
            .in("id", creatorIds)
        : Promise.resolve({ data: [] }),
      supabase
        .from("collection_movies")
        .select("*")
        .in("collection_id", collectionIds),
      supabase
        .from("collection_likes")
        .select("collection_id, user_id")
        .in("collection_id", collectionIds),
    ]);

    const profilesMap = new Map(
      (profilesResult.data || []).map((p) => [p.id, p])
    );

    const itemsByCollection = new Map();
    for (const row of itemsResult.data || []) {
      const key = Number(row.collection_id);
      if (!itemsByCollection.has(key)) {
        itemsByCollection.set(key, []);
      }
      itemsByCollection.get(key).push(row);
    }

    const likesCountByCollection = new Map();
    const likedByMeSet = new Set();
    for (const row of likesResult.data || []) {
      const key = Number(row.collection_id);
      likesCountByCollection.set(key, (likesCountByCollection.get(key) || 0) + 1);
      if (user && row.user_id === user.id) {
        likedByMeSet.add(key);
      }
    }

    // Filter by query (collection name, description, or creator username/display name)
    const filtered = query
      ? safeCollections.filter((col) => {
          const creator = profilesMap.get(col.creator_id);
          const haystack = [
            col.name,
            col.description,
            creator?.username,
            creator?.display_name,
          ]
            .filter(Boolean)
            .join(" ")
            .toLowerCase();
          return haystack.includes(query);
        })
      : safeCollections;

    // Sort
    const sorted = [...filtered].sort((a, b) => {
      if (sort === "newest") {
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      }
      if (sort === "most-items") {
        const countDiff =
          (itemsByCollection.get(Number(b.id))?.length || 0) -
          (itemsByCollection.get(Number(a.id))?.length || 0);
        if (countDiff !== 0) return countDiff;
      }
      // Default: most-liked
      const likeDiff =
        (likesCountByCollection.get(Number(b.id)) || 0) -
        (likesCountByCollection.get(Number(a.id)) || 0);
      if (likeDiff !== 0) return likeDiff;
      return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
    });

    const total = sorted.length;
    const start = (page - 1) * limit;
    const paged = sorted.slice(start, start + limit);
    const hasMore = start + limit < total;

    // Resolve preview posters (up to 4 per paged collection)
    const missingPosterItems = [];
    for (const col of paged) {
      const items = (itemsByCollection.get(Number(col.id)) || []).slice(0, 4);
      for (const item of items) {
        if (!item.poster_path && item.tmdb_id) {
          missingPosterItems.push({
            tmdbId: Number(item.tmdb_id),
            mediaType: item.media_type === "tv" ? "tv" : "movie",
          });
        }
      }
    }

    const uniqueLookups = Array.from(
      new Map(
        missingPosterItems.map((entry) => [
          `${entry.mediaType}-${entry.tmdbId}`,
          entry,
        ])
      ).values()
    );

    const tmdbPreviewMap = new Map();
    await Promise.all(
      uniqueLookups.map(async ({ tmdbId, mediaType }) => {
        try {
          const data = await tmdbFetch(`/${mediaType}/${tmdbId}`);
          if (data) {
            tmdbPreviewMap.set(`${mediaType}-${tmdbId}`, {
              title: data.title || data.name || "Unknown Title",
              poster: tmdbPoster(data.poster_path),
            });
          }
        } catch {
          // Ignore individual lookup failure
        }
      })
    );

    const hydrated = paged.map((col) => {
      const colId = Number(col.id);
      const creator = profilesMap.get(col.creator_id);
      const rawItems = itemsByCollection.get(colId) || [];

      const previewMovies = rawItems.slice(0, 4).map((item) => {
        const mediaType = item.media_type === "tv" ? "tv" : "movie";
        const fallback = tmdbPreviewMap.get(`${mediaType}-${item.tmdb_id}`);
        return {
          id: item.tmdb_id || item.movie_id,
          tmdb_id: item.tmdb_id,
          media_type: mediaType,
          title: item.title || fallback?.title || "Untitled",
          poster: tmdbPoster(item.poster_path) || fallback?.poster || null,
        };
      });

      return {
        id: col.id,
        name: col.name,
        description: col.description || "",
        is_public: col.is_public !== false,
        cover_image: col.cover_image || null,
        creator_id: col.creator_id,
        creator:
          creator?.display_name || creator?.username || "Frame Rate Member",
        creator_username: creator?.username || null,
        created_at: col.created_at,
        item_count: rawItems.length,
        likes: likesCountByCollection.get(colId) || 0,
        liked_by_me: likedByMeSet.has(colId),
        is_owner: Boolean(user && col.creator_id === user.id),
        movies: previewMovies,
      };
    });

    return NextResponse.json({
      collections: hydrated,
      total,
      page,
      hasMore,
    });
  } catch (error) {
    console.error("Collections GET error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to load collections" },
      { status: 500 }
    );
  }
}

export async function POST(request) {
  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = await request.json();
    const name = String(body?.name || "").trim();
    const description = String(body?.description || "").trim();
    const isPublic = body?.is_public !== false;
    const coverImage = body?.cover_image ? String(body.cover_image).trim() : null;

    if (!name) {
      return NextResponse.json(
        { error: "Collection name is required." },
        { status: 400 }
      );
    }

    let { data, error } = await supabase
      .from("collections")
      .insert({
        name,
        description,
        is_public: isPublic,
        cover_image: coverImage,
        creator_id: user.id,
      })
      .select()
      .single();

    if (
      error &&
      (isMissingColumnError(error, "is_public") ||
        isMissingColumnError(error, "cover_image"))
    ) {
      const fallback = await supabase
        .from("collections")
        .insert({
          name,
          description,
          creator_id: user.id,
        })
        .select()
        .single();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ collection: data }, { status: 201 });
  } catch (error) {
    console.error("Collections POST error:", error);
    return NextResponse.json(
      { error: error.message || "Failed to create collection" },
      { status: 500 }
    );
  }
}
