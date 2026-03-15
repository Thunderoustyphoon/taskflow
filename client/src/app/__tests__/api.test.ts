// src/app/__tests__/api.test.ts
// Tests for ApiClient token management, request building, and error handling.
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// We test the module in isolation by intercepting fetch
const mockFetch = vi.fn();
vi.stubGlobal('fetch', mockFetch);

// Import after stubbing fetch
const { apiClient, SESSION_EXPIRED_EVENT } = await import('../services/api');

function mockOk(data: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    })
  );
}

function mockError(status: number, body: unknown) {
  return Promise.resolve(
    new Response(JSON.stringify(body), {
      status,
      headers: { 'Content-Type': 'application/json' },
    })
  );
}

beforeEach(() => {
  mockFetch.mockReset();
  apiClient.clearToken();
});

afterEach(() => {
  apiClient.clearToken();
});

// ── Token management ──────────────────────────────────────────────
describe('ApiClient — token management', () => {
  it('starts with null token', () => {
    expect(apiClient.getToken()).toBeNull();
  });

  it('setToken stores token in memory', () => {
    apiClient.setToken('abc123');
    expect(apiClient.getToken()).toBe('abc123');
  });

  it('clearToken resets to null', () => {
    apiClient.setToken('abc123');
    apiClient.clearToken();
    expect(apiClient.getToken()).toBeNull();
  });

  it('does NOT write to localStorage', () => {
    const spy = vi.spyOn(Storage.prototype, 'setItem');
    apiClient.setToken('secret');
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

// ── Request headers ───────────────────────────────────────────────
describe('ApiClient — request headers', () => {
  it('sends Authorization header when token is set', async () => {
    apiClient.setToken('my-token');
    mockFetch.mockResolvedValue(mockOk({ message: 'ok' }));

    await apiClient.get('/test');

    const [, options] = mockFetch.mock.calls[0];
    expect(options.headers['Authorization']).toBe('Bearer my-token');
  });

  it('omits Authorization header when no token', async () => {
    mockFetch.mockResolvedValue(mockOk({}));
    await apiClient.get('/test');

    const [, options] = mockFetch.mock.calls[0];
    expect(options.headers['Authorization']).toBeUndefined();
  });

  it('includes credentials: include on every request', async () => {
    mockFetch.mockResolvedValue(mockOk({}));
    await apiClient.get('/test');
    const [, options] = mockFetch.mock.calls[0];
    expect(options.credentials).toBe('include');
  });
});

// ── Response unwrapping ───────────────────────────────────────────
describe('ApiClient — response unwrapping', () => {
  it('unwraps ApiResponse envelope — returns data field', async () => {
    mockFetch.mockResolvedValue(mockOk({ boards: ['a', 'b'] }));
    const result = await apiClient.get<{ boards: string[] }>('/boards');
    expect(result.boards).toEqual(['a', 'b']);
  });

  it('returns raw body when no data envelope present', async () => {
    mockFetch.mockResolvedValue(
      new Response(JSON.stringify({ message: 'ok' }), { status: 200 })
    );
    const result = await apiClient.get<{ message: string }>('/test');
    expect(result.message).toBe('ok');
  });
});

// ── Error handling ────────────────────────────────────────────────
describe('ApiClient — error handling', () => {
  it('throws ApiError shape on non-2xx response', async () => {
    mockFetch.mockResolvedValue(mockError(404, { message: 'Not found' }));
    await expect(apiClient.get('/missing')).rejects.toMatchObject({
      status: 404,
      message: 'Not found',
    });
  });

  it('dispatches SESSION_EXPIRED_EVENT when silent refresh fails', async () => {
    apiClient.setToken('expired-token');
    // First call: TOKEN_EXPIRED
    mockFetch
      .mockResolvedValueOnce(mockError(401, { code: 'TOKEN_EXPIRED' }))
      // Refresh call: fails
      .mockResolvedValueOnce(mockError(401, { message: 'No refresh token' }));

    const events: Event[] = [];
    window.addEventListener(SESSION_EXPIRED_EVENT, (e) => events.push(e));

    await expect(apiClient.get('/boards')).rejects.toMatchObject({ status: 401 });
    expect(events).toHaveLength(1);

    window.removeEventListener(SESSION_EXPIRED_EVENT, (e) => events.push(e));
  });
});
