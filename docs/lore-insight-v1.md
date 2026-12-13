# Lore Insight — evidence and integration

Lore Insight displays activation, verified request inclusion and token estimates separately. Open it from the book button's context menu. The lore list, reader, keyword report and Insight follow the visible chat column. The recovery command is `/wi-position-reset`.

## Request evidence

- Native activation alone is not proof of final request inclusion. Verified lists and totals require correlated client-side pre-send evidence. Unused outlets, inactive entries, excluded preset blocks, ambiguous text, unsupported routes and transformed bodies must not be counted as confirmed solely on a text match.
- Chat Completion observation correlates the actual assembled messages and the host's pre-send request. Supported text-completion routes require exact native assembly evidence. Unproven or oversized captures remain unknown; an independently proven route is retained even if another route reaches a capture limit.
- Named outlet provenance uses the real prepared native macro output, its route and request context. Full bodies must remain intact and uniquely identified. Unrelated requests, duplicate or changed bodies, altered role/name, and unanchored body-only copies do not establish proof. A variable-only reference is displayed separately and is not direct body injection.
- Temporary assembly and macro observations are scoped to the active real generation and released on completion, cancellation or scope change. The extension does not rerun macros or Regex to obtain evidence. Client-side evidence is not a provider receipt; later processing can still modify a request.
- Activated but unverified entries are shown separately, with lazy details. Unknown is neither zero nor proof of absence.

## Token estimates

Token counts are calculated on demand when Insight is opened. Combined rendered-text estimates, individual estimates with the applicable newline, and sums of individual counts are separate measures. These are host tokenizer estimates, not API billing. Incomplete measurements remain explicitly incomplete. Hidden books are excluded where the user's permissions require it. Closing the dialog or changing generation invalidates pending display work.

## Optional STLO integration

`window.STWII.loreTokenCountV1` exposes `apiVersion: 1` and an asynchronous `count(text)` returning a host-tokenizer count or null. Share only exact tokenizer inputs with a compatible tokenizer identity and current generation scope. Missing or incompatible counts fall back to the host counter; never substitute an aggregate for individual counts.

With a compatible `STLOMemoryMetrics` interface, retain the opaque current-generation context. Individual entry keys use the exact world and UID types, and measurements use the actual rendered text. Selection details are limited to observed decisions, route, score and budget outcome. Publish confirmed, excluded or unknown inclusion only when the request evidence supports that classification. Partial excerpts are measured using generation-local rendered text, not the original full lorebook body.

These integrations are optional. WorldInfo Info does not require STLO or Memory Books to operate.

## Data and performance

Capture data is bounded and generation-local. The extension does not store raw prompts for this report or capture credentials. Diagnostics contain bounded status information rather than prompt content. Opening and closing the interface does not request another AI response or rewrite a lorebook.

For supported features and usage, see the [English guide](https://ambasas2.github.io/en/worldinfo-info.html) or [한국어 사용 설명서](https://ambasas2.github.io/ko/worldinfo-info.html).
