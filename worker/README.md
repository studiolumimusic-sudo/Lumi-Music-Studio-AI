# Lumi Music API Worker

This Worker is the private server-side gateway between the Lumi frontend and MusicAPI.

## Configure in Cloudflare
1. Create a Worker named `lumi-music-api`.
2. Deploy this folder using Wrangler or paste `src/index.js` into the Worker editor.
3. Add a Worker secret named `MUSICAPI_KEY` containing the key from your MusicAPI dashboard.
4. Add a plain-text variable named `ALLOWED_ORIGIN` with the exact HTTPS origin of the published Lumi site (no trailing slash and no path).
5. Deploy, then test `GET /api/health` from the Lumi site origin.

## Routes
- `POST /api/music/create` — starts a Sonic music-generation task.
- `GET /api/music/task/{task_id}` — checks the task status and result.

## Important
- Never commit the MusicAPI key.
- CORS origin checks protect browser access but are not user authentication or a complete abuse-prevention system. Before opening the service to the public, add Cloudflare rate limiting and an authenticated user/session layer.
- Sonic generation is asynchronous. The documented task endpoint should be polled approximately every 15–25 seconds until the task reaches a final state.
- The documented current create endpoint is `POST https://api.musicapi.ai/api/v1/sonic/create`; the status endpoint is `GET https://api.musicapi.ai/api/v1/sonic/task/{task_id}`.
