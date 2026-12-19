# Multi-Engine provider decision (December 2026)

## Decision

Keep MusicAPI as the current production engine. Build the provider-neutral adapter layer independently. Do not activate a second provider in production until its commercial terms, privacy behavior, operational limits, and key handling have been reviewed.

**Best candidate for a future free secondary API: Soundza — restricted to optional instrumental/loop workflows, not original lyric submissions.**

This is a candidate, not an integration or a promise of permanent free access.

## Why Soundza is the leading API candidate

Soundza's official developer documentation currently advertises:
- a free API key and REST API;
- five full-length music generations per week using Lyria;
- fifteen music-loop generations per week using Stable Audio 3;
- API use inside an application, subject to its terms and usage limits.

Official references:
- https://soundza.com/developers
- https://soundza.com/terms

The limits and included models are controlled by Soundza and may change. We must re-check them before implementation and periodically afterwards.

## Important rights and privacy limitation

Soundza's Terms of Service, section 3.1, say:
- prompts and outputs may be made public;
- the user grants Soundza a worldwide, perpetual, irrevocable, royalty-free, sublicensable license to use prompts, ratings, and feedback;
- outputs are non-exclusive, may be used by Soundza for its service, and may not be protected by copyright;
- third-party model-provider terms also apply;
- an app exposing AI features/outputs to its users must bind those users to terms at least as protective of Soundza and its model providers;
- AI outputs are supplied without a warranty that they are free of third-party rights.

Therefore:
- Do not send Afonso's unpublished lyrics, private recordings, confidential prompts, or voice material to Soundza by default.
- Do not describe Soundza outputs as exclusive or guaranteed copyright-protected.
- If later integrated, label it clearly as an optional external engine, show a plain-language privacy/rights warning before first use, and require affirmative user choice.
- Keep any Soundza key server-side; never place it in browser code, public GitHub, or client storage.
- Re-check the third-party Lyria/Stable Audio terms and Soundza terms before enabling any commercial workflow.

## Other candidates

### Stable Audio (direct service)
The official Stable Audio site currently advertises a free plan with 50 monthly credits and commercial-use permission. This is useful for the creator to experiment with instrumental tracks directly in the browser. However, the direct API is pay-as-you-go, so it is not the best zero-cost API integration candidate for Lumi. The models are instrumental and do not provide sung lyrics.

References:
- https://stableaudio.com/
- https://platform.stability.ai/
- https://kb.stability.ai/knowledge-base/stable-audio-commerical-and-usage-licensing

### Self-hosted open models
MusicGen and Stable Audio open-weight models are not a practical first deployment for this project: inference requires suitable compute/GPU and operational hosting. Cloudflare Workers are not a place to run these large models. Do not promise zero-cost hosting.

### Existing MusicAPI / Suno access
Keep the existing integration untouched. Do not route new user requests to a free Suno tier for commercial workflows; plan-specific usage rights and provider restrictions apply. Do not change credentials, secrets, routes, or deployed Workers as part of this foundation work.

## Safe rollout sequence

1. Keep the registry isolated and unconnected to production routes.
2. Review the live Worker source against the deployed Worker before any backend wiring. The repository's older Worker source may not match the deployed token-based authentication implementation.
3. Define normalized input/output, timeout, error, and usage-limit contracts.
4. Add Soundza only as a planned adapter; no key, account, generation, or credit use during this phase.
5. Before activation, require an explicit user-controlled opt-in, disclose the privacy/licensing trade-offs, keep credentials server-side, and add tests for quota exhaustion and provider outages.
6. Do not merge/deploy the integration until the source parity and security review are complete.

## Current status

- Registry scaffold and tests are in this branch.
- A read-only audit of the deployed `lumi-music-api` confirmed its live source includes the HMAC session-token flow and current authentication behavior. The repository's `main` copy of `worker/src/index.js` is older and is not identical to the deployed source (9,880 vs. 12,420 characters at audit time; repository copy lacks the session-token implementation). Do not deploy the repository copy or build a provider integration on top of it until the deployed source is reconciled safely. A separate draft synchronization PR, https://github.com/studiolumimusic-sudo/Lumi-Music-Studio-AI/pull/14, now contains the exact deployed source; a follow-up read-only comparison confirmed an exact 12,420-character match. It is still unmerged and not deployed.
- No new provider is connected.
- No API key or account was created.
- No generation credits were consumed.
- No production route, secret, binding, or live Studio behavior was changed.
