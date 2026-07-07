const appAuthStatus = document.querySelector("#app-auth-status");
const googleAuthStatus = document.querySelector("#google-auth-status");
const feedback = document.querySelector("#feedback");
const messageList = document.querySelector("#message-list");
const senderInput = document.querySelector("#sender-input");
const appSignInButton = document.querySelector("#app-sign-in-button");
const googleSignInButton = document.querySelector("#google-sign-in-button");
const refreshButton = document.querySelector("#refresh-button");
const logButton = document.querySelector("#log-button");
const signOutButton = document.querySelector("#sign-out-button");

appSignInButton.addEventListener("click", onAppSignIn);
googleSignInButton.addEventListener("click", onGoogleSignIn);
refreshButton.addEventListener("click", onRefresh);
logButton.addEventListener("click", onLogSenderMessages);
signOutButton.addEventListener("click", onSignOut);

await initialize();

async function initialize() {
  setFeedback("Checking sign-in state...");

  try {
    const auth = await sendMessage({ type: "auth:status" });
    renderAuth(auth);

    if (auth.app.signedIn && auth.google.signedIn) {
      await loadInbox();
    } else {
      setFeedback("Sign in to the app first, then connect Gmail.");
    }
  } catch (error) {
    setFeedback(error.message, true);
  }
}

async function onAppSignIn() {
  setFeedback("Opening app sign-in...");

  try {
    const auth = await sendMessage({ type: "auth:app-login" });
    renderAuth(auth);
    setFeedback("App login complete. Connect Gmail next.");
  } catch (error) {
    setFeedback(error.message, true);
  }
}

async function onGoogleSignIn() {
  setFeedback("Opening Google authorization...");

  try {
    const auth = await sendMessage({ type: "auth:google-login" });
    renderAuth(auth);
    setFeedback("Gmail connected. Loading inbox...");

    if (auth.app.signedIn && auth.google.signedIn) {
      await loadInbox();
    }
  } catch (error) {
    setFeedback(error.message, true);
  }
}

async function onRefresh() {
  const sender = senderInput.value.trim();
  setFeedback(sender ? `Loading messages from ${sender}...` : "Loading inbox...");

  try {
    await loadInbox();
    setFeedback(sender ? `Loaded messages from ${sender}.` : "Inbox updated.");
  } catch (error) {
    setFeedback(error.message, true);
  }
}

async function onSignOut() {
  setFeedback("Signing out...");

  try {
    const auth = await sendMessage({ type: "auth:logout" });
    renderAuth(auth);
    renderMessages([]);
    setFeedback("Signed out.");
  } catch (error) {
    setFeedback(error.message, true);
  }
}

async function onLogSenderMessages() {
  const sender = senderInput.value.trim();

  if (!sender) {
    setFeedback("Enter a sender email before logging messages.", true);
    return;
  }

  setFeedback(`Logging messages from ${sender} to the native host...`);

  try {
    const result = await sendMessage({
      type: "gmail:log-sender",
      sender,
      maxResults: 10
    });
    renderMessages(result.messages);
    setFeedback(result.message);
  } catch (error) {
    setFeedback(error.message, true);
  }
}

async function loadInbox() {
  const sender = senderInput.value.trim();
  const messages = await sendMessage({
    type: "gmail:list",
    maxResults: 10,
    sender
  });
  renderMessages(messages);
}

function renderAuth(auth) {
  const appSignedIn = Boolean(auth?.app?.signedIn);
  const googleSignedIn = Boolean(auth?.google?.signedIn);
  const fullyAuthorized = appSignedIn && googleSignedIn;

  appAuthStatus.textContent = appSignedIn
    ? auth.app.displayName || auth.app.userId || "Signed in"
    : "Signed out";
  googleAuthStatus.textContent = googleSignedIn
    ? auth.google.email || "Connected"
    : "Disconnected";

  appSignInButton.disabled = appSignedIn;
  googleSignInButton.disabled = !appSignedIn || googleSignedIn;
  refreshButton.disabled = !fullyAuthorized;
  logButton.disabled = !fullyAuthorized;
  signOutButton.disabled = !appSignedIn && !googleSignedIn;
}

function renderMessages(messages) {
  messageList.innerHTML = "";

  if (!messages.length) {
    const empty = document.createElement("li");
    empty.className = "empty-state";
    empty.textContent = "No inbox messages available.";
    messageList.append(empty);
    return;
  }

  for (const message of messages) {
    const item = document.createElement("li");
    item.className = "message-item";
    item.innerHTML = `
      <div class="message-row">
        <span class="message-subject">${escapeHtml(message.subject)}</span>
      </div>
      <p class="message-snippet">${escapeHtml(message.snippet)}</p>
      <p class="message-meta">${escapeHtml(message.from)}</p>
      <p class="message-meta">${escapeHtml(message.date)}</p>
    `;
    messageList.append(item);
  }
}

function setFeedback(message, isError = false) {
  feedback.textContent = message;
  feedback.style.color = isError ? "#7d1d13" : "";
}

async function sendMessage(message) {
  const response = await chrome.runtime.sendMessage(message);

  if (!response?.ok) {
    throw new Error(response?.error || "Unknown extension error.");
  }

  return response.result;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
