const $ = (selector) => document.querySelector(selector);
const form = $("#chat-form"), input = $("#message-input"), messages = $("#messages"), welcome = $("#welcome");
const historyList = $("#history-list"), sendButton = $("#send-button"), charCount = $("#char-count"), toast = $("#toast");
let conversations = [], activeConversation = null, currentUser = null, selectedAvatarColor = "#a88bff", authMode = "login", toastTimer;

function showToast(message) {
  toast.textContent = message; toast.classList.add("show"); clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
}
async function api(path, options = {}) {
  const response = await fetch(path, { credentials: "same-origin", ...options, headers: { "Content-Type": "application/json", ...(options.headers || {}) } });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "The request could not be completed.");
  return data;
}
function setSignedIn(user) {
  currentUser = user;
  $("#auth-screen").hidden = Boolean(user);
  $("#top-account-button").textContent = user ? "Account" : "Sign in";
  $("#profile-name").textContent = user ? user.display_name : "Guest";
  $("#profile-email").textContent = user ? user.email : "Sign in to start chatting";
  $("#profile-avatar").textContent = user ? (user.display_name[0] || "F").toUpperCase() : "F";
  $("#profile-avatar").style.background = user ? user.avatar_color : "";
  if (user?.theme) document.body.classList.toggle("light", user.theme === "light");
  form.querySelector("textarea").disabled = !user;
  sendButton.disabled = !user || !input.value.trim();
}
function setAuthMode(mode) {
  authMode = mode;
  document.querySelectorAll(".auth-tab").forEach(tab => tab.classList.toggle("active", tab.dataset.authMode === mode));
  $("#display-name-wrap").hidden = mode !== "register";
  $("#auth-title").textContent = mode === "register" ? "Create your account" : "Welcome to FABILITY AI";
  $("#auth-submit").textContent = mode === "register" ? "Create account" : "Sign in";
  $("#auth-password").autocomplete = mode === "register" ? "new-password" : "current-password";
  $("#auth-error").textContent = "";
}
async function checkSession() {
  try { const data = await api("/api/auth/me", { method: "GET", headers: {} }); setSignedIn(data.user); }
  catch { setSignedIn(null); }
}
function createConversation() {
  activeConversation = { id: Date.now(), title: "New conversation", messages: [] };
  conversations.unshift(activeConversation); renderHistory(); messages.replaceChildren(); welcome.hidden = false; input.focus();
}
function renderHistory() {
  historyList.replaceChildren();
  if (!conversations.length) {
    const empty = document.createElement("div"); empty.className = "history-empty"; empty.textContent = "Your conversations will show up here."; historyList.append(empty); return;
  }
  conversations.forEach(conversation => {
    const button = document.createElement("button"); button.className = "history-item"; button.textContent = conversation.title;
    button.addEventListener("click", () => openConversation(conversation.id)); historyList.append(button);
  });
}
function openConversation(id) {
  activeConversation = conversations.find(item => item.id === id); if (!activeConversation) return;
  messages.replaceChildren(); welcome.hidden = activeConversation.messages.length > 0;
  activeConversation.messages.forEach(message => addMessage(message.role, message.content, false)); closeMobileMenu();
}
function renderAssistantContent(container, content) {
  const source = String(content ?? ""), fence = /```([\w#+.-]*)[^\n]*\n([\s\S]*?)```/g;
  let cursor = 0, match;
  const appendText = value => {
    if (!value) return;
    value.split(/`([^\`]+)`/g).forEach((chunk, index) => {
      if (!chunk) return;
      if (index % 2) { const code = document.createElement("code"); code.className = "inline-code"; code.textContent = chunk; container.append(code); }
      else { const span = document.createElement("span"); span.className = "message-prose"; span.textContent = chunk; container.append(span); }
    });
  };
  while ((match = fence.exec(source)) !== null) {
    appendText(source.slice(cursor, match.index));
    const panel = document.createElement("section"); panel.className = "code-block";
    const header = document.createElement("div"); header.className = "code-block-header";
    const lang = document.createElement("span"); lang.textContent = match[1] || "code";
    const codeText = match[2], copy = document.createElement("button"); copy.type = "button"; copy.className = "code-copy"; copy.textContent = "Copy code";
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(codeText); copy.textContent = "Copied!"; }
      catch { copy.textContent = "Copy unavailable"; }
      setTimeout(() => { copy.textContent = "Copy code"; }, 1500);
    });
    header.append(lang, copy); const pre = document.createElement("pre"), code = document.createElement("code");
    code.textContent = codeText.replace(/\n$/, ""); pre.append(code); panel.append(header, pre); container.append(panel); cursor = fence.lastIndex;
  }
  appendText(source.slice(cursor));
}
function addMessage(role, content, save = true) {
  const article = document.createElement("article"); article.className = "message " + role;
  const avatar = document.createElement("div"); avatar.className = "message-avatar"; avatar.textContent = role === "user" ? (currentUser?.display_name?.[0] || "Y").toUpperCase() : "F";
  const body = document.createElement("div"); body.className = "message-content";
  if (role === "assistant") { const label = document.createElement("div"); label.className = "message-label"; label.textContent = "FABY 1.1"; body.append(label); renderAssistantContent(body, content); }
  else body.textContent = content;
  article.append(avatar, body); messages.append(article); messages.scrollTop = messages.scrollHeight;
  if (save && activeConversation) activeConversation.messages.push({ role, content });
  return article;
}
function showTyping() {
  const article = document.createElement("article"); article.className = "message assistant"; article.id = "typing-indicator";
  const avatar = document.createElement("div"); avatar.className = "message-avatar"; avatar.textContent = "F";
  const body = document.createElement("div"); body.className = "message-content";
  const label = document.createElement("div"); label.className = "message-label"; label.textContent = "FABY 1.1";
  const dots = document.createElement("div"); dots.className = "typing-dots"; dots.innerHTML = "<i></i><i></i><i></i>";
  body.append(label, dots); article.append(avatar, body); messages.append(article); return article;
}
async function sendMessage(content) {
  const clean = content.trim(); if (!clean || sendButton.disabled || !currentUser) return;
  if (!activeConversation) createConversation();
  welcome.hidden = true;
  if (!activeConversation.messages.length) { activeConversation.title = clean.length > 27 ? clean.slice(0,27) + "…" : clean; renderHistory(); }
  addMessage("user", clean); input.value = ""; input.style.height = "auto"; updateCounter(); sendButton.disabled = true;
  const typing = showTyping();
  try {
    const data = await api("/api/chat", { method: "POST", body: JSON.stringify({ messages: activeConversation.messages }) });
    addMessage("assistant", data.reply);
    if (typeof data.remaining === "number") showToast(data.remaining + " messages left today");
  } catch (error) {
    addMessage("assistant", "I couldn't complete that request. " + error.message);
  } finally { typing.remove(); sendButton.disabled = !currentUser || !input.value.trim(); input.focus(); }
}
function updateCounter() { charCount.textContent = input.value.length + " / 4000"; sendButton.disabled = !currentUser || !input.value.trim(); }
function closeMobileMenu() { $("#sidebar").classList.remove("open"); $("#mobile-scrim").classList.remove("show"); }

