(() => {
  "use strict";

  const form = document.getElementById("forgotForm");
  if (!form) return;

  const identifierInput = document.getElementById("identifier");
  const errorBox = document.getElementById("formError");
  const submitBtn = document.getElementById("submitBtn");

  function showError(message) {
    errorBox.textContent = message;
    errorBox.classList.add("show");
    identifierInput.focus();
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    errorBox.textContent = "";
    errorBox.classList.remove("show");

    const identifier = identifierInput.value.trim();
    const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
    const isPhone = /^09\d{9}$/.test(identifier);

    if (!isEmail && !isPhone) {
      showError("ایمیل یا شماره موبایل معتبر وارد کنید.");
      return;
    }

    submitBtn.disabled = true;
    submitBtn.classList.add("loading");

    try {
      if (window.PouriAPI?.isConfigured) {
        const response = await window.PouriAPI.auth.requestPasswordReset({ identifier });
        if (!response?.challengeId) throw new Error("سرور شناسه بازیابی را برنگرداند.");

        sessionStorage.setItem("pouri_api_pending_reset", JSON.stringify({
          challengeId: response.challengeId,
          identifier
        }));
      } else {
        let users = [];
        try {
          const stored = JSON.parse(localStorage.getItem("pouri_users") || "[]");
          users = Array.isArray(stored) ? stored : [];
        } catch {
          users = [];
        }

        const normalized = isEmail ? identifier.toLowerCase() : identifier;
        const user = users.find(item =>
          (item.email && item.email.toLowerCase() === normalized) || item.phone === normalized
        );

        if (!user) throw new Error("حسابی با این مشخصات پیدا نشد.");

        sessionStorage.setItem("pouri_pending_reset", JSON.stringify({
          email: user.email || null,
          phone: user.phone || null
        }));
      }

      window.location.href = "./opt.html?mode=reset";
    } catch (error) {
      showError(error.message || "درخواست بازیابی انجام نشد. دوباره تلاش کنید.");
      submitBtn.disabled = false;
      submitBtn.classList.remove("loading");
    }
  });
})();
