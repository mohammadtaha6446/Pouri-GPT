(() => {
  "use strict";

  const STORAGE = {
    chats: "pouri_chats",
    projects: "pouri_projects"
  };

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
  const readList = key => {
    try {
      const value = JSON.parse(localStorage.getItem(key) || "[]");
      return Array.isArray(value) ? value : [];
    } catch {
      return [];
    }
  };

  let chats = readList(STORAGE.chats);
  let projects = readList(STORAGE.projects);
  let currentChatId = null;
  let currentProjectId = null;
  let selectedFiles = [];
  const activePreviewUrls = new Set();
  let isTyping = false;
  let activeView = "chat";
  let scrollHideTimer = null;

  const sidebar = $("#sidebar");
  const chatHistory = $("#chatHistory");
  const welcomeState = $("#welcomeState");
  const messages = $("#messages");
  const chatContainer = $("#chatContainer");
  const inputArea = $(".input-area");
  const inputWrapper = $(".input-wrapper");
  const messageInput = $("#messageInput");
  const sendBtn = $("#sendBtn");
  const fileInput = $("#fileInput");
  const attachBtn = $("#attachBtn");

  if (!sidebar || !chatHistory || !messages || !messageInput || !sendBtn) return;

  if (!window.PouriAuth?.requireSession()) return;

  const overlay = document.createElement("div");
  overlay.className = "sidebar-overlay";
  document.body.appendChild(overlay);

  function saveData() {
    try {
      if (localStorage.getItem("pouri_save_chats") !== "false") {
        localStorage.setItem(STORAGE.chats, JSON.stringify(chats));
        localStorage.setItem(STORAGE.projects, JSON.stringify(projects));
      }
    } catch (error) {
      notify("ذخیره‌سازی مرورگر با مشکل روبه‌رو شد.");
    }
  }

  function makeElement(tag, className = "", text = "") {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== "") element.textContent = text;
    return element;
  }

  function notify(message) {
    let toast = $("#appToast");
    if (!toast) {
      toast = makeElement("div", "app-toast");
      toast.id = "appToast";
      toast.setAttribute("role", "status");
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.classList.add("show");
    clearTimeout(notify.timer);
    notify.timer = setTimeout(() => toast.classList.remove("show"), 2300);
  }

  function closeSidebar() {
    sidebar.classList.remove("open");
    overlay.classList.remove("show");
  }

  $("#menuBtn")?.addEventListener("click", () => {
    sidebar.classList.add("open");
    overlay.classList.add("show");
  });
  $("#closeSidebar")?.addEventListener("click", closeSidebar);
  overlay.addEventListener("click", closeSidebar);

  function updateSendButton() {
    sendBtn.disabled = (!messageInput.value.trim() && selectedFiles.length === 0) || isTyping;
  }

  function resizeInput() {
    messageInput.style.height = "auto";
    messageInput.style.height = `${Math.min(messageInput.scrollHeight, 150)}px`;
  }

  messageInput.addEventListener("input", () => {
    resizeInput();
    updateSendButton();
  });
  messageInput.addEventListener("keydown", event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!sendBtn.disabled) sendMessage();
    }
  });
  sendBtn.addEventListener("click", sendMessage);

  function currentConversation() {
    if (currentProjectId !== null) {
      return projects.find(project => String(project.id) === String(currentProjectId)) || null;
    }
    return chats.find(chat => String(chat.id) === String(currentChatId)) || null;
  }

  function setActiveNavigation(view) {
    $$(".nav-item[data-view]").forEach(item => {
      item.classList.toggle("active", item.dataset.view === view);
    });
  }

  function showChatScreen() {
    activeView = "chat";
    currentProjectId = null;
    inputArea.hidden = false;
    welcomeState.style.display = "flex";
    messages.style.display = "none";
    messages.replaceChildren();
    setActiveNavigation("chat");
    renderHistory();
  }

  function startNewChat() {
    currentChatId = null;
    currentProjectId = null;
    activeView = "chat";
    messageInput.value = "";
    messageInput.placeholder = "هر چیزی بپرسید...";
    clearSelectedFiles();
    resizeInput();
    updateSendButton();
    showChatScreen();
    closeSidebar();
    messageInput.focus();
  }

  $("#newChatBtn")?.addEventListener("click", startNewChat);

  $$(".nav-item[data-view]").forEach(item => {
    item.addEventListener("click", event => {
      event.preventDefault();
      const view = item.dataset.view;
      if (view === "image") {
        currentChatId = null;
        currentProjectId = null;
        showChatScreen();
        messageInput.placeholder = "تصویری که می‌خواهید بسازید را توصیف کنید...";
        messageInput.focus();
        closeSidebar();
        notify("برای ساخت تصویر، توضیحات تصویر را در چت بنویسید.");
        return;
      }
      if (view === "chat") {
        setActiveNavigation("chat");
        currentProjectId = null;
        if (currentChatId !== null) openChat(currentChatId);
        else showChatScreen();
      } else if (view === "projects") {
        currentProjectId = null;
        setActiveNavigation(view);
        renderCollection(view);
      }
      closeSidebar();
    });
  });

  function renderHistory() {
    chatHistory.replaceChildren();
    chats.forEach(chat => {
      const item = makeElement("div", `history-item${String(chat.id) === String(currentChatId) && currentProjectId === null ? " active" : ""}`);
      const title = makeElement("button", "history-title", chat.title || "گفتگوی جدید");
      title.type = "button";
      title.addEventListener("click", () => openChat(chat.id));

      const more = makeElement("button", "history-action", "⋯");
      more.type = "button";
      more.title = "گزینه‌های گفتگو";
      more.setAttribute("aria-label", "گزینه‌های گفتگو");
      more.setAttribute("aria-expanded", "false");

      const menu = makeElement("div", "history-menu");
      menu.hidden = true;
      const options = [
        ["تغییر نام گفتگو", () => renameChat(chat.id), ""],
        ["حذف گفتگو", () => deleteChat(chat.id), "danger"]
      ];
      options.forEach(([label, action, extraClass]) => {
        const button = makeElement("button", `history-menu-item ${extraClass}`, label);
        button.type = "button";
        button.addEventListener("click", event => {
          event.stopPropagation();
          menu.hidden = true;
          more.setAttribute("aria-expanded", "false");
          action();
        });
        menu.appendChild(button);
      });

      more.addEventListener("click", event => {
        event.stopPropagation();
        $$(".history-menu").forEach(other => { if (other !== menu) other.hidden = true; });
        menu.hidden = !menu.hidden;
        more.setAttribute("aria-expanded", String(!menu.hidden));
        if (!menu.hidden) {
          requestAnimationFrame(() => {
            const rect = more.getBoundingClientRect();
            const menuRect = menu.getBoundingClientRect();
            const left = Math.max(8, Math.min(rect.left, window.innerWidth - menuRect.width - 8));
            const top = rect.bottom + menuRect.height < window.innerHeight
              ? rect.bottom + 6
              : Math.max(8, rect.top - menuRect.height - 6);
            menu.style.left = `${left}px`;
            menu.style.top = `${top}px`;
          });
        }
      });

      item.append(title, more, menu);
      chatHistory.appendChild(item);
    });
  }

  document.addEventListener("click", event => {
    if (!event.target.closest(".history-item")) {
      $$(".history-menu").forEach(menu => { menu.hidden = true; });
      $$(".history-action").forEach(button => button.setAttribute("aria-expanded", "false"));
    }
  });

  function openChat(id) {
    const chat = chats.find(item => String(item.id) === String(id));
    if (!chat) return;
    currentChatId = chat.id;
    currentProjectId = null;
    activeView = "chat";
    inputArea.hidden = false;
    welcomeState.style.display = "none";
    messages.style.display = "flex";
    messages.replaceChildren();
    (chat.messages || []).forEach(message => appendMessage(message, false));
    setActiveNavigation("chat");
    renderHistory();
    closeSidebar();
    scrollToBottom();
    updateSendButton();
  }

  function openProject(id) {
    const project = projects.find(item => String(item.id) === String(id));
    if (!project) return;
    currentProjectId = project.id;
    currentChatId = null;
    activeView = "project-chat";
    inputArea.hidden = false;
    welcomeState.style.display = "none";
    messages.style.display = "flex";
    messages.replaceChildren();
    const heading = makeElement("div", "project-chat-heading");
    heading.append(makeElement("h2", "", project.name), makeElement("p", "", "گفتگوی اختصاصی این پروژه"));
    messages.appendChild(heading);
    (project.messages || []).forEach(message => appendMessage(message, false));
    renderHistory();
    setActiveNavigation("projects");
    closeSidebar();
    scrollToBottom();
  }

  function addMessageAction(type, label, callback) {
    const button = makeElement("button", `message-tool-btn tool-${type}`);
    button.type = "button";
    button.title = label;
    button.setAttribute("aria-label", label);
    const icons = {
      copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></svg>',
      like: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10v11H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3Zm0 0 5-8c2 0 3 1 3 3l-1 5h5a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 2H7"/></svg>',
      edit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14 5 5 5M4 20l4.5-1 11-11a2.1 2.1 0 0 0-3-3l-11 11L4 20Z"/></svg>',
      regenerate: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 7v5h-5M4 17v-5h5"/><path d="M5.5 9A7 7 0 0 1 18 6l2 6M4 12l2 6a7 7 0 0 0 12.5-3"/></svg>'
    };
    button.innerHTML = `${icons[type]}<span>${label}</span>`;
    button.addEventListener("click", callback);
    return button;
  }

  async function copyText(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
      } else {
        const temp = makeElement("textarea");
        temp.value = text;
        temp.style.cssText = "position:fixed;opacity:0;pointer-events:none";
        document.body.appendChild(temp);
        temp.select();
        const success = document.execCommand("copy");
        temp.remove();
        if (!success) throw new Error("copy failed");
      }
      notify("متن کپی شد.");
    } catch {
      notify("کپی متن انجام نشد.");
    }
  }

  function renderMessageContent(container, source) {
    const text = String(source || "");
    const blocks = text.split(/```/);
    blocks.forEach((part, index) => {
      if (index % 2 === 1) {
        const lines = part.split("\n");
        const language = /^[a-zA-Z0-9_+#.-]+$/.test(lines[0].trim()) ? lines.shift().trim() : "";
        const pre = makeElement("pre", "message-code-block");
        const code = makeElement("code");
        if (language) code.dataset.language = language;
        code.textContent = lines.join("\n");
        pre.appendChild(code);
        container.appendChild(pre);
        return;
      }

      const lines = part.split("\n");
      let paragraphLines = [];
      const flushParagraph = () => {
        if (!paragraphLines.length) return;
        const paragraph = makeElement("p", "message-text");
        paragraph.textContent = paragraphLines.join(" ");
        container.appendChild(paragraph);
        paragraphLines = [];
      };

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();
        if (!line) {
          flushParagraph();
          continue;
        }
        if (/^\|.*\|$/.test(line) && i + 1 < lines.length && /^\|[\s:|-]+\|$/.test(lines[i + 1].trim())) {
          flushParagraph();
          const table = makeElement("table", "message-table");
          const headers = line.split("|").slice(1, -1).map(value => value.trim());
          const head = document.createElement("thead");
          const headRow = document.createElement("tr");
          headers.forEach(value => {
            const cell = makeElement("th", "", value);
            headRow.appendChild(cell);
          });
          head.appendChild(headRow);
          table.appendChild(head);
          i += 2;
          const body = document.createElement("tbody");
          while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) {
            const row = document.createElement("tr");
            lines[i].trim().split("|").slice(1, -1).forEach(value => row.appendChild(makeElement("td", "", value.trim())));
            body.appendChild(row);
            i++;
          }
          i--;
          table.appendChild(body);
          container.appendChild(table);
          continue;
        }
        if (/^#{1,3}\s/.test(line)) {
          flushParagraph();
          const level = Math.min(4, line.match(/^#+/)[0].length + 1);
          const heading = makeElement(`h${level}`, "message-heading", line.replace(/^#{1,3}\s/, ""));
          container.appendChild(heading);
          continue;
        }
        if ((line.startsWith("$$") && line.endsWith("$$")) || (line.startsWith("\\(") && line.endsWith("\\)"))) {
          flushParagraph();
          const formula = makeElement("div", "message-math", line.replace(/^\$\$|\$\$$/g, "").replace(/^\\\(|\\\)$/g, ""));
          container.appendChild(formula);
          continue;
        }
        paragraphLines.push(line);
      }
      flushParagraph();
    });
  }

  function appendMessage(message, animate = true) {
    const role = message.role === "user" ? "user" : "ai";
    const content = String(message.content || "");
    const messageKey = String(message.id ?? `message-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`).replace(/[^a-zA-Z0-9_-]/g, "-");
    const wrapper = makeElement("article", `message message-${role} ${role}`);
    wrapper.dataset.messageId = messageKey;
    wrapper.dataset.messageRole = role;
    if (!animate) wrapper.style.animation = "none";
    const attachments = Array.isArray(message.attachments) ? message.attachments : [];
    const imageFiles = attachments.filter(file => String(file.type || "").startsWith("image/") && file.preview);
    const otherFiles = attachments.filter(file => !imageFiles.includes(file));

    if (imageFiles.length) {
      const media = makeElement("div", "message-media");
      imageFiles.forEach(file => {
        const image = makeElement("img", "message-attachment-image");
        image.src = file.preview;
        image.alt = file.name || "تصویر پیوست‌شده";
        image.loading = "lazy";
        media.appendChild(image);
      });
      wrapper.appendChild(media);
    }

    const body = makeElement("div", "message-content");
    const textContent = makeElement("div", "message-text-content");
    renderMessageContent(textContent, content);
    body.appendChild(textContent);

    if (otherFiles.length) {
      const list = makeElement("div", "message-attachments");
      otherFiles.forEach(file => {
        const item = makeElement("div", "message-attachment");
        item.appendChild(makeElement("span", "message-attachment-name", file.name || "فایل پیوست‌شده"));
        list.appendChild(item);
      });
      body.appendChild(list);
    }
    wrapper.appendChild(body);

    if (role === "ai") {
      const tools = makeElement("div", "message-tools");
      tools.appendChild(addMessageAction("copy", "کپی", () => copyText(content)));
      tools.appendChild(addMessageAction("regenerate", "پاسخ مجدد", () => regenerateAnswer(message)));
      wrapper.appendChild(tools);
      wrapper.tabIndex = 0;
      wrapper.setAttribute("aria-label", "برای نمایش گزینه‌های پیام هوش مصنوعی کلیک یا لمس کنید");
      wrapper.addEventListener("click", event => {
        if (event.target.closest("button, a, input, textarea, select")) return;
        toggleAIMessageMenu(wrapper, message);
      });
      wrapper.addEventListener("contextmenu", event => {
        event.preventDefault();
        toggleAIMessageMenu(wrapper, message);
      });
      wrapper.addEventListener("keydown", event => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          toggleAIMessageMenu(wrapper, message);
        }
      });
    } else {
      const tools = makeElement("div", "message-tools user-message-tools");
      tools.appendChild(addMessageAction("edit", "ویرایش", () => editUserMessage(wrapper, message)));
      tools.appendChild(addMessageAction("copy", "کپی", () => copyText(message.content || "")));
      wrapper.appendChild(tools);
    }
    messages.appendChild(wrapper);
    scrollToBottom();
  }

  function closeMessageMenus() {
    $$(".user-message-menu, .ai-message-menu").forEach(menu => menu.remove());
  }

  function updateStoredMessage(message) {
    const conversation = currentConversation();
    const stored = conversation?.messages?.find(item => String(item.id) === String(message.id));
    if (stored) {
      stored.content = message.content;
      stored.attachments = message.attachments || stored.attachments || [];
    }
    saveData();
  }

  async function editUserMessage(wrapper, message) {
    const updated = await window.PouriDialog.prompt({
      title: "ویرایش پیام",
      message: "متن پیام خودت را اصلاح کن.",
      value: message.content || "",
      placeholder: "متن پیام...",
      confirmLabel: "ذخیره تغییرات",
      maxLength: 4000
    });
    if (updated === null) return;
    if (!updated.trim()) {
      notify("متن پیام نمی‌تواند خالی باشد.");
      return;
    }
    message.content = updated.trim();
    updateStoredMessage(message);
    const content = $(".message-text-content", wrapper);
    if (content) {
      content.replaceChildren();
      renderMessageContent(content, message.content);
    }
    notify("پیام ویرایش شد.");
  }

  function toggleAIMessageMenu(wrapper, message) {
    const existing = $(".ai-message-menu", wrapper);
    if (existing) { existing.remove(); return; }
    closeMessageMenus();
    const menu = makeElement("div", "ai-message-menu");
    menu.id = `ai-actions-${wrapper.dataset.messageId}`;
    menu.setAttribute("role", "toolbar");
    menu.setAttribute("aria-label", "ابزارهای پیام هوش مصنوعی");
    const like = addMessageAction("like", "پسندیدن", () => {
      toggleLike(message, wrapper);
      like.classList.toggle("is-selected", message.feedback === "like");
      menu.remove();
    });
    if (message.feedback === "like") like.classList.add("is-selected");
    menu.append(
      addMessageAction("regenerate", "پاسخ مجدد", () => { menu.remove(); regenerateAnswer(message); }),
      addMessageAction("copy", "کپی", () => { copyText(message.content || ""); menu.remove(); }),
      like
    );
    menu.addEventListener("click", event => event.stopPropagation());
    wrapper.appendChild(menu);
  }

  async function regenerateAnswer(aiMessage) {
    const conversation = currentConversation();
    if (!conversation || !Array.isArray(conversation.messages)) {
      notify("برای پاسخ مجدد، ابتدا گفتگوی اصلی را باز کنید.");
      return;
    }
    const index = conversation.messages.findIndex(item => String(item.id) === String(aiMessage.id));
    if (index < 0) {
      notify("این پیام در گفتگوی فعال پیدا نشد.");
      return;
    }
    const previousUser = [...conversation.messages.slice(0, index)].reverse().find(item => item.role === "user");
    if (!previousUser) {
      notify("پیام قبلی برای تولید پاسخ پیدا نشد.");
      return;
    }
    isTyping = true;
    updateSendButton();
    showTyping();

    try {
      if (window.PouriAPI?.isConfigured) {
        const response = await window.PouriAPI.chat.regenerate({
          conversationId: conversation.id,
          messageId: aiMessage.id,
          message: previousUser.content || ""
        });
        const reply = response?.reply || response?.message?.content || response?.content;
        if (typeof reply !== "string" || !reply.trim()) {
          throw new Error("پاسخ سرور خالی یا نامعتبر است.");
        }
        aiMessage.content = reply;
      } else {
        await wait(450);
        aiMessage.content = makeDemoReply(previousUser.content || "", previousUser.attachments || []);
      }

      saveData();
      if (activeView === "chat" && currentChatId !== null) openChat(currentChatId);
      else if (activeView === "project-chat" && currentProjectId !== null) openProject(currentProjectId);
      notify("پاسخ به‌روزرسانی شد.");
    } catch (error) {
      notify(error.message || "تولید دوباره پاسخ انجام نشد.");
    } finally {
      hideTyping();
      isTyping = false;
      updateSendButton();
    }
  }

  function toggleLike(message, wrapper) {
    message.feedback = message.feedback === "like" ? null : "like";
    const button = $("[data-feedback='like']", wrapper);
    button?.classList.toggle("is-selected", message.feedback === "like");
    saveData();
  }

  async function renameChat(id) {
    const chat = chats.find(item => String(item.id) === String(id));
    if (!chat) return;
    const nextTitle = await window.PouriDialog.prompt({
      title: "تغییر نام گفتگو",
      message: "یک نام کوتاه و مشخص برای این گفتگو انتخاب کن.",
      value: chat.title || "",
      placeholder: "نام گفتگو",
      confirmLabel: "ذخیره نام",
      maxLength: 60
    });
    if (nextTitle === null) return;
    const cleanTitle = nextTitle.trim();
    if (!cleanTitle) {
      notify("نام گفتگو نمی‌تواند خالی باشد.");
      return;
    }
    chat.title = cleanTitle.slice(0, 60);
    saveData();
    renderHistory();
    notify("نام گفتگو تغییر کرد.");
  }

  function deleteChat(id) {
    chats = chats.filter(chat => String(chat.id) !== String(id));
    if (String(currentChatId) === String(id) && currentProjectId === null) {
      currentChatId = null;
      showChatScreen();
    }
    saveData();
    renderHistory();
    notify("گفتگو حذف شد.");
  }

  function renderCollection(view) {
    inputArea.hidden = view === "projects";
    welcomeState.style.display = "none";
    messages.style.display = "flex";
    messages.replaceChildren();
    const heading = makeElement("div", "collection-heading");
    heading.append(makeElement("h2", "", "پروژه‌های شما"), makeElement("p", "", "برای هر موضوع یک فضای گفتگوی مستقل بسازید."));
    messages.appendChild(heading);

    const createButton = makeElement("button", "collection-primary-btn", "+ پروژه جدید");
    createButton.type = "button";
    createButton.addEventListener("click", async () => {
      const name = await window.PouriDialog.prompt({
        title: "ساخت پروژه جدید",
        message: "برای فضای کاری جدید یک نام انتخاب کن.",
        placeholder: "مثلاً طراحی وب‌سایت",
        confirmLabel: "ساخت پروژه",
        maxLength: 60
      });
      if (name === null || !name.trim()) return;
      const project = { id: Date.now(), name: name.trim(), createdAt: new Date().toISOString(), messages: [] };
      projects.unshift(project);
      saveData();
      openProject(project.id);
      notify("پروژه ساخته شد.");
    });
    messages.appendChild(createButton);
    if (!projects.length) messages.appendChild(makeElement("p", "collection-empty", "هنوز پروژه‌ای نساخته‌اید."));
    projects.forEach(project => {
      const card = makeElement("div", "collection-card project-card");
      const open = makeElement("button", "project-open");
      const info = makeElement("span", "collection-card-info");
      info.append(makeElement("strong", "", project.name), makeElement("small", "", `${(project.messages || []).length} پیام`));
      open.appendChild(info);
      open.addEventListener("click", () => openProject(project.id));
      const remove = makeElement("button", "collection-remove", "حذف");
      remove.type = "button";
      remove.addEventListener("click", async () => {
        const accepted = await window.PouriDialog.confirm({
          title: "حذف پروژه",
          message: `پروژه «${project.name}» و پیام‌های آن حذف شود؟`,
          confirmLabel: "حذف پروژه",
          danger: true
        });
        if (!accepted) return;
        projects = projects.filter(item => String(item.id) !== String(project.id));
        if (String(currentProjectId) === String(project.id)) showChatScreen();
        saveData();
        renderCollection("projects");
      });
      card.append(open, remove);
      messages.appendChild(card);
    });
  }

  function showTyping() {
    const wrapper = makeElement("article", "message ai");
    wrapper.id = "typingMsg";
    const body = makeElement("div", "message-content");
    const indicator = makeElement("div", "typing-indicator");
    for (let i = 0; i < 3; i++) indicator.appendChild(document.createElement("span"));
    body.appendChild(indicator);
    wrapper.appendChild(body);
    messages.appendChild(wrapper);
    scrollToBottom();
  }

  function hideTyping() {
    $("#typingMsg")?.remove();
  }

  function wait(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  function makeDemoReply(text, files) {
    const value = text.toLowerCase();
    if (value.includes("سلام") || value.includes("درود")) return "سلام! خوش آمدید. چه کاری می‌توانم برایتان انجام بدهم؟";
    if (value.includes("حالت چطوره") || value.includes("خوبی")) return "ممنون! آماده‌ام کمکتان کنم. چه موضوعی را بررسی کنیم؟";
    if (value.includes("تصویر") || value.includes("عکس")) return "تولید واقعی تصویر در این نسخه فعال نیست و به سرویس تولید تصویر نیاز دارد";

  }

  async function sendMessage() {
    const text = messageInput.value.trim();
    if ((!text && !selectedFiles.length) || isTyping) return;

    if (activeView !== "chat" && activeView !== "project-chat") {
      currentChatId = null;
      currentProjectId = null;
      showChatScreen();
    }

    const fileSnapshot = await Promise.all(selectedFiles.map(async file => {
      let preview = file.previewUrl || "";
      // Small image previews are persisted so the attachment stays with its message after refresh.
      if (file.type.startsWith("image/") && file.file) {
        if (file.size <= 700 * 1024) {
          try {
            preview = await new Promise((resolve, reject) => {
              const reader = new FileReader();
              reader.onload = () => resolve(String(reader.result || ""));
              reader.onerror = reject;
              reader.readAsDataURL(file.file);
            });
          } catch {
            preview = "";
          }
        } else {
          preview = "";
        }
      }
      return {
        name: file.name,
        type: file.type || "application/octet-stream",
        size: file.size,
        preview
      };
    }));

    let conversation = currentConversation();
    if (!conversation && currentProjectId === null) {
      const id = Date.now();
      currentChatId = id;
      conversation = {
        id,
        title: text ? (text.length > 36 ? `${text.slice(0, 36)}…` : text) : (fileSnapshot[0]?.name || "گفتگوی جدید"),
        messages: []
      };
      chats.unshift(conversation);
    }
    if (!conversation && currentProjectId !== null) {
      conversation = projects.find(project => String(project.id) === String(currentProjectId)) || null;
    }
    if (!conversation) {
      notify("گفتگو پیدا نشد. یک گفتگوی جدید بسازید.");
      return;
    }

    if (activeView !== "project-chat" && activeView !== "chat") activeView = "chat";
    welcomeState.style.display = "none";
    messages.style.display = "flex";
    inputArea.hidden = false;

    const userMessage = {
      id: Date.now(),
      role: "user",
      content: text || "فایل پیوست‌شده",
      attachments: fileSnapshot
    };
    conversation.messages = conversation.messages || [];
    conversation.messages.push(userMessage);
    appendMessage({ ...userMessage, attachments: fileSnapshot });

    messageInput.value = "";
    clearSelectedFiles();
    resizeInput();
    isTyping = true;
    updateSendButton();
    renderHistory();
    saveData();
    showTyping();

    try {
      let reply;

      if (window.PouriAPI?.isConfigured) {
        const response = await window.PouriAPI.chat.send({
          conversationId: conversation.id,
          message: text,
          attachments: fileSnapshot.map(({ name, type, size }) => ({ name, type, size }))
        });
        reply = response?.reply || response?.message?.content || response?.content;
        if (typeof reply !== "string" || !reply.trim()) {
          throw new Error("پاسخ سرور خالی یا نامعتبر است.");
        }
      } else {
        await wait(550);
        reply = makeDemoReply(text, fileSnapshot);
      }

      hideTyping();
      const aiMessage = { id: Date.now() + 1, role: "ai", content: reply, feedback: null };
      conversation.messages.push(aiMessage);
      appendMessage(aiMessage);
      saveData();
    } catch (error) {
      hideTyping();
      notify(error.message || "ارسال پیام با مشکل روبه‌رو شد. دوباره تلاش کنید.");
    } finally {
      isTyping = false;
      updateSendButton();
      scrollToBottom();
    }
  }

  function clearSelectedFiles(revokePreviews = true) {
    if (revokePreviews) {
      selectedFiles.forEach(file => {
        if (!file.previewUrl) return;
        URL.revokeObjectURL(file.previewUrl);
        activePreviewUrls.delete(file.previewUrl);
      });
    }
    selectedFiles = [];
    fileInput.value = "";
    renderSelectedFiles();
    updateSendButton();
  }

  window.addEventListener("pagehide", () => {
    activePreviewUrls.forEach(url => URL.revokeObjectURL(url));
    activePreviewUrls.clear();
  });

  function fileSize(size) {
    if (size < 1024) return `${size} بایت`;
    if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} کیلوبایت`;
    return `${(size / (1024 * 1024)).toFixed(1)} مگابایت`;
  }

  function renderSelectedFiles() {
    let tray = $("#attachmentTray");
    if (!selectedFiles.length) {
      tray?.remove();
      return;
    }
    if (!tray) {
      tray = makeElement("div", "attachment-tray");
      tray.id = "attachmentTray";
      inputWrapper.prepend(tray);
    }
    tray.replaceChildren();
    selectedFiles.forEach((file, index) => {
      const chip = makeElement("div", "attachment-chip");
      if (file.type.startsWith("image/")) {
        const image = makeElement("img", "attachment-thumb");
        image.src = file.previewUrl;
        image.alt = file.name;
        chip.appendChild(image);
      }
      const details = makeElement("div", "attachment-details");
      details.append(makeElement("span", "attachment-name", file.name), makeElement("small", "", fileSize(file.size)));
      const remove = makeElement("button", "attachment-remove", "×");
      remove.type = "button";
      remove.setAttribute("aria-label", `حذف ${file.name}`);
      remove.addEventListener("click", () => {
        const [removed] = selectedFiles.splice(index, 1);
        if (removed?.previewUrl) {
          URL.revokeObjectURL(removed.previewUrl);
          activePreviewUrls.delete(removed.previewUrl);
        }
        renderSelectedFiles();
        updateSendButton();
      });
      chip.append(details, remove);
      tray.appendChild(chip);
    });
  }

  if (attachBtn && fileInput) {
    fileInput.multiple = true;
    attachBtn.addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", () => {
      const incoming = [...(fileInput.files || [])];
      const maxFileSize = 20 * 1024 * 1024;
      incoming.forEach(file => {
        if (file.size > maxFileSize) {
          notify(`حجم فایل «${file.name}» بیشتر از ۲۰ مگابایت است.`);
          return;
        }
        const duplicate = selectedFiles.some(item => item.name === file.name && item.size === file.size && item.lastModified === file.lastModified);
        if (duplicate) return;
        if (selectedFiles.length >= 10) {
          notify("حداکثر می‌توانید ۱۰ فایل انتخاب کنید.");
          return;
        }
        const previewUrl = file.type.startsWith("image/") ? URL.createObjectURL(file) : "";
        if (previewUrl) activePreviewUrls.add(previewUrl);
        selectedFiles.push({
          name: file.name,
          type: file.type || "application/octet-stream",
          size: file.size,
          lastModified: file.lastModified,
          file,
          previewUrl
        });
      });
      fileInput.value = "";
      renderSelectedFiles();
      updateSendButton();
      messageInput.focus();
    });
  }

  function scrollToBottom() {
    requestAnimationFrame(() => {
      messages.scrollTop = messages.scrollHeight;
    });
  }

  function setupSidebarScrollbar() {
    if (!window.matchMedia("(min-width: 901px)").matches) return;
    sidebar.classList.add("sidebar-scroll-ready");
    const showScrollbar = () => {
      sidebar.classList.add("scrollbar-visible");
      clearTimeout(scrollHideTimer);
      scrollHideTimer = setTimeout(() => sidebar.classList.remove("scrollbar-visible"), 950);
    };
    sidebar.addEventListener("scroll", showScrollbar, { passive: true });
    sidebar.addEventListener("pointerenter", showScrollbar);
    sidebar.addEventListener("pointermove", showScrollbar, { passive: true });
    sidebar.addEventListener("pointerleave", () => {
      clearTimeout(scrollHideTimer);
      scrollHideTimer = setTimeout(() => sidebar.classList.remove("scrollbar-visible"), 650);
    });
    sidebar.addEventListener("wheel", showScrollbar, { passive: true });
  }

  setupSidebarScrollbar();

  // Account menu
  const accountMenuBtn = $("#accountMenuBtn");
  const accountDropdown = $("#accountDropdown");
  if (accountDropdown) document.body.appendChild(accountDropdown);

  function currentUser() {
    const identifier = sessionStorage.getItem("pouri_current_user") ||
      localStorage.getItem("pouri_current_user") || "";
    if (!identifier) return null;

    const savedName = sessionStorage.getItem("pouri_current_user_name") ||
      localStorage.getItem("pouri_current_user_name") || "";

    if (window.PouriAPI?.isConfigured) {
      return {
        name: savedName,
        email: identifier.includes("@") ? identifier : "",
        phone: identifier.includes("@") ? "" : identifier
      };
    }

    try {
      const users = JSON.parse(localStorage.getItem("pouri_users") || "[]");
      const normalized = identifier.toLowerCase();
      return Array.isArray(users)
        ? users.find(user => String(user.email || "").toLowerCase() === normalized || user.phone === identifier) || null
        : null;
    } catch {
      return null;
    }
  }

  function positionAccountMenu() {
    if (!accountMenuBtn || !accountDropdown || accountDropdown.hidden) return;
    const buttonRect = accountMenuBtn.getBoundingClientRect();
    const menuWidth = Math.min(accountDropdown.offsetWidth || 232, window.innerWidth - 24);
    const left = Math.max(12, Math.min(buttonRect.right - menuWidth, window.innerWidth - menuWidth - 12));
    const top = Math.min(buttonRect.bottom + 10, window.innerHeight - accountDropdown.offsetHeight - 12);
    accountDropdown.style.left = `${left}px`;
    accountDropdown.style.top = `${Math.max(12, top)}px`;
  }

  function closeAccountMenu() {
    if (!accountDropdown || !accountMenuBtn) return;
    accountDropdown.hidden = true;
    accountMenuBtn.setAttribute("aria-expanded", "false");
  }

  function openAccountMenu() {
    if (!accountDropdown || !accountMenuBtn) return;
    accountDropdown.hidden = false;
    accountMenuBtn.setAttribute("aria-expanded", "true");
    positionAccountMenu();
  }

  function syncAccountHeader(user = currentUser()) {
    const label = accountMenuBtn?.querySelector(".account-label");
    if (label) label.textContent = user?.name || "حساب کاربری";
  }

  syncAccountHeader();

  if (window.PouriAPI?.isConfigured) {
    window.PouriAPI.auth.getProfile().then(response => {
      const user = response?.user || response;
      if (!user || typeof user !== "object") return;
      const identifier = user.email || user.phone;
      const storage = localStorage.getItem("pouri_current_user") ? localStorage : sessionStorage;
      if (identifier) storage.setItem("pouri_current_user", identifier);
      if (user.name) {
        storage.setItem("pouri_current_user_name", user.name);
        syncAccountHeader(user);
      }
    }).catch(() => {});
  }

  accountMenuBtn?.addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    if (accountDropdown.hidden) openAccountMenu();
    else closeAccountMenu();
  });

  accountDropdown?.addEventListener("click", async event => {
    const button = event.target.closest("[data-account-action]");
    if (!button) return;
    event.preventDefault();
    event.stopPropagation();

    const action = button.dataset.accountAction;
    closeAccountMenu();

    if (action === "edit") {
      window.location.assign(new URL("./page/edit-profile.html", window.location.href).href);
      return;
    }

    if (action === "logout") {
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      try {
        if (window.PouriAPI?.isConfigured) await window.PouriAPI.auth.logout();
      } catch (error) {
        notify("ارتباط با سرور برقرار نشد؛ نشست این مرورگر بسته می‌شود.");
      } finally {
        ["pouri_current_user", "pouri_current_user_name", "pouri_access_token"].forEach(key => {
          localStorage.removeItem(key);
          sessionStorage.removeItem(key);
        });
        // خروج فقط نشست را می‌بندد؛ اطلاعات ثبت‌نامی پاک نمی‌شود.
        window.location.replace(new URL("./page/login.html", window.location.href).href);
      }
    }
  });

  document.addEventListener("keydown", event => {
    if (event.key === "Escape") closeAccountMenu();
  });
  window.addEventListener("resize", positionAccountMenu);
  window.addEventListener("scroll", positionAccountMenu, true);

  const settingsModal = $("#settingsModal");
  const themeSelect = $("#themeSelect");
  const languageSelect = $("#languageSelect");
  const privacySaveToggle = $("#privacySaveToggle");
  const savedTheme = localStorage.getItem("pouri_theme") || "dark";
  if (themeSelect) themeSelect.value = savedTheme;
  document.documentElement.dataset.theme = savedTheme;
  $("#settingsBtn")?.addEventListener("click", () => {
    if (settingsModal) settingsModal.hidden = false;
  });
  $$("[data-close-settings]").forEach(button => button.addEventListener("click", () => { settingsModal.hidden = true; }));

  themeSelect?.addEventListener("change", () => {
    document.documentElement.dataset.theme = themeSelect.value;
    localStorage.setItem("pouri_theme", themeSelect.value);
    notify("حالت نمایش تغییر کرد.");
  });

  function setDirectText(selector, value) {
    const element = $(selector);
    if (!element) return;
    const textNode = [...element.childNodes].find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim());
    if (textNode) textNode.textContent = ` ${value}`;
    else if (!element.children.length) element.textContent = value;
  }

  function applyLanguage(language) {
    const english = language === "en";
    document.documentElement.lang = english ? "en" : "fa";
    document.documentElement.dir = english ? "ltr" : "rtl";
    const text = english ? {
      newChat: "New chat", features: "Features", chat: "Chat", image: "Create image",
      workspaces: "Workspaces", projects: "Projects", support: "About & Support",
      about: "About us", guide: "User guide", contact: "Contact support",
      feedback: "Feedback & report a problem", future: "Future features",
      history: "Chat history", login: "Sign in", account: "Account",
      settings: "Settings", welcome: "Ready to create something new?",
      subtitle: "Ask anything, share an idea or start creating",
      placeholder: "Ask anything...", settingsTitle: "App settings",
      theme: "Appearance", language: "Language", accountSettings: "Account settings",
      privacy: "Save conversations in this browser", privacyInfo: "Privacy information",
      manageChats: "Manage conversations", close: "Close", dark: "Dark", light: "Light",
      fa: "Persian", en: "English", edit: "Edit information", logout: "Sign out"
    } : {
      newChat: "گفتگوی جدید", features: "امکانات", chat: "چت", image: "ساخت تصویر",
      workspaces: "فضاهای کاری", projects: "پروژه جدید", support: "معرفی و پشتیبانی",
      about: "درباره ما", guide: "راهنمای استفاده", contact: "ارتباط با پشتیبانی",
      feedback: "بازخورد و گزارش مشکل", future: "امکانات تکمیلی آینده",
      history: "تاریخچه چت", login: "ورود", account: "حساب کاربری",
      settings: "تنظیمات", welcome: "آماده ساختن چیزی جدید هستید؟",
      subtitle: "هر چیزی بپرسید، ایده بدهید یا شروع به خلق کنید",
      placeholder: "هر چیزی بپرسید...", settingsTitle: "تنظیمات برنامه",
      theme: "حالت نمایش", language: "زبان برنامه", accountSettings: "تنظیمات حساب کاربری",
      privacy: "ذخیره گفتگوها در این مرورگر", privacyInfo: "اطلاعات حریم خصوصی",
      manageChats: "مدیریت گفتگوها", close: "بستن", dark: "تاریک", light: "روشن",
      fa: "فارسی", en: "English", edit: "ویرایش اطلاعات", logout: "خروج از حساب"
    };

    setDirectText("#newChatBtn", text.newChat);
    setDirectText(".sidebar-section .section-title", text.features);
    setDirectText('.nav-item[data-view="chat"]', text.chat);
    setDirectText("#createImageBtn", text.image);
    setDirectText(".support-toggle span:nth-child(2)", text.support);
    const supportLinks = $$("#supportSubmenu a");
    [text.about, text.guide, text.contact, text.feedback, text.future].forEach((label, index) => {
      if (supportLinks[index]) supportLinks[index].textContent = label;
    });
    setDirectText(".history-section .section-title", text.history);
    setDirectText("#loginLink", text.login);
    setDirectText("#welcomeState .welcome-title", text.welcome);
    setDirectText("#welcomeState .welcome-subtitle", text.subtitle);
    messageInput.placeholder = text.placeholder;
    setDirectText("#settingsTitle", text.settingsTitle);
    const settingLabels = $$(".setting-row");
    if (settingLabels[0]) settingLabels[0].querySelector("strong").textContent = text.theme;
    if (settingLabels[1]) settingLabels[1].querySelector("strong").textContent = text.language;
    if (settingLabels[2]) settingLabels[2].querySelector("strong").textContent = text.privacy;
    const settingLinks = $$(".setting-link");
    if (settingLinks[0]) settingLinks[0].firstChild.textContent = text.privacyInfo;
    if (settingLinks[1]) settingLinks[1].firstChild.textContent = text.manageChats;
    if (accountMenuBtn && currentUser()) {
      const label = accountMenuBtn.querySelector(".account-label");
      if (label) label.textContent = currentUser().name || text.account;
    }
    const accountItems = $$("[data-account-action]");
    accountItems.forEach(button => {
      const label = button.dataset.accountAction === "edit" ? text.edit : text.logout;
      const labelNode = button.querySelector("span:last-child");
      if (labelNode) labelNode.textContent = label;
    });
    if (themeSelect) {
      themeSelect.options[0].textContent = text.dark;
      themeSelect.options[1].textContent = text.light;
    }
    if (languageSelect) {
      languageSelect.options[0].textContent = text.fa;
      languageSelect.options[1].textContent = text.en;
    }
    const closeButton = $("[data-close-settings].icon-close");
    if (closeButton) closeButton.setAttribute("aria-label", text.close);
  }

  languageSelect?.addEventListener("change", () => {
    localStorage.setItem("pouri_language", languageSelect.value);
    applyLanguage(languageSelect.value);
    notify(languageSelect.value === "fa" ? "زبان فارسی انتخاب شد." : "Language changed.");
  });
  if (languageSelect) {
    languageSelect.value = localStorage.getItem("pouri_language") || "fa";
    applyLanguage(languageSelect.value);
  }

  if (privacySaveToggle) {
    privacySaveToggle.checked = localStorage.getItem("pouri_save_chats") !== "false";
    privacySaveToggle.addEventListener("change", async () => {
      if (!privacySaveToggle.checked) {
        const accepted = await window.PouriDialog.confirm({
          title: "غیرفعال‌کردن ذخیره گفتگوها",
          message: "با خاموش‌کردن این گزینه، گفتگوها و پروژه‌های ذخیره‌شده در همین مرورگر نیز پاک می‌شوند. ادامه می‌دهید؟",
          confirmLabel: "پاک‌کردن و غیرفعال‌کردن",
          danger: true
        });
        if (!accepted) {
          privacySaveToggle.checked = true;
          return;
        }

        localStorage.removeItem(STORAGE.chats);
        localStorage.removeItem(STORAGE.projects);
        chats = [];
        projects = [];
        currentChatId = null;
        currentProjectId = null;
        renderHistory();
        showChatScreen();
      }

      localStorage.setItem("pouri_save_chats", String(privacySaveToggle.checked));
      notify(privacySaveToggle.checked ? "ذخیره گفتگوها فعال شد." : "ذخیره گفتگوها غیرفعال شد.");
    });
  }

  document.addEventListener("click", event => {
    if (!accountMenuBtn?.contains(event.target) && !accountDropdown?.contains(event.target)) closeAccountMenu();
    if (!event.target.closest(".message")) closeMessageMenus();
  });

  $$("[data-setting-action]").forEach(button => button.addEventListener("click", () => {
    if (button.dataset.settingAction === "privacy-info") {
      notify("اطلاعات این نسخه فقط در حافظه محلی همین مرورگر نگهداری می‌شود.");
    } else if (button.dataset.settingAction === "chats") {
      window.PouriDialog.confirm({
        title: "پاک‌کردن گفتگوها",
        message: "همه گفتگوها و پروژه‌های ذخیره‌شده در این مرورگر حذف شوند؟ این کار قابل بازگشت نیست.",
        confirmLabel: "پاک‌کردن همه",
        danger: true
      }).then(accepted => {
        if (!accepted) return;
        chats = [];
        projects = [];
        localStorage.removeItem(STORAGE.chats);
        localStorage.removeItem(STORAGE.projects);
        currentChatId = null;
        currentProjectId = null;
        renderHistory();
        showChatScreen();
        notify("گفتگوها حذف شدند.");
      });
    }
  }));

  const supportToggle = $("#supportToggle");
  const supportSubmenu = $("#supportSubmenu");
  supportToggle?.addEventListener("click", () => {
    const isOpen = !supportSubmenu.hidden;
    supportSubmenu.hidden = isOpen;
    supportToggle.setAttribute("aria-expanded", String(!isOpen));
    supportToggle.classList.toggle("is-open", !isOpen);
  });

  renderHistory();
  showChatScreen();
  updateSendButton();
})();
