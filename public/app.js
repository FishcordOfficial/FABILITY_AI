const form = document.querySelector("#chat-form");
const input = document.querySelector("#message-input");
const messages = document.querySelector("#messages");
const welcome = document.querySelector("#welcome");
const historyList = document.querySelector("#history-list");
const sendButton = document.querySelector("#send-button");
const charCount = document.querySelector("#char-count");
const toast = document.querySelector("#toast");
let conversations = [];
let activeConversation = null;
let toastTimer;

function showToast(message) {
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2400);
}

function createConversation() {
  activeConversation = { id: Date.now(), title: "New conversation", messages: [] };
  conversations.unshift(activeConversation);
  renderHistory();
  messages.replaceChildren();
  welcome.hidden = false;
  input.focus();
}

function renderHistory() {
  historyList.replaceChildren();
  if (!conversations.length) {
    const empty = document.createElement("div");
    empty.className = "history-empty";
    empty.textContent = "Your conversations will show up here.";
    historyList.append(empty);
    return;
  }
  conversations.forEach((conversation) => {
    const button = document.createElement("button");
    button.className = "history-item";
    button.textContent = conversation.title;
    button.title = conversation.title;
    button.addEventListener("click", () => openConversation(conversation.id));
    historyList.append(button);
  });
}

function openConversation(id) {
  activeConversation = conversations.find((item) => item.id === id);
  if (!activeConversation) return;
  messages.replaceChildren();
  welcome.hidden = activeConversation.messages.length > 0;
  activeConversation.messages.forEach((message) => addMessage(message.role, message.content, false));
  closeMobileMenu();
}

// Render fenced code blocks and inline code safely using DOM text nodes (never HTML injection).
function renderAssistantContent(container, content) {
  const source = String(content ?? "");
  const fence = /```([\w#+.-]*)[^\n]*\n([\s\S]*?)```/g;
  let cursor = 0;
  let match;
  const appendText = (value) => {
    if (!value) return;
    const chunks = value.split(/`([^\`]+)`/g);
    chunks.forEach((chunk, index) => {
      if (!chunk) return;
      if (index % 2) {
        const code = document.createElement("code");
        code.className = "inline-code";
        code.textContent = chunk;
        container.append(code);
      } else {
        const paragraph = document.createElement("span");
        paragraph.className = "message-prose";
        paragraph.textContent = chunk;
        container.append(paragraph);
      }
    });
  };

  while ((match = fence.exec(source)) !== null) {
    appendText(source.slice(cursor, match.index));
    const language = match[1] || "code";
    const codeText = match[2];
    const panel = document.createElement("section");
    panel.className = "code-block";
    const header = document.createElement("div");
    header.className = "code-block-header";
    const lang = document.createElement("span");
    lang.textContent = language;
    const copy = document.createElement("button");
    copy.type = "button";
    copy.className = "code-copy";
    copy.textContent = "Copy code";
    copy.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(codeText);
        copy.textContent = "Copied!";
        setTimeout(() => { copy.textContent = "Copy code"; }, 1600);
      } catch {
        copy.textContent = "Copy unavailable";
        setTimeout(() => { copy.textContent = "Copy code"; }, 1600);
      }
    });
    header.append(lang, copy);
    const pre = document.createElement("pre");
    const code = document.createElement("code");
    code.textContent = match[2].replace(/\n$/, "");
    pre.append(code);
    panel.append(header, pre);
    container.append(panel);
    cursor = fence.lastIndex;
  }
  appendText(source.slice(cursor));
}

function addMessage(role, content, save = true) {
  const article = document.createElement("article");
  article.className = `message ${role}`;
  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = role === "user" ? "Y" : "F";
  const body = document.createElement("div");
  body.className = "message-content";
  if (role === "assistant") {
    const label = document.createElement("div");
    label.className = "message-label";
    label.textContent = "FABY 1.1";
    body.append(label);
    renderAssistantContent(body, content);
  } else {
    body.textContent = content;
  }
  article.append(avatar, body);
  messages.append(article);
  messages.scrollTop = messages.scrollHeight;
  if (save && activeConversation) activeConversation.messages.push({ role, content });
  return article;
}

