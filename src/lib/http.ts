import axios from "axios";

/**
 * Shared Axios client for calls to external/outside services
 * (e.g. Razorpay Checkout config, maps/geocoding APIs).
 *
 * Internal app data still goes through TanStack server functions and the
 * Supabase client — this client is only for third-party HTTP endpoints.
 */
export const http = axios.create({
  timeout: 15000,
  headers: { "Content-Type": "application/json" },
});

http.interceptors.response.use(
  (response) => response,
  (error: unknown) => {
    if (axios.isAxiosError(error)) {
      const message =
        (error.response?.data as { error?: string; message?: string } | undefined)?.error ??
        (error.response?.data as { message?: string } | undefined)?.message ??
        error.message;
      return Promise.reject(new Error(message));
    }
    return Promise.reject(error);
  },
);
