import axios from "axios";
import toast from "react-hot-toast";
import { useAdminAuth } from "@/store";
import {
  readAccessToken,
  readRefreshToken,
  writeAccessToken,
  writeRefreshToken,
  clearTokens,
} from "@yukizi/api-client";
import { decideOn401 } from "@yukizi/utils";

const BASE_URL = process.env.NEXT_PUBLIC_API_BASE_URL ?? "/api";

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 30_000,
});

/** One refresh serves every request that got a 401 while it was in flight. */
let refreshing: Promise<string> | null = null;

function endSession() {
  if (typeof window === "undefined") return;
  clearTokens();
  useAdminAuth.getState().logout();
  window.location.href = "/auth";
}

async function refreshSession(): Promise<string> {
  // Bare axios: going through apiClient would re-enter the 401 handler.
  const { data } = await axios.post(
    `${BASE_URL}/auth/refresh`,
    { refreshToken: readRefreshToken() },
    { timeout: 30_000 },
  );
  const tokens = data?.data ?? data;
  if (!tokens?.accessToken) throw new Error("Refresh returned no access token");
  writeAccessToken(tokens.accessToken);
  if (tokens.refreshToken) writeRefreshToken(tokens.refreshToken);
  return tokens.accessToken;
}

apiClient.interceptors.request.use((config: any) => {
  if (typeof window !== "undefined") {
    // readAccessToken() also migrates a session still stored under the
    // legacy pb_access_token / pb_token names, so the rename cannot log
    // an admin out mid-session.
    const token = readAccessToken();
    if (token && config.headers) {
      const cleanToken = token.replace(/^(Bearer\s+)+/i, "");
      config.headers.Authorization = `Bearer ${cleanToken}`;
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (res: any) => res,
  async (error: any) => {
    const status = error?.response?.status;
    const serverMsg = error?.response?.data?.message || error?.response?.data?.error;

    if (status === 401 && typeof window !== "undefined") {
      const request = error?.config;
      const decision = decideOn401({
        status,
        url: request?.url,
        alreadyRetried: request?._retry,
        hasRequestConfig: !!request,
        hasRefreshToken: !!readRefreshToken(),
        isRefreshing: !!refreshing,
      });

      if (decision === "end-session") {
        endSession();
      } else if (decision === "refresh" || decision === "queue") {
        request._retry = true;
        refreshing ??= refreshSession().finally(() => {
          refreshing = null;
        });
        let token: string;
        try {
          token = await refreshing;
        } catch (refreshError: any) {
          // Only a refusal ends the session. A dropped connection, a deploy or
          // a rate limit must not sign anyone out.
          const refused = refreshError?.response?.status;
          if (refused === 401 || refused === 403) endSession();
          return Promise.reject(error);
        }
        request.headers.Authorization = `Bearer ${token}`;
        return apiClient(request);
      }
    } else if (status === 403) {
      // Only for something the user actually did. Pages fetch data the signed-in
      // admin may not be granted (the dashboard reads platform settings, for
      // example); toasting those turns every page load into an error popup,
      // while the page itself already shows nothing for that section.
      const isRead = (error?.config?.method ?? "get").toLowerCase() === "get";
      if (!isRead) {
        toast.error(serverMsg || "You do not have permission to perform this action.");
      }
    } else if (status && status >= 500) {
      toast.error(serverMsg || "Something went wrong. Please try again.");
    } else if (!error?.response && error?.request) {
      toast.error("Network error. Please check your connection.");
    }

    return Promise.reject(error);
  }
);
