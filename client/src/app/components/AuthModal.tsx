import React, { useState } from "react";
import { Lock, Mail, User, AlertCircle, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "./ui/dialog";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { authApi, type AuthUser } from "../services/api";

interface AuthModalProps {
  open: boolean;
  mode: "login" | "signup";
  onClose: () => void;
  onSuccess: (accessToken: string, user: AuthUser) => void;
  onSwitchMode: () => void;
  onForgotPassword?: () => void;
}

export function AuthModal({
  open,
  mode,
  onClose,
  onSuccess,
  onSwitchMode,
  onForgotPassword,
}: AuthModalProps) {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [formData, setFormData] = useState({ name: "", email: "", password: "" });

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      let res;
      if (mode === "login") {
        res = await authApi.login({ email: formData.email, password: formData.password });
      } else {
        // FIX #1: Was authApi.signup — renamed to authApi.register to match
        // the server route POST /api/auth/register.
        res = await authApi.register({
          name: formData.name,
          email: formData.email,
          password: formData.password,
        });
      }

      // FIX: Was res.token — server returns res.accessToken.
      onSuccess(res.accessToken, res.user);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Authentication failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(isOpen) => !isOpen && onClose()}>
      <DialogContent className="bg-[#1a1a35] border-white/10 text-white max-w-md">
        <DialogHeader>
          <DialogTitle className="text-white">
            {mode === "login" ? "Login to TaskFlow" : "Create Account"}
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4 mt-4">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-lg bg-red-500/20 border border-red-500/30 text-red-400">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <p className="text-sm">{error}</p>
            </div>
          )}

          {mode === "signup" && (
            <div className="space-y-2">
              <Label className="text-white/80 text-sm flex items-center gap-2">
                <User className="w-4 h-4" />
                Full Name
              </Label>
              <Input
                name="name"
                value={formData.name}
                onChange={handleChange}
                placeholder="John Doe"
                className="bg-white/10 border-white/20 text-white placeholder:text-white/40"
                required
              />
            </div>
          )}

          <div className="space-y-2">
            <Label className="text-white/80 text-sm flex items-center gap-2">
              <Mail className="w-4 h-4" />
              Email
            </Label>
            <Input
              name="email"
              type="email"
              value={formData.email}
              onChange={handleChange}
              placeholder="you@example.com"
              className="bg-white/10 border-white/20 text-white placeholder:text-white/40"
              required
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-white/80 text-sm flex items-center gap-2">
                <Lock className="w-4 h-4" />
                Password
              </Label>
              {mode === "login" && onForgotPassword && (
                <button
                  type="button"
                  onClick={onForgotPassword}
                  className="text-[12px] text-indigo-400 hover:text-indigo-300"
                >
                  Forgot password?
                </button>
              )}
            </div>
            <Input
              name="password"
              type="password"
              value={formData.password}
              onChange={handleChange}
              placeholder="••••••••"
              className="bg-white/10 border-white/20 text-white placeholder:text-white/40"
              required
            />
          </div>

          <Button
            type="submit"
            disabled={loading}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-medium h-10 flex items-center justify-center gap-2"
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {mode === "login" ? "Login" : "Sign Up"}
          </Button>

          <div className="text-center text-sm text-white/60">
            {mode === "login" ? "Don't have an account?" : "Already have an account?"}{" "}
            <button
              type="button"
              onClick={onSwitchMode}
              className="text-indigo-400 hover:text-indigo-300 font-medium"
            >
              {mode === "login" ? "Sign up" : "Login"}
            </button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
