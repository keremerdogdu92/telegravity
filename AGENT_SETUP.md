# 🤖 TeleGravity — AI Agent Setup & Onboarding Guide (`AGENT_SETUP.md`)

> **For AI Agents (Antigravity / Claude / Codex / Cursor):**
> If a user gives you this repository URL and asks *"Set up TeleGravity for me"* / *"Bunu bana kur"*, follow this runbook step by step. Explain things in plain language, keep optional features optional, never ask the user to paste secret tokens into chat, and verify everything with `npm run doctor` before declaring success.

---

## 🎯 What TeleGravity Does (Explain Clearly to the User)

TeleGravity connects your **local Google Antigravity desktop app** to **Telegram** over local CDP (`127.0.0.1:9333`).
- **Local-first & private:** Your code never goes to a third-party server. Only `ALLOWED_USER_ID` can talk to your bot.
- **Works even if you switch Antigravity accounts:** Because it connects to the local Antigravity window via CDP, changing memberships/accounts on that PC does not break the bot.
- **Minimum setup needs ONLY 2 values:** `TELEGRAM_BOT_TOKEN` and `ALLOWED_USER_ID`. Everything else (Forum Topics, Multi-PC, Voice) is **optional**.

---

## 📋 Step-by-Step Runbook for the Agent

### Step 1: Clone, Install & Prepare `.env` (Agent Does This Automatically)

1. Check prerequisites: `node -v` (requires **Node.js >= 22.12.0**) and `git --version`.
2. Clone the repository into a clean local folder (e.g., `telegravity`) and install dependencies:
   ```bash
   git clone https://github.com/keremerdogdu92/telegravity.git
   cd telegravity
   npm ci
   ```
3. If `.env` does not exist yet, copy `.env.example` to `.env`:
   - **Windows (PowerShell):** `Copy-Item .env.example .env`
   - **macOS / Linux:** `cp .env.example .env`
4. **Never overwrite an existing `.env`** without explicit user permission.

---

### Step 2: Guide the User Through the 2 Required Telegram Values

Ask the user to get these 2 values (and paste them directly into `.env` — **not** into chat):

1. **`TELEGRAM_BOT_TOKEN`** (1 minute):
   - Open Telegram, search for **`@BotFather`**.
   - Send `/newbot`, choose a display name (e.g. `My Antigravity` or `Home PC`), then choose a username ending in `bot` (e.g. `my_antigravity_bot`).
   - Copy the HTTP API token (`123456789:AAH...`).
2. **`ALLOWED_USER_ID`** (10 seconds):
   - In Telegram, open **`@userinfobot`** (or `@getmyid_bot`) and tap **Start**.
   - Copy the numeric `Id` (e.g. `123456789`).

#### ⚠️ CRITICAL Windows Rule for Opening `.env` and Terminals (Read Carefully!)
When an AI agent runs shell commands on Windows, they often execute inside a **non-interactive background Job Object**. Running `Start-Process notepad.exe` or spawning a new `cmd.exe` / `powershell.exe` window from inside an agent tool call will usually **never appear on the user's desktop** or will close immediately when the command finishes.

Therefore, **always give the user guaranteed ways they can open it themselves:**
1. Give a direct clickable `file:///` link to `.env` (e.g., `[.env](file:///C:/path/to/telegravity/.env)`).
2. Also give a **1-line copy-paste `Win + R` command** in case they prefer Notepad:
   ```text
   notepad C:\path\to\telegravity\.env
   ```
3. To start TeleGravity visibly/persistently on Windows, tell them to double-click **`Launch_TeleGravity.bat`** (or create a Desktop shortcut with `npm run setup-shortcut`), **or** paste this 1-line command into their own PowerShell terminal:
   ```powershell
   Set-Location "C:\path\to\telegravity"; .\scripts\launch-telegravity.ps1
   ```

---

### Step 3: Ask the User About Optional Features (Interactive Decision Tree)

After explaining the basic 2-field setup, **proactively ask the user** which optional features they want — in plain, non-technical language:

