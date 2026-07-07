const GMAIL_API_BASE = "https://gmail.googleapis.com/gmail/v1/users/me";
const DEFAULT_MAX_RESULTS = 10;
const NATIVE_HOST_NAME = "com.example.gmail_logger";
const APP_AUTH_BASE_URL = "http://localhost:8080";
const APP_AUTH_REDIRECT_PATH = "app_cb";

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.set({
    appAuth: {
      signedIn: false,
      token: null,
      userId: null,
      displayName: null
    },
    googleAuth: {
      signedIn: false,
      email: null
    },
    inbox: []
  });
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  handleMessage(message)
    .then((result) => sendResponse({ ok: true, result }))
    .catch((error) => sendResponse({ ok: false, error: error.message }));

  return true;
});

async function handleMessage(message) {
  switch (message?.type) {
    case "auth:status":
      return getAuthStatus();
    case "auth:app-login":
      return signInToApp();
    case "auth:google-login":
      return signInToGoogle();
    case "auth:logout":
      return signOut();
    case "gmail:list":
      return listInboxMessages(message.maxResults, message.sender);
    case "gmail:log-sender":
      return logSenderMessages(message.sender, message.maxResults);
    default:
      throw new Error(`Unsupported message type: ${message?.type ?? "unknown"}`);
  }
}

async function signInToApp() {
  const redirectUrl = chrome.identity.getRedirectURL(APP_AUTH_REDIRECT_PATH);
  const state = crypto.randomUUID();
  const loginUrl = new URL(`${APP_AUTH_BASE_URL}/login`);

  loginUrl.searchParams.set("redirectUri", redirectUrl);
  loginUrl.searchParams.set("state", state);

  const finalRedirectUrl = await chrome.identity.launchWebAuthFlow({
    url: loginUrl.toString(),
    interactive: true
  });

  if (!finalRedirectUrl) {
    throw new Error("App login did not complete.");
  }

  const responseUrl = new URL(finalRedirectUrl);
  const returnedState = responseUrl.searchParams.get("state");
  const token = responseUrl.searchParams.get("token");

  if (returnedState !== state) {
    throw new Error("App login state mismatch.");
  }

  if (!token) {
    throw new Error("App login did not return a token.");
  }

  const profile = await fetchAppProfile(token);
  const appAuth = {
    signedIn: true,
    token,
    userId: profile.userId,
    displayName: profile.displayName
  };

  await chrome.storage.local.set({ appAuth });
  return getAuthStatus();
}

async function signInToGoogle() {
  const { appAuth } = await chrome.storage.local.get("appAuth");

  if (!appAuth?.signedIn || !appAuth?.token) {
    throw new Error("Sign in to the app before connecting Gmail.");
  }

  const token = await getToken({ interactive: true });
  const profile = await chrome.identity.getProfileUserInfo();

  const googleAuth = {
    signedIn: Boolean(token),
    email: profile.email || null
  };

  await chrome.storage.local.set({ googleAuth });
  return getAuthStatus();
}

async function signOut() {
  const token = await getToken({ interactive: false }).catch(() => null);
  const { appAuth } = await chrome.storage.local.get("appAuth");

  if (token) {
    await chrome.identity.removeCachedAuthToken({ token });
  }

  if (appAuth?.token) {
    await revokeAppSession(appAuth.token).catch(() => null);
  }

  await chrome.storage.local.set({
    appAuth: {
      signedIn: false,
      token: null,
      userId: null,
      displayName: null
    },
    googleAuth: {
      signedIn: false,
      email: null
    },
    inbox: []
  });

  return getAuthStatus();
}

async function getAuthStatus() {
  const stored = await chrome.storage.local.get(["appAuth", "googleAuth"]);

  return {
    app:
      stored.appAuth ?? {
        signedIn: false,
        token: null,
        userId: null,
        displayName: null
      },
    google:
      stored.googleAuth ?? {
        signedIn: false,
        email: null
      }
  };
}

