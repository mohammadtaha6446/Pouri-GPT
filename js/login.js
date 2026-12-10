(() => {
  "use strict";

  const form = document.getElementById("loginForm");
  if (!form) return;

  const identifierInput = document.getElementById("identifier");
  const passwordInput = document.getElementById("password");
  const rememberInput = document.getElementById("remember");
  const errorBox = document.getElementById("formError");
  const submitBtn = document.getElementById("submitBtn");

  function readUsers() {
    try {
      const users = JSON.parse(localStorage.getItem("pouri_users") || "[]");
      return Array.isArray(users) ? users : [];
    } catch {
      return [];
    }
  }

  function showError(message, field) {
    errorBox.textContent = message;
    errorBox.classList.add("show");
    document.querySelectorAll(".input-wrap.invalid").forEach(node => node.classList.remove("invalid"));
    if (field) {
      field.closest(".input-wrap")?.classList.add("invalid");
      field.focus();
    }
  }

  function setSession(identifier, accessToken, name = "") {
    const primaryStorage = rememberInput.checked ? localStorage : sessionStorage;
    const secondaryStorage = rememberInput.checked ? sessionStorage : localStorage;

    primaryStorage.setItem("pouri_current_user", identifier);
    secondaryStorage.removeItem("pouri_current_user");
    primaryStorage.setItem("pouri_current_user_name", name);
    secondaryStorage.removeItem("pouri_current_user_name");

    if (accessToken) sessionStorage.setItem("pouri_access_token", accessToken);
    else sessionStorage.removeItem("pouri_access_token");
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    errorBox.textContent = "";
    errorBox.classList.remove("show");

    const identifier = identifierInput.value.trim();
    const password = passwordInput.value;
    const validEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
    const validPhone = /^09\d{9}$/.test(identifier);

    if (!validEmail && !validPhone) return showError("ایمیل یا شماره موبایل معتبر وارد کنید.", identifierInput);
    if (!password) return showError("رمز عبور را وارد کنید.", passwordInput);

    submitBtn.disabled = true;
    submitBtn.classList.add("loading");

    try {
      if (window.PouriAPI?.isConfigured) {
        const response = await window.PouriAPI.auth.login({ identifier, password });
        if (!response?.accessToken) {
          throw new Error("ورود از سرور تأیید شد اما توکن نشست دریافت نشد.");
        }
        const user = response.user || {};
        const accountIdentifier = user.email || user.phone || identifier;
        setSession(accountIdentifier, response.accessToken, user.name || "");
      } else {
        const normalized = validEmail ? identifier.toLowerCase() : identifier;
        const user = readUsers().find(item =>
          (item.email && item.email.toLowerCase() === normalized) || item.phone === normalized
        );

        if (!user) throw new Error("حسابی با این مشخصات پیدا نشد.");
        if (user.password !== password) throw new Error("رمز عبور صحیح نیست.");

        setSession(user.email || user.phone);
      }

      window.location.href = "../index.html";
    } catch (error) {
      showError(error.message || "ورود انجام نشد. دوباره تلاش کنید.");
      submitBtn.disabled = false;
      submitBtn.classList.remove("loading");
    }
  });

  document.querySelectorAll(".toggle-password").forEach(button => {
    button.addEventListener("click", () => {
      const input = document.getElementById(button.dataset.target);
      if (input) input.type = input.type === "password" ? "text" : "password";
    });
  });

  const remembered = localStorage.getItem("pouri_current_user");
  if (remembered) {
    identifierInput.value = remembered;
    rememberInput.checked = true;
  }
})();
