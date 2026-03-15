import React, { useState, useEffect, useCallback } from "react";
import { Clock, Loader2, ChevronDown } from "lucide-react";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { activityApi, type ActivityResponse } from "../services/api";
import { toast } from "sonner";

interface ActivityLogProps {
  cardId?: string;
  boardId?: string;
}

export function ActivityLog({ cardId, boardId }: ActivityLogProps) {
  const [activities, setActivities] = useState<ActivityResponse[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);

  const loadActivities = useCallback(async () => {
    if (!cardId && !boardId) return;
    try {
      setLoading(true);
      const page = cardId
        ? await activityApi.getCardActivities(cardId)
        : await activityApi.getBoardActivities(boardId!);
      setActivities(page.activities || []);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch {
      toast.error("Failed to load activity");
    } finally {
      setLoading(false);
    }
  }, [cardId, boardId]);

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return;
    try {
      setLoadingMore(true);
      const page = cardId
        ? await activityApi.getCardActivities(cardId, 50, nextCursor)
        : await activityApi.getBoardActivities(boardId!, 50, nextCursor);
      setActivities((prev) => [...prev, ...(page.activities || [])]);
      setNextCursor(page.nextCursor);
      setHasMore(page.hasMore);
    } catch {
      toast.error("Failed to load more activity");
    } finally {
      setLoadingMore(false);
    }
  };

  useEffect(() => {
    loadActivities();
  }, [loadActivities]);

  const typeColor: Record<ActivityResponse["type"], string> = {
    create: "text-emerald-400",
    update: "text-blue-400",
    delete: "text-red-400",
    move: "text-yellow-400",
    comment: "text-indigo-400",
  };

  const typeLabel: Record<ActivityResponse["type"], string> = {
    create: "Created",
    update: "Updated",
    delete: "Deleted",
    move: "Moved",
    comment: "Commented",
  };

  if (loading) {
    return (
      <div className="flex justify-center py-4">
        <Loader2 className="w-4 h-4 animate-spin text-white/50" />
      </div>
    );
  }

  if (activities.length === 0) {
    return (
      <div className="flex items-center gap-2 py-4 text-white/40 text-[12px]">
        <Clock className="w-4 h-4" />
        No activity yet
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2 text-white">
        <Clock className="w-4 h-4" />
        <h3 className="text-sm font-medium">Activity</h3>
      </div>

      <div className="space-y-2 max-h-64 overflow-y-auto">
        {activities.map((activity) => {
          const user = activity.user;
          return (
            <div key={activity._id} className="flex gap-3 text-[12px] p-2 rounded hover:bg-white/5">
              <Avatar className="w-6 h-6 flex-shrink-0">
                <AvatarFallback
                  className="text-[8px] text-white"
                  style={{ backgroundColor: user?.color || "#4f46e5" }}
                >
                  {user?.initials || "?"}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1">
                <p className="text-white/80">
                  <span className="font-medium">{user?.name || "Unknown"}</span>
                  <span className="text-white/50"> {activity.action}</span>
                </p>
                <p className="text-white/40 text-[11px]">
                  {new Date(activity.createdAt).toLocaleString()}
                </p>
              </div>
              <span className={`text-[11px] font-medium whitespace-nowrap ${typeColor[activity.type]}`}>
                {typeLabel[activity.type]}
              </span>
            </div>
          );
        })}

        {hasMore && (
          <button
            onClick={loadMore}
            disabled={loadingMore}
            className="w-full flex items-center justify-center gap-2 py-2 text-[12px] text-white/40 hover:text-white/60 hover:bg-white/5 rounded transition-colors disabled:opacity-50"
          >
            {loadingMore
              ? <Loader2 className="w-3 h-3 animate-spin" />
              : <ChevronDown className="w-3 h-3" />
            }
            {loadingMore ? "Loading…" : "Load more"}
          </button>
        )}
      </div>
    </div>
  );
}
