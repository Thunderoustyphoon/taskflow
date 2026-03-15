// ------------------------------------------------------------------
// Global Error Boundary — catches unhandled React render errors
// ------------------------------------------------------------------
import React from "react";
import { AlertTriangle, RefreshCw } from "lucide-react";
import { Button } from "./ui/button";

interface Props { children: React.ReactNode }
interface State { hasError: boolean; error?: Error }

export class ErrorBoundary extends React.Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error("[ErrorBoundary] Uncaught error:", error, info.componentStack);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: undefined });
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    return (
      <div className="h-screen flex items-center justify-center bg-[#0f0f23]">
        <div className="text-center space-y-4 max-w-md px-6">
          <div className="flex justify-center">
            <AlertTriangle className="w-12 h-12 text-red-400" />
          </div>
          <h2 className="text-white text-xl font-semibold">Something went wrong</h2>
          <p className="text-white/50 text-sm">
            An unexpected error occurred. You can try refreshing or clicking below to recover.
          </p>
          {this.state.error && (
            <p className="text-red-400/70 text-xs font-mono bg-white/5 rounded p-2 text-left break-all">
              {this.state.error.message}
            </p>
          )}
          <div className="flex gap-3 justify-center pt-2">
            <Button
              onClick={this.handleReset}
              variant="outline"
              className="gap-2 bg-white/10 border-white/20 text-white hover:bg-white/20"
            >
              <RefreshCw className="w-4 h-4" />
              Try again
            </Button>
            <Button
              onClick={() => window.location.reload()}
              className="bg-indigo-600 hover:bg-indigo-700 text-white"
            >
              Reload page
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