#### Option A: 📁 Project-Based Topic System (Optional, Very Useful!)
> **How to explain it to the user (even if they rarely use Telegram):**
> *"TeleGravity can mirror your Antigravity projects directly into Telegram using a **Topic** system. Instead of all your chats getting mixed together in one long DM, you get a private Telegram group just for yourself and your bot, where every Antigravity project gets its own neat folder/topic:"*
> ```text
> Telegram Group (e.g. "My PC")
>  ├── 📁 project-a   → All Antigravity chats inside project-a
>  ├── 📁 project-b   → All Antigravity chats inside project-b
>  └── 💬 Standalone  → Projectless / general Antigravity chats
> ```
> *"Would you like to set up this project-based Topic system, or start simple with a 1-on-1 DM?"*

If the user says **Yes**, walk them through these exact beginner-friendly Telegram steps:
1. In Telegram, tap **New Group** → add **only your new bot** → name the group (e.g., `My PC` or `Home PC`) → Create.
2. Tap the group title → tap **Edit (pencil icon)** → turn **Topics** **ON** → Save.
3. Still in group settings, tap **Administrators** → **Add Admin** → select your bot → make sure **Manage Topics** permission is turned **ON** → Save.
4. **How to find `TELEGRAM_FORUM_CHAT_ID` (`-100...`) without confusion:**
   - **Easiest method (Agent auto-detects it!):** Ask the user to send any word (like `hi`) inside the new group, then run this safe 1-liner (prints only the chat ID, never prints the token):
     ```bash
     node -e "require('dns').setDefaultResultOrder('ipv4first'); require('dotenv').config(); fetch('https://api.telegram.org/bot'+process.env.TELEGRAM_BOT_TOKEN+'/getUpdates').then(r=>r.json()).then(j=>console.log((j.result||[]).map(u=>u.message?.chat||u.my_chat_member?.chat).filter(c=>c&&c.id<0)))"
     ```
   - **Alternative (Telegram Web):** Open the group in `web.telegram.org/k/` — if the URL ends in `#-5691264690`, the Bot API ID is `-1005691264690` (prepend `-100` to the digits).
5. Put `TELEGRAM_FORUM_CHAT_ID=-100...` into `.env`, start the bot, and send `/topics` in the group!
6. **Important Antigravity Sidebar Mode Tip:** For TeleGravity to discover each project as its own Topic, make sure Antigravity's left sidebar is grouped by **Projects** (click the **Customize Sidebar** icon next to the sidebar header and select **Projects**, not *Running / Idle*). If it's in *Running / Idle* mode, all chats appear under `Standalone`; switching to **Projects** and running `/topics` immediately creates a Topic for every project!

#### Option B: 🖥️ Multi-PC Setup (Home PC + Office PC + Server PC — Optional)
> **How to explain it:**
> *"If you use Antigravity on multiple computers (e.g. Home PC, Office PC, Server PC — even with different freelance accounts), you can control all of them from the same phone with zero VPN or port forwarding:"*
> - **1 Computer = 1 Telegram Bot + 1 Telegram Forum Group** (e.g. `Home PC`, `Office PC`, `Server PC`).
> - Each bot only listens to its own `TELEGRAM_FORUM_CHAT_ID` group (built-in chat isolation, zero `409 Conflict`).
> - Every computer stays 100% isolated — client code never crosses machines.

#### Option C: ⚡ Auto-Approve Mode (`AUTO_APPROVE` — Optional)
> **How to explain it clearly to the user:**
> - **`AUTO_APPROVE=false` (Default / Safest):** Whenever Antigravity pauses for permission (running a terminal command, approving a tool), TeleGravity forwards interactive **Approve / Deny (Run / Skip)** buttons to Telegram so you decide from your phone.
> - **`AUTO_APPROVE=true` (Hands-Free / Turbo Companion):** TeleGravity skips manual approval friction on Telegram. Best if you already run Antigravity in **Turbo / auto-approve** mode and don't want to tap approval buttons for every step.
> - **Note:** Regardless of `AUTO_APPROVE`, emergency controls (`/pause`, `/resume`, `/stop`) and the **Busy-Conversation Guard** (asking before interrupting an active chat) always remain active!
> - Ask the user: *"Do you prefer approving actions with Telegram buttons (`AUTO_APPROVE=false`), or hands-free auto-approve (`AUTO_APPROVE=true`, ideal if you already use Antigravity in Turbo mode)?"*

