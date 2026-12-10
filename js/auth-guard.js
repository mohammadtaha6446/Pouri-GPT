(() => {
  "use strict";

  function currentIdentifier() {
    return sessionStorage.getItem("pouri_current_user") ||
      localStorage.getItem("pouri_current_user") || "";
  }

  function hasActiveSession() {
    if (sessionStorage.getItem("pouri_access_token")) return true;

    const identifier = currentIdentifier();
    if (!identifier) return false;

    try {
      const users = JSON.parse(localStorage.getItem("pouri_users") || "[]");
      return Array.isArray(users) && users.some(user =>
        user.email === identifier || user.phone === identifier
      );
    } catch {
      return false;
    }
  }

  function requireSession() {
    if (hasActiveSession()) return true;
    location.replace("./page/login.html");
    return false;
  }

  function keepGuestsOutOfAuthPages() {
    if (!hasActiveSession()) return false;
    location.replace("../index.html");
    return true;
  }

  window.PouriAuth = Object.freeze({
    hasActiveSession,
    requireSession,
    keepGuestsOutOfAuthPages
  });
})();
