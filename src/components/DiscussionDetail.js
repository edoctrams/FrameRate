
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import Navbar from "./navbar";
import MostInterested from "./MostInterested";
import SignInGate from "./SignInGate";
import CommentRow from "./CommentRow";

import { getCurrentUser } from "../lib/auth";
import {
  formatCount,
  formatPostedAt,
  getTabByType,
} from "../lib/spaces";

import {
  getSupabaseDiscussionById,
  getSupabaseComments,
  addSupabaseComment,
  updateSupabaseComment,
  deleteSupabaseComment,
  toggleSupabaseCommentLike,
  toggleSupabaseInterest,
  hasSupabaseInterest,
} from "../lib/spacesSupabase";

function buildCommentTree(flatComments = []) {
  const byId = new Map();
  const roots = [];

  for (const comment of flatComments) {
    byId.set(comment.id, { ...comment, children: [] });
  }

  for (const comment of flatComments) {
    const node = byId.get(comment.id);
    const parentId = comment.parentCommentId;
    if (parentId && byId.has(parentId)) {
      byId.get(parentId).children.push(node);
    } else {
      roots.push(node);
    }
  }

  return roots;
}

function collectDescendantIds(flatComments, targetId) {
  const toRemove = new Set([targetId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of flatComments) {
      if (c.parentCommentId && toRemove.has(c.parentCommentId) && !toRemove.has(c.id)) {
        toRemove.add(c.id);
        changed = true;
      }
    }
  }
  return toRemove;
}

