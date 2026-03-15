// ------------------------------------------------------------------
// MemberPresence — shows which board members are currently online.
// Receives presence state from BoardContext / socket events.
// ------------------------------------------------------------------
import React from "react";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

interface PresenceMember {
  _id: string;
  name: string;
  initials?: string;
  color?: string;
  online?: boolean;
}

interface MemberPresenceProps {
  members: PresenceMember[];
  /** IDs of members currently active in the socket room */
  activeMemberIds?: Set<string>;
  maxVisible?: number;
}

export function MemberPresence({ members, activeMemberIds, maxVisible = 4 }: MemberPresenceProps) {
  // Sort: online-in-room first, then online, then offline
  const sorted = [...members].sort((a, b) => {
    const aActive = activeMemberIds?.has(a._id) ? 2 : a.online ? 1 : 0;
    const bActive = activeMemberIds?.has(b._id) ? 2 : b.online ? 1 : 0;
    return bActive - aActive;
  });

  const visible = sorted.slice(0, maxVisible);
  const overflow = sorted.length - maxVisible;

  return (
    <div className="flex items-center -space-x-2" role="list" aria-label="Board members">
      {visible.map((member) => {
        const isInRoom  = activeMemberIds?.has(member._id) ?? false;
        const isOnline  = member.online ?? false;
        const indicator = isInRoom ? "bg-emerald-400 animate-pulse" : isOnline ? "bg-blue-400" : "bg-white/20";
        const status    = isInRoom ? "viewing this board" : isOnline ? "online" : "offline";

        return (
          <Tooltip key={member._id}>
            <TooltipTrigger asChild>
              <div className="relative cursor-default" role="listitem">
                <Avatar className="w-7 h-7 border-2 border-[#1a1a2e] ring-0 transition-transform hover:scale-110 hover:z-10">
                  <AvatarFallback
                    className="text-[10px] text-white font-medium"
                    style={{ backgroundColor: member.color ?? "#6366f1" }}
                  >
                    {member.initials ?? member.name.slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                {/* Status dot */}
                <span
                  className={`absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full border-2 border-[#1a1a2e] ${indicator}`}
                  aria-hidden="true"
                />
              </div>
            </TooltipTrigger>
            <TooltipContent side="bottom" className="text-[12px]">
              <p className="font-medium">{member.name}</p>
              <p className="text-white/60 capitalize">{status}</p>
            </TooltipContent>
          </Tooltip>
        );
      })}

      {overflow > 0 && (
        <Tooltip>
          <TooltipTrigger asChild>
            <Avatar className="w-7 h-7 border-2 border-[#1a1a2e] cursor-default">
              <AvatarFallback className="text-[10px] bg-white/20 text-white font-medium">
                +{overflow}
              </AvatarFallback>
            </Avatar>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            <div className="space-y-1">
              {sorted.slice(maxVisible).map((m) => (
                <p key={m._id} className="text-[12px]">{m.name}</p>
              ))}
            </div>
          </TooltipContent>
        </Tooltip>
      )}
    </div>
  );
}
