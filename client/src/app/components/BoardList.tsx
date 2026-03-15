// ------------------------------------------------------------------
// Board List — uses real workspaces from useSidebarData (not mock data)
// ------------------------------------------------------------------
import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Star, Clock, Plus, LayoutGrid, Users } from "lucide-react";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Button } from "./ui/button";
import { useBoardContext, type Member, type Board } from "../context/BoardContext";
import { useSidebarData } from "../hooks/useSidebarData";
import { CreateBoardModal } from "./CreateBoardModal";
import { InviteMembersModal } from "./InviteMembersModal";

export function BoardList() {
  const { boards, toggleStar, isLoadingBoards } = useBoardContext();
  const navigate = useNavigate();
  const { workspaces, recentBoards, isLoading: wsLoading, refresh } = useSidebarData();

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [defaultWorkspaceId, setDefaultWorkspaceId] = useState<string>("");
  const [inviteTarget, setInviteTarget] = useState<{ boardId: string; boardName: string; memberIds: string[]; isWorkspace?: boolean } | null>(null);

  const starredBoards = boards.filter((b) => b.starred);

  const handleCreateBoard = (workspaceId: string) => {
    setDefaultWorkspaceId(workspaceId);
    setIsCreateModalOpen(true);
  };

  const handleBoardClick = (boardId: string) => {
    navigate(`/board/${boardId}`);
  };

  if (isLoadingBoards) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#0f0f23]">
        <div className="text-white/40 text-sm">Loading boards…</div>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto bg-[#0f0f23]">
      <div className="max-w-5xl mx-auto px-6 py-8 space-y-8">
        <div>
          <h1 className="text-white text-[22px]">Boards</h1>
          <p className="text-white/40 text-[14px] mt-1">
            Manage your projects and collaborate with your team
          </p>
        </div>

        {starredBoards.length > 0 && (
          <section>
            <div className="flex items-center gap-2 mb-4">
              <Star className="w-4 h-4 text-yellow-400" />
              <h2 className="text-white/70 text-[14px]">Starred boards</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {starredBoards.map((board) => (
                <BoardCard
                  key={board.id}
                  board={board}
                  onClick={() => handleBoardClick(board.id)}
                  onToggleStar={() => toggleStar(board.id)}
                />
              ))}
            </div>
          </section>
        )}

        {recentBoards.length > 0 && (
          <section>
            <div className="flex items-center gap-2 mb-4">
              <Clock className="w-4 h-4 text-white/40" />
              <h2 className="text-white/70 text-[14px]">Recently viewed</h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {recentBoards.map((board) => (
                <BoardCard
                  key={board._id}
                  board={{ id: board._id, title: board.title, background: board.background, starred: board.starred, members: [] }}
                  onClick={() => handleBoardClick(board._id)}
                  onToggleStar={() => toggleStar(board._id)}
                />
              ))}
            </div>
          </section>
        )}

        {/* Workspace sections — real data */}
        {!wsLoading && workspaces.map((ws) => {
          const wsBoards = boards.filter((b) => b.workspace === ws._id);
          const totalMembers = ws.members?.length ?? 0;

          return (
            <section key={ws._id}>
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <span className="text-lg">{ws.icon}</span>
                  <h2 className="text-white/70 text-[14px]">{ws.name}</h2>
                </div>
                <div className="flex gap-2">
                  <Button variant="ghost" size="sm" className="text-white/40 hover:text-white hover:bg-white/10 text-[12px] h-7 gap-1">
                    <LayoutGrid className="w-3 h-3" /> Boards
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setInviteTarget({ boardId: ws._id, boardName: ws.name, memberIds: ws.members?.map(m => m._id) ?? [], isWorkspace: true })}
                    className="text-white/40 hover:text-white hover:bg-white/10 text-[12px] h-7 gap-1"
                  >
                    <Users className="w-3 h-3" />
                    Members ({totalMembers})
                  </Button>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {wsBoards.map((board) => (
                  <BoardCard
                    key={board.id}
                    board={board}
                    onClick={() => handleBoardClick(board.id)}
                    onToggleStar={() => toggleStar(board.id)}
                  />
                ))}
                <button
                  onClick={() => handleCreateBoard(ws._id)}
                  className="h-24 rounded-xl border-2 border-dashed border-white/10 hover:border-white/20 flex items-center justify-center gap-2 text-white/30 hover:text-white/50 transition-colors text-[13px]"
                >
                  <Plus className="w-4 h-4" />
                  Create new board
                </button>
              </div>
            </section>
          );
        })}
      </div>

      <CreateBoardModal
        open={isCreateModalOpen}
        onClose={() => setIsCreateModalOpen(false)}
        defaultWorkspaceId={defaultWorkspaceId}
        workspaces={workspaces}
        onSuccess={() => { setIsCreateModalOpen(false); refresh(); }}
      />

      {inviteTarget && (
        <InviteMembersModal
          open={!!inviteTarget}
          onClose={() => setInviteTarget(null)}
          targetId={inviteTarget.boardId}
          targetType={inviteTarget.isWorkspace ? "workspace" : "board"}
          targetName={inviteTarget.boardName}
          existingMemberIds={inviteTarget.memberIds}
          onSuccess={refresh}
        />
      )}
    </div>
  );
}

// FIX: BoardCardProps uses BoardContext Member[], not string[]
interface BoardCardProps {
  board: Pick<Board, "id" | "title" | "background" | "starred" | "members">;
  onClick: () => void;
  onToggleStar: () => void;
}

function BoardCard({ board, onClick, onToggleStar }: BoardCardProps) {
  return (
    <div
      onClick={onClick}
      className="group relative h-24 rounded-xl overflow-hidden cursor-pointer transition-all hover:ring-2 hover:ring-indigo-500/50 hover:scale-[1.02]"
    >
      <div
        className="absolute inset-0"
        style={{ backgroundImage: `url(${board.background})`, backgroundSize: "cover", backgroundPosition: "center" }}
      />
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/20" />

      <div className="relative z-10 h-full flex flex-col justify-between p-3">
        <div className="flex items-start justify-between">
          <h3 className="text-white text-[13px] pr-6 line-clamp-2">{board.title}</h3>
          <button
            onClick={(e) => { e.stopPropagation(); onToggleStar(); }}
            className="opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
            aria-label={board.starred ? "Unstar" : "Star"}
          >
            <Star className={`w-4 h-4 ${board.starred ? "fill-yellow-400 text-yellow-400" : "text-white/60 hover:text-yellow-400"}`} />
          </button>
        </div>

        <div className="flex items-center justify-between">
          <div className="flex -space-x-1">
            {board.members.slice(0, 3).map((member: Member) => (
              <Avatar key={member._id} className="w-5 h-5 border border-black/50">
                <AvatarFallback
                  className="text-[8px] text-white"
                  style={{ backgroundColor: member.color ?? "#6366f1" }}
                >
                  {member.initials}
                </AvatarFallback>
              </Avatar>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