export default function DiscussionDetail({ id, initialItem = null }) {
  const tab = getTabByType("discussion");

  const [discussion, setDiscussion] = useState(initialItem);
  const [ready, setReady] = useState(false);

  const [thread, setThread] = useState([]);
  const [commentCount, setCommentCount] = useState(0);
  const [interested, setInterested] = useState(0);
  const [active, setActive] = useState(false);
  const [currentUserId, setCurrentUserId] = useState(null);

  const [replyText, setReplyText] = useState("");
  const [showGate, setShowGate] = useState(false);

  const [actionError, setActionError] = useState("");
  const [posting, setPosting] = useState(false);
  const [voting, setVoting] = useState(false);

  // Load the discussion, comments and current user's vote.
  useEffect(() => {
    let cancelled = false;

    async function loadDiscussion() {
      setReady(false);
      setActionError("");

      const [
        discussionResult,
        commentsResult,
        interestResult,
        currentUser,
      ] = await Promise.all([
        getSupabaseDiscussionById(id),
        getSupabaseComments(id),
        hasSupabaseInterest(id),
        getCurrentUser(),
      ]);

      if (cancelled) return;

      setCurrentUserId(currentUser?.id || null);

      if (discussionResult.error) {
        setDiscussion(null);
        setReady(true);
        setActionError(discussionResult.error.message);
        return;
      }

      if (commentsResult.error) {
        setActionError(commentsResult.error.message);
      }

      if (interestResult.error) {
        setActionError(interestResult.error.message);
      }

      const item = discussionResult.data;
      const loadedComments = commentsResult.data || [];

      setDiscussion(item);
      setThread(loadedComments);
      setCommentCount(loadedComments.length || item.replies || 0);
      setInterested(item.interested || 0);
      setActive(interestResult.data || false);

      setReady(true);
    }

    loadDiscussion();

    return () => {
      cancelled = true;
    };
  }, [id]);

  // Check whether the user is signed in.
  const requireUser = async () => {
    const user = await getCurrentUser();

    if (!user) {
      setShowGate(true);
      return false;
    }

    return true;
  };

  // Add or remove the current user's interest vote.
  const handleInterest = async () => {
    if (voting) return;

    const signedIn = await requireUser();
    if (!signedIn) return;

    setVoting(true);
    setActionError("");

    const { data, error } = await toggleSupabaseInterest(id);

    if (error) {
      setActionError(error.message);
    } else {
      setActive(data.active);
      setInterested(data.count);
    }

    setVoting(false);
  };

  // Publish a new top-level comment.
  const addReply = async () => {
    const content = replyText.trim();

    if (!content || posting) return;

    const signedIn = await requireUser();
    if (!signedIn) return;

    setPosting(true);
    setActionError("");

    const { data, error } = await addSupabaseComment(id, content);

    if (error) {
      setActionError(error.message);
      setPosting(false);
      return;
    }

    if (data) {
      setThread((previous) => [...previous, data]);
      setCommentCount((previous) => previous + 1);
      setReplyText("");
    }

    setPosting(false);
  };

  // Publish a nested reply to an existing comment.
  const handleNestedReply = async (parentCommentId, content) => {
    const signedIn = await requireUser();
    if (!signedIn) return false;

    setActionError("");

    const { data, error } = await addSupabaseComment(
      id,
      content,
      parentCommentId
    );

    if (error) {
      setActionError(error.message);
      return false;
    }

    if (data) {
      setThread((previous) => [...previous, data]);
      setCommentCount((previous) => previous + 1);
      return true;
    }

    return false;
  };

  // Like or unlike a comment or reply with optimistic UI and rollback on error.
  const handleToggleCommentLike = async (commentId) => {
    const signedIn = await requireUser();
    if (!signedIn) return;

    setActionError("");

    const target = thread.find((item) => item.id === commentId);
    const prevLiked = Boolean(target?.likedByMe);
    const prevCount = Number(target?.likesCount ?? 0);

    // Optimistic update
    setThread((previous) =>
      previous.map((item) =>
        item.id === commentId
          ? {
              ...item,
              likedByMe: !prevLiked,
              likesCount: Math.max(0, prevCount + (prevLiked ? -1 : 1)),
            }
          : item
      )
    );

    const { data, error } = await toggleSupabaseCommentLike(commentId);

    if (error) {
      // Restore previous state on failure
      setThread((previous) =>
        previous.map((item) =>
          item.id === commentId
            ? { ...item, likedByMe: prevLiked, likesCount: prevCount }
            : item
        )
      );
      setActionError(error.message);
      return;
    }

    if (data) {
      setThread((previous) =>
        previous.map((item) =>
          item.id === commentId
            ? { ...item, likedByMe: data.active, likesCount: data.count }
            : item
        )
      );
    }
  };

  // Edit a comment owned by the current user.
  const handleEditComment = async (commentId, content) => {
    const signedIn = await requireUser();
    if (!signedIn) return false;

    setActionError("");

    const { data, error } = await updateSupabaseComment(commentId, content);

    if (error) {
      setActionError(error.message);
      return false;
    }

    if (data) {
      setThread((previous) =>
        previous.map((item) =>
          item.id === commentId
            ? { ...item, content: data.content, updatedAt: data.updatedAt }
            : item
        )
      );
      return true;
    }

    return false;
  };

  // Delete a comment (and its cascaded replies) owned by the current user.
  const handleDeleteComment = async (commentId) => {
    const signedIn = await requireUser();
    if (!signedIn) return;

    setActionError("");

    const { error } = await deleteSupabaseComment(commentId);

    if (error) {
      setActionError(error.message);
      return;
    }

    setThread((previous) => {
      const removedIds = collectDescendantIds(previous, commentId);
      const next = previous.filter((item) => !removedIds.has(item.id));
      setCommentCount(next.length);
      return next;
    });
  };

  if (!ready) {
    return (
      <main className="fr-page">
        <Navbar />
        <div className="fr-shell">
          <p className="text-sm text-[#85858C]">
            Loading discussion…
          </p>
        </div>
      </main>
    );
  }

  if (!discussion) {
    return (
      <main className="fr-page">
        <Navbar />

        <div className="fr-shell text-center">
          <h1 className="text-3xl font-black text-[#F5F5F5]">
            Discussion not found
          </h1>

          <p className="mt-3 text-sm text-[#85858C]">
            This conversation may have been removed, or the link is incorrect.
          </p>

          <Link
            href={tab.href}
            className="fr-button mt-6 inline-flex rounded-full"
          >
            Back to Discussions
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="fr-page">
      <Navbar />

      <div className="fr-shell">
        <Link
          href={tab.href}
          className="px-2 text-sm text-[#85858C] transition hover:text-[#FF3B78] sm:px-8 xl:px-0"
        >
          ← Back to Discussions
        </Link>

        <div className="mt-8 grid grid-cols-1 gap-10 xl:grid-cols-[minmax(0,1fr)_340px] 2xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="min-w-0 px-2 sm:px-8 xl:px-0">
            <article className="rounded-2xl border border-[#252529] bg-[#151518] p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#FF3B78]/30 bg-[#FF3B78]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.16em] text-[#FF3B78]">
                  Discussion
                </span>

                {discussion.movie && (
                  discussion.movieId ? (
                    <Link
                      href={`/movie/${discussion.movieId}`}
                      className="rounded-full border border-[#252529] bg-[#101012] px-3 py-1 text-xs text-[#85858C] transition hover:border-[#FF3B78]/50 hover:text-[#FF3B78]"
                    >
                      {discussion.movie}
                    </Link>
                  ) : (
                    <span className="rounded-full border border-[#252529] bg-[#101012] px-3 py-1 text-xs text-[#85858C]">
                      {discussion.movie}
                    </span>
                  )
                )}
              </div>

              <h1 className="mt-3.5 text-2xl font-black leading-snug tracking-tight text-[#F5F5F5] sm:text-3xl">
                {discussion.title}
              </h1>

              <div className="mt-3.5 flex flex-wrap items-center gap-2 text-sm text-[#85858C]">
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#252529] bg-[#080808] text-xs font-bold text-[#FF3B78]">
                  {discussion.author?.charAt(0)?.toUpperCase() || "U"}
                </span>

                <span className="font-semibold text-[#F5F5F5]">
                  {discussion.author}
                </span>

                <span className="text-[#55555C]">·</span>

                <span className="text-xs text-[#55555C]">
                  {formatPostedAt(discussion)}
                </span>
              </div>

              <div className="mt-5 border-t border-[#252529] pt-5 text-sm leading-7 text-[#85858C] sm:text-base">
                {discussion.content ||
                  "No content provided for this discussion."}
              </div>

              <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[#252529] pt-4">
                <button
                  type="button"
                  onClick={handleInterest}
                  disabled={voting}
                  className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition disabled:opacity-50 ${
                    active
                      ? "border border-[#FF3B78] bg-[#FF3B78] text-[#F5F5F5]"
                      : "border border-[#FF3B78]/40 bg-[#FF3B78]/10 text-[#FF3B78] hover:border-[#FF3B78]"
                  }`}
                >
                  <span aria-hidden>▲</span>
                  {formatCount(interested)} Interested
                </button>

                <span className="text-sm text-[#85858C]">
                  {commentCount}{" "}
                  {commentCount === 1 ? "comment" : "comments"}
                </span>
              </div>
            </article>

            <section className="mt-8">
              <h2 className="text-lg font-black tracking-tight text-[#F5F5F5] sm:text-xl">
                Comments ({commentCount})
              </h2>

              {actionError && (
                <div className="mt-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-400">
                  {actionError}
                </div>
              )}

              <div className="mt-4 flex flex-col gap-3">
                {thread.length === 0 ? (
                  <p className="text-sm text-[#85858C]">
                    No comments yet. Start the conversation.
                  </p>
                ) : (
                  buildCommentTree(thread).map((reply) => (
                    <CommentRow
                      key={`discussion-${id}-reply-${reply.id}`}
                      comment={reply}
                      replies={reply.children}
                      currentUserId={currentUserId}
                      onReply={handleNestedReply}
                      onToggleLike={handleToggleCommentLike}
                      onEdit={handleEditComment}
                      onDelete={handleDeleteComment}
                    />
                  ))
                )}
              </div>

              <div className="mt-6 rounded-2xl border border-[#252529] bg-[#151518] p-4 sm:p-5">
                <h3 className="text-base font-bold text-[#F5F5F5]">
                  Join the discussion
                </h3>

                <textarea
                  value={replyText}
                  onChange={(event) => setReplyText(event.target.value)}
                  rows={3}
                  placeholder="Write a comment…"
                  className="mt-3 w-full resize-none rounded-lg border border-[#252529] bg-[#080808] px-3.5 py-2.5 text-sm text-[#F5F5F5] outline-none transition placeholder:text-[#55555C] focus:border-[#FF3B78] focus:ring-2 focus:ring-[#FF3B78]/20"
                />

                {actionError && (
                  <p className="mt-3 text-sm text-red-400">
                    {actionError}
                  </p>
                )}

                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={addReply}
                    disabled={!replyText.trim() || posting}
                    className="fr-button rounded-full disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {posting ? "Posting..." : "Post Reply"}
                  </button>
                </div>
              </div>
            </section>
          </div>

          <aside className="px-2 sm:px-8 xl:sticky xl:top-28 xl:self-start xl:px-0">
            <MostInterested activeTab="discussions" />
          </aside>
        </div>
      </div>

      <SignInGate
        open={showGate}
        action="join this discussion"
        onClose={() => setShowGate(false)}
      />
    </main>
  );
}
