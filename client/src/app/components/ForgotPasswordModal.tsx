// ------------------------------------------------------------------
// ForgotPasswordModal
// ------------------------------------------------------------------
import React, { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { authApi } from "../services/api";
import { toast } from "sonner";

interface ForgotPasswordModalProps {
  open: boolean;
  onClose: () => void;
}

export function ForgotPasswordModal({ open, onClose }: ForgotPasswordModalProps) {
  const [email, setEmail]       = useState("");
  const [submitting, setSub]    = useState(false);
  const [sent, setSent]         = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || submitting) return;
    setSub(true);
    try {
      await authApi.forgotPassword(email.trim());
      setSent(true);
    } catch {
      toast.error("Something went wrong. Please try again.");
    } finally {
      setSub(false);
    }
  };

  const handleClose = () => {
    setEmail(""); setSent(false); onClose();
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="bg-[#13132b] border-white/10 text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="text-white">Reset your password</DialogTitle>
        </DialogHeader>

        {sent ? (
          <div className="space-y-4 py-2">
            <p className="text-white/70 text-sm leading-relaxed">
              If that email is registered you'll receive a reset link shortly. Check your spam folder if it doesn't arrive within a few minutes.
            </p>
            <Button
              onClick={handleClose}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              Done
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 py-2">
            <p className="text-white/60 text-sm">
              Enter your email address and we'll send you a link to reset your password.
            </p>
            <div className="space-y-1.5">
              <label className="text-[13px] text-white/70">Email address</label>
              <Input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="bg-white/5 border-white/10 text-white placeholder:text-white/30 focus:border-indigo-500"
              />
            </div>
            <Button
              type="submit"
              disabled={!email.trim() || submitting}
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50"
            >
              {submitting ? "Sending…" : "Send reset link"}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