function makeDemoReply(prompt) {
  const text = prompt.toLowerCase();
  if (/what (are|is) you|who are you|your model/.test(text)) {
    return "I’m FABY 1.1, the AI assistant powering FABILITY AI. I’m here to help you answer questions, explore ideas, and get things done!";
  }
  if (/brainstorm|project|idea/.test(text)) {
    return "Absolutely — let's turn that spark into something real.\n\nA useful place to start is with three things: the problem you want to solve, who it could help, and one small version you could make first.\n\nTell me a little about the topic or interests you have in mind, and we can shape a few original ideas together.";
  }
  if (/write|essay|story|email|paragraph/.test(text)) {
    return "I'd be happy to help you write. We can work on the structure, find a clear tone, and polish the wording while keeping it sounding like you.\n\nWhat are you writing, and who is it for?";
  }
  if (/explain|learn|understand|how does/.test(text)) {
    return "Let's break it down into simple steps.\n\nI can give you a quick overview first, then an example, and finally a short recap. What topic should we explore?";
  }
  return "Thanks for starting a conversation with me!\n\nThis is the FABILITY AI interface preview. The chat layout and conversation controls are working, but a live AI model hasn't been connected yet. To get real AI responses, the project needs a secure backend endpoint that calls your chosen AI provider without exposing secret keys in the browser.\n\nFor now, tell me what you'd like FABILITY AI to be able to do, and we can build the next part.";
}

function showTyping() {
  const article = document.createElement("article");
  article.className = "message assistant";
  article.id = "typing-indicator";
  const avatar = document.createElement("div");
  avatar.className = "message-avatar";
  avatar.textContent = "F";
  const body = document.createElement("div");
  body.className = "message-content";
  const label = document.createElement("div");
  label.className = "message-label";
  label.textContent = "FABY 1.1";
  const dots = document.createElement("div");
  dots.className = "typing-dots";
  dots.innerHTML = "<i></i><i></i><i></i>";
  body.append(label, dots);
  article.append(avatar, body);
  messages.append(article);
  return article;
}

async function sendMessage(content) {
  const clean = content.trim();
  if (!clean || sendButton.disabled) return;
  if (!activeConversation) createConversation();
  welcome.hidden = true;
  if (activeConversation.messages.length === 0) {
    activeConversation.title = clean.length > 27 ? clean.slice(0, 27) + "…" : clean;
    renderHistory();
  }
  addMessage("user", clean);
  input.value = "";
  input.style.height = "auto";
  updateCounter();
  sendButton.disabled = true;
  const typing = showTyping();
  try {
    const response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        messages: activeConversation.messages.map(({ role, content }) => ({ role, content }))
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || "The AI service is unavailable. Check the server configuration.");
    if (!data.reply) throw new Error("The AI service returned an empty response.");
    addMessage("assistant", data.reply);
  } catch (error) {
    const message = error.message || "Something went wrong while contacting FABY.";
    addMessage("assistant", "I couldn't reach the AI service. " + message);
  } finally {
    typing.remove();
    sendButton.disabled = !input.value.trim();
    input.focus();
  }
}
function updateCounter() {
  charCount.textContent = `${input.value.length} / 4000`;
  sendButton.disabled = !input.value.trim();
}

function closeMobileMenu() {
  document.querySelector("#sidebar").classList.remove("open");
  document.querySelector("#mobile-scrim").classList.remove("show");
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  sendMessage(input.value);
});
input.addEventListener("input", () => {
  input.style.height = "auto";
  input.style.height = Math.min(input.scrollHeight, 150) + "px";
  updateCounter();
});
input.addEventListener("keydown", (event) => {
  if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    if (input.value.trim()) sendMessage(input.value);
  }
});
document.querySelectorAll(".suggestion-card").forEach((button) => {
  button.addEventListener("click", () => sendMessage(button.dataset.prompt));
});
document.querySelector("#new-chat").addEventListener("click", () => {
  createConversation();
  closeMobileMenu();
});
document.querySelector("#clear-history").addEventListener("click", () => {
  conversations = [];
  activeConversation = null;
  messages.replaceChildren();
  welcome.hidden = false;
  renderHistory();
  showToast("Recent conversations cleared.");
});
document.querySelector("#theme-toggle").addEventListener("click", () => {
  document.body.classList.toggle("light");
});
document.querySelector("#menu-toggle").addEventListener("click", () => {
  document.querySelector("#sidebar").classList.add("open");
  document.querySelector("#mobile-scrim").classList.add("show");
});
document.querySelector("#mobile-scrim").addEventListener("click", closeMobileMenu);
document.querySelectorAll(".nav-item").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.view === "explore") {
      showToast("Explore ideas is coming soon.");
    } else {
      closeMobileMenu();
    }
  });
});
updateCounter();
renderHistory();