$("#auth-form").addEventListener("submit", async event => {
  event.preventDefault(); $("#auth-error").textContent = "";
  const button = $("#auth-submit"); button.disabled = true; button.textContent = "Please wait…";
  try {
    const data = await api("/api/auth/" + (authMode === "register" ? "register" : "login"), {
      method: "POST",
      body: JSON.stringify({ email: $("#auth-email").value, password: $("#auth-password").value, displayName: $("#auth-display-name").value })
    });
    setSignedIn(data.user); $("#auth-form").reset(); showToast(authMode === "register" ? "Your account is ready." : "Signed in successfully.");
  } catch (error) { $("#auth-error").textContent = error.message; }
  finally { button.disabled = false; button.textContent = authMode === "register" ? "Create account" : "Sign in"; }
});
document.querySelectorAll(".auth-tab").forEach(tab => tab.addEventListener("click", () => setAuthMode(tab.dataset.authMode)));
async function openSettings() {
  if (!currentUser) { $("#auth-screen").hidden = false; return; }
  $("#settings-name").value = currentUser.display_name;
  $("#settings-language").value = currentUser.language || "en";
  $("#settings-theme").value = currentUser.theme || "dark";
  selectedAvatarColor = currentUser.avatar_color || "#a88bff";
  document.querySelectorAll(".avatar-colors button").forEach(button => button.classList.toggle("selected", button.dataset.color === selectedAvatarColor));
  $("#settings-error").textContent = ""; $("#settings-screen").hidden = false;
}
$("#settings-form").addEventListener("submit", async event => {
  event.preventDefault(); $("#settings-error").textContent = "";
  try {
    await api("/api/account", { method:"PATCH", body:JSON.stringify({ displayName:$("#settings-name").value, language:$("#settings-language").value, theme:$("#settings-theme").value, avatarColor:selectedAvatarColor }) });
    currentUser = { ...currentUser, display_name:$("#settings-name").value.trim(), language:$("#settings-language").value, theme:$("#settings-theme").value, avatar_color:selectedAvatarColor };
    setSignedIn(currentUser); $("#settings-screen").hidden = true; showToast("Settings saved.");
  } catch (error) { $("#settings-error").textContent = error.message; }
});
document.querySelectorAll(".avatar-colors button").forEach(button => button.addEventListener("click", () => {
  selectedAvatarColor = button.dataset.color; document.querySelectorAll(".avatar-colors button").forEach(item => item.classList.toggle("selected", item === button));
}));
$("#close-settings").addEventListener("click", () => $("#settings-screen").hidden = true);
$("#account-button").addEventListener("click", openSettings);
$("#top-account-button").addEventListener("click", () => currentUser ? openSettings() : ($("#auth-screen").hidden = false));
$("#logout-button").addEventListener("click", async () => {
  try { await api("/api/auth/logout", { method:"POST", body:"{}" }); } catch {}
  $("#settings-screen").hidden = true; setSignedIn(null); conversations = []; activeConversation = null; messages.replaceChildren(); welcome.hidden = false; showToast("Signed out.");
});
$("#delete-account-button").addEventListener("click", async () => {
  if (!window.confirm("Permanently delete your FABILITY AI account and its data? This cannot be undone.")) return;
  const confirmation = window.prompt('Type DELETE to confirm account deletion:');
  if (confirmation !== "DELETE") return;
  try {
    await api("/api/account", { method:"DELETE", body:JSON.stringify({ confirm:"DELETE" }) });
    $("#settings-screen").hidden = true; setSignedIn(null); conversations = []; activeConversation = null; messages.replaceChildren(); welcome.hidden = false; showToast("Account deleted.");
  } catch (error) { $("#settings-error").textContent = error.message; }
});

