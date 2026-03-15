// ------------------------------------------------------------------
// ResetPasswordPage — rendered at /reset-password?token=<token>
// ------------------------------------------------------------------
import React, { useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { authApi } from "../services/api";
import { toast } from "sonner";
import { Zap } from "lucide-react";

export function ResetPasswordPage() {
  const [params]           = useSearchParams();
  const navigate           = useNavigate();
  const token              = params.get("token") ?? "";
  const [password, setPwd] = useState("");
  const [confirm, setConf] = useState("");
  const [submitting, setSub] = useState(false);
  const [done, setDone]    = useState(false);

  const mismatch = confirm.length > 0 && password !== confirm;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password !== confirm || submitting) return;
    setSub(true);
    try {
      await authApi.resetPassword(token, password);
      setDone(true);
      toast.success("Password updated. You can now log in.");
    } catch (err: unknown) {
      const msg = (err as { message?: string })?.message ?? "Reset failed";
      toast.error(msg);
    } finally {
      setSub(false);
    }
  };

  return (
    <div className="h-screen flex items-center justify-center bg-[#0f0f23] px-4">
      <div className="w-full max-w-sm space-y-6">
        <div className="flex items-center gap-2 justify-center">
          <Zap className="w-6 h-6 text-indigo-400" />
          <span className="text-white text-xl font-medium">TaskFlow</span>
        </div>

        <div className="bg-[#1a1a35] border border-white/10 rounded-xl p-6 space-y-4">
          <h1 className="text-white text-lg font-medium text-center">
            {done ? "Password updated" : "Set new password"}
          </h1>

          {!token && (
            <p className="text-red-400 text-sm text-center">
              Invalid or missing reset token.{" "}
              <button onClick={() => navigate("/")} className="underline text-indigo-400">
                Go home
              </button>
            </p>
          )}

          {token && !done && (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div className="space-y-1.5">
                <label className="text-[13px] text-white/70">New password</label>
                <Input
                  type="password"
                  value={password}
                  onChange={(e) => setPwd(e.target.value)}
                  placeholder="At least 8 chars, 1 uppercase, 1 number"
                  required
                  minLength={8}
                  className="bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-indigo-500"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-[13px] text-white/70">Confirm password</label>
                <Input
                  type="password"
                  value={confirm}
                  onChange={(e) => setConf(e.target.value)}
                  placeholder="Repeat password"
                  required
                  className={`bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-indigo-500 ${mismatch ? "border-red-500/60" : ""}`}
                />
                {mismatch && <p className="text-red-400 text-[12px]">Passwords do not match</p>}
              </div>
              <Button
                type="submit"
                disabled={!password || !confirm || mismatch || submitting}
                className="w-full bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50"
              >
                {submitting ? "Updating…" : "Update password"}
              </Button>
            </form>
          )}

          {done && (
            <div className="text-center space-y-3">
              <p className="text-white/60 text-sm">
                Your password has been updated. All previous sessions have been signed out.
              </p>
              <Button
                onClick={() => navigate("/")}
                className="bg-indigo-600 hover:bg-indigo-700 text-white"
              >
                Go to login
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
