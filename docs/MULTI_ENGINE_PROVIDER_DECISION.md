# Lumi Multi-Engine — provider decision and rollout

Updated: December 2026

## Decision

Keep the existing MusicAPI integration as the production engine for sung songs and original lyrics. Build the provider-neutral adapter layer independently. Do not send unpublished lyrics, private recordings, or voice material to a second provider without a separate, explicit opt-in and a clear rights/privacy notice.

**Best secondary candidate: Soundza, limited to instrumental tracks and loops.** Its official API currently advertises five full-length Lyria tracks and fifteen Stable Audio 3 loops per week per account at no charge. The `POST /v1/music` contract accepts a music description, model (stable or lyria), BPM, scene, mood and use case; it does not expose a lyrics field. Music generation is asynchronous and results are polled through `GET /v1/music/{id}`.

Official technical references:
- https://soundza.com/developers
- https://soundza.com/openapi.json
- https://soundza.com/developers/integrate

This is a current advertised free allowance, not a guarantee that quotas or availability will remain unchanged. No account or key has been created and no request has been made.

## Soundza rights and privacy review

The current Soundza Terms of Service, section 3.1, state:
- prompts, outputs, ratings, selections, downloads and related usage data may be collected;
- the user grants Soundza a worldwide, perpetual, irrevocable, royalty-free, sublicensable license to use prompts, ratings and feedback for operating, evaluating, improving and promoting the service;
- prompts and outputs may be made public;
- uploaded audio and outputs made from it are treated as private, but may be used to operate, review and improve the service;
- prompts and related data may be sent to third-party model providers;
- outputs are non-exclusive; Soundza may use eligible outputs and may add them to its library; outputs may not be protected by copyright;
- an app that exposes AI features or outputs to users through the API must bind its users to terms at least as protective of Soundza and its model providers;
- Soundza gives no warranty that an output is free of third-party rights.

Official terms: https://soundza.com/terms

Therefore:
- Soundza is **not** the destination for Afonso's original lyrics or confidential material.
- Only a short, non-confidential instrumental brief should be sent, and only after a clear opt-in.
- The UI must say that the result is AI-generated, non-exclusive, and not guaranteed to be copyright-protected.
- Before exposing this feature to other Lumi users, legal terms and consent language must be reviewed and surfaced to them.
- Keep the API key in a server-side secret only; never put it in frontend code, GitHub, local storage, or backup files.
- Respect the provider's current per-account quotas and poll URLs; do not retry a generation automatically after ambiguous failures, because that could consume another allowance.

## Other candidates

### Stable Audio direct
The direct Stable Audio service advertises a limited free trial, but its API is pay-as-you-go. It can be a manual experimentation option, not the preferred always-free API integration.

### Self-hosted open models
MusicGen and Stable Audio open-weight models need appropriate compute/GPU and hosting. This is not a practical zero-budget deployment for the current iPhone-only workflow; Cloudflare Workers are not suitable for hosting these models.

### Suno / existing MusicAPI
Keep the existing MusicAPI connection untouched. Do not route commercial work to free Suno usage; usage rights are plan-specific. The current provider remains the main route for sung songs and lyrics.

## Architecture and rollout safety

1. Keep the engine registry isolated from production routes until reviewed.
2. The deployed Worker source has now been synchronized into version control via PR #14 (merged). This was a GitHub source-control change only; no Cloudflare deployment occurred.
3. The existing MusicAPI endpoints remain untouched.
4. Soundza may be added as a planned adapter with no key and no network access in this phase.
5. Before activation, add a user-facing instrumental-only choice, a clear terms/privacy notice, explicit opt-in, quota handling, and safe polling. The adapter must reject lyrics, voice uploads, and arbitrary audio.
6. Keep all provider credentials server-side.
7. Do not merge or deploy a provider integration until security tests and source review pass.

## Current status

- Worker source in main matches the currently deployed Worker (confirmed by exact source comparison before PR #14 was merged).
- The hardened provider-neutral registry, the disabled Soundza adapter, and mock-based tests are prepared in draft PR #15.
- A server-side Soundza instrumental-only adapter module is included in this draft. It is disabled by default, requires an explicit consent flag, rejects lyrics/audio/voice fields, limits descriptions to 200 characters, and does not retry provider calls. It has no API key and is not connected to a production route.
- No generation request or credit has been used.
- No Cloudflare secret, binding, route, or live Worker behavior has been changed.
