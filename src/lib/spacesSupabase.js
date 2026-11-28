
import { supabase } from "./supabase";

// Validate discussion IDs before sending them to Supabase.
function getValidItemId(itemId) {
  const numericId = Number(itemId);

  return Number.isSafeInteger(numericId) && numericId > 0
    ? numericId
    : null;
}

// Fetch discussion posts and their related information from Supabase.
export async function getSupabaseDiscussions() {
  try {
    const { data: items, error: itemsError } = await supabase
      .from("spaces_items")
      .select(`
        id,
        type,
        movie_id,
        author_id,
        title,
        content,
        created_at,
        movies (
          title
        ),
        spaces_comments (
          count
        ),
        spaces_interests (
          count
        )
      `)
      .eq("type", "discussion")
      .order("created_at", { ascending: false });

    if (itemsError) throw itemsError;

    if (!items || items.length === 0) {
      return { data: [], error: null };
    }

    const authorIds = [
      ...new Set(items.map((item) => item.author_id).filter(Boolean)),
    ];

    let profiles = [];

    if (authorIds.length > 0) {
      const { data: profileData, error: profileError } = await supabase
        .from("profiles")
        .select("id, username, display_name")
        .in("id", authorIds);

      if (profileError) throw profileError;

      profiles = profileData || [];
    }

    const profileMap = new Map(
      profiles.map((profile) => [
        profile.id,
        profile.display_name || profile.username || "Community member",
      ])
    );

    // Convert Supabase records into the format used by DiscussionCard.
    const discussions = items.map((item) => ({
      id: item.id,
      title: item.title || "Untitled discussion",
      content: item.content || "",
      movie: item.movies?.title || null,
      author: item.author_id
        ? profileMap.get(item.author_id) || "Community member"
        : "FrameRate",
      createdAt: item.created_at,
      created_at: item.created_at,
      replies: Number(item.spaces_comments?.[0]?.count || 0),
      interested: Number(item.spaces_interests?.[0]?.count || 0),
    }));

    // Calculate a trending score for every discussion.
    const now = Date.now();

    const rankedDiscussions = discussions
      .map((discussion) => {
        const ageInHours =
          (now - new Date(discussion.created_at).getTime()) /
          (1000 * 60 * 60);

        // Recency score starts at 20 and decreases over seven days.
        const recencyScore = Number.isFinite(ageInHours)
          ? Math.max(0, 20 - ageInHours / 8.4)
          : 0;

        // Give more weight to genuine community engagement.
        const voteScore = discussion.interested * 3;
        const commentScore = discussion.replies * 2;

        const trendingScore =
          voteScore + commentScore + recencyScore;

        return {
          ...discussion,
          trendingScore,
        };
      })
      .sort((a, b) => b.trendingScore - a.trendingScore);

    return {
      data: rankedDiscussions,
      error: null,
    };
  } catch (error) {
    console.error("Error fetching Supabase discussions:", error);
    return { data: null, error };
  }
}

// Create a discussion belonging to the currently authenticated user.
export async function createSupabaseDiscussion({
  title,
  content,
  tmdbId = null,
}) {
  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;

    if (!user) {
      throw new Error("You must be signed in to create a discussion.");
    }

    let movieId = null;

    // Convert the TMDB ID into the internal Supabase movies.id.
    if (tmdbId) {
      const { data: movie, error: movieError } = await supabase
        .from("movies")
        .select("id")
        .eq("tmdb_id", Number(tmdbId))
        .maybeSingle();

      if (movieError) throw movieError;

      movieId = movie?.id ?? null;
    }

    const { data, error } = await supabase
      .from("spaces_items")
      .insert({
        type: "discussion",
        title: title.trim(),
        content: content.trim(),
        author_id: user.id,
        movie_id: movieId,
      })
      .select("id, title, content, movie_id, author_id, created_at")
      .single();

    if (error) throw error;

    return { data, error: null };
  } catch (error) {
    console.error("Error creating Supabase discussion:", error);
    return { data: null, error };
  }
}

// Fetch comments belonging to a discussion.
export async function getSupabaseComments(itemId) {
  const numericItemId = getValidItemId(itemId);

  if (numericItemId === null) {
    return {
      data: null,
      error: new Error("Invalid discussion ID."),
    };
  }

  try {
    const { data: comments, error } = await supabase
      .from("spaces_comments")
      .select("id, author_id, content, created_at")
      .eq("item_id", numericItemId)
      .order("created_at", { ascending: true });

    if (error) throw error;

    const authorIds = [
      ...new Set(
        (comments || []).map((comment) => comment.author_id).filter(Boolean)
      ),
    ];

    let profiles = [];

    if (authorIds.length > 0) {
      const { data, error: profileError } = await supabase
        .from("profiles")
        .select("id, username, display_name")
        .in("id", authorIds);

      if (profileError) throw profileError;
      profiles = data || [];
    }

    const profileMap = new Map(
      profiles.map((profile) => [
        profile.id,
        profile.display_name || profile.username || "Community member",
      ])
    );

    return {
      data: (comments || []).map((comment) => ({
        id: comment.id,
        author: comment.author_id
          ? profileMap.get(comment.author_id) || "Community member"
          : "Former member",
        content: comment.content,
        createdAt: comment.created_at,
      })),
      error: null,
    };
  } catch (error) {
    console.error("Error fetching comments:", error);
    return { data: null, error };
  }
}

