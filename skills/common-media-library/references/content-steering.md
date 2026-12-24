<!-- libs/content-steering/README.md -->
# @svta/cml-content-steering

Content steering for HLS and DASH players. The package implements Pathway-based Content Steering. It has the Steering Manifest types, validators, a steering engine, and a function for pathway clones.

Documentation: [cml.svta.org/packages/content-steering](https://cml.svta.org/packages/content-steering/)

## When to use

- Run the content steering client of a player, which requests the Steering Manifest, keeps the request schedule, and selects the pathway: `createSteeringEngine`
- Build a URI of a pathway clone from a URI of its base pathway: `applyUriReplacement`
- Validate a content steering manifest before the player applies it: `isValidSteeringManifest`
- Validate a pathway clone and its URI replacement: `isValidPathwayClone`
- Type the steering manifest, the pathway clones, the URI replacements, the engine configuration, and the engine errors: `SteeringManifest`, `PathwayClone`, `UriReplacement`, `SteeringEngineConfig`, `SteeringError`
- Name the protocol and the error types with constants: `SteeringProtocol`, `SteeringErrorType`
- Apply the default TTL and pathway penalty of the specification: `DEFAULT_TTL`, `DEFAULT_PATHWAY_PENALTY`

Do not write your own steering client, manifest validation, or types. The engine implements the client rules of the HLS and DASH specifications. Open an issue for a rule or a field that is missing.

## Installation

```bash
npm i @svta/cml-content-steering
```

## Usage

### Steering engine

The engine requests the Steering Manifest, schedules the next request, and selects the pathway that the player applies.

```typescript
import { createSteeringEngine } from '@svta/cml-content-steering'

const manifest = { VERSION: 1, TTL: 300, 'PATHWAY-PRIORITY': ['CDN-B', 'CDN-A'] }

const engine = createSteeringEngine({
	protocol: 'hls',
	uri: 'https://steering.example.com/manifest.json',
	pathways: ['CDN-A', 'CDN-B'],
	pathway: 'CDN-A',
	requester: async (request) => ({ request, status: 200, data: JSON.stringify(manifest) }),
	getThroughput: () => 6000000,
	onPathwayChange: (pathway) => console.log(`apply ${pathway}`),
})

await engine.start() // apply CDN-B

engine.penalize() // apply CDN-A
engine.stop()
```

The example uses a requester that returns a fixed Steering Manifest. `fetchRequester` from `@svta/cml-utils` is a requester that uses `fetch`.

Three pages describe the engine:

- The [player tutorial](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/content-steering/docs/player-tutorial.md) adds content steering to an HLS or DASH player, step by step.
- The [steering engine guide](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/content-steering/docs/steering-engine.md) covers the player integration: when to start the requests, clones, penalties, errors, and stop and resume.
- The [spec rules](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/content-steering/docs/spec-rules.md) page lists the rules of the specifications and the behavior of the engine for each rule.

### Pathway clones

`applyUriReplacement` builds a URI of a pathway clone from a URI of its base pathway.

```typescript
import { applyUriReplacement } from '@svta/cml-content-steering'

const replacement = { HOST: 'backup2.example.com', PARAMS: { token: 'dkfs1239414' } }

const uri = applyUriReplacement('https://example.com/some/path/to/file', replacement)

console.log(uri) // https://backup2.example.com/some/path/to/file?token=dkfs1239414
```

### Validation

```typescript
import { isValidPathwayClone, isValidSteeringManifest } from '@svta/cml-content-steering'

const pathwayClone = {
	'BASE-ID': 'pathway1',
	ID: 'clone1',
	'URI-REPLACEMENT': {
		HOST: 'example.com',
		PARAMS: {
			param1: 'value1',
		},
	},
}

const manifest = {
	VERSION: 1,
	TTL: 100,
	'PATHWAY-PRIORITY': ['pathway1', 'clone1'],
	'PATHWAY-CLONES': [pathwayClone],
}

console.log(isValidSteeringManifest(manifest)) // true
console.log(isValidPathwayClone(pathwayClone)) // true
```

<!-- libs/content-steering/docs/player-tutorial.md -->
---
title: Add Content Steering to a Player
description: Add content steering to an HLS or DASH player, step by step
---

# Add Content Steering to a Player

This tutorial adds content steering to a player that already plays HLS or DASH content. At the end, the player uses the CDN that the steering server prefers. When that CDN fails, the player changes to another CDN.

Steps 1, 4, 6, and 7 apply to both protocols. Steps 2, 3, and 5 have one section for HLS and one for DASH. The [steering engine guide](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/content-steering/docs/steering-engine.md) describes each feature of the engine in detail.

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

- The [steering engine guide](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/content-steering/docs/steering-engine.md) describes the penalty duration, the errors, and `stop()` for media that is ended or detached.
- The [spec rules](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/content-steering/docs/spec-rules.md) page lists the rules of the HLS and DASH specifications and the behavior of the engine for each rule.

<!-- libs/content-steering/docs/spec-rules.md -->
---
title: Spec Rules
description: The rules of the content steering specifications and the behavior of the engine for each rule
---

# Spec Rules

This page lists the client rules of the content steering specifications. For each rule, it gives the behavior of `createSteeringEngine` and `applyUriReplacement`. Three specifications define the rules:

- The **base spec** is [draft-pantos-content-steering-05](https://datatracker.ietf.org/doc/html/draft-pantos-content-steering-05). It applies to both protocols.
- The **HLS spec** is [draft-pantos-hls-rfc8216bis-22](https://datatracker.ietf.org/doc/html/draft-pantos-hls-rfc8216bis-22). It adds the rules for HLS.
- The **DASH spec** is [ETSI TS 103 998 V1.1.1](https://www.etsi.org/deliver/etsi_ts/103900_103999/103998/01.01.01_60/ts_103998v010101p.pdf). It adds the rules for DASH. The step numbers are the steps of clause 7.

To add the engine to a player, read the [tutorial](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/content-steering/docs/player-tutorial.md) first.

## Requests

| Rule | Source | Engine |
|---|---|---|
| Use the initial pathway until the first Steering Manifest arrives. | Base spec, section 7, step 1. HLS spec, section 4.4.6.6 | The first selection is the `pathway` option. |
| Send no steering parameters in a request before playback starts. | DASH spec, steps 5 and 7 | `queryBeforeStart: true` removes them from the first request. |
| Send the current pathway and its throughput. | Base spec, section 6. HLS spec, section 7.4 | `_HLS_pathway` and `_HLS_throughput`, in integer bits per second. |
| Send every pathway since the previous request, with a throughput for each. | DASH spec, step 7 | `_DASH_pathway` and `_DASH_throughput`. The list has the selections of the engine, or the result of `getReportedPathways`. |
| Wait TTL seconds after a Steering Manifest before the next request. | Base spec, section 4. DASH spec, step 9 | The wait starts when the response arrives. |
| Use RELOAD-URI for the next request, or the previous URI without one. | Base spec, section 7, step 6 | The same. |
| Resolve a relative RELOAD-URI against the URI of the Steering Manifest. | Base spec, section 4. DASH spec, step 10 | The base is the URI after redirects. |
| A `data` URI cannot be the base of a relative RELOAD-URI. | Base spec, section 4 | The Steering Manifest is not valid. |

## Responses

| Rule | Source | Engine |
|---|---|---|
| Refuse a Steering Manifest when VERSION is missing or unknown. | Base spec, section 4 | For HLS, the engine reports a `parse` error and keeps its state. |
| End steering when VERSION is not 1. | DASH spec, step 11 | For DASH, the engine sends no more requests and uses the fallback priority list. |
| After a 410, send no more requests to that URI. Continue with the last priority list. | Base spec, section 7, step 7A. DASH spec, step 17 | The same. A new `uri` through `update()` starts the requests again. |
| After a 410 without a priority list, build one from the content. | Base spec, section 7, step 7A | The fallback priority list has the selected pathway first, then `pathways` in their order. |
| After a 429 with Retry-After, wait until that time. | Base spec, section 7, step 7B | The value can be a number of seconds or an HTTP date. |
| Replace the TTL with the Retry-After value. | DASH spec, step 18 | The same, for DASH only. |
| After any other failure, keep the previous values and wait for the previous TTL. | Base spec, section 7, step 7C | The same. |
| Without a valid Steering Manifest, use a TTL of 5 minutes. | Base spec, section 7, step 7C | `DEFAULT_TTL` is 300 seconds. |

## Selection and penalties

| Rule | Source | Engine |
|---|---|---|
| Select the first pathway of the list that is not penalized. | Base spec, section 7, step 5. DASH spec, steps 12 to 15 | The same, after each Steering Manifest and each penalty. |
| If no pathway is available, keep the current pathway. | Base spec, section 7, step 5 | The same. |
| Ignore an unknown pathway ID. | Base spec, section 4 | A pathway is known when `pathways` or an accepted clone has its ID. |
| Penalize a pathway when all its URIs fail. | Base spec, section 7, step 3 | The player calls `penalize()`. |
| Penalize a pathway for the last TTL. | DASH spec, step 19 | The DASH default. |
| Penalize a pathway for about two minutes. | HLS spec, section 7.5 | The HLS default is 5 minutes, `DEFAULT_PATHWAY_PENALTY`. The `penalty` option changes the value. |
| When a penalty ends, select a pathway again. | Base spec, section 7, step 4 | The same. |

## Pathway clones

| Rule | Source | Engine |
|---|---|---|
| Ignore a clone when its BASE-ID is unknown. | Base spec, section 5 | The same. |
| A clone can copy an earlier clone. | Base spec, section 5 | The same. If `acceptClone` refuses the earlier clone, the engine ignores both. |
| The ID of a clone must not be the ID of another pathway. | Base spec, section 5 | The engine ignores the clone. |
| A clone exists only in the current Steering Manifest. | Base spec, section 5 | The same. |
| Replace the hostname with HOST. | Base spec, section 5. DASH spec, step 13 | `applyUriReplacement` keeps the port. The engine ignores a clone with a HOST that is not a hostname. |
| Add PARAMS in the UTF-8 order of the names. Replace a parameter of the same name. | Base spec, section 5. DASH spec, step 13 | The same. The function does not encode the values again. |
| PER-VARIANT-URIS and PER-RENDITION-URIS replace the result of HOST and PARAMS. | HLS spec, section 7.3 | The same, with `stableVariantId` or `stableRenditionId`. A DASH player passes neither, because the DASH spec ignores both keys (step 13). |

## Rules of the engine

The specifications do not define these cases:

- **No response.** The engine waits for the current TTL, and for at least 10 seconds. Then it reports a `load` error and sends the next request.
- **A TTL below 1 second.** The engine uses 1 second. A TTL of 0 or less makes the Steering Manifest not valid.
- **The same ID twice in PATHWAY-PRIORITY.** The engine uses the first position.
- **A Retry-After of 0, or a date in the past.** The engine ignores the header and waits for the previous TTL.

## Differences from the specifications

- **Quotes.** The HLS spec, section 7.4, and the DASH spec, step 7, show the pathway IDs in quotes. The engine sends no quotes. Most examples of the DASH spec have none, and hls.js, Shaka Player, and VHS send none.
- **The end of steering in DASH.** The DASH spec tells the player to continue without steering after a VERSION other than 1 (step 11). It says the same for a 410 response to the first request (step 17). In both cases, the engine continues to select from the fallback priority list, so `penalize()` still works.
- **An empty PATHWAY-CLONES array.** The base spec requires at least one element. The engine accepts the empty array, because the DASH spec gives `[]` as the default.

## Conflicts in the DASH specification

The DASH spec has different text for the same rule in these places:

- **Quotes in `_DASH_pathway`.** Step 7 and the example in clause A.2 have quotes. The examples in clauses 8.1, 8.2.2, A.1, and A.3 have none. The engine sends none.
- **PATHWAY-PRIORITY.** Clause 6.2 requires it. Table 6.3-1 lists it as optional. The engine requires it.
- **A missing VERSION.** Table 6.3-1 requires VERSION, but step 11 gives a rule only for a value other than 1. The engine ends steering in both cases.
- **`@defaultServiceLocation`.** Clause 5.1 defines a list. The schema of ISO/IEC 23009-1, 6th edition, defines one value. The player passes one value as `pathway`.

<!-- libs/content-steering/docs/steering-engine.md -->
---
title: Steering Engine
description: Integrate the content steering engine into an HLS or DASH player
---

# Steering Engine

`createSteeringEngine` runs the content steering client of a player. The engine requests the Steering Manifest, keeps the request schedule, and selects the pathway that the player applies. The player keeps its own model of the pathways and applies the selection. This guide covers each feature of the engine. To add the engine to a player step by step, start with the [tutorial](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/content-steering/docs/player-tutorial.md). The TSDoc of each export has the contract.

The engine follows the HLS specification, section 7, and the DASH-IF content steering specification, ETSI TS 103 998, clause 7. The [spec rules](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/content-steering/docs/spec-rules.md) page lists each rule.

## Create the engine

Create one engine for each Content Description that declares content steering. The Content Description is the HLS multivariant playlist or the DASH MPD. The player reads three values from it.

| Property | HLS | DASH |
|---|---|---|
| `uri` | `SERVER-URI` of `EXT-X-CONTENT-STEERING`, resolved against the playlist URI | text of the `ContentSteering` element, resolved against the MPD URI |
| `pathways` | every `PATHWAY-ID` of the variant streams, and `.` for a variant stream without one | every `@serviceLocation` of the `BaseURL` and `Location` elements |
| `pathway` | `PATHWAY-ID` of `EXT-X-CONTENT-STEERING` | the `@defaultServiceLocation` value that the player applies |

`requester` sends the requests. `fetchRequester` from `@svta/cml-utils` uses `fetch`. A player with its own request layer passes a function that returns a promise of the response. `getThroughput` returns the throughput estimate of the player for a pathway, in bits per second.

```typescript
import { createSteeringEngine } from '@svta/cml-content-steering'
import { fetchRequester } from '@svta/cml-utils'

const engine = createSteeringEngine({
	protocol: 'dash',
	uri: 'https://steering.example.com/dash?video=42',
	pathways: ['alpha', 'beta'],
	pathway: 'alpha',
	queryBeforeStart: true,
	requester: fetchRequester,
	getThroughput: (pathway) => abr.getEstimate(pathway),
	onManifest: (manifest, clones) => player.addClones(clones),
	onPathwayChange: (pathway) => player.applyPathway(pathway),
	onError: (error) => player.log(error.message),
})
```

`abr` and `player` are objects of the media player.

## Start the requests

The engine sends no request until `start()`. The protocol decides when to call `start()`:

- HLS: after the multivariant playlist loads.
- DASH with `@queryBeforeStart` set to `true`: before playback starts. Set `queryBeforeStart: true`, so the first request has no steering query parameters. Wait for the promise of `start()` before the player selects a `BaseURL`.
- DASH in all other cases: after playback starts and the buffer reaches its target level.

```typescript
await engine.start()
```

The promise of `start()` resolves when the engine has processed the response, or when no response arrives in time (see [Handle errors](#handle-errors)). The promise never rejects. The engine adds the steering query parameters to each request: `_HLS_pathway` and `_HLS_throughput` for HLS, `_DASH_pathway` and `_DASH_throughput` for DASH. After a response, the engine waits TTL seconds before the next request.

## Apply the selected pathway

The engine selects a pathway after each Steering Manifest, after each penalty, and when a penalty ends. When the selection changes, the engine calls `onPathwayChange`. The player must then use only the URIs of that pathway. `engine.pathway` returns the current selection.

`engine.priority` returns the whole order: the selected pathway first, then the other known pathways that are not penalized. A DASH player uses the list to select a `BaseURL` for each node of the MPD. The player also uses the list to select a `Location` for MPD updates. A player can replace the list with `update({ priority })`, for example from an application setting. The next valid Steering Manifest replaces that list again.

```typescript
console.log(engine.pathway) // the selected pathway
console.log(engine.priority) // the selected pathway first, then the other pathways
```

## Update the pathways

A DASH MPD update can add service locations or change the steering URI. Call `update()` with the new values. The engine keeps its penalties and its request schedule. It also keeps the accepted clones whose base pathway is still known. A clone that becomes valid through `update()` waits for the next Steering Manifest. After the end of steering, a new `uri` sends a request at once.

For DASH, `pathways` are the `@serviceLocation` values of the MPD. If the list also holds the clone IDs, the engine ignores those clones, because a clone ID must not be a pathway ID.

```typescript
engine.update({ pathways: ['alpha', 'beta', 'gamma'] })
engine.update({ uri: 'https://steering2.example.com/dash?video=42' })
```

## Create clones

A Steering Manifest can define pathway clones. A clone copies an existing pathway and changes the host or the query parameters of its URIs. The engine does not create clones. It checks them and makes their IDs selectable. The engine passes the valid clones to `onManifest`. The player creates each clone in its own model and builds the URIs with `applyUriReplacement`. The engine calls `onManifest` before `onPathwayChange`, so a clone exists before the engine selects it. If the player cannot create a clone, `acceptClone` returns `false` for it, and the engine ignores the clone. The data of both callbacks is read-only, because the engine keeps the accepted clones.

The example uses the clone of the Content Steering specification, draft-pantos-content-steering, section 8.2:

```typescript
import { applyUriReplacement } from '@svta/cml-content-steering'

const replacement = { HOST: 'backup2.example.com', PARAMS: { token: 'dkfs1239414' } }

console.log(applyUriReplacement('https://example.com/some/path/to/file', replacement))
// https://backup2.example.com/some/path/to/file?token=dkfs1239414
console.log(applyUriReplacement('https://b.example.com/another/path', replacement))
// https://backup2.example.com/another/path?token=dkfs1239414
```

For HLS, pass the stable ID of the variant stream or the rendition. A per-variant URI replaces the result of `HOST` and `PARAMS` (HLS specification, section 7.3):

```typescript
import { applyUriReplacement } from '@svta/cml-content-steering'

const replacement = {
	HOST: 'cdn-c.example.com',
	'PER-VARIANT-URIS': { 'hd-1080': 'https://cdn-d.example.com/hd/1080.m3u8' },
}
const baseUri = 'https://cdn-a.example.com/main.m3u8'

console.log(applyUriReplacement('hd/1080.m3u8', replacement, { baseUri, stableVariantId: 'hd-1080' }))
// https://cdn-d.example.com/hd/1080.m3u8
console.log(applyUriReplacement('sd/540.m3u8', replacement, { baseUri, stableVariantId: 'sd-540' }))
// https://cdn-c.example.com/sd/540.m3u8
```

For DASH, put the `PARAMS` of a clone on the final request URI of each segment. A segment URI that resolves against a `BaseURL` loses the query of the `BaseURL`.

## Report a failed pathway

If all URIs of the selected pathway fail, call `penalize()`. The engine excludes that pathway for the penalty duration and selects the next pathway in the priority list. When the penalty ends, the engine selects again, so the player can return to the preferred pathway. `penalize()` also works before the first Steering Manifest, with the fallback priority list. A player may also call `penalize()` inside `onPathwayChange`, to refuse a pathway that it cannot play.

The default penalty is `DEFAULT_PATHWAY_PENALTY` for HLS and the current TTL for DASH. The `penalty` option replaces both defaults: a number of milliseconds, or `'ttl'` for the current TTL.

```typescript
engine.penalize() // the selected pathway
engine.penalize('beta') // a specific pathway
```

## Handle errors

`onError` receives the request errors and the Steering Manifest errors. It also receives the exceptions of callbacks when no caller can receive them. A callback that throws inside `penalize()` or `update()` throws to the caller of that method. Without `onError`, the engine throws a callback exception from a timer callback.

`error.type` is a `SteeringErrorType` value: `load` for a request failure, `parse` for an invalid Steering Manifest, and `callback` for an exception of a callback. A `load` or `parse` error has `code`, `url`, `status`, `cause`, and `retryDelay`. `code` is the SVTA2070 code from `@svta/cml-error-codes`: 2040 for `load` and 2041 for `parse`. `retryDelay` is absent when no request follows.

```typescript
import { SteeringErrorType, type SteeringError } from '@svta/cml-content-steering'

function onError(error: SteeringError): void {
	if (error.type === SteeringErrorType.CALLBACK) {
		player.reportBug(error.cause)
		return
	}

	player.log(`${error.url}: ${error.message}`)
}
```

The engine ends the requests after a 410 response, and after a DASH Steering Manifest with a VERSION other than 1. The message of that error ends with "No request follows." A new `uri` through `update()` starts the requests again.

The engine waits for each response for the TTL of the last Steering Manifest, and for at least 10 seconds. Before the first Steering Manifest, the engine waits 5 minutes. If no response arrives in that time, the engine reports a `load` error and sends the next request at once. The engine ignores a response that arrives later. If the player waits for the promise of `start()`, use a requester with a shorter timeout.

## Stop and resume

`stop()` cancels the timers and ignores any response that arrives later. The engine keeps its state. The engine does not cancel a request in flight, and the next `start()` sends a new request. `start()` resumes, and the next request waits until its scheduled time. If the player must not send requests while the media is ended or detached, call `stop()` in that state. Call `start()` when playback resumes. If a request is overdue, `start()` sends it at once. When the player unloads the content, call `stop()` and release the engine.

```typescript
engine.stop()
await engine.start()
```

In some browsers, the clock of the engine stops while the device sleeps. The engine then does not count the time of the sleep. After the sleep, `start()` waits for the rest of the delay, and a penalty lasts for the rest of its duration.

<!-- libs/content-steering/config/cml-content-steering.api.md -->
## API Report File for "@svta/cml-content-steering"

> Do not edit this file. It is a report generated by [API Extractor](https://api-extractor.com/).

```ts

import { DeepReadonly } from '@svta/cml-utils';
import { HttpRequester } from '@svta/cml-utils';
import { SVTA_CONTENT_STEERING_MANIFEST_LOAD_ERROR } from '@svta/cml-error-codes';
import { SVTA_CONTENT_STEERING_MANIFEST_PARSE_ERROR } from '@svta/cml-error-codes';
import { ValueOf } from '@svta/cml-utils';

// @public
export function applyUriReplacement(uri: string, replacement: UriReplacement, options?: UriReplacementOptions): string;

// @public
export function createSteeringEngine(config: SteeringEngineConfig): SteeringEngine;

// @public
export const DEFAULT_PATHWAY_PENALTY = 3e5;

// @public
export const DEFAULT_TTL = 300;

// @public
export function isValidPathwayClone(clone: PathwayClone): boolean;

// @public
export function isValidSteeringManifest(manifest: SteeringManifest): boolean;

// @public
export type PathwayClone = {
    "BASE-ID": string;
    ID: string;
    "URI-REPLACEMENT": UriReplacement;
};

// @public
export const STEERING_ERROR_TYPE_CALLBACK: "callback";

// @public
export const STEERING_ERROR_TYPE_LOAD: "load";

// @public
export const STEERING_ERROR_TYPE_PARSE: "parse";

// @public
export const STEERING_PROTOCOL_DASH: "dash";

// @public
export const STEERING_PROTOCOL_HLS: "hls";

// @public
export type SteeringEngine = {
    readonly pathway: string | undefined;
    readonly priority: readonly string[];
    start(): Promise<void>;
    stop(): void;
    penalize(pathway?: string): void;
    update(changes: {
        readonly uri?: string;
        readonly pathways?: readonly string[];
        readonly priority?: readonly string[];
    }): void;
};

// @public
export type SteeringEngineConfig = {
    protocol: SteeringProtocol;
    uri: string;
    pathways: readonly string[];
    pathway?: string;
    penalty?: number | "ttl";
    queryBeforeStart?: boolean;
    requester: SteeringRequester;
    getThroughput?: (pathway: string) => number | undefined;
    getReportedPathways?: () => readonly string[];
    acceptClone?: (clone: DeepReadonly<PathwayClone>) => boolean;
    onPathwayChange?: (pathway: string) => void;
    onManifest?: (manifest: DeepReadonly<SteeringManifest>, clones: readonly DeepReadonly<PathwayClone>[], context: {
        readonly url: string;
        readonly reloadUri: string;
    }) => void;
    onError?: (error: SteeringError) => void;
};

// @public
export type SteeringError = {
    readonly type: typeof STEERING_ERROR_TYPE_LOAD | typeof STEERING_ERROR_TYPE_PARSE;
    readonly code: typeof SVTA_CONTENT_STEERING_MANIFEST_LOAD_ERROR | typeof SVTA_CONTENT_STEERING_MANIFEST_PARSE_ERROR;
    readonly url: string;
    readonly status?: number;
    readonly cause?: unknown;
    readonly message: string;
    readonly retryDelay?: number;
} | {
    readonly type: typeof STEERING_ERROR_TYPE_CALLBACK;
    readonly callback: "acceptClone" | "getReportedPathways" | "getThroughput" | "onManifest" | "onPathwayChange";
    readonly cause: unknown;
    readonly message: string;
};

// @public
export const SteeringErrorType: {
    readonly LOAD: typeof STEERING_ERROR_TYPE_LOAD;
    readonly PARSE: typeof STEERING_ERROR_TYPE_PARSE;
    readonly CALLBACK: typeof STEERING_ERROR_TYPE_CALLBACK;
};

// @public (undocumented)
export type SteeringErrorType = ValueOf<typeof SteeringErrorType>;

// @public
export type SteeringManifest = {
    VERSION: number;
    TTL: number;
    "RELOAD-URI"?: string;
    "PATHWAY-PRIORITY": string[];
    "PATHWAY-CLONES"?: PathwayClone[];
};

// @public
export const SteeringProtocol: {
    readonly HLS: typeof STEERING_PROTOCOL_HLS;
    readonly DASH: typeof STEERING_PROTOCOL_DASH;
};

// @public (undocumented)
export type SteeringProtocol = ValueOf<typeof SteeringProtocol>;

// @public
export type SteeringRequester = HttpRequester;

// @public
export type UriReplacement = {
    HOST?: string;
    PARAMS?: Record<string, string>;
    "PER-VARIANT-URIS"?: Record<string, string>;
    "PER-RENDITION-URIS"?: Record<string, string>;
};

// @public
export type UriReplacementOptions = {
    baseUri?: string;
    stableVariantId?: string;
    stableRenditionId?: string;
};

// (No @packageDocumentation comment for this package)

```
