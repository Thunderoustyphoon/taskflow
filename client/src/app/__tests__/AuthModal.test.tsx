// src/app/__tests__/AuthModal.test.tsx
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { AuthModal } from "../components/AuthModal";

// Mock sonner to avoid rendering the Toaster in tests
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

// Mock the API — we test the component, not the network
vi.mock("../services/api", () => ({
  authApi: {
    login:    vi.fn().mockResolvedValue({ accessToken: "tok", user: { _id: "u1", name: "Alice", email: "a@x.com" } }),
    register: vi.fn().mockResolvedValue({ accessToken: "tok", user: { _id: "u1", name: "Alice", email: "a@x.com" } }),
  },
}));

const defaultProps = {
  open: true,
  mode: "login" as const,
  onClose: vi.fn(),
  onSuccess: vi.fn(),
  onSwitchMode: vi.fn(),
  onForgotPassword: vi.fn(),
};

beforeEach(() => vi.clearAllMocks());

describe("AuthModal", () => {
  it("renders login title in login mode", () => {
    render(<AuthModal {...defaultProps} />);
    expect(screen.getByText("Login to TaskFlow")).toBeTruthy();
  });

  it("renders signup title in signup mode", () => {
    render(<AuthModal {...defaultProps} mode="signup" />);
    expect(screen.getByText("Create Account")).toBeTruthy();
  });

  it("shows Full Name field only in signup mode", () => {
    const { rerender } = render(<AuthModal {...defaultProps} mode="signup" />);
    expect(screen.getByText("Full Name")).toBeTruthy();

    rerender(<AuthModal {...defaultProps} mode="login" />);
    expect(screen.queryByText("Full Name")).toBeNull();
  });

  it("shows Forgot password link in login mode when onForgotPassword is provided", () => {
    render(<AuthModal {...defaultProps} mode="login" />);
    expect(screen.getByText("Forgot password?")).toBeTruthy();
  });

  it("does NOT show Forgot password link in signup mode", () => {
    render(<AuthModal {...defaultProps} mode="signup" />);
    expect(screen.queryByText("Forgot password?")).toBeNull();
  });

  it("calls onForgotPassword when Forgot password? is clicked", () => {
    render(<AuthModal {...defaultProps} mode="login" />);
    fireEvent.click(screen.getByText("Forgot password?"));
    expect(defaultProps.onForgotPassword).toHaveBeenCalledTimes(1);
  });

  it("calls onSwitchMode when the switch link is clicked", () => {
    render(<AuthModal {...defaultProps} mode="login" />);
    fireEvent.click(screen.getByText("Sign up"));
    expect(defaultProps.onSwitchMode).toHaveBeenCalledTimes(1);
  });

  it("calls authApi.login and then onSuccess on valid login submission", async () => {
    const { authApi } = await import("../services/api");
    render(<AuthModal {...defaultProps} mode="login" />);

    fireEvent.change(screen.getByPlaceholderText("you@example.com"), {
      target: { value: "a@x.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "Password1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Login" }));

    await waitFor(() => {
      expect(authApi.login).toHaveBeenCalledWith({ email: "a@x.com", password: "Password1" });
      expect(defaultProps.onSuccess).toHaveBeenCalledWith("tok", expect.objectContaining({ _id: "u1" }));
    });
  });

  it("displays an error message when login fails", async () => {
    const { authApi } = await import("../services/api");
    (authApi.login as ReturnType<typeof vi.fn>).mockRejectedValueOnce(
      Object.assign(new Error("Invalid email or password"), { status: 401 })
    );

    render(<AuthModal {...defaultProps} mode="login" />);

    fireEvent.change(screen.getByPlaceholderText("you@example.com"), {
      target: { value: "a@x.com" },
    });
    fireEvent.change(screen.getByPlaceholderText("••••••••"), {
      target: { value: "wrongpass" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Login" }));

    await waitFor(() => {
      expect(screen.getByText("Invalid email or password")).toBeTruthy();
    });
  });
});
