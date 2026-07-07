# Extension Auth State

This document explains how the Chrome extension currently stores authentication state and how Gmail authorization works after backend login.

## Overview

The extension uses two separate auth systems:

1. App login against your backend
2. Gmail authorization through Google OAuth

These are intentionally separate.

## Storage keys

The extension currently stores state in `chrome.storage.local` under:

- `appAuth`
- `googleAuth`
- `inbox`

The logic lives in `background.js`.

## `appAuth`

`appAuth` is created after backend login succeeds in `signInToApp()`.

Example shape:

```json
{
  "signedIn": true,
  "token": "opaque-backend-token",
  "userId": "demo",
  "displayName": "Demo User"
}
```

Fields:

- `signedIn`: whether backend login succeeded
- `token`: bearer token returned by the backend
- `userId`: backend user identity
- `displayName`: user label shown in the popup UI

## `googleAuth`

`googleAuth` is created after Gmail authorization succeeds in `signInToGoogle()`.

Example shape:

```json
{
  "signedIn": true,
  "email": "user@gmail.com"
}
```

Fields:

- `signedIn`: whether Gmail OAuth was granted
- `email`: Google account email from `chrome.identity.getProfileUserInfo()`

## Important token detail

The extension does **not** manually persist the raw Google access token in `chrome.storage.local`.

Instead, it relies on Chrome’s token cache and retrieves a token when needed with:

```js
chrome.identity.getAuthToken({ interactive, scopes: [...] })
```

So:

- backend token is stored in `appAuth.token`
- Google token is retrieved on demand from Chrome
- only Gmail-connected state is stored in `googleAuth`

## `inbox`

`inbox` stores the most recent preview results shown in the popup.

Example shape:

```json
[
  {
    "id": "...",
    "threadId": "...",
    "snippet": "...",
    "subject": "...",
    "from": "...",
    "date": "..."
  }
]
```

## Authorization sequence

1. User clicks `Sign in to App`
2. Extension opens backend login using `chrome.identity.launchWebAuthFlow()`
3. Backend returns an app token through the redirect URL
4. Extension stores `appAuth`
5. User clicks `Connect Gmail`
6. Extension calls `chrome.identity.getAuthToken(...)`
7. Extension stores `googleAuth`
8. Gmail API requests use the Google token returned by Chrome

## Authorization gates

The extension enforces:

- `appAuth.signedIn === true` before Gmail connect is allowed
- both `appAuth.signedIn === true` and `googleAuth.signedIn === true` before:
  - loading Gmail messages
  - logging sender messages to the Java native host

## Sign out behavior

When the user signs out, the extension:

- removes the cached Google token if available
- calls backend `/api/logout` using `appAuth.token`
- resets `appAuth`
- resets `googleAuth`
- clears `inbox`

## Current design intent

The current model is:

- backend auth proves the user may use the app
- Google OAuth proves the user granted Gmail access

This is the correct separation for the current architecture.
