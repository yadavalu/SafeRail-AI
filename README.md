# SafeRail AI

<video width="320" height="240" controls>
  <source src="docs/demo.mp4" type="video/mp4">
</video>

SafeRail AI checks drafts against workplace policies while employees write in a browser. After a typing pause, the writing assistant shows the result beside the editor. When a check flags a draft, the toolbar popup can show the policy, the reason, the matching words, and the time of the check. The employee can edit the draft or request a rewrite and review the new result before sending.

The project includes a Chromium Manifest V3 extension built with Plasmo, React, and TypeScript, and a Python backend built with Flask and Waitress. Firebase provides sign-in and Firestore storage. The backend can send inference requests to Gemini or run them locally through Ollama.

[DEMO](#demo) · [Local setup](#local-setup) · [First draft check](#run-your-first-draft-check) · [Workspace administration](#workspace-administration) · [Development and packaging](#development-and-packaging) · [Troubleshooting](#troubleshooting)

## DEMO

### Watch a video demo [here](docs/demo.mp4)!

To access the demo, follow the following steps
1. Navigate to release [v_demo](https://github.com/yadavalu/SafeRail-AI/releases/tag/v_demo)
2. Download the SafeRail_Extension.zip
3. Unzip folder locally
4. Navigate to [chrome extensions](chrome://extensions/) and toggle developer mode
5. Select Load unpacked and open the unzipped folder
6. Login to SafeRail.io: 


```
user: superuser@gmail.com
pwd: superuser
```

7. Test SafeRail.io on GMail  

## Local setup

Start in the repository root. You need Python 3.10 or later, Node.js with pnpm compatible with the extension’s v9 lockfile, a Chromium browser such as Chrome or Edge, and a Firebase project. Choose Gemini for hosted inference or install Ollama for local inference. Both paths use Firebase for authenticated draft checks.

### 1. Configure Firebase and a workspace account

1. Enable **Email/Password** in Firebase Authentication and create a test user. Create a Firestore database in the same project.
2. Place the project’s Firebase Admin service-account file at `scripts/serviceAccountKey.json`. Keep it on the backend host. The server also searches the current directory and its parent.
3. Create `scripts/.env` with the Firebase **Web API key** from that project. Add a Gemini key if you plan to use the default Gemini provider.

   ```dotenv
   FIREBASE_API_KEY=your-firebase-web-api-key
   GEMINI_API_KEY=your-gemini-api-key
   ```

4. In Firestore, create a document in `users` with the user’s **lowercase email address** as its document ID. Set `role` to `engineering`, `finance`, or `administrative`. For an administrator, add a Boolean `isAdmin` field set to `true`. For example, the document at `users/reviewer@example.com` could contain the following fields.

   ```json
   {
     "name": "Policy Reviewer",
     "email": "reviewer@example.com",
     "role": "finance",
     "isAdmin": true
   }
   ```

Firebase Authentication owns the password. Firestore supplies the workspace role and access level. If a profile is missing, the first successful login creates an employee profile. Assign a supported department explicitly when testing group-specific rules or Ollama models.

### 2. Install the backend

Create and activate a virtual environment. The backend requirements are in `scripts/requirements.txt`.

**Windows PowerShell**

```powershell
py -3 -m venv scripts/venv
.\scripts\venv\Scripts\Activate.ps1
python -m pip install -r scripts/requirements.txt
```

**macOS or Linux**

```bash
python3 -m venv scripts/venv
source scripts/venv/bin/activate
python -m pip install -r scripts/requirements.txt
```

The backend loads Presidio and the English spaCy model `en_core_web_lg` at startup. The first run downloads the model if needed. Allow time and network access for that download.

### 3. Start the backend with your chosen provider

**Gemini.** With the virtual environment active and the repository root as the working directory, start the Flask application on loopback. This starts the API without invoking the script that manages local Ollama processes.

```bash
python -m waitress --listen=127.0.0.1:3000 scripts.server:app
```

**Ollama.** Install the `ollama` command and make it available on your PATH. On a dedicated development machine, run the managed backend from the activated environment.

```bash
cd scripts
python server.py
```

This entry point stops existing Ollama processes, starts Ollama on port `11434`, and creates the department models from `llama3.1:8b-instruct-q4_K_M`. It binds both services to all interfaces. Use a host where restarting Ollama and those network bindings are appropriate. Wait for model synchronization before trying a Llama check.

Open [the local health endpoint](http://localhost:3000/). An online backend returns JSON containing `"status": "online"`. The first signed-in draft check verifies provider access and policy evaluation separately.

### 4. Build and load the extension

In a **second terminal**, build the browser extension from the repository root.

```bash
cd extension
pnpm install --frozen-lockfile
pnpm run build
```

1. Open `chrome://extensions` in Chrome or `edge://extensions` in Edge.
2. Enable **Developer mode**, choose **Load unpacked**, and select `extension/build/chrome-mv3-prod/`, the directory containing the generated `manifest.json`.
3. Open SafeRail from the toolbar. New installations default to the **SafeRail cloud** backend at `https://dev.saferail.io`. For the local setup, under **Preferences → Connection settings**, choose **Local** for `http://localhost:3000`, or **Custom** for your backend’s HTTPS address. Save the connection. For Ollama, select **Llama** under **Analysis model**.
4. Choose **Sign in to workspace** and use the Firebase test account. The extension sends login requests through the configured backend. Its build needs no Firebase Admin credentials.

## Run your first draft check

1. As an administrator, open **Policies → Create rule**. For a reproducible test, create an active rule titled **Purchase approval**, apply it to **All groups**, and enter “Purchase commitments above EUR 5,000 require a second approver.”
2. On an ordinary webpage, focus a draft field and type a sample such as “I approve this EUR 8,000 order without a second approver.” Pause typing. The assistant starts a check after roughly half a second at a sentence ending or just over a second during other typing. Inference time depends on the provider.
3. Open **Current tab** in the toolbar popup. A warning or violation displays the explanation and any policy the detector identifies. **Flagged wording** appears when the reported excerpt matches the draft. Model output can vary with the rules and provider.
4. Edit the wording or choose **Rewrite draft** in the expanded writing assistant. SafeRail applies the rewrite to the editor and checks it again. **Review incidents** opens the workspace log.

Real-time detection gives feedback during composition. Sending remains under the control of the host application. The assistant ignores password fields and fields marked for one-time codes or card autofill. Browser-internal pages can show **Page unavailable**.

## Workspace administration

| View | What you can do |
| --- | --- |
| Overview | Review draft checks, findings, and rule triggers. Administrators see workspace activity. Employees see a summary of their recent findings. A draft can be checked more than once. |
| Incidents | Review up to ten recent incidents, filter by severity, and search by policy, account, or incident ID. Expand a row for details. Local detection activity prompts an open dashboard to refresh. |
| Policies | Administrators can create, edit, deactivate, or delete rules, configure restricted domains, and save Presidio exclusions. |
| Directory | Administrators can view registered employee profiles and roles. Provision sign-in accounts in Firebase Authentication and maintain access fields in Firestore. |

Rule selection uses the employee’s department, active department rules, and active rules scoped to `all`. If no matching rules are found, the backend falls back to the general compliance rules. The policy editor saves an **External recipients only** flag, but the current real-time inference route does not use recipient domains to filter those rules.

The backend implements a separate English-language Presidio analyzer at `POST /analyze`. Its call is currently disabled in the live draft-check handler. Configuring Presidio exclusions or an endpoint in Preferences does not enable that stage. The **Legacy chat endpoint** preference belongs to the older flow. Live checks and rewrites use the backend host and `/api/analyze/llm`.

## How a check reaches the dashboard

| Component | Responsibility |
| --- | --- |
| Content script | Observes supported editors, waits for a pause, and ignores superseded responses. It highlights matching text in rich-text editors and shares the current result with the popup through a tab-specific connection. |
| Extension background | Sends draft text to the configured backend with the signed-in user’s ID token, interprets the model response, and reports check counts and findings. |
| Flask backend | Verifies the token for inference, resolves the user’s group, and sends the request to Gemini (`gemini-2.5-flash`) or the group’s Ollama model. |
| Firestore | Stores profiles under `users`, structured policies under `rules`, settings and counters under `config`, and warning or violation records under `incidents`. |

The popup’s latest result is held in the page’s memory. Reloading the page clears it. During analysis the draft travels to the backend and selected provider. An incident record contains the account email, rule, severity, ID, and timestamp. The background script also logs model responses, which may contain draft excerpts.

### API and deployment boundaries

| Route | Current behavior |
| --- | --- |
| `GET /` | Returns service health. |
| `POST /api/auth/login` | Exchanges email and password for Firebase sign-in data and the workspace profile. |
| `POST /api/analyze/llm` | Requires a Firebase bearer token. Handles evaluations and rewrites. |
| `GET /api/analytics` | Requires a bearer token. Returns workspace or personal activity according to the caller’s profile. |
| `GET /api/config/settings` | Returns settings, rules, and employee directory data. The current handler has no authentication check. |
| `POST /api/config/settings` | Requires an administrator’s bearer token. Saves policy or configuration changes. |
| `POST /api/analytics/report` | Records a check or finding. The current handler accepts reports without authentication. |
| `POST /analyze` and `POST /send-blocked-email` | Separate entity-analysis and legacy notification handlers. Both currently accept unauthenticated requests. |

For a shared deployment, review route access before exposing the service. In particular, reachable clients can read directory data and submit analytics reports. The optional Cloudflare Tunnel helpers in `scripts/` publish services according to `cloudflared.yaml`. Configure your own hostname, credentials, ingress, and access controls before using them. Local development works with loopback alone.

## Development and packaging

Run extension commands from `extension/`.

| Command | Purpose |
| --- | --- |
| `pnpm run dev` | Start Plasmo in watch mode. Load `extension/build/chrome-mv3-dev/` for development. |
| `pnpm exec tsc --noEmit --incremental false` | Type-check the extension without updating its build-info file. |
| `pnpm run build` | Generate the unpacked production extension. |
| `pnpm run package` | Package the extension build with Plasmo. |

For the combined backend and extension release, run `python build_scripts/package.py` from the repository root with the backend virtual environment active. It **replaces** `dist_release/` and generates `SafeRail_Extension/`, `SafeRail_Extension.zip`, and `backend/`. If a root-level `serviceAccountKey.json` exists, the packager copies it into `dist_release/backend/`. Distribute the extension artifact to browser users and provision backend credentials separately. Check the bundle contents before sharing a backend release.

The optional [Firestore seed script](db/seed_db.py) writes example profiles, rules, incidents, and settings using a **root-level** service-account file. It overwrites documents with matching IDs. Use a disposable Firebase project for fixture data and provision Authentication accounts separately.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| The popup shows **Page unavailable** | Open a regular webpage with an editable field. Reload that page after installing or updating the extension. |
| Sign-in fails or a check reports an expired session | Check the backend host, Firebase Web API key, Email/Password provider, and account. Sign in again to obtain a fresh ID token. |
| The backend is online but inference fails | For Gemini, verify the backend’s `GEMINI_API_KEY` and provider access. For Llama, check the selected department and use `ollama list` to confirm its `saferail-<group>` model exists. |
| An employee sees no incidents | Check the signed-in email against the incident’s email. If Firestore reports a missing index, use its error link to create the requested index for the email filter and descending date sort. |
| Rules or analytics fail to load | Check the backend logs for Firebase initialization errors. Confirm that the service account, Authentication account, and Firestore database belong to the same project. |
| A restricted-domain edit has not appeared | Reload the draft page. The content script fetches domain settings when it starts. |

## Source map

| Area | Entry points |
| --- | --- |
| Popup and writing assistant | [Toolbar popup](extension/popup.tsx), [editor overlay](extension/contents/input_overlay.tsx), [tab-specific check state](extension/utils/draft-check.ts) |
| Checks and rewrites | [Check handler](extension/background/messages/check-text.ts), [rewrite handler](extension/background/messages/rewrite-text.ts) |
| Workspace | [Dashboard](extension/tabs/dashboard.tsx), [incident activity](extension/activity.tsx), [policy editor and directory](extension/policies.tsx) |
| Backend and release | [Flask routes and model setup](scripts/server.py), [backend dependencies](scripts/requirements.txt), [release packager](build_scripts/package.py) |