#### Option D: 🔄 Automatic Updates (`AUTO_UPDATE` — Default: `true`)
> **How to explain it clearly to the user:**
> - **`AUTO_UPDATE=true` (Default / Recommended):** TeleGravity checks GitHub for updates on launch (`Launch_TeleGravity.bat`) and periodically in the background. It **only updates when Antigravity is idle** and your local code has no uncommitted changes (`git pull --ff-only`), so it never interrupts work or overwrites `.env`.
> - **`AUTO_UPDATE=false` (Manual / Approval Button):** Instead of updating automatically, TeleGravity sends a Telegram notification with a **`[🔄 Güncelle ve Yeniden Başlat]`** button whenever a new version is pushed. You can also trigger an update anytime with **`/update`**.
> - Ask the user: *"Should TeleGravity auto-update safely in the background while idle (default: `AUTO_UPDATE=true`), or would you prefer to update manually via Telegram `/update` / button (`AUTO_UPDATE=false`)?"*

#### Option E: 🎤 Voice Messages (Completely Optional — Not Required)
> Explain honestly: *"Text messaging works out of the box with zero extra API keys. Voice messages are completely optional — only if you want to speak to Antigravity from Telegram, you can optionally add a free `GEMINI_API_KEY` (Google AI Studio, no `ffmpeg` needed) or `OPENAI_API_KEY` (requires `ffmpeg`) to `.env` later."*

---

### Step 4: Start & Verify (Agent Mandatory Checklist)

1. Make sure Antigravity is running with local CDP port `9333`:
   - On Windows, **`Launch_TeleGravity.bat`** (or `.\scripts\launch-telegravity.ps1`) automatically restarts Antigravity with `--remote-debugging-port=9333` and starts the bot cleanly in the background (with PID guard so duplicate bots never conflict).
   - Create a one-click Desktop shortcut on Windows:
     ```bash
     npm run setup-shortcut
     ```
2. Run health & test checks:
   ```bash
   npm run doctor
   npm test
   ```
3. Confirm in `doctor` output:
   - `Allowed user configured: OK`
   - `Telegram token configured: OK` & `Telegram bot API: OK`
   - `CDP reachable: OK` & `Antigravity renderer: OK`
   - `Composer: OK` & `Response reader: OK`
   - (If Forum configured) `Telegram forum configured: OK` & `Telegram forum chat: OK`
4. Tell the user to open Telegram and test `/status`, `/projects` (or `/conversations`), and `/model`!

---

## ❓ Frequently Asked Questions (For the Agent to Answer Confidently)

- **Q: If I switch my Antigravity account / membership on this PC, will TeleGravity break?**
  - **No.** TeleGravity talks to the local Antigravity desktop window over CDP (`127.0.0.1:9333`). Switching accounts does not require re-configuring Telegram.
- **Q: What happens if I message Antigravity while it is already working on something?**
  - TeleGravity checks **only that active conversation** (other running chats in the sidebar do not trigger it). If that exact conversation is busy, it does **not** interrupt blindly — it sends an automatic screenshot 📸 + 3 buttons: **Send Anyway**, **Queue Until Done**, or **Cancel**.
- **Q: How do I know which conversation I switched to, and where I left off?**
  - Clicking any conversation in `/projects` or `/conversations` immediately posts a confirmation banner (`💬 Sohbete Geçildi: <title>`) along with your **last message** and the **last assistant reply**.
- **Q: What if the bot says `409 Conflict: terminated by other getUpdates request`?**
  - Two instances of the same bot token are running simultaneously. Stop the duplicate `node src/index.js` process (on Windows, always use `Launch_TeleGravity.bat` which prevents duplicates automatically).
- **Q: What if I restart my computer?**
  - Just double-click the **TeleGravity** desktop shortcut (or `Launch_TeleGravity.bat`). It launches Antigravity on port `9333` and starts the bot once.
- **Q: Can anyone else control my computer through my Telegram bot?**
  - **No.** Every message, command, and button callback checks `ALLOWED_USER_ID` strictly and rejects unauthorized users.
