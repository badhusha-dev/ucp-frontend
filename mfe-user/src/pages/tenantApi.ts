import axios, { type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import {
  exchangeForApplication, isUsablePlatformToken, readApplicationSession, storeApplicationSession,
} from '@ecommerce/shared-library';

// API client for the client administrator's own team screens (E-commerce Admin session). The session token lasts
// 15 minutes; when it has run out, this opens a fresh one for the same client workspace with the account sign-in
// (the token exchange ApplicationGate uses, no password) and sends the request again, instead of failing with 401.

const APPLICATION = 'ECOMMERCE_ADMIN' as const;
const SESSION_ENDED = 'Your session has ended. Reload the page to sign in again.';

let workspaceSlug: string | null = readApplicationSession(APPLICATION, sessionStorage)?.tenantSlug ?? null;
let renewing: Promise<string | null> | null = null;

function currentToken(): string | null {
  const session = readApplicationSession(APPLICATION, sessionStorage);
  if (session) workspaceSlug = session.tenantSlug;
  return session?.token ?? null;
}

async function openFreshSession(): Promise<string | null> {
  const platform = localStorage.getItem('jwt_token');
  if (!workspaceSlug || !platform || !isUsablePlatformToken(platform)) return null;
  try {
    const session = await exchangeForApplication({ applicationCode: APPLICATION, tenantSlug: workspaceSlug }, platform);
    storeApplicationSession(session, sessionStorage);
    return session.token;
  } catch {
    return null;
  }
}

/** One renewal at a time: concurrent requests wait for the same new session. */
function renew(): Promise<string | null> {
  if (!renewing) renewing = openFreshSession().finally(() => { renewing = null; });
  return renewing;
}

export function createTenantApi(): AxiosInstance {
  const api = axios.create();
  api.interceptors.request.use(async (config) => {
    const token = currentToken() ?? await renew();
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
  });
  api.interceptors.response.use(undefined, async (error) => {
    const config = error?.config as (InternalAxiosRequestConfig & { renewed?: boolean }) | undefined;
    if (error?.response?.status !== 401 || !config) throw error;
    if (!config.renewed) {
      const token = await renew();
      if (token) {
        config.renewed = true;
        config.headers.Authorization = `Bearer ${token}`;
        return api(config);
      }
    }
    error.message = SESSION_ENDED; // shown instead of "Request failed with status code 401"
    throw error;
  });
  return api;
}

export const tenantApi = createTenantApi();
