// ------------------------------------------------------------------
// SettingsModal — Full settings panel
// Tabs: Profile · Password · Workspaces · Notifications
// ------------------------------------------------------------------
import React, { useState, useEffect } from "react";
import {
  Dialog, DialogContent,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Avatar, AvatarFallback } from "./ui/avatar";
import {
  User, Lock, Building2, Bell, LogOut,
  Save, X, Loader2, Plus, Trash2, Users,
  Check, ChevronRight,
} from "lucide-react";
import { userApi, workspaceApi } from "../services/api";
import { useAuthContext } from "../context/AuthContext";
import { useSidebarData } from "../hooks/useSidebarData";
import { InviteMembersModal } from "./InviteMembersModal";
import { toast } from "sonner";

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
  onLogout: () => void;
  defaultTab?: Tab;
}

type Tab = "profile" | "password" | "workspaces" | "notifications";

const TABS: { id: Tab; label: string; icon: React.ReactNode }[] = [
  { id: "profile",       label: "Profile",       icon: <User className="w-4 h-4" /> },
  { id: "password",      label: "Password",      icon: <Lock className="w-4 h-4" /> },
  { id: "workspaces",    label: "Workspaces",    icon: <Building2 className="w-4 h-4" /> },
  { id: "notifications", label: "Notifications", icon: <Bell className="w-4 h-4" /> },
];

const ACCENT_COLORS = [
  "#6366f1","#8b5cf6","#ec4899","#ef4444",
  "#f97316","#eab308","#22c55e","#14b8a6","#3b82f6",
];

