(() => {
  "use strict";

  const $ = id => document.getElementById(id);
  const requestButton = $("requestCodeBtn");
  const verifyButton = $("verifyCodeBtn");
  const codeArea = $("codeArea");
  const codeInputsWrap = $("verificationInputs");
  const codeInputs = codeInputsWrap ? [...codeInputsWrap.querySelectorAll("input")] : [];
  const readCode = () => codeInputs.map(input => input.value).join("");
  const clearCode = () => codeInputs.forEach(input => { input.value = ""; });
  const demoCode = $("demoCode");
  const verifyDescription = $("verifyDescription");
  const verifySection = $("verifySection");
  const profileForm = $("profileForm");
  const status = $("accountStatus");
  const saveButton = $("saveProfileBtn");

  const API_MODE = Boolean(window.PouriAPI?.isConfigured);
  let challengeId = "";
  let verificationToken = "";
  let localCode = "";
  let codeExpiresAt = 0;
  let profile = null;
  let verificationInProgress = false;

  function activeIdentifier() {
    return sessionStorage.getItem("pouri_current_user") ||
      localStorage.getItem("pouri_current_user") || "";
  }

  function readUsers() {
    try {
      const value = JSON.parse(localStorage.getItem("pouri_users") || "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  }

  function showStatus(message, type = "error") {
    status.textContent = message;
    status.className = `account-status ${type}`;
  }

  function setBusy(button, busy, label) {
    if (!button) return;
    if (busy) {
      button.dataset.previousLabel = button.textContent;
      button.disabled = true;
      button.textContent = label;
    } else {
      button.disabled = false;
      if (button.dataset.previousLabel) {
        button.textContent = button.dataset.previousLabel;
        delete button.dataset.previousLabel;
      }
    }
  }

  function getLocalProfile() {
    const identifier = activeIdentifier();
    const normalized = identifier.toLowerCase();
    return readUsers().find(user =>
      String(user.email || "").toLowerCase() === normalized || user.phone === identifier
    ) || null;
  }

  async function loadProfile() {
    if (API_MODE) {
      const response = await window.PouriAPI.auth.getProfile();
      profile = response?.user || response;
    } else {
      profile = getLocalProfile();
    }

    if (!profile) {
      throw new Error("اطلاعات حساب پیدا نشد. دوباره وارد حساب شوید.");
    }

    return profile;
  }

  function maskContact(value) {
    if (!value) return "راه ارتباطی ثبت‌شده";
    if (value.includes("@")) {
      const [name, domain] = value.split("@");
      return `${name.slice(0, 2)}***@${domain}`;
    }
    return `${value.slice(0, 4)}***${value.slice(-2)}`;
  }

  async function requestVerification() {
    setBusy(requestButton, true, "در حال ارسال...");
    try {
      await loadProfile();

      if (API_MODE) {
        const response = await window.PouriAPI.auth.requestProfileEditVerification();
        if (!response?.challengeId) {
          throw new Error("شناسه تأیید از سرور دریافت نشد.");
        }
        challengeId = response.challengeId;
        verifyDescription.textContent = response.destination
          ? `کد تأیید به ${response.destination} ارسال شد.`
          : "کد تأیید به راه ارتباطی ثبت‌شده در حساب شما ارسال شد.";
        demoCode.hidden = true;
      } else {
        localCode = String(Math.floor(100000 + Math.random() * 900000));
        codeExpiresAt = Date.now() + 5 * 60 * 1000;
        demoCode.textContent = `کد آزمایشی شما: ${localCode}`;
        demoCode.hidden = false;
        const contact = profile.email || profile.phone;
        verifyDescription.textContent = `برای آزمایش محلی، کد برای ${maskContact(contact)} در نظر گرفته شده است.`;
      }

      codeArea.hidden = false;
      codeInputs[0]?.focus();
    } catch (error) {
      showStatus(error.message || "ارسال کد تأیید انجام نشد.");
    } finally {
      setBusy(requestButton, false);
    }
  }

  async function verifyIdentity() {
    if (verificationInProgress) return;
    const code = readCode().trim();
    if (!/^\d{6}$/.test(code)) {
      showStatus("کد تأیید باید دقیقاً ۶ رقم باشد.");
      codeInputs[0]?.focus();
      return;
    }

    verificationInProgress = true;
    setBusy(verifyButton, true, "در حال بررسی...");
    try {
      if (API_MODE) {
        const response = await window.PouriAPI.auth.verifyProfileEditVerification({
          challengeId,
          code
        });
        if (!response?.verificationToken) {
          throw new Error("تأیید انجام شد اما مجوز ویرایش از سرور دریافت نشد.");
        }
        verificationToken = response.verificationToken;
      } else {
        if (!localCode || Date.now() > codeExpiresAt) {
          throw new Error("مهلت کد تمام شده است. کد تازه دریافت کنید.");
        }
        if (code !== localCode) {
          throw new Error("کد واردشده صحیح نیست.");
        }
        verificationToken = "local-demo-verified";
      }

      await showProfileForm();
    } catch (error) {
      showStatus(error.message || "تأیید هویت انجام نشد.");
    } finally {
      verificationInProgress = false;
      setBusy(verifyButton, false);
    }
  }

  async function showProfileForm() {
    $("profileName").value = profile.name || "";
    $("profileEmail").value = profile.email || "";
    $("profilePhone").value = profile.phone || "";
    verifySection.hidden = true;
    profileForm.hidden = false;
    $("profileName").focus();
  }

  function validateProfile(data) {
    if (data.name.length < 3) return "نام باید حداقل ۳ کاراکتر باشد.";
    if (!data.email && !data.phone) return "حداقل ایمیل یا شماره موبایل را وارد کنید.";
    if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
      return "ایمیل واردشده معتبر نیست.";
    }
    if (data.phone && !/^09\d{9}$/.test(data.phone)) {
      return "شماره موبایل باید ۱۱ رقم و با 09 شروع شود.";
    }
    return "";
  }

  function saveLocalProfile(data) {
    const users = readUsers();
    const current = activeIdentifier();
    const userIndex = users.findIndex(user =>
      String(user.email || "").toLowerCase() === current.toLowerCase() || user.phone === current
    );
    if (userIndex < 0) throw new Error("حساب کاربری پیدا نشد.");

    const duplicate = users.some((user, index) => index !== userIndex &&
      ((data.email && user.email?.toLowerCase() === data.email.toLowerCase()) ||
       (data.phone && user.phone === data.phone))
    );
    if (duplicate) throw new Error("این ایمیل یا شماره موبایل قبلاً برای حساب دیگری ثبت شده است.");

    users[userIndex] = {
      ...users[userIndex],
      name: data.name,
      email: data.email || null,
      phone: data.phone || null
    };
    localStorage.setItem("pouri_users", JSON.stringify(users));

    const nextIdentifier = data.email || data.phone;
    const activeStorage = localStorage.getItem("pouri_current_user") ? localStorage : sessionStorage;
    const otherStorage = activeStorage === localStorage ? sessionStorage : localStorage;
    activeStorage.setItem("pouri_current_user", nextIdentifier);
    activeStorage.setItem("pouri_current_user_name", data.name);
    otherStorage.removeItem("pouri_current_user");
    otherStorage.removeItem("pouri_current_user_name");
  }

  async function saveProfile(event) {
    event.preventDefault();
    showStatus("");

    const data = {
      name: $("profileName").value.trim(),
      email: $("profileEmail").value.trim().toLowerCase(),
      phone: $("profilePhone").value.trim()
    };
    const validationMessage = validateProfile(data);
    if (validationMessage) {
      showStatus(validationMessage);
      return;
    }

    setBusy(saveButton, true, "در حال ذخیره...");
    try {
      if (API_MODE) {
        const response = await window.PouriAPI.auth.updateProfile({
          ...data,
          verificationToken
        });
        const updatedUser = response?.user || response;
        const nextIdentifier = updatedUser?.email || updatedUser?.phone || data.email || data.phone;
        if (nextIdentifier) {
          const activeStorage = localStorage.getItem("pouri_current_user") ? localStorage : sessionStorage;
          const otherStorage = activeStorage === localStorage ? sessionStorage : localStorage;
          activeStorage.setItem("pouri_current_user", nextIdentifier);
          activeStorage.setItem("pouri_current_user_name", updatedUser?.name || data.name);
          otherStorage.removeItem("pouri_current_user");
          otherStorage.removeItem("pouri_current_user_name");
        }
      } else {
        saveLocalProfile(data);
      }

      showStatus("اطلاعات حساب با موفقیت ذخیره شد.", "success");
      window.setTimeout(() => location.replace("../index.html"), 900);
    } catch (error) {
      showStatus(error.message || "ذخیره اطلاعات انجام نشد.");
      setBusy(saveButton, false);
    }
  }

  requestButton.addEventListener("click", requestVerification);
  verifyButton.addEventListener("click", verifyIdentity);
  codeInputs.forEach((input, index) => {
    input.addEventListener("input", () => {
      input.value = input.value.replace(/\D/g, "").slice(-1);
      status.textContent = "";
      status.className = "account-status";
      if (input.value && index < codeInputs.length - 1) codeInputs[index + 1].focus();
      if (readCode().length === 6) verifyIdentity();
    });

    input.addEventListener("keydown", event => {
      if (event.key === "Backspace" && !input.value && index > 0) codeInputs[index - 1].focus();
      if (event.key === "ArrowLeft" && index > 0) codeInputs[index - 1].focus();
      if (event.key === "ArrowRight" && index < codeInputs.length - 1) codeInputs[index + 1].focus();
    });

    input.addEventListener("paste", event => {
      const pasted = (event.clipboardData || window.clipboardData).getData("text").replace(/\D/g, "").slice(0, 6);
      if (!pasted) return;
      event.preventDefault();
      clearCode();
      pasted.split("").forEach((digit, position) => {
        if (codeInputs[position]) codeInputs[position].value = digit;
      });
      codeInputs[Math.min(pasted.length, 5)]?.focus();
      if (pasted.length === 6) verifyIdentity();
    });
  });
  profileForm.addEventListener("submit", saveProfile);

  if (!activeIdentifier()) {
    location.replace("./login.html");
    return;
  }

  loadProfile().then(user => {
    verifyDescription.textContent = `برای ادامه، مالکیت حساب ${maskContact(user.email || user.phone)} را تأیید کنید.`;
  }).catch(error => {
    showStatus(error.message || "دریافت اطلاعات حساب انجام نشد.");
    requestButton.disabled = true;
  });
})();
