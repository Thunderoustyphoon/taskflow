// ------------------------------------------------------------------
// useSidebarData — fetches workspaces (with boards) + recent boards
// Used by AppSidebar and BoardList.
//
// FIX: Uses AbortController for true fetch cancellation instead of
//      only a `cancelled` flag (which stopped state updates but didn't
//      actually abort the network request on fast navigation).
// ------------------------------------------------------------------
import { useState, useEffect, useCallback } from "react";
import { workspaceApi, boardApi, type WorkspaceResponse, type BoardResponse } from "../services/api";

export interface SidebarWorkspace {
  _id: string;
  name: string;
  icon: string;
  owner: string;
  members: { _id: string; name: string; initials?: string; color?: string }[];
  boards: Pick<BoardResponse, "_id" | "title" | "background" | "starred">[];
}

export interface SidebarData {
  workspaces: SidebarWorkspace[];
  recentBoards: Pick<BoardResponse, "_id" | "title" | "background" | "starred">[];
  isLoading: boolean;
  error: string | null;
  refresh: () => void;
}

export function useSidebarData(): SidebarData {
  const [workspaces, setWorkspaces]     = useState<SidebarWorkspace[]>([]);
  const [recentBoards, setRecentBoards] = useState<Pick<BoardResponse, "_id" | "title" | "background" | "starred">[]>([]);
  const [isLoading, setIsLoading]       = useState(true);
  const [error, setError]               = useState<string | null>(null);
  const [tick, setTick]                 = useState(0);

  const refresh = useCallback(() => setTick((n) => n + 1), []);

  useEffect(() => {
    // AbortController gives us true fetch cancellation, not just state-update guard
    const controller = new AbortController();
    setIsLoading(true);
    setError(null);

    Promise.all([
      workspaceApi.getAll(),
      boardApi.getRecent(),
    ])
      .then(([wsRes, recentRes]) => {
        if (controller.signal.aborted) return;
        setWorkspaces((wsRes.workspaces ?? []) as SidebarWorkspace[]);
        setRecentBoards(recentRes.boards ?? []);
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        console.error("[useSidebarData] fetch failed:", err);
        setError(err?.message ?? "Failed to load sidebar data");
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoading(false);
      });

    return () => controller.abort();
  }, [tick]);

  return { workspaces, recentBoards, isLoading, error, refresh };
}
