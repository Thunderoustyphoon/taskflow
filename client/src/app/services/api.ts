// ------------------------------------------------------------------
// API Service - Centralized API client
// ------------------------------------------------------------------
const API_BASE = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export interface ApiError {
  message: string;
  status: number;
  errors?: Record<string, string[]>;
  code?: string;
}

class ApiClient {
  private baseUrl: string;
  // FIX HIGH: Token is held in-memory only — never persisted to localStorage.
  // localStorage is readable by any XSS payload. The httpOnly refresh cookie
  // (set by the server) handles session persistence across page reloads:
  // on mount, AuthContext calls /api/auth/me which triggers a silent refresh
  // if the access token is missing, using the cookie automatically.
  private token: string | null = null;
  // Coalesces concurrent refresh calls into one request.
  private refreshPromise: Promise<string> | null = null;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
    // No longer read from localStorage on startup — checkAuth() handles
    // session restoration via the httpOnly cookie.
  }

  setToken(token: string) {
    this.token = token;
    // No localStorage write — in-memory only.
  }

  clearToken() {
    this.token = null;
    // Nothing to remove from localStorage either.
  }

  getToken(): string | null {
    return this.token;
  }

  private getHeaders(): HeadersInit {
    const headers: HeadersInit = { "Content-Type": "application/json" };
    if (this.token) headers["Authorization"] = `Bearer ${this.token}`;
    return headers;
  }

  async request<T>(
    method: "GET" | "POST" | "PATCH" | "DELETE",
    endpoint: string,
    body?: unknown,
    retry = true
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`;
    const options: RequestInit = {
      method,
      headers: this.getHeaders(),
      credentials: "include",
    };
    if (body !== undefined) options.body = JSON.stringify(body);

    const res = await fetch(url, options);

    // Silent token refresh on TOKEN_EXPIRED, then retry once.
    if (res.status === 401 && retry) {
      const errorData = await res.json().catch(() => ({}));
      if (errorData.code === "TOKEN_EXPIRED") {
        try {
          const newToken = await this.silentRefresh();
          this.setToken(newToken);
          return this.request<T>(method, endpoint, body, false);
        } catch {
          this.clearToken();
          window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
          throw {
            message: "Session expired. Please log in again.",
            status: 401,
          } as ApiError;
        }
      }
    }

    if (!res.ok) {
      const errorData = await res.json().catch(() => ({}));
      throw {
        message: errorData.message || `HTTP ${res.status}`,
        status: res.status,
        errors: errorData.errors,
        code: errorData.code,
      } as ApiError;
    }

    // The server wraps every success response in ApiResponse:
    //   { success, statusCode, message, data: <actual payload> }
    // Unwrap .data here so all callers can destructure the payload directly,
    // e.g. const { boards } = await boardApi.getAll()  ← works without .data
    // Falls back to the raw body for endpoints that return non-envelope JSON.
    const json = await res.json();
    return (json && typeof json === "object" && "data" in json ? json.data : json) as T;
  }

  private async silentRefresh(): Promise<string> {
    if (this.refreshPromise) return this.refreshPromise;
    this.refreshPromise = fetch(`${this.baseUrl}/auth/refresh`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
    })
      .then(async (r) => {
        if (!r.ok) throw new Error("Refresh failed");
        const json = await r.json();
        // Server returns ApiResponse envelope: { data: { accessToken } }
        const data = json?.data ?? json;
        return data.accessToken as string;
      })
      .finally(() => {
        this.refreshPromise = null;
      });
    return this.refreshPromise;
  }

  get<T>(endpoint: string) { return this.request<T>("GET", endpoint); }
  post<T>(endpoint: string, body: unknown) { return this.request<T>("POST", endpoint, body); }
  patch<T>(endpoint: string, body: unknown) { return this.request<T>("PATCH", endpoint, body); }
  delete<T>(endpoint: string) { return this.request<T>("DELETE", endpoint); }
}

export const apiClient = new ApiClient(API_BASE);

// Token expiry handling — FIX: Dispatch a custom event so the UI
// can redirect to login when the silent refresh also fails.
export const SESSION_EXPIRED_EVENT = "taskflow:session-expired";

export function onSessionExpired(callback: () => void) {
  const handler = () => callback();
  window.addEventListener(SESSION_EXPIRED_EVENT, handler);
  return () => window.removeEventListener(SESSION_EXPIRED_EVENT, handler);
}

// ------------------------------------------------------------------
// Auth API
// ------------------------------------------------------------------
export interface SignUpPayload {
  name: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

// FIX: Shape matches what the server actually returns: { user, accessToken }
export interface AuthResponse {
  user: {
    _id: string;
    name: string;
    email: string;
    avatar?: string;
    initials?: string;
    color?: string;
  };
  accessToken: string;
}

export const authApi = {
  // FIX #1: Was "/auth/signup" — server registers this route as POST /register.
  register: (payload: SignUpPayload) =>
    apiClient.post<AuthResponse>("/auth/register", payload),

  login: (payload: LoginPayload) =>
    apiClient.post<AuthResponse>("/auth/login", payload),

  // FIX #8: route is POST /logout (so the refresh token is invalidated server-side).
  logout: () => apiClient.post<{ message: string }>("/auth/logout", {}),

  me: () => apiClient.get<{ user: AuthResponse["user"] }>("/auth/me"),

  refreshToken: () =>
    apiClient.post<{ accessToken: string }>("/auth/refresh", {}),

  verifyEmail: (token: string) =>
    apiClient.post<{ message: string }>("/auth/verify-email", { token }),

  resendVerification: () =>
    apiClient.post<{ message: string }>("/auth/resend-verification", {}),

  forgotPassword: (email: string) =>
    apiClient.post<{ message: string }>("/auth/forgot-password", { email }),

  resetPassword: (token: string, password: string) =>
    apiClient.post<{ message: string }>("/auth/reset-password", { token, password }),
};

// ------------------------------------------------------------------
// Boards API
// ------------------------------------------------------------------
export interface BoardMember {
  _id: string;
  name: string;
  initials?: string;
  color?: string;
  online?: boolean;
}

export interface BoardLabel {
  name: string;
  color: string;
}

export interface BoardPayload {
  title: string;
  background: string;
  workspaceId: string;
}

export interface BoardResponse {
  _id: string;
  title: string;
  background: string;
  starred: boolean;
  workspace: string;
  owner: string;
  members: BoardMember[];
  columns: ColumnResponse[];
  labels: BoardLabel[];
  roles?: Record<string, "viewer" | "editor" | "admin">;
  createdAt: string;
  updatedAt: string;
}

export const boardApi = {
  getAll: (cursor?: string) => {
    const params = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    return apiClient.get<{ boards: BoardResponse[]; nextCursor: string | null; hasMore: boolean }>(`/boards${params}`);
  },
  getById: (id: string) => apiClient.get<{ board: BoardResponse }>(`/boards/${id}`),
  getRecent: () => apiClient.get<{ boards: BoardResponse[] }>("/boards/recent"),
  trackView: (id: string) => apiClient.post<{ message: string }>(`/boards/${id}/view`, {}),
  create: (payload: BoardPayload) =>
    apiClient.post<{ board: BoardResponse }>("/boards", payload),
  update: (id: string, payload: Partial<Pick<BoardPayload, "title" | "background"> & { starred: boolean }>) =>
    apiClient.patch<{ board: BoardResponse }>(`/boards/${id}`, payload),
  delete: (id: string) => apiClient.delete<{ message: string }>(`/boards/${id}`),
  restore: (id: string) => apiClient.patch<{ board: BoardResponse }>(`/boards/${id}/restore`, {}),
  getArchived: () => apiClient.get<{ boards: BoardResponse[] }>("/boards/archived"),
  addMember: (boardId: string, userId: string) =>
    apiClient.post<{ board: BoardResponse }>(`/boards/${boardId}/members`, { userId }),
  removeMember: (boardId: string, userId: string) =>
    apiClient.delete<{ board: BoardResponse }>(`/boards/${boardId}/members/${userId}`),
  updateMemberRole: (boardId: string, userId: string, role: "viewer" | "editor" | "admin") =>
    apiClient.patch<{ board: BoardResponse }>(`/boards/${boardId}/members/${userId}/role`, { role }),
};

// ------------------------------------------------------------------
// Columns API
// ------------------------------------------------------------------
export interface ColumnPayload {
  title: string;
  boardId: string;
  color?: string;
}

export interface ColumnResponse {
  _id: string;
  title: string;
  board: string;
  cards: CardResponse[];
  color: string;
  position: number;
  createdAt: string;
  updatedAt: string;
}

export const columnApi = {
  create: (payload: ColumnPayload) =>
    apiClient.post<{ column: ColumnResponse }>("/columns", payload),
  update: (id: string, payload: Partial<Pick<ColumnPayload, "title" | "color"> & { position: number }>) =>
    apiClient.patch<{ column: ColumnResponse }>(`/columns/${id}`, payload),
  delete: (id: string) => apiClient.delete<{ message: string }>(`/columns/${id}`),
  reorder: (boardId: string, columnOrder: { id: string; position: number }[]) =>
    apiClient.post<{ message: string }>("/columns/reorder", { boardId, columnOrder }),
};

// ------------------------------------------------------------------
// Cards API
// ------------------------------------------------------------------
export interface CardLabel {
  name: string;
  color: string;
}

export interface CardChecklistItem {
  _id: string;
  text: string;
  completed: boolean;
}

export interface CardPayload {
  title: string;
  columnId: string;
  boardId: string;
  description?: string;
  priority?: "low" | "medium" | "high" | "urgent";
  dueDate?: string;
  labels?: CardLabel[];
  assignees?: string[];
  cover?: string;
  checklist?: { text: string; completed: boolean }[];
}

export interface CardResponse {
  _id: string;
  title: string;
  description: string;
  column: string;
  board: string;
  labels: CardLabel[];
  assignees: BoardMember[];
  dueDate?: string;
  checklist: CardChecklistItem[];
  attachments: number;
  comments: number;
  cover: string;
  priority: "low" | "medium" | "high" | "urgent";
  fractionalIndex: number;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface CommentResponse {
  _id: string;
  card: string;
  board: string;
  user: { _id: string; name: string; avatar?: string; color?: string; initials?: string };
  content: string;
  createdAt: string;
  updatedAt: string;
}

export interface AttachmentResponse {
  _id: string;
  card: string;
  board: string;
  url: string;
  name: string;
  size: number;
  type: string;
  user: { _id: string; name: string; avatar?: string; initials?: string };
  createdAt: string;
}

export const cardApi = {
  getById: (id: string) => apiClient.get<{ card: CardResponse }>(`/cards/${id}`),
  create: (payload: CardPayload) =>
    apiClient.post<{ card: CardResponse }>("/cards", payload),
  update: (id: string, payload: Partial<Omit<CardPayload, "columnId" | "boardId">>) =>
    apiClient.patch<{ card: CardResponse }>(`/cards/${id}`, payload),
  delete: (id: string) => apiClient.delete<{ message: string }>(`/cards/${id}`),
  archive: (id: string) => apiClient.patch<{ card: CardResponse }>(`/cards/${id}/archive`, {}),
  restore: (id: string) => apiClient.patch<{ card: CardResponse }>(`/cards/${id}/restore`, {}),
  duplicate: (id: string) => apiClient.post<{ card: CardResponse }>(`/cards/${id}/duplicate`, {}),

  // FIX: Payload now matches what cardController.moveCard expects.
  move: (
    cardId: string,
    sourceColumnId: string,
    destColumnId: string,
    destIndex: number,
    expectedVersion: number,
    boardId: string
  ) =>
    apiClient.post<{ card: CardResponse }>("/cards/move", {
      boardId, cardId, sourceColumnId, destColumnId, destIndex, expectedVersion,
    }),

  // Comments
  getComments: (cardId: string, cursor?: string) => {
    const params = cursor ? `?cursor=${encodeURIComponent(cursor)}` : "";
    return apiClient.get<{ comments: CommentResponse[]; nextCursor: string | null; hasMore: boolean }>(
      `/cards/${cardId}/comments${params}`
    );
  },
  addComment: (cardId: string, content: string) =>
    apiClient.post<CommentResponse>(`/cards/${cardId}/comments`, { content }),
  deleteComment: (cardId: string, commentId: string) =>
    apiClient.delete<{ success: boolean }>(`/cards/${cardId}/comments/${commentId}`),
  updateComment: (cardId: string, commentId: string, content: string) =>
    apiClient.patch<CommentResponse>(`/cards/${cardId}/comments/${commentId}`, { content }),

  // Attachments
  uploadAttachment: (cardId: string, formData: FormData): Promise<AttachmentResponse> => {
    const token = apiClient.getToken();
    const opts: RequestInit = { method: "POST", credentials: "include", body: formData };
    if (token) opts.headers = { Authorization: `Bearer ${token}` };
    return fetch(`${API_BASE}/cards/${cardId}/attachments`, opts).then(async (r) => {
      // Always parse JSON so we can extract the error message on failure.
      const json = await r.json().catch(() => ({}));
      if (!r.ok) {
        throw {
          message: json.message || `HTTP ${r.status}`,
          status: r.status,
        } as ApiError;
      }
      // Server wraps the response in ApiResponse: { success, statusCode, message, data: attachment }
      // Unwrap .data to match every other endpoint's behaviour via apiClient.request.
      return (json && typeof json === "object" && "data" in json ? json.data : json) as AttachmentResponse;
    });
  },
  getAttachments: (cardId: string) =>
    apiClient.get<AttachmentResponse[]>(`/cards/${cardId}/attachments`),
  getArchivedCards: (boardId: string) =>
    apiClient.get<{ cards: CardResponse[] }>(`/cards/board/${boardId}/archived`),
  deleteAttachment: (cardId: string, attachmentId: string) =>
    apiClient.delete<{ success: boolean }>(`/cards/${cardId}/attachments/${attachmentId}`),
};

// ------------------------------------------------------------------
// Activities API
// ------------------------------------------------------------------
export interface ActivityResponse {
  _id: string;
  board?: string;
  card?: { _id: string; title: string };
  user: { _id: string; name: string; avatar?: string; initials?: string; color?: string };
  type: "create" | "update" | "delete" | "move" | "comment";
  action: string;
  createdAt: string;
}

export interface ActivityPage {
  activities: ActivityResponse[];
  nextCursor: string | null;
  hasMore: boolean;
}

export const activityApi = {
  getBoardActivities: (boardId: string, limit = 50, cursor?: string) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.set("cursor", cursor);
    return apiClient.get<ActivityPage>(`/boards/${boardId}/activities?${params}`);
  },
  getCardActivities: (cardId: string, limit = 50, cursor?: string) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.set("cursor", cursor);
    return apiClient.get<ActivityPage>(`/cards/${cardId}/activities?${params}`);
  },
};

// ------------------------------------------------------------------
// Search API
// ------------------------------------------------------------------
export interface SearchResult {
  cards: CardResponse[];
  boards: BoardResponse[];
}

export const searchApi = {
  search: (query: string) =>
    apiClient.get<SearchResult>(`/search?q=${encodeURIComponent(query)}`),
};

// ------------------------------------------------------------------
// Workspace API — Production addition
// ------------------------------------------------------------------
export interface WorkspaceResponse {
  _id: string;
  name: string;
  icon: string;
  owner: string;
  members: BoardMember[];
  boards: { _id: string; title: string; background: string; starred: boolean }[];
  createdAt: string;
  updatedAt: string;
}

export const workspaceApi = {
  getAll: () => apiClient.get<{ workspaces: WorkspaceResponse[] }>("/workspaces"),
  create: (payload: { name: string; icon?: string }) =>
    apiClient.post<{ workspace: WorkspaceResponse }>("/workspaces", payload),
  getById: (id: string) => apiClient.get<{ workspace: WorkspaceResponse }>(`/workspaces/${id}`),
  update: (id: string, payload: { name?: string; icon?: string }) =>
    apiClient.patch<{ workspace: WorkspaceResponse }>(`/workspaces/${id}`, payload),
  delete: (id: string) => apiClient.delete<{ message: string }>(`/workspaces/${id}`),
  addMember: (workspaceId: string, userId: string) =>
    apiClient.post<{ workspace: WorkspaceResponse }>(`/workspaces/${workspaceId}/members`, { userId }),
  removeMember: (workspaceId: string, userId: string) =>
    apiClient.delete<{ workspace: WorkspaceResponse }>(`/workspaces/${workspaceId}/members/${userId}`),
};

// ------------------------------------------------------------------
// User API — Production addition
// ------------------------------------------------------------------
export const userApi = {
  updateProfile: (payload: { name?: string; avatar?: string; bio?: string; color?: string }) =>
    apiClient.patch<{ user: AuthResponse["user"] }>("/users/me", payload),
  changePassword: (currentPassword: string, newPassword: string) =>
    apiClient.patch<{ message: string }>("/users/password", { currentPassword, newPassword }),
  search: (query: string) =>
    apiClient.get<{ users: AuthResponse["user"][] }>(`/users/search?q=${encodeURIComponent(query)}`),
};

