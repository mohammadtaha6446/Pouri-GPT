(() => {
  "use strict";

  function createDialog(options = {}) {
    return new Promise(resolve => {
      const overlay = document.createElement("div");
      overlay.className = "app-dialog-backdrop";
      overlay.setAttribute("role", "presentation");

      const dialog = document.createElement("section");
      dialog.className = "app-dialog-card";
      dialog.setAttribute("role", "dialog");
      dialog.setAttribute("aria-modal", "true");
      dialog.setAttribute("aria-labelledby", "appDialogTitle");

      const heading = document.createElement("h2");
      heading.id = "appDialogTitle";
      heading.textContent = options.title || "توجه";

      const description = document.createElement("p");
      description.textContent = options.message || "";

      const form = document.createElement("form");
      form.className = "app-dialog-form";

      let field = null;
      if (options.input) {
        field = document.createElement(options.multiline ? "textarea" : "input");
        field.className = "app-dialog-input";
        field.placeholder = options.placeholder || "";
        field.value = options.value || "";
        field.maxLength = options.maxLength || 500;
        field.setAttribute("aria-label", options.inputLabel || options.title || "مقدار");
        form.appendChild(field);
      }

      const actions = document.createElement("div");
      actions.className = "app-dialog-actions";
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "app-dialog-cancel";
      cancel.textContent = options.cancelLabel || "انصراف";
      const accept = document.createElement("button");
      accept.type = "submit";
      accept.className = options.danger ? "app-dialog-confirm is-danger" : "app-dialog-confirm";
      accept.textContent = options.confirmLabel || "تأیید";
      actions.append(cancel, accept);
      form.appendChild(actions);
      dialog.append(heading, description, form);
      overlay.appendChild(dialog);
      document.body.appendChild(overlay);

      let settled = false;
      const finish = value => {
        if (settled) return;
        settled = true;
        document.removeEventListener("keydown", onKeyDown);
        overlay.remove();
        resolve(value);
      };
      const onKeyDown = event => {
        if (event.key === "Escape") finish(null);
      };

      cancel.addEventListener("click", () => finish(null));
      overlay.addEventListener("click", event => {
        if (event.target === overlay) finish(null);
      });
      form.addEventListener("submit", event => {
        event.preventDefault();
        if (options.input) {
          const value = field.value.trim();
          if (options.required !== false && !value) {
            field.focus();
            field.classList.add("is-invalid");
            return;
          }
          finish(value);
        } else {
          finish(true);
        }
      });
      document.addEventListener("keydown", onKeyDown);
      requestAnimationFrame(() => (field || accept).focus());
    });
  }

  window.PouriDialog = {
    prompt: options => createDialog({ ...options, input: true }),
    confirm: options => createDialog({ ...options, input: false })
  };
})();