async function listInboxMessages(maxResults = DEFAULT_MAX_RESULTS, sender = "") {
  await requireFullAuthorization();
  const token = await getToken({ interactive: false });
  const safeMaxResults = clampMaxResults(maxResults);
  const query = buildGmailQuery(sender);
  const listResponse = await listMessageIds(token, safeMaxResults, query);

  const messages = listResponse.messages ?? [];
  const detailedMessages = await Promise.all(
    messages.map((message) =>
      gmailFetch(
        `/messages/${message.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        token
      )
    )
  );

  const inbox = detailedMessages.map(normalizeMessage);
  await chrome.storage.local.set({ inbox });
  return inbox;
}

async function logSenderMessages(sender, maxResults = DEFAULT_MAX_RESULTS) {
  await requireFullAuthorization();
  const trimmedSender = String(sender || "").trim();

  if (!trimmedSender) {
    throw new Error("Sender email is required for logging.");
  }

  const token = await getToken({ interactive: false });
  const safeMaxResults = clampMaxResults(maxResults);
  const query = buildGmailQuery(trimmedSender);
  const listResponse = await listMessageIds(token, safeMaxResults, query);
  const messages = listResponse.messages ?? [];

  if (!messages.length) {
    return {
      message: `No inbox messages found from ${trimmedSender}.`,
      messages: []
    };
  }

  const uniqueThreadIds = [...new Set(messages.map((message) => message.threadId).filter(Boolean))];
  const threads = await Promise.all(
    uniqueThreadIds.map((threadId) => gmailFetch(`/threads/${threadId}?format=full`, token))
  );
  const logEntries = threads.map(normalizeThreadForLog);

  const nativeResponse = await sendToNativeHost({
    type: "log_threads",
    sender: trimmedSender,
    generatedAt: new Date().toISOString(),
    threads: logEntries
  });

  return {
    message:
      nativeResponse?.message ||
      `Logged ${logEntries.length} thread(s) containing messages from ${trimmedSender}.`,
    messages: flattenThreadsForPreview(logEntries)
  };
}

async function getToken({ interactive }) {
  const response = await chrome.identity.getAuthToken({
    interactive,
    scopes: ["https://www.googleapis.com/auth/gmail.readonly"]
  });

  const token = typeof response === "string" ? response : response?.token;

  if (!token) {
    throw new Error("Google sign-in did not return an access token.");
  }

  return token;
}

async function gmailFetch(path, token) {
  const response = await fetch(`${GMAIL_API_BASE}${path}`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (response.status === 401) {
    await chrome.identity.removeCachedAuthToken({ token });
    throw new Error("Google session expired. Sign in again.");
  }

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Gmail API request failed (${response.status}): ${errorText}`);
  }

  return response.json();
}

async function listMessageIds(token, maxResults, query) {
  const queryParam = query ? `&q=${encodeURIComponent(query)}` : "";

  return gmailFetch(
    `/messages?labelIds=INBOX&maxResults=${encodeURIComponent(maxResults)}${queryParam}`,
    token
  );
}

async function sendToNativeHost(payload) {
  const response = await chrome.runtime.sendNativeMessage(NATIVE_HOST_NAME, payload);

  if (!response?.ok) {
    throw new Error(response?.error || "Native host logging failed.");
  }

  return response;
}

async function fetchAppProfile(token) {
  const response = await fetch(`${APP_AUTH_BASE_URL}/api/me`, {
    headers: {
      Authorization: `Bearer ${token}`
    }
  });

  if (!response.ok) {
    throw new Error(`App session validation failed (${response.status}).`);
  }

  return response.json();
}

async function revokeAppSession(token) {
  await fetch(`${APP_AUTH_BASE_URL}/api/logout`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`
    }
  });
}

async function requireFullAuthorization() {
  const auth = await getAuthStatus();

  if (!auth.app.signedIn) {
    throw new Error("Sign in to the app first.");
  }

  if (!auth.google.signedIn) {
    throw new Error("Connect Gmail before loading messages.");
  }
}

function normalizeMessage(message) {
  const headers = message.payload?.headers ?? [];

  return {
    id: message.id,
    threadId: message.threadId,
    snippet: message.snippet ?? "",
    subject: findHeader(headers, "Subject") || "(no subject)",
    from: findHeader(headers, "From") || "(unknown sender)",
    date: findHeader(headers, "Date") || ""
  };
}

function normalizeMessageForLog(message) {
  const headers = message.payload?.headers ?? [];

  return {
    id: message.id,
    threadId: message.threadId,
    subject: findHeader(headers, "Subject") || "(no subject)",
    from: findHeader(headers, "From") || "(unknown sender)",
    to: findHeader(headers, "To") || "",
    date: findHeader(headers, "Date") || "",
    snippet: message.snippet ?? "",
    plainTextBody: extractMessageBody(message.payload, "text/plain"),
    htmlBody: extractMessageBody(message.payload, "text/html")
  };
}

function normalizeThreadForLog(thread) {
  return {
    id: thread.id,
    historyId: thread.historyId ?? "",
    snippet: thread.snippet ?? "",
    messages: (thread.messages ?? []).map(normalizeMessageForLog)
  };
}

function findHeader(headers, headerName) {
  const match = headers.find(
    (header) => header.name?.toLowerCase() === headerName.toLowerCase()
  );

  return match?.value ?? "";
}

function clampMaxResults(value) {
  const numericValue = Number(value);

  if (!Number.isFinite(numericValue)) {
    return DEFAULT_MAX_RESULTS;
  }

  return Math.max(1, Math.min(25, Math.floor(numericValue)));
}

function buildGmailQuery(sender) {
  const trimmedSender = String(sender || "").trim();

  if (!trimmedSender) {
    return "";
  }

  return `from:${trimmedSender}`;
}

function extractMessageBody(payload, mimeType) {
  if (!payload) {
    return "";
  }

  if (payload.mimeType === mimeType && payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }

  for (const part of payload.parts ?? []) {
    const value = extractMessageBody(part, mimeType);

    if (value) {
      return value;
    }
  }

  if (!payload.parts?.length && payload.body?.data && mimeType === "text/plain") {
    return decodeBase64Url(payload.body.data);
  }

  return "";
}

function decodeBase64Url(value) {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  const binary = atob(padded);
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

function flattenThreadsForPreview(threads) {
  return threads.flatMap((thread) => thread.messages);
}
