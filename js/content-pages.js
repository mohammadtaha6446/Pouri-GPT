(() => {
  "use strict";

  const forms = document.querySelectorAll("[data-local-form]");
  document.querySelectorAll("[data-mode-note]").forEach(note => {
    if (window.PouriAPI?.isConfigured) {
      note.textContent = "پیام شما از طریق اتصال امن به سرویس پشتیبانی ارسال می‌شود. اطلاعات حساس یا رمز عبور را در متن پیام ننویسید.";
    }
  });

  forms.forEach(form => {
    const status = form.querySelector("[data-form-status]");
    const storageKey = form.dataset.localForm;
    const submitButton = form.querySelector('button[type="submit"]');

    form.addEventListener("submit", async event => {
      event.preventDefault();
      if (!form.reportValidity()) return;

      const values = Object.fromEntries(new FormData(form).entries());
      const record = {
        ...values,
        submittedAt: new Date().toISOString()
      };

      submitButton.disabled = true;
      try {
        if (window.PouriAPI?.isConfigured) {
          if (storageKey === "pouri_support_requests") {
            await window.PouriAPI.support.send(record);
          } else {
            await window.PouriAPI.support.feedback(record);
          }
          status.textContent = "پیام شما با موفقیت برای سرور ارسال شد.";
        } else {
          const savedItems = JSON.parse(localStorage.getItem(storageKey) || "[]");
          if (!Array.isArray(savedItems)) throw new Error("Invalid saved data");
          savedItems.unshift(record);
          localStorage.setItem(storageKey, JSON.stringify(savedItems.slice(0, 50)));
          status.textContent = "پیام فقط در همین مرورگر ذخیره شد؛ به سرور ارسال نشده است.";
        }

        status.className = "form-status success";
        form.reset();
      } catch (error) {
        status.textContent = error.message || "ثبت پیام انجام نشد. دوباره تلاش کنید.";
        status.className = "form-status error";
      } finally {
        submitButton.disabled = false;
      }
    });
  });
})();
