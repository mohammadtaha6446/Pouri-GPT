(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const form = $("signupForm");
  if (!form) return;

  const nameInput = $("name");
  const methodSelect = $("method");
  const emailInput = $("email");
  const phoneInput = $("phone");
  const passwordInput = $("password");
  const confirmInput = $("confirm");
  const errorBox = $("formError");
  const submitBtn = $("submitBtn");
  const emailField = $("emailField");
  const phoneField = $("phoneField");

  const USERS_KEY = "pouri_users";
  const PENDING_KEY = "pouri_pending_signup";

  function users() {
    try {
      const value = JSON.parse(localStorage.getItem(USERS_KEY) || "[]");
      return Array.isArray(value) ? value : [];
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

  function clearError() {
    errorBox.textContent = "";
    errorBox.classList.remove("show");
    document.querySelectorAll(".input-wrap.invalid").forEach(node => node.classList.remove("invalid"));
  }

  function updateMethod() {
    const useEmail = methodSelect.value === "email";
    emailField.hidden = !useEmail;
    phoneField.hidden = useEmail;
    emailInput.required = useEmail;
    phoneInput.required = !useEmail;
  }

  methodSelect.addEventListener("change", updateMethod);
  updateMethod();

  document.querySelectorAll(".toggle-password").forEach(button => {
    button.addEventListener("click", () => {
      const input = $(button.dataset.target);
      if (input) input.type = input.type === "password" ? "text" : "password";
    });
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    clearError();

    const name = nameInput.value.trim();
    const method = methodSelect.value;
    const email = emailInput.value.trim().toLowerCase();
    const phone = phoneInput.value.trim();
    const password = passwordInput.value;
    const identifier = method === "email" ? email : phone;

    if (name.length < 3) return showError("نام باید حداقل ۳ حرف باشد.", nameInput);
    if (method === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return showError("ایمیل واردشده معتبر نیست.", emailInput);
    }
    if (method === "phone" && !/^09\d{9}$/.test(phone)) {
      return showError("شماره موبایل باید ۱۱ رقم و با 09 شروع شود.", phoneInput);
    }
    if (password.length < 8) return showError("رمز عبور باید حداقل ۸ کاراکتر باشد.", passwordInput);
    if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
      return showError("رمز عبور باید شامل حروف انگلیسی و عدد باشد.", passwordInput);
    }
    if (password !== confirmInput.value) return showError("تکرار رمز عبور مطابقت ندارد.", confirmInput);

    submitBtn.disabled = true;
    submitBtn.classList.add("loading");

    try {
      if (window.PouriAPI?.isConfigured) {
        const response = await window.PouriAPI.auth.register({
          name,
          email: method === "email" ? email : null,
          phone: method === "phone" ? phone : null,
          password
        });

        if (!response?.challengeId) {
          throw new Error("سرور شناسه تأیید را برنگرداند.");
        }

        sessionStorage.setItem("pouri_api_pending_signup", JSON.stringify({
          challengeId: response.challengeId,
          identifier: email || phone,
          method
        }));
      } else {
        const exists = users().some(user =>
          method === "email"
            ? Boolean(user.email && user.email.toLowerCase() === email)
            : user.phone === phone
        );
        if (exists) throw new Error("با این ایمیل یا شماره قبلاً حساب ساخته شده است.");

        sessionStorage.setItem(PENDING_KEY, JSON.stringify({
          name,
          email: method === "email" ? email : null,
          phone: method === "phone" ? phone : null,
          password
        }));
      }

      window.location.href = "./opt.html?mode=signup";
    } catch (error) {
      showError(error.message || "ثبت‌نام انجام نشد. دوباره تلاش کنید.");
      submitBtn.disabled = false;
      submitBtn.classList.remove("loading");
    }
  });
})();