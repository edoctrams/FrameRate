import { supabase } from "./supabase";

function isMissingColumnError(error, columnName) {
  if (!error) return false;
  const msg = String(error.message || "");
  return (
    error.code === "42703" ||
    error.code === "PGRST204" ||
    msg.includes(columnName)
  );
}

function formatCollectionError(error, fallback = "Collection operation failed.") {
  if (!error) return new Error(fallback);
  const err = new Error(error.message || error.details || fallback);
  if (error.code) err.code = error.code;
  if (error.details) err.details = error.details;
  if (error.hint) err.hint = error.hint;
  return err;
}

function normalizeItemPayload(collectionId, movieOrId) {
  if (typeof movieOrId === "number" || typeof movieOrId === "string") {
    return {
      collection_id: Number(collectionId),
      tmdb_id: Number(movieOrId),
      media_type: "movie",
    };
  }

  const mediaType =
    movieOrId?.media_type === "tv" ||
    movieOrId?.type === "TV" ||
    movieOrId?.type === "tv"
      ? "tv"
      : "movie";

  const posterPath =
    movieOrId?.poster_path ||
    movieOrId?.poster ||
    movieOrId?.image ||
    movieOrId?.posterUrl ||
    null;

  const releaseDate =
    movieOrId?.release_date ||
    movieOrId?.first_air_date ||
    (movieOrId?.year ? String(movieOrId.year) : null);

  return {
    collection_id: Number(collectionId),
    tmdb_id: Number(movieOrId?.id ?? movieOrId?.tmdb_id),
    media_type: mediaType,
    title: movieOrId?.title || movieOrId?.name || null,
    poster_path: posterPath,
    release_date: releaseDate,
  };
}

export async function getCollections() {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return [];
  }

  const { data, error } = await supabase
    .from("collections")
    .select(`
      *,
      collection_movies (
        collection_id,
        tmdb_id,
        movie_id,
        media_type,
        title,
        poster_path,
        release_date
      )
    `)
    .eq("creator_id", user.id)
    .order("created_at", { ascending: false });

  if (error) {
    // Graceful fallback if new columns haven't been migrated yet
    if (isMissingColumnError(error, "media_type")) {
      const { data: basicData, error: basicError } = await supabase
        .from("collections")
        .select(`
          *,
          collection_movies (
            collection_id,
            tmdb_id,
            movie_id
          )
        `)
        .eq("creator_id", user.id)
        .order("created_at", { ascending: false });

      if (basicError) {
        console.warn("Error fetching collections:", basicError.message);
        return [];
      }
      return basicData || [];
    }

    console.warn("Error fetching collections:", error.message);
    return [];
  }

  return data || [];
}

export async function createCollection({
  name,
  description = "",
  isPublic = true,
  coverImage = null,
  movieId = null,
  item = null,
}) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      data: null,
      error: new Error("You must be signed in."),
    };
  }

  const trimmedName = String(name || "").trim();
  if (!trimmedName) {
    return {
      data: null,
      error: new Error("Collection name is required."),
    };
  }

  const fullPayload = {
    name: trimmedName,
    description: String(description || "").trim(),
    creator_id: user.id,
    is_public: Boolean(isPublic),
    cover_image: coverImage ? String(coverImage).trim() : null,
  };

  let { data: collection, error: collectionError } = await supabase
    .from("collections")
    .insert(fullPayload)
    .select()
    .single();

  if (
    collectionError &&
    (isMissingColumnError(collectionError, "is_public") ||
      isMissingColumnError(collectionError, "cover_image"))
  ) {
    const fallback = await supabase
      .from("collections")
      .insert({
        name: trimmedName,
        description: String(description || "").trim(),
        creator_id: user.id,
      })
      .select()
      .single();

    collection = fallback.data;
    collectionError = fallback.error;
  }

  if (collectionError) {
    return {
      data: null,
      error: formatCollectionError(collectionError, "Unable to create collection."),
    };
  }

  const initialItem = item || (movieId ? Number(movieId) : null);
  if (initialItem) {
    const { error: itemError } = await addMovieToCollection(
      collection.id,
      initialItem
    );
    if (itemError) {
      return {
        data: collection,
        error: formatCollectionError(itemError, "Collection created, but failed to add initial item."),
      };
    }
  }

  return {
    data: collection,
    error: null,
  };
}

