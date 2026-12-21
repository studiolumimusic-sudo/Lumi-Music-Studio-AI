# Lumi Music API Worker

This Worker is the private server-side gateway between the Lumi frontend and MusicAPI.

## Configure in Cloudflare
1. Create or connect a Cloudflare Worker named `lumi-music-api`.
2. Connect the GitHub repository and select the `foundation/lumi-studio-rebuild` branch.
3. Set the Workers Builds root directory to `worker`.
4. Leave the build command empty and use `npx wrangler deploy` as the deploy command.
5. Add a Worker secret named `MUSICAPI_KEY` containing the key from your MusicAPI dashboard.
6. Add a plain-text runtime variable named `ALLOWED_ORIGIN` with the exact HTTPS origin of the published Lumi site (no trailing slash and no path).
7. Commit changes to the connected branch to trigger a build and deployment.
8. After deployment, test `GET /api/health` from the Lumi site origin.

## Routes
- `GET /api/health` — confirms that the Worker is responding.
- `POST /api/music/create` — starts a Sonic music-generation task.
- `GET /api/music/task/{task_id}` — checks the task status and result.
- `POST /api/music/download` — requests account-scoped MP3/M4A/WAV files; customer downloads cost 2 Lumi credits and Owner requests require per-operation consent for the 2 provider credits.

## Important
- Never commit the MusicAPI key or place it in frontend code.
- The Worker validates request shape and input lengths (title 80, lyrics 5,000, description 400 characters; tags 1,000 characters; request body 16 KB).
- CORS origin checks are not authentication: non-browser clients can forge an Origin header. Do not treat this Worker as protected against public abuse.
- Before making generation available publicly, configure a Cloudflare rate-limiting rule for `POST /api/music/create` and add an authenticated user/session or another server-verifiable access control. The current static GitHub Pages frontend has no user authentication, so this remains a production-readiness blocker.
- Sonic generation is asynchronous. The frontend polls every 20 seconds for up to eight minutes and handles pending/running/succeeded/failed states, including HTTP 202 responses.
- The task endpoint returns `data` as an array of song objects; successful songs expose `clip_id` and `audio_url`. A successful generation normally returns two song versions. The frontend now exposes explicit post-processing actions on each generated clip. The frontend sends `vocal_gender: m/f` for masculine/feminine voices; duet mode is requested through descriptive style tags.
- Current documented costs: music generation 20 provider credits (normally two versions); basic stems 30 provider credits; full stems 75 provider credits; download 2 provider credits per request, even when MP3 and WAV are requested together. In Lumi, customer export is priced at 2 internal credits; Owner has no internal debit but must confirm the external cost per request. Task polling is free. Confirm provider balance before any real operation.
- The audio-download route requires D1 migration `0006_lumi_audio_download_requests`. It records idempotency per account, charges customer credits once, and permits same-key retries after provider HTTP 202 without a second debit. Do not enable it in production until the migration is applied and deployment reviewed.
- The documented create endpoint is `POST https://api.musicapi.ai/api/v1/sonic/create`; the status endpoint is `GET https://api.musicapi.ai/api/v1/sonic/task/{task_id}`.
