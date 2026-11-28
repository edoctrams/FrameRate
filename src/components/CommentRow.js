"use client";

import { useState } from "react";
import { formatRelativeTime } from "../lib/spaces";

/* Shared comment/reply row with optional nested replies, likes, and author edit/delete. */
export default function CommentRow({
  comment,
  replies = [],
  currentUserId = null,
  onReply = null,
  onToggleLike = null,
  onEdit = null,
  onDelete = null,
  depth = 0,
}) {
  const [showReplyBox, setShowReplyBox] = useState(false);
  const [replyDraft, setReplyDraft] = useState("");
  const [submittingReply, setSubmittingReply] = useState(false);
  const [repliesExpanded, setRepliesExpanded] = useState(true);

  const [editing, setEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(comment.content || "");
  const [savingEdit, setSavingEdit] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [liking, setLiking] = useState(false);

  const childReplies =
    replies.length > 0 ? replies : comment.children || [];

  const isOwner = Boolean(
    currentUserId && comment.authorId && currentUserId === comment.authorId
  );

  const likesCount = Number(comment.likesCount ?? 0);
  const likedByMe = Boolean(comment.likedByMe);

  const handleLikeClick = async () => {
    if (!onToggleLike || liking) return;
    setLiking(true);
    try {
      await onToggleLike(comment.id);
    } finally {
      setLiking(false);
    }
  };

  const handleReplySubmit = async () => {
    const trimmed = replyDraft.trim();
    if (!trimmed || !onReply || submittingReply) return;

    setSubmittingReply(true);
    try {
      const ok = await onReply(comment.id, trimmed);
      if (ok) {
        setReplyDraft("");
        setShowReplyBox(false);
        setRepliesExpanded(true);
      }
    } finally {
      setSubmittingReply(false);
    }
  };

  const handleSaveEdit = async () => {
    const trimmed = editDraft.trim();
    if (!trimmed || !onEdit || savingEdit) return;

    setSavingEdit(true);
    try {
      const ok = await onEdit(comment.id, trimmed);
      if (ok) {
        setEditing(false);
      }
    } finally {
      setSavingEdit(false);
    }
  };

  const handleDeleteClick = async () => {
    if (!onDelete || deleting) return;
    setDeleting(true);
    try {
      await onDelete(comment.id);
    } finally {
      setDeleting(false);
    }
  };

  const hasActions = Boolean(onToggleLike || onReply || (isOwner && (onEdit || onDelete)));

  return (
    <div className={depth > 0 ? "rounded-xl border border-[#252529] bg-[#101012] p-3" : "rounded-xl border border-[#252529] bg-[#151518] p-3.5 sm:p-4"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[#252529] bg-[#080808] text-[10px] font-bold text-[#FF3B78]">
            {comment.author?.charAt(0)?.toUpperCase() || "U"}
          </span>
          <span className="font-semibold text-[#F5F5F5]">{comment.author}</span>
          {comment.authorUsername && (
            <span className="text-xs text-[#55555C]">
              @{comment.authorUsername}
            </span>
          )}
          <span className="text-[#55555C]">·</span>
          <span className="text-xs text-[#55555C]">
            {comment.time || formatRelativeTime(comment.createdAt)}
          </span>
          {comment.updatedAt && (
            <span className="text-[11px] text-[#55555C]">(edited)</span>
          )}
        </div>
      </div>

      {editing ? (
        <div className="mt-3">
          <textarea
            value={editDraft}
            onChange={(event) => setEditDraft(event.target.value)}
            rows={3}
            className="w-full resize-none rounded-lg border border-[#252529] bg-[#080808] px-3 py-2 text-sm text-[#F5F5F5] outline-none transition focus:border-[#FF3B78] focus:ring-2 focus:ring-[#FF3B78]/20"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                setEditDraft(comment.content || "");
              }}
              disabled={savingEdit}
              className="rounded-full border border-[#252529] px-3 py-1 text-xs font-medium text-[#85858C] transition hover:text-[#F5F5F5]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveEdit}
              disabled={!editDraft.trim() || savingEdit}
              className="rounded-full bg-[#FF3B78] px-3.5 py-1 text-xs font-semibold text-white transition hover:bg-[#e0336a] disabled:opacity-50"
            >
              {savingEdit ? "Saving..." : "Save"}
            </button>
          </div>
        </div>
      ) : (
        <p className="mt-2.5 whitespace-pre-line text-sm leading-6 text-[#85858C]">
          {comment.content}
        </p>
      )}

      {hasActions && !editing && (
        <div className="mt-3 flex flex-wrap items-center gap-2 pt-1 text-xs">
          {onToggleLike && (
            <button
              type="button"
              onClick={handleLikeClick}
              disabled={liking}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 font-semibold transition disabled:opacity-50 ${
                likedByMe
                  ? "border-[#FF3B78] bg-[#FF3B78]/15 text-[#FF3B78]"
                  : "border-[#252529] bg-[#080808] text-[#85858C] hover:border-[#FF3B78]/50 hover:text-[#FF3B78]"
              }`}
            >
              <span aria-hidden>{likedByMe ? "♥" : "♡"}</span>
              <span>{likesCount}</span>
            </button>
          )}

          {onReply && (
            <button
              type="button"
              onClick={() => setShowReplyBox((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-full border border-[#252529] bg-[#080808] px-3 py-1 font-medium text-[#85858C] transition hover:border-[#FF3B78]/50 hover:text-[#FF3B78]"
            >
              Reply
            </button>
          )}

          {childReplies.length > 0 && (
            <button
              type="button"
              onClick={() => setRepliesExpanded((prev) => !prev)}
              className="inline-flex items-center gap-1 px-2 py-1 font-medium text-[#85858C] transition hover:text-[#F5F5F5]"
            >
              {repliesExpanded
                ? `Hide ${childReplies.length} ${childReplies.length === 1 ? "reply" : "replies"}`
                : `Show ${childReplies.length} ${childReplies.length === 1 ? "reply" : "replies"}`}
            </button>
          )}

          {isOwner && onEdit && (
            <button
              type="button"
              onClick={() => {
                setEditDraft(comment.content || "");
                setEditing(true);
              }}
              className="ml-auto px-2 py-1 font-medium text-[#85858C] transition hover:text-[#F5F5F5]"
            >
              Edit
            </button>
          )}

          {isOwner && onDelete && (
            <button
              type="button"
              onClick={handleDeleteClick}
              disabled={deleting}
              className="px-2 py-1 font-medium text-[#85858C] transition hover:text-red-400 disabled:opacity-50"
            >
              {deleting ? "Deleting..." : "Delete"}
            </button>
          )}
        </div>
      )}

      {showReplyBox && onReply && (
        <div className="mt-3 rounded-lg border border-[#252529] bg-[#080808] p-3">
          <textarea
            value={replyDraft}
            onChange={(event) => setReplyDraft(event.target.value)}
            rows={3}
            placeholder={`Reply to ${comment.author}…`}
            className="w-full resize-none bg-transparent text-sm text-[#F5F5F5] outline-none placeholder:text-[#55555C]"
          />
          <div className="mt-2 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowReplyBox(false);
                setReplyDraft("");
              }}
              disabled={submittingReply}
              className="rounded-full border border-[#252529] px-3 py-1 text-xs font-medium text-[#85858C] transition hover:text-[#F5F5F5]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleReplySubmit}
              disabled={!replyDraft.trim() || submittingReply}
              className="rounded-full bg-[#FF3B78] px-3.5 py-1 text-xs font-semibold text-white transition hover:bg-[#e0336a] disabled:opacity-50"
            >
              {submittingReply ? "Replying..." : "Reply"}
            </button>
          </div>
        </div>
      )}

      {repliesExpanded && childReplies.length > 0 && (
        <div className="mt-4 ml-2 flex flex-col gap-3 border-l border-[#252529] pl-3 sm:ml-5 sm:pl-5">
          {childReplies.map((reply) => (
            <CommentRow
              key={`comment-reply-${reply.id}`}
              comment={reply}
              replies={reply.children || []}
              currentUserId={currentUserId}
              onReply={onReply}
              onToggleLike={onToggleLike}
              onEdit={onEdit}
              onDelete={onDelete}
              depth={depth + 1}
            />
          ))}
        </div>
      )}
    </div>
  );
}
