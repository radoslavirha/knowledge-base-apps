---
name: verifying-auth-in-browser
description: Verify an OIDC login flow by actually running it in a browser against the real IdP, instead of reasoning about it. Says who signs in, against which application, and how Playwright gets through Authentik. Use when updating @radoslavirha/react-auth, changing the UI's auth wiring, or when a login, logout, silent-renew or redirect behaviour is claimed to work. Also use before writing "verified" about any auth change, and whenever an end-to-end test, UI or API, has to sign in as an Authentik test user.
---

# Verify auth in a browser

Sign-in of UIs built like this one has been wrong five times, and **every single time it was a thing that
could have been checked in under a minute and was assumed instead**:

| Assumed | Reality | The check that would have caught it |
| --- | --- | --- |
| Hidden-iframe silent renew works | `X-Frame-Options: DENY` on every Authentik response | `curl -sI <idp> \| grep -i x-frame` |
| The IdP gate keeps people out of the app | It gates tokens, not pages; the app was fully usable signed out | Open the app without signing in |
| Skipping the probe on the callback fixes the loop | It did, and replaced it with a permanent `Loading…` | Sign in and watch |
| One `Log out` ends the session | It ran the *provider* flow, which preserves the session | `prompt=none` after logout |
| A session that stops working shows as broken | It reported healthy: `401` classified as an ordinary client error | Force a `401` and read the banner |

The tests passed for all five. **Unit tests cannot see redirects, framing, cookies, or the IdP.**

**What to check stands in the `using-react-auth` skill,** section *Check it in a browser*, with the way to count
redirects and frames and to move the clock. This skill says how to run the checks here.

In the commands below, `<idp>` is the identity provider's address, which `claude-e2e idp` prints, and
`<ui-base-url>` is where the UI is served, with a trailing slash. This repository is public and names
neither.

## The rule

Do not write "verified", "works", or "fixed" about an auth change until you have run it. If you
cannot run it, say which specific thing is unverified and why — never let it read as proven.

## Who signs in

An Authentik test user, for every check below: **`claude`** on the operator's machine,
**`claude-cloud`** in a Claude Code cloud session. The `claude-e2e` helper (`~/.local/bin/claude-e2e`)
picks the user and hands its password and TOTP secret to **one** child process as `E2E_USERNAME`,
`E2E_PASSWORD` and `E2E_TOTP_SECRET`, with the identity provider's address as `E2E_IDP_URL`:

```bash
claude-e2e run -- <cmd>
```

- **Never ask the operator for credentials**, and never type them into the built-in browser pane. The
  login happens inside `<cmd>`: `scripts/ui_login.cjs` or `scripts/authentik_token.py`, below.
- **They go to `E2E_IDP_URL` only.** Both scripts stop when `auth.issuer` in the UI's `config.json` is
  on another host, so a wrong `<ui-base-url>` never receives them. Keep that check in a script of your own.
- **Never print them.** No `env` or `printenv` under `claude-e2e run`. In a cloud session never
  list the environment at all: every command there can read the credentials.
- **Log in once per run, then reuse** the saved browser session or the token. Authentik accepts each
  30-second TOTP time step once, so a second login inside the same window fails. Both scripts wait for
  a fresh window, which means a login takes up to 30 s.
- **On a failure, stop.** Never loop a login: every failed attempt counts toward the reputation
  lockout, five of them lock that user out for 24 hours. A failed credential read means the credentials are
  not seeded or are locked; tell the operator.
- **These apps are deployed to production only,** so a token of the UI's client is a production token. Only read,
  unless the task says to change something.
- **In a cloud session, only an app started there on `localhost`.** `claude-cloud` holds no role of anything
  deployed, and a cloud session does not reach the deployed hosts.
- The user's Authentik groups decide the `roles` in every token. A test that needs a role the user lacks
  is a request to the operator, not something to work around.

**Negative tests use `claude-norole`**, a permanent user with no application role. To prove that a
logged-in user with no role is refused, run the login under `claude-e2e --user noroles run -- <cmd>`:

- Through the app's own client, expect Authentik's *Permission denied* and no token.
  `scripts/authentik_token.py` passes MFA, then exits 1 with `authorize answered 200, expected a
  redirect`. That is the refusal, measured 2026-11-08.
- Through a shared client whose gate group holds `claude-norole`, expect a token with no roles for the
  API, and `403` from it.

Once per run. It has its own lockout counter. Never add it to a role group.

Throwaway users are no longer cheap: MFA is mandatory, so a new user's first login is forced into
enrolment. Use the user the helper picks, or `claude-norole` for negative tests.

## How to run it

### 1. Local dev against the real IdP — the default

```bash
pnpm --filter ./ui/knowledge-base-ui dev          # http://localhost:5175
```

The UI's client has the callback of this address registered, so local development does the real flow against the
real IdP: localhost is a secure context, PKCE is real, the token is the same token. If a login fails with
`Invalid redirect URI`, `auth.redirectUri` in `public/config.json` is not exactly the registered address, port included.

`public/config.json` is not in git. Missing: copy `public/config.example.json` and set the `auth` block, whose keys are
in the UI's `CONFIGURATION.md`. The dev server passes `/api` on to a local `knowledge-base-api`, or to the one
`KB_API_PROXY_TARGET` names. A local API accepts the token only when its own configuration trusts that issuer and
audience.

### 2. Driving it with Playwright

