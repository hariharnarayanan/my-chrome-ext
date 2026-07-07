# Gmail Reader Prototype

Minimal Chrome Extension Manifest V3 prototype that:

- signs in to your own backend from the extension popup
- separately authorizes Gmail with Google OAuth
- requests Gmail read access
- lists a small inbox preview from the Gmail API
- can send sender-filtered Gmail messages to a local Java native host for logging

## Why this shape

For Gmail access, basic username/password auth is not the right path. This extension now separates:

- app login against your own backend with `chrome.identity.launchWebAuthFlow()`
- Gmail authorization with `chrome.identity.getAuthToken()`

## Files

- `manifest.json`: MV3 manifest, permissions, OAuth scopes
- `background.js`: auth flow, token handling, Gmail API requests
- `popup.html`: popup markup
- `popup.css`: popup styling
- `popup.js`: popup UI behavior
- `native-host/src/.../NativeMessagingHost.java`: Java native messaging host
- `scripts/build-native-host.sh`: compiles the Java host
- `scripts/run-native-host.sh`: launcher used by Chrome native messaging
- `scripts/install-native-host.sh`: installs the Chrome native host manifest on macOS

## Setup

1. Open Google Cloud Console.
2. Create a project or select an existing one.
3. Enable the Gmail API.
4. Configure the OAuth consent screen.
5. Create an OAuth client for a Chrome Extension.
6. Use your extension ID when Google asks for the application ID.
7. Replace `REPLACE_WITH_YOUR_CHROME_EXTENSION_OAUTH_CLIENT_ID` in `manifest.json` with the generated client ID.

## Get the extension ID

1. Open `chrome://extensions`.
2. Turn on Developer mode.
3. Click `Load unpacked` and select this folder.
4. Copy the generated extension ID.
5. If your OAuth client was created before you had the extension ID, update the OAuth client to match it.

## Run locally

1. Load the folder with `Load unpacked`.
2. Open the extension popup.
3. Start the backend from `backend/`.
4. Click `Sign in to App`.
5. Sign in with the backend demo credentials.
6. Click `Connect Gmail`.
7. Accept the Gmail scope prompt.
8. Click `Load messages`.

## Sender filter and logging

The popup now includes:

- a sender filter field
- `Sign in to App` for your backend session
- `Connect Gmail` for Google consent
- `Load messages` for previewing inbox mail from that sender
- `Log sender messages` for forwarding matching messages to the Java native host

The logging action requires a local native host installation.

## Native host setup on macOS

1. Find your extension ID in `chrome://extensions`.
2. Run:

```sh
./scripts/install-native-host.sh YOUR_EXTENSION_ID
```

3. Build the Java host once:

```sh
./scripts/build-native-host.sh
```

4. Reload the extension in `chrome://extensions`.
5. Open the popup, sign in, enter a sender, and click `Log sender messages`.

Chrome will launch `scripts/run-native-host.sh`, which starts the Java host and appends logs to:

```text
native-host/logs/gmail-messages.jsonl
```

Each line is a JSON object containing a timestamp plus the message payload sent from the extension.

## Scope choice

The scaffold currently requests:

- `https://www.googleapis.com/auth/gmail.readonly`

If you only need headers and labels, you can narrow this later to `gmail.metadata` and adjust the fetch logic accordingly.

## Notes

- `gmail.readonly` is a restricted Gmail scope. For broader distribution, Google may require additional app verification.
- The current UI shows message metadata and snippet text. It does not yet fetch or render full MIME bodies.
- If you want separate product auth with another provider like Auth0 or Supabase, add that through `chrome.identity.launchWebAuthFlow()` and keep Gmail OAuth separate.

## Next build steps

1. Add full message view by calling `users.messages.get` with a richer format.
2. Add query filters like unread-only or sender search.
3. Persist lightweight cached summaries in `chrome.storage.local`.
4. Add token revocation or account switching behavior.

## Backend auth scaffold

There is now a Spring Boot backend scaffold in `backend/` for your own app login before Gmail authorization.

Run it with:

```sh
cd backend
mvn spring-boot:run
```

See [backend/README.md](/Users/hariharnarayanan/projects/chromeext/backend/README.md:1) for the hosted login flow and API endpoints.
