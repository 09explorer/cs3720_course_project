import { toApiPoints } from '../utils/points';

const baseUrl = process.env.EXPO_PUBLIC_API_URL?.trim().replace(/\/+$/, '');

async function request(path, { method = 'GET', body, token, onUnauthorized } = {}) {
  if (!baseUrl) throw new Error('Set EXPO_PUBLIC_API_URL to connect to the server.');

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);
  let response;
  let data;
  try {
    response = await fetch(baseUrl + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
    if (response.status !== 204) {
      const raw = await response.text();
      try {
        data = JSON.parse(raw);
      } catch {
        if (response.ok) throw new Error('Invalid JSON response');
      }
    }
  } catch {
    throw new Error(controller.signal.aborted
      ? 'The server took too long to respond. Please try again.'
      : 'Could not reach the server. Check your connection and try again.');
  } finally {
    clearTimeout(timer);
  }

  if (!response.ok) {
    if (response.status === 401 && token) onUnauthorized?.();
    const detail = data?.detail;
    const message = Array.isArray(detail)
      ? detail.map(({ loc, msg }) => `${loc?.slice(1).join('.') || 'Request'}: ${msg}`).join('\n')
      : detail;
    throw Object.assign(new Error(message || `Request failed (HTTP ${response.status}). Please try again.`), {
      status: response.status,
      detail,
    });
  }
  return data;
}

export const register = (name, username, password) =>
  request('/auth/register', { method: 'POST', body: { name, username, password } });
export const login = (username, password) =>
  request('/auth/login', { method: 'POST', body: { username, password } });
export const getMe = (token) => request('/auth/me', { token });

function pathBody({ name, team, points }) {
  return {
    ...(name === undefined ? {} : { name }),
    ...(team === undefined ? {} : { team }),
    ...(points === undefined ? {} : { points: toApiPoints(points) }),
  };
}

export function createPathClient(token, onUnauthorized) {
  const call = (path, options) => request(path, { ...options, token, onUnauthorized });
  const path = (id) => `/paths/${encodeURIComponent(id)}`;
  return {
    listPaths: () => call('/paths'),
    getPath: (id) => call(path(id)),
    createPath: (body) => call('/paths', { method: 'POST', body: pathBody(body) }),
    updatePath: (id, body) => call(path(id), { method: 'PUT', body: pathBody(body) }),
    deletePath: (id) => call(path(id), { method: 'DELETE' }),
  };
}
