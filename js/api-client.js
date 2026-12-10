(() => {
  "use strict";

  const config = window.PouriConfig || {};
  const baseUrl = String(config.apiBaseUrl || "").trim().replace(/\/+$/, "");
  const timeoutMs = Number(config.requestTimeoutMs) > 0 ? Number(config.requestTimeoutMs) : 30000;

  async function request(path, options = {}) {
    if (!baseUrl) {
      throw new Error("نشانی بک‌اند در فایل config.js تنظیم نشده است.");
    }

    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
    const headers = new Headers(options.headers || {});
    headers.set("Accept", "application/json");

    if (options.body !== undefined) {
      headers.set("Content-Type", "application/json");
    }

    const token = sessionStorage.getItem("pouri_access_token");
    if (token) headers.set("Authorization", `Bearer ${token}`);

    try {
      const response = await fetch(`${baseUrl}${path}`, {
        method: options.method || "GET",
        headers,
        credentials: "include",
        signal: controller.signal,
        body: options.body === undefined ? undefined : JSON.stringify(options.body)
      });

      const raw = await response.text();
      let data = null;

      if (raw) {
        try {
          data = JSON.parse(raw);
        } catch {
          throw new Error("پاسخ سرور در قالب JSON معتبر نیست.");
        }
      }

      if (!response.ok) {
        const message = data?.message || data?.error || `درخواست با خطای ${response.status} روبه‌رو شد.`;
        throw new Error(message);
      }

      return data;
    } catch (error) {
      if (error.name === "AbortError") {
        throw new Error("زمان انتظار برای پاسخ سرور به پایان رسید.");
      }
      throw error;
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  const api = {
    isConfigured: Boolean(baseUrl),
    request,
    auth: {
      login: credentials => request("/auth/login", { method: "POST", body: credentials }),
      register: details => request("/auth/register", { method: "POST", body: details }),
      verifyCode: details => request("/auth/verify-code", { method: "POST", body: details }),
      resendCode: details => request("/auth/verify-code/resend", { method: "POST", body: details }),
      requestPasswordReset: details => request("/auth/password-reset/request", { method: "POST", body: details }),
      resetPassword: details => request("/auth/password-reset/confirm", { method: "POST", body: details }),
      getProfile: () => request("/account/profile"),
      requestProfileEditVerification: () => request("/account/profile-verification/request", { method: "POST" }),
      verifyProfileEditVerification: details => request("/account/profile-verification/confirm", { method: "POST", body: details }),
      requestContactVerification: details => request("/account/contact-verification/request", { method: "POST", body: details }),
      updateProfile: details => request("/account/profile", { method: "PATCH", body: details }),
      deleteAccount: () => request("/account", { method: "DELETE" }),
      logout: () => request("/auth/logout", { method: "POST" })
    },
    chat: {
      send: details => request("/chat/messages", { method: "POST", body: details }),
      regenerate: details => request("/chat/messages/regenerate", { method: "POST", body: details })
    },
    support: {
      send: details => request("/support/messages", { method: "POST", body: details }),
      feedback: details => request("/feedback", { method: "POST", body: details })
    }
  };

  window.PouriAPI = Object.freeze(api);
})();
