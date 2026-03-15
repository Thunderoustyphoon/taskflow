// ------------------------------------------------------------------
// CardComments — with real-time socket sync
// ISSUE-03 FIX: subscribe to card:commented / card:commentDeleted
// socket events so comments from other users appear live without
// requiring the modal to be closed and reopened.
// ------------------------------------------------------------------
import React, { useState, useEffect, useCallback, useRef } from "react";
import { MessageSquare, Send, Trash2, Loader2, Pencil, Check, X } from "lucide-react";
import { Button } from "./ui/button";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Textarea } from "./ui/textarea";
import { cardApi, type CommentResponse } from "../services/api";
import { getSocket } from "../services/socket";
import { useBoardContext } from "../context/BoardContext";
import { toast } from "sonner";

interface CardCommentsProps {
  cardId: string;
  currentUserId: string;
}

export function CardComments({ cardId, currentUserId }: CardCommentsProps) {
  const { userRole } = useBoardContext();
  const isAdmin = userRole === "admin";

  const [comments, setComments] = useState<CommentResponse[]>([]);
  const [newComment, setNewComment] = useState("");
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editContent, setEditContent] = useState("");

  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const listRef   = useRef<HTMLDivElement>(null);

  const loadComments = useCallback(async () => {
    try {
      setLoading(true);
      const page = await cardApi.getComments(cardId);
      // Initial load returns most-recent 50 comments in chronological order.
      // nextCursor is the createdAt of the oldest one — used to load earlier ones.
      setComments(page.comments);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch {
      toast.error("Failed to load comments");
    } finally {
      setLoading(false);
    }
  }, [cardId]);

  const loadMoreComments = async () => {
    if (!nextCursor || loadingMore) return;
    // Remember scroll position before prepending so the view doesn't jump
    const list = listRef.current;
    const prevScrollHeight = list?.scrollHeight ?? 0;
    setLoadingMore(true);
    try {
      const page = await cardApi.getComments(cardId, nextCursor);
      setComments((prev) => {
        const ids = new Set(prev.map((c) => c._id));
        // Prepend older comments before the existing ones
        return [...page.comments.filter((c) => !ids.has(c._id)), ...prev];
      });
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
      // Restore scroll position so the user stays at the same place
      requestAnimationFrame(() => {
        if (list) list.scrollTop = list.scrollHeight - prevScrollHeight;
      });
    } catch {
      toast.error("Failed to load more comments");
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => { loadComments(); }, [loadComments]);

  // ISSUE-03 FIX: real-time socket sync — listen for comments from other users
  useEffect(() => {
    const socket = getSocket();

    const onCommentAdded = (p: { cardId: string; comment: CommentResponse }) => {
      if (p.cardId !== cardId) return;
      setComments((prev) => {
        // Dedup — our own optimistic add already appended it
        if (prev.some((c) => c._id === p.comment._id)) return prev;
        return [...prev, p.comment];
      });
    };

    const onCommentUpdated = (p: { cardId: string; comment: CommentResponse }) => {
      if (p.cardId !== cardId) return;
      setComments((prev) => prev.map((c) => c._id === p.comment._id ? p.comment : c));
    };

    const onCommentDeleted = (p: { cardId: string; commentId: string }) => {
      if (p.cardId !== cardId) return;
      setComments((prev) => prev.filter((c) => c._id !== p.commentId));
    };

    socket.on("card:commented",      onCommentAdded);
    socket.on("card:commentUpdated", onCommentUpdated);
    socket.on("card:commentDeleted", onCommentDeleted);

    return () => {
      socket.off("card:commented",      onCommentAdded);
      socket.off("card:commentUpdated", onCommentUpdated);
      socket.off("card:commentDeleted", onCommentDeleted);
    };
  }, [cardId]);

  const handleAddComment = async () => {
    if (!newComment.trim() || submitting) return;
    try {
      setSubmitting(true);
      const comment = await cardApi.addComment(cardId, newComment.trim());
      // Optimistically add — socket dedup guard prevents double-add
      setComments((prev) => {
        if (prev.some((c) => c._id === comment._id)) return prev;
        return [...prev, comment];
      });
      setNewComment("");
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth" }), 50);
    } catch {
      toast.error("Failed to add comment");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    try {
      await cardApi.deleteComment(cardId, commentId);
      setComments((prev) => prev.filter((c) => c._id !== commentId));
    } catch {
      toast.error("Failed to delete comment");
    }
  };

  const startEdit = (comment: CommentResponse) => {
    setEditingId(comment._id);
    setEditContent(comment.content);
  };

  const cancelEdit = () => { setEditingId(null); setEditContent(""); };

  const submitEdit = async (commentId: string) => {
    const trimmed = editContent.trim();
    if (!trimmed) return;
    try {
      const updated = await cardApi.updateComment(cardId, commentId, trimmed);
      setComments((prev) => prev.map((c) => c._id === commentId ? updated : c));
      setEditingId(null);
    } catch {
      toast.error("Failed to update comment");
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 text-white">
        <MessageSquare className="w-4 h-4" />
        <h3 className="text-sm font-medium">Comments</h3>
        <span className="text-[12px] text-white/50">{comments.length}</span>
      </div>

      {loading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="w-4 h-4 animate-spin text-white/50" />
        </div>
      ) : comments.length > 0 ? (
        <div ref={listRef} className="space-y-3 max-h-72 overflow-y-auto pr-1">
          {/* Load earlier comments — sits at the top so the user scrolls up to find it */}
          {hasMore && (
            <button
              onClick={loadMoreComments}
              disabled={loadingMore}
              className="w-full text-[12px] text-white/40 hover:text-white/60 hover:bg-white/5 rounded py-1.5 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              {loadingMore ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
              {loadingMore ? "Loading…" : "Load earlier comments"}
            </button>
          )}
          {comments.map((comment) => {
            const user = comment.user;
            const isOwner = user?._id === currentUserId;
            const canEdit   = isOwner;
            const canDelete = isOwner || isAdmin;
            const isEditing = editingId === comment._id;

            return (
              <div key={comment._id} className="flex gap-3 p-3 rounded-lg bg-white/5 group">
                <Avatar className="w-6 h-6 flex-shrink-0 mt-0.5">
                  <AvatarFallback className="text-[8px] text-white" style={{ backgroundColor: user?.color || "#4f46e5" }}>
                    {user?.initials || "?"}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center gap-2">
                      <p className="text-[12px] font-medium text-white">{user?.name || "Unknown"}</p>
                      <p className="text-[11px] text-white/40">
                        {new Date(comment.createdAt).toLocaleString()}
                        {comment.editedAt && <span className="ml-1 italic">(edited)</span>}
                      </p>
                    </div>
                    <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                      {canEdit && !isEditing && (
                        <button onClick={() => startEdit(comment)} className="p-1 rounded text-white/30 hover:text-white/70 hover:bg-white/10 transition-colors" title="Edit">
                          <Pencil className="w-3 h-3" />
                        </button>
                      )}
                      {canDelete && (
                        <button onClick={() => handleDeleteComment(comment._id)} className="p-1 rounded text-white/30 hover:text-red-400 hover:bg-red-500/10 transition-colors" title={isAdmin && !isOwner ? "Delete (admin)" : "Delete"}>
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="space-y-1.5">
                      <Textarea
                        autoFocus
                        value={editContent}
                        onChange={(e) => setEditContent(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void submitEdit(comment._id); }
                          if (e.key === "Escape") cancelEdit();
                        }}
                        className="min-h-[60px] text-[13px] bg-white/10 border-white/20 text-white placeholder:text-white/40 resize-none"
                      />
                      <div className="flex gap-1.5">
                        <Button size="sm" onClick={() => void submitEdit(comment._id)} className="h-6 px-2 text-[11px] bg-indigo-600 hover:bg-indigo-700 text-white gap-1">
                          <Check className="w-3 h-3" /> Save
                        </Button>
                        <Button size="sm" variant="ghost" onClick={cancelEdit} className="h-6 px-2 text-[11px] text-white/50 hover:text-white gap-1">
                          <X className="w-3 h-3" /> Cancel
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-[13px] text-white/80 break-words whitespace-pre-wrap">{comment.content}</p>
                  )}
                </div>
              </div>
            );
          })}
          <div ref={bottomRef} />
        </div>
      ) : (
        <p className="text-[12px] text-white/40">No comments yet. Be the first to comment.</p>
      )}

      <div className="flex gap-2">
        <Textarea
          value={newComment}
          onChange={(e) => setNewComment(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !submitting) {
              e.preventDefault();
              void handleAddComment();
            }
          }}
          placeholder="Add a comment… (Enter to send, Shift+Enter for new line)"
          className="min-h-[60px] text-[13px] bg-white/10 border-white/20 text-white placeholder:text-white/40 resize-none"
        />
        <Button
          onClick={() => void handleAddComment()}
          disabled={submitting || !newComment.trim()}
          size="sm"
          className="bg-indigo-600 hover:bg-indigo-700 text-white self-end"
        >
          {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        </Button>
      </div>
    </div>
  );
}
