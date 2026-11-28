
import { supabase } from "./supabase";

// Normalize a discussion title for duplicate-topic detection.
export function normalizeDiscussionTopic(title) {
  return String(title || "")
    .toLowerCase()
    .replace(/[^\w\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// Convert Supabase / PostgREST errors into standard Error instances with details.
function toReadableError(err, fallbackMessage = "Something went wrong.") {
  if (!err) return new Error(fallbackMessage);

  const message =
    err.message ||
    err.error_description ||
    err.details ||
    err.hint ||
    fallbackMessage;

  const formatted = new Error(message);
  if (err.code) formatted.code = err.code;
  if (err.details) formatted.details = err.details;
  if (err.hint) formatted.hint = err.hint;
  return formatted;
}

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
          title,
          poster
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

    // Deduplicate by item.id so no discussion ever appears twice.
    const uniqueItems = Array.from(
      new Map(items.map((item) => [Number(item.id), item])).values()
    );

    const authorIds = [
      ...new Set(uniqueItems.map((item) => item.author_id).filter(Boolean)),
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
        {
          display: profile.display_name || profile.username || "Community member",
          username: profile.username || null,
        },
      ])
    );

    // Convert Supabase records into the format used by DiscussionCard.
    const rawDiscussions = uniqueItems.map((item) => {
      const profile = item.author_id ? profileMap.get(item.author_id) : null;
      return {
        id: item.id,
        title: item.title || "Untitled discussion",
        content: item.content || "",
        movie: item.movies?.title || null,
        moviePoster: item.movies?.poster || null,
        author: item.author_id
          ? profile?.display || "Community member"
          : "FrameRate",
        authorUsername: profile?.username || null,
        createdAt: item.created_at,
        created_at: item.created_at,
        replies: Number(item.spaces_comments?.[0]?.count || 0),
        interested: Number(item.spaces_interests?.[0]?.count || 0),
      };
    });

    // Deduplicate identical discussion topics (e.g., legacy duplicate rows),
    // keeping the one with higher engagement or older canonical ID.
    const byTopic = new Map();
    for (const discussion of rawDiscussions) {
      const topicKey =
        normalizeDiscussionTopic(discussion.title) || `id-${discussion.id}`;
      const existing = byTopic.get(topicKey);
      if (!existing) {
        byTopic.set(topicKey, discussion);
      } else {
        const existingEngagement = existing.interested + existing.replies;
        const currentEngagement = discussion.interested + discussion.replies;
        if (currentEngagement > existingEngagement) {
          byTopic.set(topicKey, discussion);
        }
      }
    }
    const discussions = Array.from(byTopic.values());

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

// Create a discussion belonging to the currently authenticated user,
// preventing duplicate discussion topics across the community.
export async function createSupabaseDiscussion({
  title,
  content,
  tmdbId = null,
}) {
  try {
    const trimmedTitle = String(title || "").trim();
    const trimmedContent = String(content || "").trim();
    const normalizedTopic = normalizeDiscussionTopic(trimmedTitle);

    if (!trimmedTitle || !trimmedContent) {
      return {
        data: null,
        duplicate: null,
        error: new Error("Title and description are required."),
      };
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;

    if (!user) {
      throw new Error("You must be signed in to create a discussion.");
    }

    // Check for an existing discussion with the same normalized topic.
    const { data: existingDiscussions, error: lookupError } = await supabase
      .from("spaces_items")
      .select("id, title")
      .eq("type", "discussion");

    if (lookupError) {
      if (
        lookupError.code === "PGRST205" ||
        String(lookupError.message || "").includes("spaces_comment_likes")
      ) {
        throw new Error(
          "Comment likes require running the latest SQL migration (missing spaces_comment_likes table)."
        );
      }
      throw lookupError;
    }

    const matchingTopic = (existingDiscussions || []).find(
      (item) => normalizeDiscussionTopic(item.title) === normalizedTopic
    );

    if (matchingTopic) {
      return {
        data: null,
        duplicate: matchingTopic,
        error: new Error(
          "This discussion topic already exists. Join the existing conversation instead."
        ),
      };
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

    const basePayload = {
      type: "discussion",
      title: trimmedTitle,
      content: trimmedContent,
      author_id: user.id,
      movie_id: movieId,
    };

    let insertResult = await supabase
      .from("spaces_items")
      .insert({
        ...basePayload,
        normalized_title: normalizedTopic,
      })
      .select("id, title, content, movie_id, author_id, created_at")
      .single();

    // Fallback if normalized_title column has not been migrated yet.
    if (
      insertResult.error &&
      (insertResult.error.code === "42703" ||
        insertResult.error.code === "PGRST204" ||
        String(insertResult.error.message || "").includes("normalized_title"))
    ) {
      insertResult = await supabase
        .from("spaces_items")
        .insert(basePayload)
        .select("id, title, content, movie_id, author_id, created_at")
        .single();
    }

    if (insertResult.error) {
      // Handle race condition where another user created the same topic simultaneously.
      if (insertResult.error.code === "23505") {
        const { data: raceList } = await supabase
          .from("spaces_items")
          .select("id, title")
          .eq("type", "discussion");

        const raceMatch = (raceList || []).find(
          (item) => normalizeDiscussionTopic(item.title) === normalizedTopic
        );

        return {
          data: null,
          duplicate: raceMatch || null,
          error: new Error(
            "This discussion topic already exists. Join the existing conversation instead."
          ),
        };
      }

      throw insertResult.error;
    }

    return { data: insertResult.data, duplicate: null, error: null };
  } catch (error) {
    const readable = toReadableError(error, "Unable to create discussion.");
    console.warn("Create discussion warning:", readable.message, readable.code || "");
    return { data: null, duplicate: null, error: readable };
  }
}

// Fetch comments belonging to a discussion, including nested reply metadata and likes.
export async function getSupabaseComments(itemId) {
  const numericItemId = getValidItemId(itemId);

  if (numericItemId === null) {
    return {
      data: null,
      error: new Error("Invalid discussion ID."),
    };
  }

  try {
    let comments = null;

    const { data: extendedComments, error: extendedError } = await supabase
      .from("spaces_comments")
      .select("id, author_id, content, created_at, parent_comment_id, updated_at")
      .eq("item_id", numericItemId)
      .order("created_at", { ascending: true });

    if (extendedError) {
      // Graceful fallback if parent_comment_id / updated_at migration has not been run yet.
      if (
        extendedError.code === "42703" ||
        extendedError.code === "PGRST204" ||
        String(extendedError.message || "").includes("parent_comment_id") ||
        String(extendedError.message || "").includes("updated_at")
      ) {
        const { data: basicComments, error: basicError } = await supabase
          .from("spaces_comments")
          .select("id, author_id, content, created_at")
          .eq("item_id", numericItemId)
          .order("created_at", { ascending: true });

        if (basicError) throw basicError;
        comments = basicComments || [];
      } else {
        throw extendedError;
      }
    } else {
      comments = extendedComments || [];
    }

    const authorIds = [
      ...new Set(
        comments.map((comment) => comment.author_id).filter(Boolean)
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
        {
          display:
            profile.display_name || profile.username || "Community member",
          username: profile.username || null,
        },
      ])
    );

    const commentIds = comments.map((comment) => comment.id);
    const likeCounts = new Map();
    const likedByMeSet = new Set();

    if (commentIds.length > 0) {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const { data: likesData, error: likesError } = await supabase
        .from("spaces_comment_likes")
        .select("comment_id, user_id")
        .in("comment_id", commentIds);

      if (!likesError && Array.isArray(likesData)) {
        for (const row of likesData) {
          likeCounts.set(
            row.comment_id,
            (likeCounts.get(row.comment_id) || 0) + 1
          );
          if (user && row.user_id === user.id) {
            likedByMeSet.add(row.comment_id);
          }
        }
      }
    }

    return {
      data: comments.map((comment) => {
        const profile = comment.author_id
          ? profileMap.get(comment.author_id)
          : null;
        return {
          id: comment.id,
          authorId: comment.author_id || null,
          author: comment.author_id
            ? profile?.display || "Community member"
            : "Former member",
          authorUsername: profile?.username || null,
          content: comment.content,
          createdAt: comment.created_at,
          updatedAt: comment.updated_at || null,
          parentCommentId: comment.parent_comment_id ?? null,
          likesCount: likeCounts.get(comment.id) || 0,
          likedByMe: likedByMeSet.has(comment.id),
        };
      }),
      error: null,
    };
  } catch (error) {
    console.error("Error fetching comments:", error);
    return { data: null, error };
  }
}

// Add a comment or nested reply as the currently authenticated user.
export async function addSupabaseComment(itemId, content, parentCommentId = null) {
  const numericItemId = getValidItemId(itemId);

  if (numericItemId === null) {
    return {
      data: null,
      error: new Error("Invalid discussion ID."),
    };
  }

  const validParentId =
    parentCommentId === null || parentCommentId === undefined
      ? null
      : getValidItemId(parentCommentId);

  if (parentCommentId !== null && parentCommentId !== undefined && validParentId === null) {
    return {
      data: null,
      error: new Error("Invalid parent comment ID."),
    };
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;
    if (!user) throw new Error("You must be signed in to comment.");

    const insertPayload = {
      item_id: numericItemId,
      author_id: user.id,
      content: content.trim(),
    };

    if (validParentId !== null) {
      insertPayload.parent_comment_id = validParentId;
    }

    const selectColumns =
      validParentId !== null
        ? "id, author_id, content, created_at, parent_comment_id, updated_at"
        : "id, author_id, content, created_at";

    const { data, error } = await supabase
      .from("spaces_comments")
      .insert(insertPayload)
      .select(selectColumns)
      .single();

    if (error) {
      if (
        validParentId !== null &&
        (error.code === "42703" ||
          error.code === "PGRST204" ||
          String(error.message || "").includes("parent_comment_id"))
      ) {
        throw new Error(
          "Nested replies require running the latest SQL migration (missing parent_comment_id column on spaces_comments)."
        );
      }
      throw error;
    }

    return {
      data: {
        id: data.id,
        authorId: data.author_id || user.id,
        author:
          user.user_metadata?.display_name ||
          user.user_metadata?.username ||
          user.email?.split("@")[0] ||
          "You",
        authorUsername: user.user_metadata?.username || null,
        content: data.content,
        createdAt: data.created_at,
        updatedAt: data.updated_at || null,
        parentCommentId: data.parent_comment_id ?? validParentId,
        likesCount: 0,
        likedByMe: false,
      },
      error: null,
    };
  } catch (error) {
    const readable = toReadableError(error, "Unable to add comment.");
    console.warn("Add comment warning:", readable.message, readable.code || "");
    return { data: null, error: readable };
  }
}

// Update an existing comment owned by the signed-in user.
export async function updateSupabaseComment(commentId, content) {
  const numericCommentId = getValidItemId(commentId);
  const trimmed = String(content || "").trim();

  if (numericCommentId === null) {
    return { data: null, error: new Error("Invalid comment ID.") };
  }
  if (!trimmed) {
    return { data: null, error: new Error("Comment cannot be empty.") };
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;
    if (!user) throw new Error("You must be signed in to edit a comment.");

    const { data, error } = await supabase
      .from("spaces_comments")
      .update({
        content: trimmed,
        updated_at: new Date().toISOString(),
      })
      .eq("id", numericCommentId)
      .eq("author_id", user.id)
      .select("id, content, updated_at")
      .single();

    if (error) throw error;

    return {
      data: {
        id: data.id,
        content: data.content,
        updatedAt: data.updated_at || new Date().toISOString(),
      },
      error: null,
    };
  } catch (error) {
    const readable = toReadableError(error, "Unable to update comment.");
    console.warn("Update comment warning:", readable.message, readable.code || "");
    return { data: null, error: readable };
  }
}

// Delete a comment (and its cascaded replies) owned by the signed-in user.
export async function deleteSupabaseComment(commentId) {
  const numericCommentId = getValidItemId(commentId);

  if (numericCommentId === null) {
    return { data: null, error: new Error("Invalid comment ID.") };
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;
    if (!user) throw new Error("You must be signed in to delete a comment.");

    const { error } = await supabase
      .from("spaces_comments")
      .delete()
      .eq("id", numericCommentId)
      .eq("author_id", user.id);

    if (error) throw error;

    return { data: { id: numericCommentId }, error: null };
  } catch (error) {
    const readable = toReadableError(error, "Unable to delete comment.");
    console.warn("Delete comment warning:", readable.message, readable.code || "");
    return { data: null, error: readable };
  }
}

// Toggle a like on a comment or reply in spaces_comment_likes.
export async function toggleSupabaseCommentLike(commentId) {
  const numericCommentId = getValidItemId(commentId);

  if (numericCommentId === null) {
    return { data: null, error: new Error("Invalid comment ID.") };
  }

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) throw authError;
    if (!user) throw new Error("You must be signed in to like comments.");

    const { data: existing, error: lookupError } = await supabase
      .from("spaces_comment_likes")
      .select("comment_id")
      .eq("comment_id", numericCommentId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (lookupError) {
      if (
        lookupError.code === "PGRST205" ||
        String(lookupError.message || "").includes("spaces_comment_likes")
      ) {
        throw new Error(
          "Comment likes require running the latest SQL migration (missing spaces_comment_likes table)."
        );
      }
      throw lookupError;
    }

    let active;

    if (existing) {
      const { error } = await supabase
        .from("spaces_comment_likes")
        .delete()
        .eq("comment_id", numericCommentId)
        .eq("user_id", user.id);

      if (error) throw error;
      active = false;
    } else {
      const { error } = await supabase
        .from("spaces_comment_likes")
        .insert({
          comment_id: numericCommentId,
          user_id: user.id,
        });

      if (error) throw error;
      active = true;
    }

    const { count, error: countError } = await supabase
      .from("spaces_comment_likes")
      .select("*", { count: "exact", head: true })
      .eq("comment_id", numericCommentId);

    if (countError) throw countError;

    return {
      data: { active, count: count || 0 },
      error: null,
    };
  } catch (error) {
    const readable = toReadableError(error, "Unable to toggle comment like.");
    console.warn("Toggle comment like warning:", readable.message, readable.code || "");
    return { data: null, error: readable };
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

    if (lookupError) {
      if (
        lookupError.code === "PGRST205" ||
        String(lookupError.message || "").includes("spaces_comment_likes")
      ) {
        throw new Error(
          "Comment likes require running the latest SQL migration (missing spaces_comment_likes table)."
        );
      }
      throw lookupError;
    }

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
