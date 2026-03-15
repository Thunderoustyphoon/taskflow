import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Avatar, AvatarFallback } from "./ui/avatar";
import { Input } from "./ui/input";
import { LogOut, Settings, Save, X, Lock, Loader2 } from "lucide-react";
import { userApi } from "../services/api";
import { useAuthContext } from "../context/AuthContext";
import type { AuthUser } from "../context/AuthContext";
import { toast } from "sonner";

interface UserProfileModalProps {
  open: boolean;
  onClose: () => void;
  user: AuthUser;
  onLogout: () => void;
}

export function UserProfileModal({ open, onClose, user, onLogout }: UserProfileModalProps) {
  const { updateUser } = useAuthContext();
  const [tab, setTab] = useState<"profile" | "password">("profile");
  const [isEditing, setIsEditing] = useState(false);
  const [name, setName] = useState(user.name);
  const [saving, setSaving] = useState(false);

  const [currentPw, setCurrentPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [confirmPw, setConfirmPw] = useState("");
  const [changingPw, setChangingPw] = useState(false);

  // FIX: call updateUser so Navbar avatar updates immediately after save
  const handleSaveProfile = async () => {
    if (!name.trim()) return;
    try {
      setSaving(true);
      await userApi.updateProfile({ name: name.trim() });
      const newInitials = name.trim().split(/\s+/).map(p => p[0]).join("").toUpperCase().slice(0, 2) || "?";
      updateUser({ name: name.trim(), initials: newInitials });
      toast.success("Profile updated");
      setIsEditing(false);
    } catch {
      toast.error("Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const handleChangePassword = async () => {
    if (newPw !== confirmPw) { toast.error("Passwords do not match"); return; }
    if (newPw.length < 8) { toast.error("Password must be at least 8 characters"); return; }
    try {
      setChangingPw(true);
      await userApi.changePassword(currentPw, newPw);
      toast.success("Password changed successfully");
      setCurrentPw(""); setNewPw(""); setConfirmPw("");
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to change password");
    } finally {
      setChangingPw(false);
    }
  };

  const cancelEdit = () => { setName(user.name); setIsEditing(false); };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => { if (!isOpen) { cancelEdit(); onClose(); } }}>
      <DialogContent className="bg-[#1a1a35] border-white/10 text-white max-w-sm">
        <DialogHeader>
          <DialogTitle className="text-white">Account</DialogTitle>
        </DialogHeader>

        {/* Avatar + name */}
        <div className="flex flex-col items-center gap-3 py-2">
          <Avatar className="w-20 h-20 ring-2 ring-indigo-500/40 ring-offset-2 ring-offset-[#1a1a35]">
            <AvatarFallback
              className="text-xl text-white"
              style={{ backgroundColor: user.color ?? "#6366f1" }}
            >
              {user.initials ?? user.name.slice(0, 2).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="text-center">
            {/* FIX: show live name from user prop (which AuthContext keeps fresh) */}
            <p className="text-white font-medium">{user.name}</p>
            <p className="text-white/40 text-[12px]">{user.email}</p>
            <div className="flex items-center justify-center gap-1.5 mt-1">
              <span className="w-2 h-2 rounded-full bg-emerald-400" />
              <span className="text-[11px] text-white/50">Online</span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex border-b border-white/10 mb-4">
          {(["profile", "password"] as const).map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`flex-1 py-2 text-[12px] capitalize transition-colors ${
                tab === t
                  ? "text-white border-b-2 border-indigo-500 -mb-px"
                  : "text-white/40 hover:text-white/70"
              }`}
            >
              {t === "profile" ? "Profile" : "Password"}
            </button>
          ))}
        </div>

        {tab === "profile" && (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-[11px] text-white/40 uppercase tracking-wider">Full Name</label>
              {isEditing ? (
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="bg-white/10 border-white/20 text-white text-[13px]"
                  onKeyDown={(e) => { if (e.key === "Enter") handleSaveProfile(); if (e.key === "Escape") cancelEdit(); }}
                  autoFocus
                />
              ) : (
                <p className="text-[14px] text-white px-1">{user.name}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-[11px] text-white/40 uppercase tracking-wider">Email</label>
              <p className="text-[13px] text-white/60 px-1">{user.email}</p>
            </div>

            <div className="flex gap-2 pt-2">
              {isEditing ? (
                <>
                  <Button
                    onClick={handleSaveProfile}
                    disabled={saving || !name.trim()}
                    className="flex-1 bg-indigo-600 hover:bg-indigo-700 gap-2 text-[13px]"
                  >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Save
                  </Button>
                  <Button onClick={cancelEdit} variant="ghost" className="flex-1 text-white/60 hover:text-white text-[13px]">
                    <X className="w-4 h-4 mr-1" /> Cancel
                  </Button>
                </>
              ) : (
                <Button
                  onClick={() => setIsEditing(true)}
                  variant="ghost"
                  className="w-full justify-start gap-2 text-white/70 hover:text-white hover:bg-white/10 text-[13px]"
                >
                  <Settings className="w-4 h-4" /> Edit Profile
                </Button>
              )}
            </div>

            <div className="pt-2 border-t border-white/10">
              <Button
                onClick={onLogout}
                variant="ghost"
                className="w-full justify-start gap-2 text-red-400 hover:text-red-300 hover:bg-red-500/10 text-[13px]"
              >
                <LogOut className="w-4 h-4" /> Sign out
              </Button>
            </div>
          </div>
        )}

        {tab === "password" && (
          <div className="space-y-3">
            {[
              { label: "Current password", value: currentPw, set: setCurrentPw },
              { label: "New password",     value: newPw,     set: setNewPw },
              { label: "Confirm new",      value: confirmPw, set: setConfirmPw },
            ].map(({ label, value, set }) => (
              <div key={label} className="space-y-1">
                <label className="text-[11px] text-white/40 uppercase tracking-wider">{label}</label>
                <Input
                  type="password"
                  value={value}
                  onChange={(e) => set(e.target.value)}
                  className="bg-white/10 border-white/20 text-white text-[13px]"
                  placeholder="••••••••"
                />
              </div>
            ))}
            {newPw && confirmPw && newPw !== confirmPw && (
              <p className="text-[11px] text-red-400">Passwords do not match</p>
            )}
            <Button
              onClick={handleChangePassword}
              disabled={changingPw || !currentPw || !newPw || !confirmPw || newPw !== confirmPw}
              className="w-full bg-indigo-600 hover:bg-indigo-700 gap-2 mt-2 text-[13px] disabled:opacity-50"
            >
              {changingPw ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
              {changingPw ? "Changing…" : "Change Password"}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