export async function updateCollection(
  collectionId,
  { name, description, isPublic, coverImage }
) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { data: null, error: new Error("You must be signed in.") };
  }

  const payload = {};
  if (name !== undefined) payload.name = String(name).trim();
  if (description !== undefined) payload.description = String(description).trim();
  if (isPublic !== undefined) payload.is_public = Boolean(isPublic);
  if (coverImage !== undefined) payload.cover_image = coverImage ? String(coverImage).trim() : null;
  payload.updated_at = new Date().toISOString();

  const { data, error } = await supabase
    .from("collections")
    .update(payload)
    .eq("id", Number(collectionId))
    .eq("creator_id", user.id)
    .select()
    .single();

  if (error) {
    return {
      data: null,
      error: formatCollectionError(error, "Unable to update collection."),
    };
  }

  return { data, error: null };
}

export async function deleteCollection(collectionId) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return { data: null, error: new Error("You must be signed in.") };
  }

  const { error } = await supabase
    .from("collections")
    .delete()
    .eq("id", Number(collectionId))
    .eq("creator_id", user.id);

  if (error) {
    return {
      data: null,
      error: formatCollectionError(error, "Unable to delete collection."),
    };
  }

  return { data: { id: Number(collectionId) }, error: null };
}

export async function addMovieToCollection(collectionId, movieOrId) {
  const payload = normalizeItemPayload(collectionId, movieOrId);

  if (!Number.isFinite(payload.tmdb_id) || payload.tmdb_id <= 0) {
    return {
      data: null,
      error: new Error("Invalid movie or TV show ID."),
    };
  }

  let { data, error } = await supabase
    .from("collection_movies")
    .insert(payload)
    .select();

  if (
    error &&
    (isMissingColumnError(error, "media_type") ||
      isMissingColumnError(error, "poster_path") ||
      isMissingColumnError(error, "release_date") ||
      isMissingColumnError(error, "title"))
  ) {
    const fallback = await supabase
      .from("collection_movies")
      .insert({
        collection_id: Number(collectionId),
        tmdb_id: payload.tmdb_id,
      })
      .select();

    data = fallback.data;
    error = fallback.error;
  }

  if (error) {
    return {
      data: null,
      error: formatCollectionError(error, "Unable to add title to collection."),
    };
  }

  return { data, error: null };
}

export async function removeItemFromCollection(
  collectionId,
  tmdbId,
  mediaType = null
) {
  let query = supabase
    .from("collection_movies")
    .delete()
    .eq("collection_id", Number(collectionId))
    .eq("tmdb_id", Number(tmdbId));

  if (mediaType) {
    query = query.eq("media_type", mediaType);
  }

  const { error } = await query;

  if (error) {
    return {
      data: null,
      error: formatCollectionError(error, "Unable to remove title from collection."),
    };
  }

  return { data: { removed: true }, error: null };
}

export async function toggleCollectionLike(collectionId) {
  const numericId = Number(collectionId);

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      data: null,
      error: new Error("You must be signed in to like collections."),
    };
  }

  const { data: existing, error: lookupError } = await supabase
    .from("collection_likes")
    .select("collection_id")
    .eq("collection_id", numericId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (lookupError) {
    return {
      data: null,
      error: formatCollectionError(lookupError, "Unable to check collection like."),
    };
  }

  let active;

  if (existing) {
    const { error } = await supabase
      .from("collection_likes")
      .delete()
      .eq("collection_id", numericId)
      .eq("user_id", user.id);

    if (error) {
      return {
        data: null,
        error: formatCollectionError(error, "Unable to remove like."),
      };
    }
    active = false;
  } else {
    const { error } = await supabase
      .from("collection_likes")
      .insert({
        collection_id: numericId,
        user_id: user.id,
      });

    if (error) {
      return {
        data: null,
        error: formatCollectionError(error, "Unable to like collection."),
      };
    }
    active = true;
  }

  const { count, error: countError } = await supabase
    .from("collection_likes")
    .select("*", { count: "exact", head: true })
    .eq("collection_id", numericId);

  if (countError) {
    return {
      data: null,
      error: formatCollectionError(countError, "Unable to load updated like count."),
    };
  }

  return {
    data: { active, count: count || 0 },
    error: null,
  };
}
