// ------------------------------------------------------------------
// Socket.io Client Service
// FIX C-02: disconnectSocket now nulls the singleton so getSocket()
//            returns a fresh instance after logout/token-expiry.
//            Without this, reconnectSocket(newToken) would reuse the
//            old dead socket and never send the new auth token.
// ------------------------------------------------------------------
import { io, Socket } from "socket.io-client";

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || "http://localhost:5000";

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (!socket) {
    socket = io(SOCKET_URL, {
      autoConnect: false,
      withCredentials: true,
      transports: ["websocket", "polling"],
      reconnection: true,
      reconnectionAttempts: 10,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 10000,
    });
  }
  return socket;
}

export function connectSocket(token?: string) {
  const s = getSocket();
  if (token) {
    s.auth = { token };
  }
  if (!s.connected) {
    s.connect();
  }
  return s;
}

// FIX C-02: Null out the singleton so next getSocket() creates a fresh instance
export function disconnectSocket() {
  if (socket) {
    socket.removeAllListeners();
    socket.disconnect();
    socket = null;
  }
}