form.addEventListener("submit", event => { event.preventDefault(); sendMessage(input.value); });
input.addEventListener("input", () => { input.style.height = "auto"; input.style.height = Math.min(input.scrollHeight,150) + "px"; updateCounter(); });
input.addEventListener("keydown", event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); if (input.value.trim()) sendMessage(input.value); } });
document.querySelectorAll(".suggestion-card").forEach(button => button.addEventListener("click", () => sendMessage(button.dataset.prompt)));
$("#new-chat").addEventListener("click", () => { if (!currentUser) { $("#auth-screen").hidden = false; return; } createConversation(); closeMobileMenu(); });
$("#clear-history").addEventListener("click", () => { conversations = []; activeConversation = null; messages.replaceChildren(); welcome.hidden = false; renderHistory(); showToast("Recent conversations cleared."); });
$("#theme-toggle").addEventListener("click", async () => {
  document.body.classList.toggle("light");
  if (currentUser) {
    try { await api("/api/account", { method:"PATCH", body:JSON.stringify({ displayName:currentUser.display_name, avatarColor:currentUser.avatar_color, language:currentUser.language || "en", theme:document.body.classList.contains("light") ? "light" : "dark" }) }); currentUser.theme = document.body.classList.contains("light") ? "light" : "dark"; }
    catch (error) { showToast(error.message); }
  }
});
$("#menu-toggle").addEventListener("click", () => { $("#sidebar").classList.add("open"); $("#mobile-scrim").classList.add("show"); });
$("#mobile-scrim").addEventListener("click", closeMobileMenu);
document.querySelectorAll(".nav-item").forEach(button => button.addEventListener("click", () => { if (button.dataset.view === "explore") showToast("Explore ideas is coming soon."); else closeMobileMenu(); }));
updateCounter(); renderHistory(); setAuthMode("login"); checkSession();