// Add a comment as the currently authenticated user.
export async function addSupabaseComment(itemId, content) {
  const numericItemId = getValidItemId(itemId);

  if (numericItemId === null) {
    return {
      data: null,
      error: new Error("Invalid discussion ID."),
    };
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;
    if (!user) throw new Error("You must be signed in to comment.");

    const { data, error } = await supabase
      .from("spaces_comments")
      .insert({
        item_id: numericItemId,
        author_id: user.id,
        content: content.trim(),
      })
      .select("id, author_id, content, created_at")
      .single();

    if (error) throw error;

    return {
      data: {
        id: data.id,
        author:
          user.user_metadata?.display_name ||
          user.user_metadata?.username ||
          user.email?.split("@")[0] ||
          "You",
        content: data.content,
        createdAt: data.created_at,
      },
      error: null,
    };
  } catch (error) {
    console.error("Error adding comment:", error);
    return { data: null, error };
  }
}

// Check whether the user has voted, and toggle their vote.
export async function toggleSupabaseInterest(itemId) {
  const numericItemId = getValidItemId(itemId);

  if (numericItemId === null) {
    return {
      data: null,
      error: new Error("Invalid discussion ID."),
    };
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;
    if (!user) throw new Error("You must be signed in to vote.");

    const { data: existing, error: lookupError } = await supabase
      .from("spaces_interests")
      .select("item_id")
      .eq("item_id", numericItemId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (lookupError) throw lookupError;

    let active;

    if (existing) {
      const { error } = await supabase
        .from("spaces_interests")
        .delete()
        .eq("item_id", numericItemId)
        .eq("user_id", user.id);

      if (error) throw error;
      active = false;
    } else {
      const { error } = await supabase
        .from("spaces_interests")
        .insert({
          item_id: numericItemId,
          user_id: user.id,
        });

      if (error) throw error;
      active = true;
    }

    const { count, error: countError } = await supabase
      .from("spaces_interests")
      .select("*", { count: "exact", head: true })
      .eq("item_id", numericItemId);

    if (countError) throw countError;

    return {
      data: { active, count: count || 0 },
      error: null,
    };
  } catch (error) {
    console.error("Error toggling discussion interest:", error);
    return { data: null, error };
  }
}

// Check whether the current user has already voted.
export async function hasSupabaseInterest(itemId) {
  const numericItemId = getValidItemId(itemId);

  if (numericItemId === null) {
    return {
      data: false,
      error: new Error("Invalid discussion ID."),
    };
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;
    if (!user) return { data: false, error: null };

    const { data, error } = await supabase
      .from("spaces_interests")
      .select("item_id")
      .eq("item_id", numericItemId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) throw error;

    return { data: Boolean(data), error: null };
  } catch (error) {
    console.error("Error checking discussion interest:", error);
    return { data: false, error };
  }
}

// Fetch one discussion by its database ID.
export async function getSupabaseDiscussionById(itemId) {
  const numericItemId = getValidItemId(itemId);

  if (numericItemId === null) {
    return {
      data: null,
      error: new Error("Invalid discussion ID."),
    };
  }

  try {
    const { data: item, error } = await supabase
      .from("spaces_items")
      .select(`
        id,
        type,
        movie_id,
        author_id,
        title,
        content,
        created_at,
        movies (
          id,
          title
        ),
        spaces_comments (
          count
        ),
        spaces_interests (
          count
        )
      `)
      .eq("id", numericItemId)
      .eq("type", "discussion")
      .single();

    if (error) throw error;

    let author = "FrameRate";

    if (item.author_id) {
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("username, display_name")
        .eq("id", item.author_id)
        .maybeSingle();

      if (profileError) throw profileError;

      author =
        profile?.display_name ||
        profile?.username ||
        "Community member";
    }

    return {
      data: {
        id: item.id,
        title: item.title,
        content: item.content,
        movie: item.movies?.title || null,
        movieId: item.movies?.id || null,
        author,
        createdAt: item.created_at,
        created_at: item.created_at,
        replies: Number(item.spaces_comments?.[0]?.count || 0),
        interested: Number(item.spaces_interests?.[0]?.count || 0),
      },
      error: null,
    };
  } catch (error) {
    console.error("Error fetching discussion:", error);
    return { data: null, error };
  }
}
