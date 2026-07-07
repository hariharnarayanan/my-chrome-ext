# Auth Backend

Minimal Spring Boot backend for the Chrome extension's own login flow.

## What it does

- serves a hosted login page at `GET /login`
- validates a demo username and password
- issues an opaque bearer token
- supports `GET /api/me`
- supports `POST /api/logout`
- supports redirecting back to a Chrome extension auth flow

## Demo credentials

- username: `demo`
- password: `change-me`

Set real values in `src/main/resources/application.properties` before using this beyond local scaffolding.

## Run

```sh
mvn spring-boot:run
```

The app listens on `http://localhost:8080`.

## Endpoints

- `GET /login`
- `POST /login`
- `POST /api/login`
- `GET /api/me`
- `POST /api/logout`

## Extension redirect flow

The extension should build a login URL like:

```text
http://localhost:8080/login?redirectUri=https://YOUR_EXTENSION_ID.chromiumapp.org/provider_cb&state=opaque-state
```

After successful login, the backend redirects to:

```text
https://YOUR_EXTENSION_ID.chromiumapp.org/provider_cb?token=...&state=opaque-state
```

The extension can open this with `chrome.identity.launchWebAuthFlow()`, then parse `token` and `state` from the final redirect URL.

## Replace later

This scaffold intentionally keeps auth simple so the flow is visible. Before real use, replace:

- in-memory demo credential check
- in-memory token store
- plain property-based password

with:

- a database-backed user store
- hashed passwords with Argon2 or bcrypt
- expiring access tokens and refresh tokens
- HTTPS deployment
