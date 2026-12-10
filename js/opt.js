(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const form = $("otpForm");
  if (!form) return;

  const mode = new URLSearchParams(location.search).get("mode") || "signup";
  const title = $("pageTitle");
  const subtitle = $("pageSubtitle");
  const hint = $("otpHint");
  const inputsWrap = $("otpInputs");
  const inputs = [...inputsWrap.querySelectorAll("input")];
  const demo = $("otpDemo");
  const demoValue = $("otpDemoValue");
  const error = $("formError");
  const resend = $("resendBtn");
  const timerText = $("otpTimer");
  const submit = $("submitBtn");
  const label = $("btnLabel");
  const back = $("backWrap");

  const USERS_KEY = "pouri_users";
  const PENDING_SIGNUP = "pouri_pending_signup";
  const PENDING_RESET = "pouri_pending_reset";
  const PENDING_ACCOUNT_EDIT = "pouri_pending_account_edit";
  let code = "";
  let timerId = null;
  let seconds = 60;
  let resetVerified = false;
  let codeExpiresAt = 0;
  let codeVerified = false;

  async function runApiOtp(pendingApi) {
    const purpose = mode === "reset" ? "password-reset" : mode === "account-edit" ? "account-contact" : "signup";
    let timerId = null;
    let secondsLeft = 60;
    let verifiedCode = "";
    let verifying = false;

    demo.hidden = true;
    title.textContent = mode === "reset" ? "تأیید کد بازیابی" : mode === "account-edit" ? "تأیید راه ارتباطی جدید" : "تأیید حساب";
    subtitle.textContent = mode === "reset"
      ? "کد ارسال‌شده را وارد کنید تا رمز عبور تازه تنظیم شود."
      : mode === "account-edit"
        ? "کد ارسال‌شده را برای تأیید راه ارتباطی جدید وارد کنید."
        : "کد ارسال‌شده را برای تکمیل ثبت‌نام وارد کنید.";
    hint.textContent = `کد تأیید برای ${pendingApi.identifier || pendingApi.contact} ارسال شده است.`;
    label.textContent = "تأیید و ادامه";
    back.innerHTML = mode === "reset"
      ? 'بازگشت به <a href="./forgot.html">بازیابی رمز</a>'
      : mode === "account-edit"
        ? 'بازگشت به <a href="./account-verify.html">ویرایش اطلاعات</a>'
        : 'بازگشت به <a href="./sign up.html">ثبت‌نام</a>';

    function setError(message) {
      error.textContent = message;
      error.classList.add("show");
      if (resetVerified) $("newPassword")?.focus();
      else inputs[0]?.focus();
    }

    function clearError() {
      error.textContent = "";
      error.classList.remove("show");
      inputs.forEach(input => input.classList.remove("invalid"));
    }

    function startTimer() {
      clearInterval(timerId);
      secondsLeft = 60;
      resend.disabled = true;
      timerText.textContent = `تا ${secondsLeft} ثانیه`;
      timerId = setInterval(() => {
        secondsLeft -= 1;
        if (secondsLeft <= 0) {
          clearInterval(timerId);
          timerText.textContent = "";
          resend.disabled = false;
        } else {
          timerText.textContent = `تا ${secondsLeft} ثانیه`;
        }
      }, 1000);
    }

    function showPasswordFields() {
      resetVerified = true;
      clearInterval(timerId);
      inputsWrap.hidden = true;
      demo.hidden = true;
      resend.parentElement.hidden = true;
      hint.textContent = "";
      title.textContent = "تنظیم رمز عبور جدید";
      subtitle.textContent = "یک رمز تازه برای حساب خود انتخاب کنید.";
      label.textContent = "ذخیره رمز جدید";
      const fields = document.createElement("div");
      fields.className = "reset-password-fields";
      fields.innerHTML = `
        <div class="field">
          <label for="newPassword">رمز عبور جدید</label>
          <div class="input-wrap"><input id="newPassword" type="password" autocomplete="new-password" placeholder="حداقل ۸ کاراکتر"></div>
        </div>
        <div class="field">
          <label for="confirmPassword">تکرار رمز عبور جدید</label>
          <div class="input-wrap"><input id="confirmPassword" type="password" autocomplete="new-password" placeholder="رمز را دوباره وارد کنید"></div>
        </div>`;
      form.insertBefore(fields, error);
      $("newPassword").focus();
    }

    async function verify() {
      clearError();
      const entered = inputs.map(input => input.value).join("");
      if (!/^\d{6}$/.test(entered)) {
        setError("کد باید دقیقاً ۶ رقم باشد.");
        return;
      }
      if (verifying) return;
      verifying = true;

      submit.disabled = true;
      submit.classList.add("loading");
      try {
        const response = await window.PouriAPI.auth.verifyCode({
          challengeId: pendingApi.challengeId,
          code: entered,
          purpose
        });
        verifiedCode = entered;

        if (mode === "reset") {
          showPasswordFields();
        } else if (mode === "account-edit") {
          sessionStorage.setItem("pouri_api_verified_account_edit", JSON.stringify({
            challengeId: pendingApi.challengeId,
            contact: pendingApi.contact,
            contactType: pendingApi.contactType
          }));
          sessionStorage.removeItem("pouri_api_pending_account_edit");
          window.location.href = "./edit-profile.html";
          return;
        } else {
          if (!response?.accessToken) {
            throw new Error("ثبت‌نام تأیید شد اما توکن ورود از سرور دریافت نشد.");
          }
          const user = response.user || {};
          const identifier = user.email || user.phone || pendingApi.identifier;
          localStorage.setItem("pouri_current_user", identifier);
          localStorage.setItem("pouri_current_user_name", user.name || "");
          sessionStorage.removeItem("pouri_current_user");
          sessionStorage.setItem("pouri_access_token", response.accessToken);
          sessionStorage.removeItem("pouri_api_pending_signup");
          window.location.href = "../index.html";
          return;
        }
      } catch (error) {
        setError(error.message || "کد تأیید نشد. دوباره تلاش کنید.");
      } finally {
        verifying = false;
        submit.disabled = false;
        submit.classList.remove("loading");
      }
    }

    async function savePassword() {
      const newPassword = $("newPassword").value;
      const confirmPassword = $("confirmPassword").value;
      if (newPassword.length < 8 || !/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
        setError("رمز عبور باید حداقل ۸ کاراکتر و شامل حروف انگلیسی و عدد باشد.");
        return;
      }
      if (newPassword !== confirmPassword) {
        setError("تکرار رمز عبور مطابقت ندارد.");
        return;
      }

      submit.disabled = true;
      submit.classList.add("loading");
      try {
        await window.PouriAPI.auth.resetPassword({
          challengeId: pendingApi.challengeId,
          code: verifiedCode,
          password: newPassword
        });
        sessionStorage.removeItem("pouri_api_pending_reset");
        window.location.href = "./login.html";
      } catch (error) {
        setError(error.message || "تغییر رمز عبور انجام نشد.");
        submit.disabled = false;
        submit.classList.remove("loading");
      }
    }

    inputs.forEach((input, index) => {
      input.addEventListener("input", () => {
        input.value = input.value.replace(/\D/g, "").slice(-1);
        clearError();
        if (input.value && index < inputs.length - 1) inputs[index + 1].focus();
        if (index === inputs.length - 1 && inputs.map(item => item.value).join("").length === 6) verify();
      });
      input.addEventListener("keydown", event => {
        if (event.key === "Backspace" && !input.value && index > 0) inputs[index - 1].focus();
        if (event.key === "ArrowLeft" && index > 0) inputs[index - 1].focus();
        if (event.key === "ArrowRight" && index < inputs.length - 1) inputs[index + 1].focus();
      });
      input.addEventListener("paste", event => {
        const pasted = (event.clipboardData || window.clipboardData).getData("text").replace(/\D/g, "").slice(0, 6);
        if (!pasted) return;
        event.preventDefault();
        pasted.split("").forEach((digit, position) => { if (inputs[position]) inputs[position].value = digit; });
        inputs[Math.min(pasted.length, 5)].focus();
        if (pasted.length === 6) verify();
      });
    });

    resend.addEventListener("click", async () => {
      clearError();
      resend.disabled = true;
      try {
        await window.PouriAPI.auth.resendCode({
          challengeId: pendingApi.challengeId,
          purpose
        });
        inputs.forEach(input => input.value = "");
        startTimer();
        inputs[0].focus();
      } catch (error) {
        setError(error.message || "ارسال دوباره کد انجام نشد.");
        resend.disabled = false;
      }
    });

    form.addEventListener("submit", event => {
      event.preventDefault();
      if (resetVerified) savePassword();
      else verify();
    });

    startTimer();
    inputs[0]?.focus();
  }

  const apiPendingKey = mode === "reset"
    ? "pouri_api_pending_reset"
    : mode === "account-edit"
      ? "pouri_api_pending_account_edit"
      : "pouri_api_pending_signup";
  let apiPending = null;
  try {
    apiPending = JSON.parse(sessionStorage.getItem(apiPendingKey) || "null");
  } catch {
    apiPending = null;
  }

  if (window.PouriAPI?.isConfigured && apiPending?.challengeId) {
    runApiOtp(apiPending);
    return;
  }

  function getUsers() {
    try {
      const value = JSON.parse(localStorage.getItem(USERS_KEY) || "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  function generateCode() {
    return String(Math.floor(100000 + Math.random() * 900000));
  }

  function pendingData() {
    try {
      return JSON.parse(sessionStorage.getItem(mode === "reset" ? PENDING_RESET : mode === "account-edit" ? PENDING_ACCOUNT_EDIT : PENDING_SIGNUP) || "null");
    } catch { return null; }
  }

  const pending = pendingData();
  if (!pending) {
    location.replace(mode === "reset" ? "./forgot.html" : mode === "account-edit" ? "./account-verify.html" : "./sign up.html");
    return;
  }

  if (mode === "account-edit") {
    title.textContent = "تأیید اطلاعات تماس";
    subtitle.textContent = "کد آزمایشی برای تأیید ایمیل یا شماره جدید نمایش داده می‌شود.";
    label.textContent = "تأیید و ادامه";
  }

  if (mode === "account-edit") {
    const activeIdentifier = localStorage.getItem("pouri_current_user") || sessionStorage.getItem("pouri_current_user");
    if (!activeIdentifier || pending.oldIdentifier !== activeIdentifier || !pending.contact) {
      sessionStorage.removeItem(PENDING_ACCOUNT_EDIT);
      location.replace("./account-verify.html");
      return;
    }
  }

  const identifier = mode === "account-edit" ? pending.contact : (pending.email || pending.phone || "");
  const masked = identifier.includes("@")
    ? `${identifier.slice(0, 2)}***@${identifier.split("@")[1]}`
    : `${identifier.slice(0, 4)}***${identifier.slice(-2)}`;

  function showError(message) {
    error.textContent = message;
    error.classList.add("show");

    if (resetVerified) {
      const firstField = $("newPassword");
      firstField?.focus();
      return;
    }

    inputs.forEach(input => input.classList.add("invalid"));
    inputs[0]?.focus();
  }

  function clearError() {
    error.textContent = "";
    error.classList.remove("show");
    inputs.forEach(input => input.classList.remove("invalid"));
  }

  function issueCode() {
    code = generateCode();
    codeVerified = false;
    codeExpiresAt = Date.now() + 60_000;
    demoValue.textContent = code;
    demo.hidden = false;
    // This is a front-end demonstration. A real OTP must be generated and delivered by a server.
    sessionStorage.setItem("pouri_otp_state", JSON.stringify({ mode, code }));
    inputs.forEach(input => input.value = "");
    startTimer();
  }

  function startTimer() {
    clearInterval(timerId);
    seconds = 60;
    resend.disabled = true;
    timerText.textContent = `تا ${seconds} ثانیه`;
    timerId = setInterval(() => {
      seconds -= 1;
      if (seconds <= 0) {
        clearInterval(timerId);
        code = "";
        timerText.textContent = "";
        resend.disabled = false;
      } else {
        timerText.textContent = `تا ${seconds} ثانیه`;
      }
    }, 1000);
  }

  function collectCode() {
    return inputs.map(input => input.value).join("");
  }

  function showResetFields() {
    resetVerified = true;
    clearInterval(timerId);
    title.textContent = "تنظیم رمز عبور جدید";
    subtitle.textContent = "یک رمز تازه برای حساب خود انتخاب کنید.";
    hint.textContent = "";
    inputsWrap.hidden = true;
    demo.hidden = true;
    resend.parentElement.hidden = true;
    label.textContent = "ذخیره رمز جدید";
    back.innerHTML = 'بازگشت به <a href="./login.html">ورود</a>';

    const fields = document.createElement("div");
    fields.className = "reset-password-fields";
    fields.innerHTML = `
      <div class="field">
        <label for="newPassword">رمز عبور جدید</label>
        <div class="input-wrap"><input id="newPassword" type="password" autocomplete="new-password" placeholder="حداقل ۸ کاراکتر"></div>
      </div>
      <div class="field">
        <label for="confirmPassword">تکرار رمز عبور جدید</label>
        <div class="input-wrap"><input id="confirmPassword" type="password" autocomplete="new-password" placeholder="رمز را دوباره وارد کنید"></div>
      </div>`;
    form.insertBefore(fields, error);
    $("newPassword").focus();
  }

  function verifyCode() {
    clearError();
    const entered = collectCode();
    if (!/^\d{6}$/.test(entered)) return showError("کد باید دقیقاً ۶ رقم باشد.");
    if (!code || Date.now() > codeExpiresAt) return showError("مهلت کد تمام شده است. کد تازه دریافت کنید.");
    if (entered !== code) return showError("کد واردشده صحیح نیست.");
    if (codeVerified) return;
    codeVerified = true;

    if (mode === "reset") {
      showResetFields();
      return;
    }

    if (mode === "account-edit") {
      pending.verified = true;
      sessionStorage.setItem("pouri_verified_account_edit", JSON.stringify(pending));
      sessionStorage.removeItem(PENDING_ACCOUNT_EDIT);
      sessionStorage.removeItem("pouri_otp_state");
      clearInterval(timerId);
      location.href = "./edit-profile.html";
      return;
    }

    const users = getUsers();
    const exists = users.some(user =>
      (pending.email && user.email === pending.email) ||
      (pending.phone && user.phone === pending.phone)
    );
    if (exists) return showError("این حساب قبلاً ثبت شده است.");

    users.push({
      name: pending.name,
      email: pending.email || null,
      phone: pending.phone || null,
      password: pending.password
    });
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
    localStorage.setItem("pouri_current_user", pending.email || pending.phone);
    sessionStorage.removeItem(PENDING_SIGNUP);
    sessionStorage.removeItem("pouri_otp_state");
    submit.disabled = true;
    submit.classList.add("loading");
    location.href = "../index.html";
  }

  function saveNewPassword() {
    const newPassword = $("newPassword").value;
    const confirmPassword = $("confirmPassword").value;
    if (newPassword.length < 8) return showError("رمز عبور باید حداقل ۸ کاراکتر باشد.");
    if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
      return showError("رمز عبور باید شامل حروف انگلیسی و عدد باشد.");
    }
    if (newPassword !== confirmPassword) return showError("تکرار رمز عبور مطابقت ندارد.");

    const users = getUsers();
    const user = users.find(item =>
      (pending.email && item.email === pending.email) ||
      (pending.phone && item.phone === pending.phone)
    );
    if (!user) return showError("حساب کاربری پیدا نشد. دوباره فرایند بازیابی را شروع کنید.");

    user.password = newPassword;
    localStorage.setItem(USERS_KEY, JSON.stringify(users));
    sessionStorage.removeItem(PENDING_RESET);
    sessionStorage.removeItem("pouri_otp_state");
    submit.disabled = true;
    submit.classList.add("loading");
    location.href = "./login.html";
  }

  inputs.forEach((input, index) => {
    input.addEventListener("input", () => {
      input.value = input.value.replace(/\D/g, "").slice(-1);
      clearError();
      if (input.value && index < inputs.length - 1) inputs[index + 1].focus();
      if (index === inputs.length - 1 && collectCode().length === 6) verifyCode();
    });

    input.addEventListener("keydown", event => {
      if (event.key === "Backspace" && !input.value && index > 0) {
        inputs[index - 1].focus();
      } else if (event.key === "ArrowLeft" && index > 0) {
        inputs[index - 1].focus();
      } else if (event.key === "ArrowRight" && index < inputs.length - 1) {
        inputs[index + 1].focus();
      }
    });

    input.addEventListener("paste", event => {
      const pasted = (event.clipboardData || window.clipboardData).getData("text").replace(/\D/g, "").slice(0, 6);
      if (!pasted) return;
      event.preventDefault();
      pasted.split("").forEach((digit, i) => { if (inputs[i]) inputs[i].value = digit; });
      inputs[Math.min(pasted.length, 5)].focus();
      if (pasted.length === 6) verifyCode();
    });
  });

  resend.addEventListener("click", () => {
    clearError();
    issueCode();
    inputs[0].focus();
  });

  form.addEventListener("submit", event => {
    event.preventDefault();
    if (resetVerified) saveNewPassword();
    else verifyCode();
  });

  if (mode === "reset") {
    title.textContent = "تأیید کد بازیابی";
    subtitle.textContent = "کد آزمایشی را وارد کنید تا رمز تازه تنظیم شود.";
    label.textContent = "تأیید کد";
    back.innerHTML = 'بازگشت به <a href="./forgot.html">بازیابی رمز</a>';
  } else if (mode === "account-edit") {
    title.textContent = "تأیید راه ارتباطی جدید";
    subtitle.textContent = "کد ۶ رقمی آزمایشی را وارد کنید تا به مرحله ویرایش اطلاعات بروید.";
    hint.textContent = `کد برای ${masked} در نظر گرفته شده است.`;
    label.textContent = "تأیید و ادامه";
    back.innerHTML = 'بازگشت به <a href="./account-verify.html">تأیید هویت</a>';
  } else {
    title.textContent = "تأیید حساب";
    subtitle.textContent = "کد ۶ رقمی را برای تکمیل ثبت‌نام وارد کنید.";
    hint.textContent = `کد برای ${masked} در نظر گرفته شده است.`;
    label.textContent = "تأیید و ساخت حساب";
    back.innerHTML = 'بازگشت به <a href="./sign up.html">ثبت‌نام</a>';
  }

  issueCode();
  inputs[0].focus();
})();