This repo has no Playwright dependency. Install it once outside the repo:

```bash
npm install --prefix "$TMPDIR/pw" playwright
"$TMPDIR/pw/node_modules/.bin/playwright" install chromium
```

**In a cloud session** skip the second command: Playwright's download host is not on the default
allowlist, and Chrome is already there. `CHROME_PATH` names it and `ui_login.cjs` uses it. Your own
scripts have to pass it: `chromium.launch({ executablePath: process.env.CHROME_PATH })`. `TMPDIR` may
be unset there: set it to a `mktemp -d` folder first.

**Sign in once with the script, then start every page from the saved session.** Paths under
`scripts/` are relative to this skill's directory:

```bash
NODE_PATH="$TMPDIR/pw/node_modules" claude-e2e run -- \
  node scripts/ui_login.cjs <ui-base-url> "$TMPDIR/claude-state.json"
```

```js
const ctx = await browser.newContext({ storageState: `${process.env.TMPDIR}/claude-state.json` });
```

- The script is `.cjs` because the repo root is `"type": "module"`, and `NODE_PATH` only feeds
  `require()`.
- The state file holds a live Authentik session. Keep it under `$TMPDIR`, never in the repo.
- Reusing it costs exactly one top-level `prompt=none` hop to the IdP and no form.
- The script prints how often it went to the IdP and how many frames it saw.

Authentik's flow UI is web components, so:

- **Everything must be `:visible`.** The stages carry hidden `username`, `password` and `code` inputs
  for autofill. `input[type="password"]` matches a hidden one and silently does nothing. Use
  `input[name="uidField"]:visible`, `input[name="password"]:visible`, `input[name="code"]:visible`.
- **`innerText` on `body` returns "Powered by authentik"** — the form is in shadow DOM. Do not use
  page text to decide whether a stage rendered; query for the input.
- **`<ak-loading-overlay>` sits between stages and swallows pointer events**, so a click retries
  until it times out. Wait for it to detach, then submit with `Enter` rather than clicking:

  ```js
  const settle = async () => {
      await page.locator('ak-loading-overlay').waitFor({ state: 'detached', timeout: 20000 }).catch(() => {});
      await page.waitForTimeout(500);
  };
  ```

### 3. Against the deployed UI

Point Playwright at the deployed URL. Check the version that runs before drawing conclusions: testing a fix that is not
deployed yet proves nothing.

**Do not** try to serve a local build from the deployed hostname. It needs a self-signed certificate,
`--host-resolver-rules` and Chromium's Local Network Access checks switched off, and it still fails: Playwright follows
cross-origin redirects internally without calling `route` handlers again, so the redirect back from the IdP is silently
served by the *real* deployed app and you test the wrong build. Use local dev (1) instead.

## Checking the IdP directly

Faster than a browser for anything about the IdP itself, and it catches a whole class of assumption:

```bash
curl -sI <idp>/ | grep -i x-frame      # framing
curl -s  <idp>/application/o/<client>/.well-known/openid-configuration \
  | python3 -c "import json,sys; d=json.load(sys.stdin); print(d['scopes_supported'], d['grant_types_supported'])"
curl -sI -H 'Origin: https://<app-host>' <idp>/application/o/token/ | grep -i access-control
```

### Headless login recipe

`scripts/authentik_token.py` implements this recipe. It reads the UI's `config.json`, so the token is
exactly the one that UI would get: same `iss`, `aud` and `roles`. stdout carries the token and nothing
else; capture it, never echo it.

```bash
TOKEN=$(claude-e2e run -- python3 -I scripts/authentik_token.py <ui-base-url>)
curl -H "Authorization: Bearer $TOKEN" <api-base-url>/knowledge-bases
```

The token lives 30 minutes and comes with no refresh token. Fetch one per run.

Logging in without a browser goes through Authentik's flow executor API in four steps. It is
genuinely useful for token and claim checks. It **cannot** see framing, cookie policy, or anything
React does, which is exactly how the iframe mistake survived. Two details cost time once:

1. `GET /application/o/authorize/?…` returns `302` to `/if/flow/<slug>/?<query>`.
2. Call the executor as
   `GET /api/v3/flows/executor/<slug>/?query=<the flow page's query string, urlencoded whole>`.
   **Passing that query string raw instead of wrapped in a single `query=` parameter silently drops
   `next`** — login then succeeds and dumps you on `/if/user/` with no code, which looks exactly like
   a refusal.
3. Walk the stages, `POST`ing JSON to the same executor URL with a cookie jar:
   `ak-stage-identification` ← `{"uid_field": "<username>"}`, then
   `ak-stage-password` ← `{"password": "…"}`, then
   `ak-stage-authenticator-validate` ← `{"code": "<6 digits>"}`. A code alone is enough, with no
   device selection, while the user has a single TOTP device (measured 2026-10-18). **A `302` back to
   the executor means "stage advanced, re-`GET` me"**. It is not a failure and not the final
   redirect. No CSRF header is needed.
4. The terminal stage is `xak-flow-redirect`. After the authentication flow its `to` is the authorize
   URL again. Re-`GET` that with the same cookie jar: under implicit consent it answers `302` straight
   to the callback carrying `code=`. A refusal instead ends on a `200` HTML page titled
   `Permission denied - authentik`.

Then `POST /application/o/token/` form-encoded with `grant_type=authorization_code`, `code`,
`redirect_uri`, `client_id` and `code_verifier` — and no secret.
