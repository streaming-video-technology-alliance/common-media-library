---
title: Add Content Steering to a Player
description: Add content steering to an HLS or DASH player, step by step
---

# Add Content Steering to a Player

This tutorial adds content steering to a player that already plays HLS or DASH content. At the end, the player uses the CDN that the steering server prefers. When that CDN fails, the player changes to another CDN.

Steps 1, 4, 6, and 7 apply to both protocols. Steps 2, 3, and 5 have one section for HLS and one for DASH. The [steering engine guide](https://cml.svta.org/llms/content-steering/docs/steering-engine.md) describes each feature of the engine in detail.

## Before you start

The player must already do these tasks:

- Read the tags of the HLS multivariant playlist, or the elements of the DASH MPD.
- Send requests, with its own network code or with `fetch`.
- Detect that a request failed after all its retries.

Install the package:

```bash
npm i @svta/cml-content-steering
```

A **pathway** is one CDN of the content. In HLS, `PATHWAY-ID` names the pathway of a variant stream. In DASH, `@serviceLocation` names the pathway of a `BaseURL`.

## Step 1: Write the requester

The engine does not send requests itself. It calls a requester, which is a function that sends one request and returns a promise of the response. A player with its own network code writes a requester, so that its headers, credentials, and logs also apply to steering requests. This requester uses `XMLHttpRequest`:

```typescript
import type { HttpRequest, HttpResponse } from '@svta/cml-utils'

let activeRequest: XMLHttpRequest | undefined

function sendSteeringRequest(request: HttpRequest): Promise<HttpResponse> {
	return new Promise((resolve, reject) => {
		const xhr = new XMLHttpRequest()

		xhr.onload = () =>
			resolve({
				request,
				url: xhr.responseURL,
				status: xhr.status,
				headers: parseHeaders(xhr.getAllResponseHeaders()),
				data: xhr.responseText,
			})
		xhr.onerror = () => reject(new Error('The steering request failed.'))
		xhr.ontimeout = () => reject(new Error('The steering request timed out.'))
		xhr.onabort = () => reject(new Error('The steering request was aborted.'))

		xhr.open(request.method ?? 'GET', request.url)
		xhr.timeout = 5000
		xhr.send()
		activeRequest = xhr
	})
}

function parseHeaders(text: string): Record<string, string> {
	const headers: Record<string, string> = {}

	for (const line of text.trim().split('\r\n')) {
		const colon = line.indexOf(':')

		if (colon > 0) {
			headers[line.slice(0, colon)] = line.slice(colon + 1).trim()
		}
	}

	return headers
}
```

A requester must follow these rules:

- **Resolve for every HTTP status.** The engine has rules for 410 and 429. If the requester rejects for these statuses, the engine cannot apply the rules.
- **Do not retry.** The engine schedules the next request. A retry in the network code sends a 410 or a 429 again before the engine sees it.
- **Settle in every case.** Resolve or reject the promise also after a timeout and after an abort.
- **Use a timeout below 10 seconds.** The engine waits at least 10 seconds for a response. With a shorter timeout, the player cancels the request before the engine sends the next one.
- **Return the headers.** The engine reads `Retry-After` after a 429. For a steering server on another origin, the server must list `Retry-After` in `Access-Control-Expose-Headers`.
- **Return the final URL.** The engine resolves a relative `RELOAD-URI` against the URL after redirects.

If the player uses `fetch` and needs no changes to the request, use `fetchRequester` from `@svta/cml-utils` instead. That function has no timeout, so the first wait for a response can take 5 minutes.

## Step 2: Read the steering values

The engine needs the URI of the steering server, the pathway IDs, and the first pathway.

### HLS

The `EXT-X-CONTENT-STEERING` tag has the URI in `SERVER-URI` and the first pathway in `PATHWAY-ID`. In the next steps, `playlist` is the parsed multivariant playlist of the player. Its variant streams have this type:

```typescript
type Variant = {
	/** The absolute URI of the media playlist. */
	uri: string
	/** The value of PATHWAY-ID, or '.' for a variant stream without one. */
	pathwayId: string
	/** The value of STABLE-VARIANT-ID. */
	stableVariantId?: string
}
```

### DASH

The `ContentSteering` element has the URI as its text. `mpd` is the parsed MPD, and `mpdUri` is its URI.

```typescript
function readSteering(mpd: Document) {
	const element = mpd.querySelector('ContentSteering')

	if (!element) {
		return undefined
	}

	const locations = mpd.querySelectorAll('BaseURL[serviceLocation], Location[serviceLocation]')
	const ids = Array.from(locations, location => location.getAttribute('serviceLocation') ?? '')
	const pathways = [...new Set(ids)]
	const defaults = element.getAttribute('defaultServiceLocation')?.split(' ') ?? []

	return {
		uri: new URL(element.textContent?.trim() ?? '', mpdUri).href,
		pathways,
		pathway: defaults.find(id => pathways.includes(id)) ?? pathways[0],
		queryBeforeStart: element.getAttribute('queryBeforeStart') === 'true',
	}
}
```

`@defaultServiceLocation` can have more than one value. The engine takes one pathway, so the function returns the first value that the MPD defines.

## Step 3: Create the engine

Create one engine when the player loads the content. If a value from the content is not valid, `createSteeringEngine` throws a `TypeError`. Catch the error and play the content without steering.

### HLS

`addClones` and `getVariants` are part of step 5.

```typescript
import { createSteeringEngine } from '@svta/cml-content-steering'

let variants = playlist.variants

const engine = createSteeringEngine({
	protocol: 'hls',
	uri: new URL(playlist.steering.serverUri, playlist.uri).href,
	pathways: [...new Set(playlist.variants.map(variant => variant.pathwayId))],
	pathway: playlist.steering.pathwayId ?? playlist.variants[0].pathwayId,
	requester: sendSteeringRequest,
	getThroughput: () => player.getThroughput(),
	onManifest: (manifest, clones) => {
		variants = addClones(playlist.variants, clones)
	},
	onPathwayChange: () => player.selectVariant(getVariants()),
	onError: error => player.log(error.message),
})
```

The engine calls `onPathwayChange` only when the selection changes. The player applies the first pathway itself.

### DASH

`steering` is the result of `readSteering(mpd)`.

```typescript
import { createSteeringEngine, type PathwayClone } from '@svta/cml-content-steering'

let clones: readonly PathwayClone[] = []
const usedPathways = new Set<string>()

const engine = createSteeringEngine({
	protocol: 'dash',
	...steering,
	requester: sendSteeringRequest,
	getThroughput: () => player.getThroughput(),
	getReportedPathways: () => {
		const pathways = [...usedPathways]
		usedPathways.clear()
		return pathways
	},
	onManifest: (manifest, validClones) => {
		clones = validClones
	},
	onError: error => player.log(error.message),
})
```

A DASH player selects a `BaseURL` for each segment request. So the player reads the selection in step 5, and this example has no `onPathwayChange`. `getReportedPathways` returns the pathways that the player used since the previous steering request. The engine sends them to the steering server.

## Step 4: Start the requests

Call `start()` at the correct time for the protocol:

| Content | When to call `start()` |
|---|---|
| HLS | after the multivariant playlist loads |
| DASH with `@queryBeforeStart` set to `true` | before the first segment request. Wait for the promise |
| Other DASH content | after playback starts and the buffer reaches its target level |

```typescript
await engine.start()
```

The promise never rejects. If the steering server does not respond, the promise resolves after the 5 seconds of step 1. Playback then starts on the first pathway.

## Step 5: Select the URIs

A steering server can also define **clones**. A clone is a new pathway that copies an existing pathway, with another host or with other query parameters. The engine checks the clones, and the player builds their URIs with `applyUriReplacement`.

### HLS

```typescript
import { applyUriReplacement, type PathwayClone } from '@svta/cml-content-steering'

function addClones(base: readonly Variant[], clones: readonly PathwayClone[]): Variant[] {
	const result = [...base]

	for (const clone of clones) {
		for (const variant of result.filter(item => item.pathwayId === clone['BASE-ID'])) {
			const { stableVariantId } = variant
			const uri = applyUriReplacement(variant.uri, clone['URI-REPLACEMENT'], { stableVariantId })

			result.push({ ...variant, pathwayId: clone.ID, uri })
		}
	}

	return result
}

function getVariants(): Variant[] {
	return variants.filter(variant => variant.pathwayId === engine.pathway)
}
```

The player must use only the variant streams that `getVariants()` returns. Call the function for each selection, also when the bitrate changes. A clone can get new URIs in the next Steering Manifest, and the engine does not call `onPathwayChange` for that change.

`addClones` starts from the variant streams of the playlist each time, because a clone exists only until the next Steering Manifest. Clone the I-frame variant streams in the same way. Clone the audio, video, and subtitle renditions with `stableRenditionId`.

### DASH

`baseUrls` are the `BaseURL` elements that apply to the segment. `path` is the segment URL, relative to the `BaseURL`.

```typescript
import { applyUriReplacement } from '@svta/cml-content-steering'

type BaseUrl = { uri: string; serviceLocation: string }

function resolveSegment(pathway: string, path: string, baseUrls: BaseUrl[]): string | undefined {
	const clone = clones.find(item => item.ID === pathway)

	if (clone) {
		const uri = resolveSegment(clone['BASE-ID'], path, baseUrls)

		return uri && applyUriReplacement(uri, clone['URI-REPLACEMENT'])
	}

	const baseUrl = baseUrls.find(item => item.serviceLocation === pathway)

	return baseUrl && new URL(path, baseUrl.uri).href
}

function selectSegment(path: string, baseUrls: BaseUrl[]) {
	for (const pathway of engine.priority) {
		const uri = resolveSegment(pathway, path, baseUrls)

		if (uri) {
			usedPathways.add(pathway)
			return { pathway, uri }
		}
	}

	return undefined
}
```

`engine.priority` has the selected pathway first. The other pathways follow, because a part of the MPD can have no `BaseURL` for the selected pathway.

`resolveSegment` applies the replacement to the complete segment URL. If the player applies it to the `BaseURL`, the segment URL loses the query parameters of the clone.

## Step 6: Change the pathway after a failure

Keep the pathway ID of each media request. When all URIs of a pathway fail, pass that ID to `penalize()`. A player can also do this when a pathway is too slow for its lowest bitrate.

```typescript
function onPathwayFailed(pathway: string): void {
	engine.penalize(pathway)

	if (engine.pathway === pathway) {
		player.fail() // no other pathway is available
		return
	}

	player.retry()
}
```

`penalize()` selects the next pathway before it returns, so the player can read `engine.pathway` at once. The engine does not select the failed pathway again until the penalty ends. Then the engine returns to the pathway that the steering server prefers.

Use the pathway ID of the failed request, not `engine.pathway`. The selection can change while a request is in progress. `penalize()` also works before the first Steering Manifest arrives.

## Step 7: Update and stop the engine

A new MPD can change the service locations or the steering URI. For DASH, call `update()` after each MPD refresh:

```typescript
function onMpdUpdate(mpd: Document): void {
	const steering = readSteering(mpd)

	if (steering) {
		engine.update({ uri: steering.uri, pathways: steering.pathways })
	}
}
```

Read the service locations from the MPD, not from a list that also has the clones. The engine ignores a clone whose ID is also in `pathways`.

When the player unloads the content, stop the engine. The engine does not cancel a request in progress, so the player aborts it:

```typescript
function onUnload(): void {
	engine.stop()
	activeRequest?.abort()
}
```

## Step 8: Test the player

A requester that returns a fixed response replaces the steering server in a test:

```typescript
import type { HttpRequest, HttpResponse } from '@svta/cml-utils'

const manifest = { VERSION: 1, TTL: 10, 'PATHWAY-PRIORITY': ['CDN-B', 'CDN-A'] }

async function fixedRequester(request: HttpRequest): Promise<HttpResponse> {
	return { request, status: 200, data: JSON.stringify(manifest) }
}
```

Change the response and the media requests to test each case. The first pathway is `CDN-A`.

| Test | Expected result |
|---|---|
| The Steering Manifest has `CDN-B` first | The player changes from `CDN-A` to `CDN-B` |
| Every request to `CDN-B` fails | The player changes to `CDN-A`, and returns to `CDN-B` after the penalty |
| Every pathway fails | The player reports its own error |
| The response has status 410 | `onError` receives a `load` error without `retryDelay`. No steering request follows, and playback continues |
| The response has status 429 and `Retry-After: 60` | The next steering request follows after 60 seconds |
| The requester rejects | The next steering request follows after the TTL, and playback continues |
| The player unloads the content | No steering request follows |

## Next steps

- The [steering engine guide](https://cml.svta.org/llms/content-steering/docs/steering-engine.md) describes the penalty duration, the errors, and `stop()` for media that is ended or detached.
- The [spec rules](https://cml.svta.org/llms/content-steering/docs/spec-rules.md) page lists the rules of the HLS and DASH specifications and the behavior of the engine for each rule.