export function SettingsModal({ open, onClose, onLogout, defaultTab = "profile" }: SettingsModalProps) {
  const { user } = useAuthContext();
  const [tab, setTab] = useState<Tab>(defaultTab);

  useEffect(() => { if (open) setTab(defaultTab); }, [open, defaultTab]);

  if (!user) return null;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="bg-[#13132b] border-white/10 text-white p-0 max-w-2xl w-full overflow-hidden gap-0 max-h-[85vh]">
        <div className="flex h-full">
          {/* Sidebar nav */}
          <nav className="w-48 shrink-0 border-r border-white/8 bg-[#0f0f23] flex flex-col py-4">
            <div className="px-4 mb-4">
              <p className="text-[11px] text-white/30 uppercase tracking-wider">Settings</p>
            </div>
            <div className="flex-1 space-y-0.5 px-2">
              {TABS.map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] transition-colors text-left ${
                    tab === t.id
                      ? "bg-indigo-500/20 text-indigo-300"
                      : "text-white/50 hover:text-white/80 hover:bg-white/5"
                  }`}
                >
                  {t.icon}
                  {t.label}
                </button>
              ))}
            </div>
            <div className="px-2 pt-3 border-t border-white/8 mt-3">
              <button
                onClick={onLogout}
                className="w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13px] text-red-400 hover:text-red-300 hover:bg-red-500/10 transition-colors text-left"
              >
                <LogOut className="w-4 h-4" />
                Sign out
              </button>
            </div>
          </nav>

          {/* Content area */}
          <div className="flex-1 overflow-y-auto">
            {/* Close button */}
            <button
              onClick={onClose}
              className="absolute top-3 right-3 text-white/30 hover:text-white/70 transition-colors p-1 rounded-md hover:bg-white/10 z-10"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="p-6">
              {tab === "profile"       && <ProfileTab user={user} />}
              {tab === "password"      && <PasswordTab />}
              {tab === "workspaces"    && <WorkspacesTab />}
              {tab === "notifications" && <NotificationsTab />}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ── Profile Tab ───────────────────────────────────────────────────
function ProfileTab({ user }: { user: { _id: string; name: string; email: string; initials?: string; color?: string } }) {
  const { updateUser } = useAuthContext();
  const [name, setName]     = useState(user.name);
  const [color, setColor]   = useState(user.color ?? "#6366f1");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved]   = useState(false);

  const handleSave = async () => {
    if (!name.trim()) return;
    setSaving(true);
    try {
      await userApi.updateProfile({ name: name.trim(), color });
      // Update AuthContext so Navbar avatar + sidebar reflect changes instantly
      const newInitials = name.trim().split(/\s+/).map(p => p[0]).join("").toUpperCase().slice(0, 2) || "?";
      updateUser({ name: name.trim(), color, initials: newInitials });
      setSaved(true);
      toast.success("Profile updated");
      setTimeout(() => setSaved(false), 2000);
    } catch {
      toast.error("Failed to update profile");
    } finally {
      setSaving(false);
    }
  };

  const initials = name.trim().split(/\s+/).map(p => p[0]).join("").toUpperCase().slice(0, 2) || "?";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[16px] font-medium text-white">Profile</h2>
        <p className="text-[13px] text-white/40 mt-0.5">Manage your personal information</p>
      </div>

      {/* Avatar preview */}
      <div className="flex items-center gap-4 p-4 bg-white/4 rounded-xl border border-white/8">
        <Avatar className="w-16 h-16 ring-2 ring-offset-2 ring-offset-[#13132b]" style={{ "--tw-ring-color": color } as React.CSSProperties}>
          <AvatarFallback className="text-lg text-white font-medium" style={{ backgroundColor: color }}>
            {initials}
          </AvatarFallback>
        </Avatar>
        <div>
          <p className="text-white font-medium">{name || "Your Name"}</p>
          <p className="text-white/40 text-[13px]">{user.email}</p>
        </div>
      </div>

      {/* Name */}
      <div className="space-y-1.5">
        <label className="text-[12px] text-white/50 uppercase tracking-wider">Full Name</label>
        <Input
          value={name}
          onChange={e => setName(e.target.value)}
          className="bg-white/8 border-white/12 text-white focus:border-indigo-500 focus:ring-indigo-500/20 placeholder:text-white/20"
          placeholder="Your full name"
        />
      </div>

      {/* Email (read-only) */}
      <div className="space-y-1.5">
        <label className="text-[12px] text-white/50 uppercase tracking-wider">Email</label>
        <div className="px-3 py-2.5 rounded-md bg-white/4 border border-white/8 text-white/40 text-[13px]">
          {user.email}
        </div>
        <p className="text-[11px] text-white/25">Email cannot be changed</p>
      </div>

      {/* Accent color */}
      <div className="space-y-2">
        <label className="text-[12px] text-white/50 uppercase tracking-wider">Avatar Color</label>
        <div className="flex gap-2 flex-wrap">
          {ACCENT_COLORS.map(c => (
            <button
              key={c}
              onClick={() => setColor(c)}
              className="w-8 h-8 rounded-full transition-all hover:scale-110 relative"
              style={{ backgroundColor: c }}
            >
              {color === c && (
                <Check className="w-4 h-4 text-white absolute inset-0 m-auto" />
              )}
            </button>
          ))}
        </div>
      </div>

      <Button
        onClick={handleSave}
        disabled={saving || !name.trim()}
        className="bg-indigo-600 hover:bg-indigo-700 gap-2 disabled:opacity-50"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
        {saving ? "Saving…" : saved ? "Saved!" : "Save Changes"}
      </Button>
    </div>
  );
}

// ── Password Tab ──────────────────────────────────────────────────
function PasswordTab() {
  const [current, setCurrent]   = useState("");
  const [next, setNext]         = useState("");
  const [confirm, setConfirm]   = useState("");
  const [saving, setSaving]     = useState(false);

  const mismatch = next && confirm && next !== confirm;
  const tooShort = next && next.length < 8;

  const handleSave = async () => {
    if (!current || !next || !confirm) return;
    if (mismatch || tooShort) return;
    setSaving(true);
    try {
      await userApi.changePassword(current, next);
      toast.success("Password changed — please log in again on other devices");
      setCurrent(""); setNext(""); setConfirm("");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to change password";
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[16px] font-medium text-white">Password</h2>
        <p className="text-[13px] text-white/40 mt-0.5">Update your account password</p>
      </div>

      <div className="space-y-4">
        <div className="space-y-1.5">
          <label className="text-[12px] text-white/50 uppercase tracking-wider">Current Password</label>
          <Input type="password" value={current} onChange={e => setCurrent(e.target.value)}
            className="bg-white/8 border-white/12 text-white focus:border-indigo-500 placeholder:text-white/20"
            placeholder="••••••••" />
        </div>
        <div className="space-y-1.5">
          <label className="text-[12px] text-white/50 uppercase tracking-wider">New Password</label>
          <Input type="password" value={next} onChange={e => setNext(e.target.value)}
            className={`bg-white/8 border-white/12 text-white focus:border-indigo-500 placeholder:text-white/20 ${tooShort ? "border-red-500/50" : ""}`}
            placeholder="••••••••" />
          {tooShort && <p className="text-[11px] text-red-400">Must be at least 8 characters</p>}
        </div>
        <div className="space-y-1.5">
          <label className="text-[12px] text-white/50 uppercase tracking-wider">Confirm New Password</label>
          <Input type="password" value={confirm} onChange={e => setConfirm(e.target.value)}
            className={`bg-white/8 border-white/12 text-white focus:border-indigo-500 placeholder:text-white/20 ${mismatch ? "border-red-500/50" : ""}`}
            placeholder="••••••••" />
          {mismatch && <p className="text-[11px] text-red-400">Passwords do not match</p>}
        </div>
      </div>

      <Button
        onClick={handleSave}
        disabled={saving || !current || !next || !confirm || !!mismatch || !!tooShort}
        className="bg-indigo-600 hover:bg-indigo-700 gap-2 disabled:opacity-50"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Lock className="w-4 h-4" />}
        {saving ? "Changing…" : "Change Password"}
      </Button>
    </div>
  );
}

// ── Workspaces Tab ────────────────────────────────────────────────
function WorkspacesTab() {
  const { workspaces, refresh } = useSidebarData();
  const [creating, setCreating]         = useState(false);
  const [newName, setNewName]           = useState("");
  const [newIcon, setNewIcon]           = useState("🏢");
  const [submitting, setSubmitting]     = useState(false);
  const [inviteWsId, setInviteWsId]     = useState<string | null>(null);
  const [deletingId, setDeletingId]     = useState<string | null>(null);
  // confirmDeleteId: workspace waiting for a second click to confirm deletion.
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const ICONS = ["🏢","🚀","⚡","💡","🎯","🌟","🔥","💎","🛠","📋"];

  const handleCreate = async () => {
    if (!newName.trim()) return;
    setSubmitting(true);
    try {
      await workspaceApi.create({ name: newName.trim(), icon: newIcon });
      toast.success(`Workspace "${newName}" created`);
      setNewName(""); setCreating(false);
      refresh();
    } catch {
      toast.error("Failed to create workspace");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (wsId: string, wsName: string) => {
    // First click: arm the confirmation. Second click: execute.
    if (confirmDeleteId !== wsId) {
      setConfirmDeleteId(wsId);
      // Auto-disarm after 3 seconds if user doesn't confirm.
      setTimeout(() => setConfirmDeleteId((cur) => cur === wsId ? null : cur), 3000);
      return;
    }
    setConfirmDeleteId(null);
    setDeletingId(wsId);
    try {
      await workspaceApi.delete(wsId);
      toast.success(`Workspace "${wsName}" deleted`);
      refresh();
    } catch {
      toast.error("Failed to delete workspace");
    } finally {
      setDeletingId(null);
    }
  };

  const inviteWs = workspaces.find(w => w._id === inviteWsId);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-[16px] font-medium text-white">Workspaces</h2>
          <p className="text-[13px] text-white/40 mt-0.5">Manage your workspaces and members</p>
        </div>
        <Button
          size="sm"
          onClick={() => setCreating(true)}
          className="bg-indigo-600 hover:bg-indigo-700 gap-1.5 text-[12px]"
        >
          <Plus className="w-3.5 h-3.5" /> New
        </Button>
      </div>

      {/* Create form */}
      {creating && (
        <div className="p-4 bg-white/4 rounded-xl border border-white/10 space-y-3">
          <p className="text-[13px] text-white/70 font-medium">New Workspace</p>
          <div className="flex gap-2">
            {/* Icon picker */}
            <div className="flex gap-1 flex-wrap w-32 shrink-0">
              {ICONS.map(icon => (
                <button key={icon} onClick={() => setNewIcon(icon)}
                  className={`w-7 h-7 text-[14px] rounded flex items-center justify-center transition-colors ${newIcon === icon ? "bg-indigo-500/30 ring-1 ring-indigo-500" : "hover:bg-white/10"}`}>
                  {icon}
                </button>
              ))}
            </div>
            <div className="flex-1 space-y-2">
              <Input value={newName} onChange={e => setNewName(e.target.value)}
                onKeyDown={e => { if (e.key === "Enter") handleCreate(); if (e.key === "Escape") setCreating(false); }}
                placeholder="Workspace name"
                autoFocus
                className="bg-white/8 border-white/12 text-white placeholder:text-white/25 focus:border-indigo-500" />
              <div className="flex gap-2">
                <Button size="sm" onClick={handleCreate} disabled={submitting || !newName.trim()}
                  className="bg-indigo-600 hover:bg-indigo-700 text-[12px] disabled:opacity-50">
                  {submitting ? <Loader2 className="w-3 h-3 animate-spin" /> : "Create"}
                </Button>
                <Button size="sm" variant="ghost" onClick={() => { setCreating(false); setNewName(""); }}
                  className="text-white/40 hover:text-white text-[12px]">Cancel</Button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Workspace list */}
      <div className="space-y-2">
        {workspaces.length === 0 && !creating && (
          <div className="text-center py-10 text-white/25 text-[13px]">
            <Building2 className="w-8 h-8 mx-auto mb-3 opacity-30" />
            No workspaces yet. Create one to get started.
          </div>
        )}
        {workspaces.map(ws => (
          <div key={ws._id} className="flex items-center gap-3 p-3 rounded-xl bg-white/4 border border-white/8 group hover:border-white/12 transition-colors">
            <span className="text-xl">{ws.icon}</span>
            <div className="flex-1 min-w-0">
              <p className="text-[13px] text-white font-medium truncate">{ws.name}</p>
              <p className="text-[11px] text-white/30">{ws.members?.length ?? 0} member{ws.members?.length !== 1 ? "s" : ""}</p>
            </div>
            <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <Button size="sm" variant="ghost"
                onClick={() => setInviteWsId(ws._id)}
                className="text-white/40 hover:text-white hover:bg-white/10 h-7 w-7 p-0"
                title="Invite members">
                <Users className="w-3.5 h-3.5" />
              </Button>
              <Button size="sm" variant="ghost"
                onClick={() => handleDelete(ws._id, ws.name)}
                disabled={deletingId === ws._id}
                className={`h-7 w-7 p-0 transition-colors ${
                  confirmDeleteId === ws._id
                    ? "text-red-400 bg-red-500/20 hover:bg-red-500/30"
                    : "text-red-400/60 hover:text-red-400 hover:bg-red-500/10"
                }`}
                title={confirmDeleteId === ws._id ? "Click again to confirm delete" : "Delete workspace"}>
                {deletingId === ws._id
                  ? <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  : <Trash2 className={`w-3.5 h-3.5 ${confirmDeleteId === ws._id ? "scale-110" : ""}`} />}
              </Button>
            </div>
            <ChevronRight className="w-3.5 h-3.5 text-white/20 group-hover:text-white/40 transition-colors" />
          </div>
        ))}
      </div>

      {/* Invite to workspace modal */}
      {inviteWs && (
        <InviteMembersModal
          open={!!inviteWsId}
          onClose={() => setInviteWsId(null)}
          targetId={inviteWs._id}
          targetType="workspace"
          targetName={inviteWs.name}
          existingMemberIds={inviteWs.members?.map(m => m._id) ?? []}
          onSuccess={refresh}
        />
      )}
    </div>
  );
}

// ── Notifications Tab ─────────────────────────────────────────────
function NotificationsTab() {
  const [prefs, setPrefs] = useState({
    cardAssigned: true,
    cardDue: true,
    boardActivity: false,
    comments: true,
  });

  const toggle = (key: keyof typeof prefs) =>
    setPrefs(p => ({ ...p, [key]: !p[key] }));

  const items = [
    { key: "cardAssigned" as const, label: "Card assigned to you",    desc: "When someone assigns you to a card" },
    { key: "comments" as const,     label: "Comments",                desc: "When someone comments on your cards" },
    { key: "cardDue" as const,      label: "Due date reminders",      desc: "24 hours before a card is due" },
    { key: "boardActivity" as const,label: "Board activity",          desc: "All activity on boards you're in" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[16px] font-medium text-white">Notifications</h2>
        <p className="text-[13px] text-white/40 mt-0.5">Choose what you want to be notified about</p>
      </div>

      <div className="space-y-2">
        {items.map(item => (
          <div key={item.key}
            className="flex items-center justify-between p-3.5 rounded-xl bg-white/4 border border-white/8">
            <div>
              <p className="text-[13px] text-white">{item.label}</p>
              <p className="text-[11px] text-white/35 mt-0.5">{item.desc}</p>
            </div>
            <button
              onClick={() => toggle(item.key)}
              className={`relative w-10 h-5.5 rounded-full transition-colors ${prefs[item.key] ? "bg-indigo-500" : "bg-white/15"}`}
              style={{ height: "22px" }}
            >
              <span className={`absolute top-0.5 left-0.5 w-4 h-4 rounded-full bg-white transition-transform shadow ${prefs[item.key] ? "translate-x-[18px]" : "translate-x-0"}`} />
            </button>
          </div>
        ))}
      </div>

      <p className="text-[11px] text-white/25">
        Notification preferences are saved locally. Full email notifications coming soon.
      </p>
    </div>
  );
}
