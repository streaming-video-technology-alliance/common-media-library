---
status: accepted
---

# RFC: Content steering engine for `@svta/cml-content-steering`

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-09-28 |
| **Package** | `@svta/cml-content-steering` |
| **Breaking change** | No |
| **Issue** | [#61](https://github.com/streaming-video-technology-alliance/common-media-library/issues/61) |

## Summary

Add a content steering engine to `@svta/cml-content-steering`. The engine implements the client side of Pathway-based Content Steering for HLS and DASH players. It requests the Steering Manifest, schedules the next request, and selects the pathway that the player must apply. The player keeps its own model of the content. The player applies the selected pathway, creates the pathway clones, and reports the pathways that fail. A second new function, `applyUriReplacement`, builds the URIs of a clone. `fetchRequester` from `@svta/cml-utils` is a requester that uses `fetch`.

```ts
import { createSteeringEngine } from '@svta/cml-content-steering'
import { fetchRequester } from '@svta/cml-utils'

const engine = createSteeringEngine({
	protocol: 'hls',
	uri: 'https://steering.example.com/manifest?video=42',
	pathways: ['CDN-A', 'CDN-B'],
	pathway: 'CDN-A',
	requester: fetchRequester,
	getThroughput: () => 6000000,
	onPathwayChange: (pathway) => console.log(`apply ${pathway}`),
})

await engine.start()
```

The package already has the Steering Manifest types, two validators, and two constants. These exports do not change, except that `UriReplacement` gets the two HLS keys.

This RFC uses three specs:

- The base spec is [draft-pantos-content-steering-05](https://datatracker.ietf.org/doc/html/draft-pantos-content-steering-05). It is independent of the delivery protocol, and it is with the RFC Editor.
- The HLS spec is [draft-pantos-hls-rfc8216bis-22](https://datatracker.ietf.org/doc/html/draft-pantos-hls-rfc8216bis-22), section 7.
- The DASH spec is [ETSI TS 103 998 V1.1.1](https://www.etsi.org/deliver/etsi_ts/103900_103999/103998/01.01.01_60/ts_103998v010101p.pdf), clause 7.

## Motivation

The base spec defines one client algorithm. The HLS spec and the DASH spec add rules for their protocol. Four open-source web players implement the algorithm: hls.js, dash.js, Shaka Player, and Video.js HTTP Streaming (VHS). Each player has its own implementation, and each implementation differs from the specs in different places. The table shows a sample, read from the main branch of each player on 2026-09-28.

| Rule | hls.js | dash.js | Shaka Player | VHS |
|---|---|---|---|---|
| A relative RELOAD-URI resolves against the current Steering Manifest URI | yes | resolves against the URI in the MPD | resolves against the manifest base | resolves against the previous RELOAD-URI |
| After HTTP 410, send no more requests | yes | yes | sends more requests | yes |
| Retry-After can be an HTTP date | not parsed | not parsed | Retry-After not read | not parsed |
| PARAMS values arrive percent-encoded | encoded again | encoded again | PARAMS ignored | encoded again |
| HLS per-variant URIs replace HOST and PARAMS | yes | not applicable | ignored | not supported |

The [design record](https://github.com/streaming-video-technology-alliance/common-media-library/blob/5d66a182815af38161d25b1aeac75f5928ce05d0/plans/content-steering-engine/architecture.md) has the full comparison with source links. The [integration map](https://github.com/streaming-video-technology-alliance/common-media-library/blob/5d66a182815af38161d25b1aeac75f5928ce05d0/plans/content-steering-engine/integration.md) shows how each of the four players would adopt the engine. Revision v2 of this RFC applies its findings.

Issue #61 asks for one module that every player can use. The package has had the Steering Manifest types and validators since its first release. The request loop and the pathway selection are the parts that each player still implements.

## Guide-level explanation

### Create the engine

Create one engine for each Content Description that declares content steering. The Content Description is the HLS multivariant playlist or the DASH MPD. The player reads three values from it.

| Property | HLS | DASH |
|---|---|---|
| `uri` | `SERVER-URI` of `EXT-X-CONTENT-STEERING`, resolved against the playlist URI | text of the `ContentSteering` element, resolved against the MPD URI |
| `pathways` | every `PATHWAY-ID` of the variant streams, and `.` for a variant stream without one | every `@serviceLocation` of the `BaseURL` and `Location` elements |
| `pathway` | `PATHWAY-ID` of `EXT-X-CONTENT-STEERING` | the `@defaultServiceLocation` value that the player applies |

`getThroughput` returns the throughput estimate of the player for a pathway, in bits per second.

```ts
import { createSteeringEngine } from '@svta/cml-content-steering'
import { fetchRequester } from '@svta/cml-utils'

// abr and player are objects of the media player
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

The engine sends no request until `start()`. The protocol decides when to call `start()`:

- HLS: after the multivariant playlist loads.
- DASH with `@queryBeforeStart` set to `true`: before playback starts. Set `queryBeforeStart: true`, so the first request has no steering query parameters (DASH spec, step 7). Wait for the promise of `start()` before the player selects a `BaseURL`.
- DASH in all other cases: after playback starts and the buffer reaches its target level (DASH spec, step 5).

The promise of `start()` resolves when the engine has processed the response, or when no response arrives in time (see Requests). The promise never rejects.

### Apply the selected pathway

The engine selects a pathway after each Steering Manifest, after each penalty, and when a penalty ends. When the selection changes, the engine calls `onPathwayChange`. The player must then use only the URIs of that pathway (base spec, section 7). `engine.pathway` returns the current selection.

`engine.priority` returns the whole order: the selected pathway first, then the other known pathways that are not penalized. A DASH player uses the list to select a `BaseURL` for each node of the MPD (DASH spec, step 12). It also uses the list to select a `Location` for MPD updates (step 16). A player can also replace the list with `update({ priority })`, for example from an application setting. The next valid Steering Manifest replaces that list again.

### Update the pathways

A DASH MPD update can add service locations or change the steering URI. Call `update()` with the new values. The engine keeps its penalties and its request schedule. It also keeps the accepted clones whose base pathway is still known. A clone that becomes valid through `update()` waits for the next Steering Manifest. After the end of steering (see Responses), a new `uri` sends a request at once.

For DASH, `pathways` are the `@serviceLocation` values of the MPD. If the list also holds the clone IDs, the engine ignores those clones, because a clone ID must not be a pathway ID.

```ts
engine.update({ pathways: ['alpha', 'beta', 'gamma'] })
engine.update({ uri: 'https://steering2.example.com/dash?video=42' })
```

### Create clones

A Steering Manifest can define pathway clones. A clone copies an existing pathway and changes the host or the query parameters of its URIs. The engine does not create clones. It checks them and makes their IDs selectable. The engine passes the valid clones to `onManifest`. The player creates each clone in its own model and builds the URIs with `applyUriReplacement`. The engine calls `onManifest` before `onPathwayChange`, so a clone exists before the engine selects it. If the player cannot create a clone, `acceptClone` returns `false` for it, and the engine ignores the clone.

The example uses the clone example of the base spec, section 8.2:

```ts
import assert from 'node:assert'
import { applyUriReplacement } from '@svta/cml-content-steering'

const replacement = { HOST: 'backup2.example.com', PARAMS: { token: 'dkfs1239414' } }

assert.equal(
	applyUriReplacement('https://example.com/some/path/to/file', replacement),
	'https://backup2.example.com/some/path/to/file?token=dkfs1239414',
)
assert.equal(
	applyUriReplacement('https://b.example.com/another/path', replacement),
	'https://backup2.example.com/another/path?token=dkfs1239414',
)
```

For HLS, pass the stable ID of the variant stream or the rendition. A per-variant URI replaces the result of `HOST` and `PARAMS` (HLS spec, section 7.3):

```ts
import assert from 'node:assert'
import { applyUriReplacement } from '@svta/cml-content-steering'

const replacement = {
	HOST: 'cdn-c.example.com',
	'PER-VARIANT-URIS': { 'hd-1080': 'https://cdn-d.example.com/hd/1080.m3u8' },
}
const baseUri = 'https://cdn-a.example.com/main.m3u8'

assert.equal(
	applyUriReplacement('hd/1080.m3u8', replacement, { baseUri, stableVariantId: 'hd-1080' }),
	'https://cdn-d.example.com/hd/1080.m3u8',
)
assert.equal(
	applyUriReplacement('sd/540.m3u8', replacement, { baseUri, stableVariantId: 'sd-540' }),
	'https://cdn-c.example.com/sd/540.m3u8',
)
```

For DASH, put the `PARAMS` of a clone on the final request URI of each segment. A segment URI that resolves against a `BaseURL` loses the query of the `BaseURL`.

### Report a failed pathway

If all URIs of the selected pathway fail, call `penalize()`. The engine excludes that pathway for the penalty duration and selects the next pathway in the priority list. When the penalty ends, the engine selects again, so the player can return to the preferred pathway. `penalize()` also works before the first Steering Manifest, with the fallback priority list. A player may also call `penalize()` inside `onPathwayChange`, to refuse a pathway that it cannot play. Penalties describes the call order.

```ts
engine.penalize() // the selected pathway
engine.penalize('beta') // a specific pathway
```

### Handle errors

`onError` receives the request errors and the Steering Manifest errors. It also receives the exceptions of callbacks when no caller can receive them. A callback that throws inside `penalize()` or `update()` throws to the caller of that method.

```ts
import { SteeringErrorType } from '@svta/cml-content-steering'

// player is an object of the media player
function onError(error) {
	if (error.type === SteeringErrorType.CALLBACK) {
		player.reportBug(error.cause)
		return
	}

	player.log(`${error.url}: ${error.message}`)
}
```

### Stop and resume

`stop()` cancels the timers and ignores any response that arrives later. The engine keeps its state. `start()` resumes, and the next request waits until its scheduled time. The base spec requires a player to wait TTL seconds between requests. If the player must not send requests while the media is ended or detached, call `stop()` in that state. Call `start()` when playback resumes. If a request is overdue, `start()` sends it at once. When the player unloads the content, call `stop()` and release the engine.

## Reference-level explanation

### New exports

| Export | Kind |
|---|---|
| `createSteeringEngine` | function |
| `applyUriReplacement` | function |
| `SteeringProtocol`, `STEERING_PROTOCOL_HLS`, `STEERING_PROTOCOL_DASH` | constants and type |
| `SteeringErrorType`, `STEERING_ERROR_TYPE_LOAD`, `STEERING_ERROR_TYPE_PARSE`, `STEERING_ERROR_TYPE_CALLBACK` | constants and type |
| `SteeringEngine`, `SteeringEngineConfig`, `SteeringRequester`, `SteeringError` | types |
| `UriReplacementOptions` | type |

`SteeringProtocol` and `SteeringErrorType` follow the const enum pattern of the repository. Every export of the package has the `@public` release tag. The package gets two peer dependencies. `@svta/cml-utils` provides the `DeepReadonly`, `HttpRequest`, `HttpRequester`, `HttpResponse`, and `ValueOf` types, and the package imports only types from it. `@svta/cml-error-codes` provides the two SVTA2070 constants for `code` in `SteeringError`.

### Configuration

```ts
type SteeringEngineConfig = {
	protocol: SteeringProtocol                              // 'hls' or 'dash'
	uri: string                                             // absolute URI of the first request
	pathways: readonly string[]                             // pathway IDs of the Content Description
	pathway?: string                                        // the pathway that the player applies now
	penalty?: number | 'ttl'                                // milliseconds, or the current TTL. See Penalties
	queryBeforeStart?: boolean                              // no steering parameters on the first request
	requester: SteeringRequester
	getThroughput?: (pathway: string) => number | undefined // bits per second
	getReportedPathways?: () => readonly string[]           // DASH only. See Requests
	acceptClone?: (clone: DeepReadonly<PathwayClone>) => boolean // false: the engine ignores the clone
	onPathwayChange?: (pathway: string) => void
	onManifest?: (manifest: DeepReadonly<SteeringManifest>, clones: readonly DeepReadonly<PathwayClone>[], context: { readonly url: string, readonly reloadUri: string }) => void
	onError?: (error: SteeringError) => void
}
```

`createSteeringEngine()` throws a `TypeError` for an invalid configuration. The message names the property, the expected value, and the received value: `createSteeringEngine: requester must be a function, received undefined`. The checks:

- `protocol` is not `'hls'` or `'dash'`.
- `uri` is not an absolute URI.
- `pathways` is empty, or it contains a value that is not a string.
- `pathway` is not in `pathways`.
- `penalty` is not `'ttl'` and not a finite number greater than 0.
- `requester` is not a function.

The checks of `uri` and `pathways` depend on the Content Description. A player must catch the `TypeError` when the Content Description has, for example, no service locations.

`acceptClone` and `onManifest` must not change their arguments, because the engine keeps the accepted clones. The `DeepReadonly` type rejects a change at any depth. A player can still pass a clone to a function that takes a `PathwayClone`.

### Engine

```ts
type SteeringEngine = {
	readonly pathway: string | undefined          // the selected pathway
	readonly priority: readonly string[]          // see Pathway selection
	start(): Promise<void>
	stop(): void
	penalize(pathway?: string): void              // default: the selected pathway
	update(changes: { readonly uri?: string, readonly pathways?: readonly string[], readonly priority?: readonly string[] }): void
}
```

`pathway` starts as the `pathway` of the configuration. `start()` sends a request if one is due, and otherwise schedules the next request. A request is due on the first call, and when the delay after the last response has passed. Its promise resolves when the engine has processed the response to that request, or when no response arrives in time. If no request is due, the promise resolves at once. A second call before `stop()` returns the same promise. `stop()` resolves a pending promise of `start()`.

`penalize()` and `update()` select a pathway before they return, so `onPathwayChange` runs synchronously inside them.

`update()` is the only method that changes the inputs of the engine. It has three optional values:

- `pathways` replaces the pathway IDs of the Content Description. The engine keeps the accepted clones whose base pathway is still known. A clone that becomes valid through this call waits for the next Steering Manifest. So a clone always reaches the player through `onManifest` before the engine can select it. Before the first valid Steering Manifest, the engine also builds the fallback priority list again.
- `uri` replaces the steering URI and the stored RELOAD-URI, at the next scheduled request. A `uri` equal to the configured one has no effect. After the end of steering, a new `uri` sends a request at once. For a 410, the base spec forbids more requests only for "that URI" (step 7A). Responses describes a response to a request that the engine sent before the change.
- `priority` replaces the priority list until the next valid Steering Manifest. The engine applies it after `pathways`. The end of steering keeps this list (see Responses).

`update()` throws a `TypeError` for the same `uri` and `pathways` values as `createSteeringEngine()`, and for a `priority` that is not an array of strings.

### Requests

```ts
type SteeringRequester = HttpRequester // from @svta/cml-utils: (request: HttpRequest) => Promise<HttpResponse>
```

The engine calls the requester with `url`, `method: 'GET'`, and `responseType: 'text'`. The promise of the requester resolves to an object, the response. The engine reads `status`, `headers`, `data`, and `url` from the response:

- `data` is the response body: the response text, or a plain object of parsed JSON.
- Header names match without regard to letter case.
- `url` is the final URI after redirects. If `url` is absent, the engine uses the request URI.
- A response without `status` counts as status 200.

The engine waits for the promise for the current TTL (see Penalties), and for at least 10 seconds. If the promise does not settle in that time, the engine reports a `load` error and sends the next request at once. The engine ignores a result that arrives later, but it does not cancel the request. The minimum wait keeps steering active when the TTL is shorter than the response time. The default of hls.js is also 10 seconds, for the first byte of a Steering Manifest. If a player waits for the promise of `start()`, its requester needs a shorter timeout, because the first wait is 5 minutes.

`fetchRequester` from `@svta/cml-utils` is a requester that uses `fetch`. A player passes its own requester to use its network stack, its request hooks, and its CMCD data. A `Requester` function from `@svta/cml-request` has a compatible type. For a steering server on another origin, a browser exposes `Retry-After` only if the server lists the header in `Access-Control-Expose-Headers`.

The first request uses `uri`. Each later request uses the RELOAD-URI of the last valid Steering Manifest. If that Steering Manifest has no RELOAD-URI, the request uses the previous URI. A relative RELOAD-URI resolves against the URI of the response that contains it.

The engine adds two query parameters for the protocol:

| Parameter | HLS | DASH |
|---|---|---|
| pathway | `_HLS_pathway=<id>` | `_DASH_pathway=<id>,<id>` with the list of reported pathways |
| throughput | `_HLS_throughput=<integer>` | `_DASH_throughput=<integer>,<integer>` with one value for each listed pathway, empty when unknown |

- For DASH, the list of reported pathways is the result of `getReportedPathways`. Without that function, the list has every pathway that was selected at any time since the previous request, in order.
- The engine omits the pathway parameter when the list is empty, or for HLS when `pathway` is undefined.
- The engine percent-encodes each pathway ID in `_HLS_pathway` and `_DASH_pathway`, before it joins the IDs with commas. An ID of ASCII letters, digits, `_`, `.`, and `-` does not change.
- The engine sends the pathway value without quotes. The HLS spec, section 7.4, and the DASH spec, step 7, show quotes. The examples of the DASH spec have none, except in clause A.2. The players hls.js, Shaka Player, and VHS send none.
- The engine omits the throughput parameter when no listed pathway has a throughput. A pathway has no throughput when `getThroughput` returns `undefined`, a negative value, or a value that is not finite.
- The engine rounds each throughput to an integer.
- Each parameter replaces a parameter of the same name in the URI. The engine keeps all other parts of the URI unchanged.
- With `queryBeforeStart`, the first request has no steering parameters.
- A `data` URI gets no steering parameters, because the parameters would change its content.

### Responses

| Response | Engine action | Next request |
|---|---|---|
| Status 2xx with a valid Steering Manifest | applies the Steering Manifest | after TTL seconds |
| Status 2xx with an invalid Steering Manifest | reports a `parse` error and keeps its state | after the previous TTL |
| Status 2xx with a body that is neither a string nor a plain object | reports a `parse` error and keeps its state | after the previous TTL |
| Status 2xx with a VERSION other than 1, for DASH | reports a `parse` error and uses the fallback priority list (DASH spec, step 11) | none |
| Status 410 | reports a `load` error | none |
| Status 429 with a valid Retry-After | reports a `load` error. For DASH, the TTL becomes the Retry-After delay, with a minimum of 1 second (DASH spec, step 18) | after the Retry-After delay |
| Any other status, or a network error | reports a `load` error and keeps its state | after the previous TTL |
| The promise of the requester resolves to a value that is not an object | reports a `load` error and keeps its state | after the previous TTL |
| No response in time (see Requests) | reports a `load` error and keeps its state | at once |

A Steering Manifest is valid when all of these conditions are true:

- The body parses as a JSON object.
- VERSION is 1. For DASH, a missing VERSION counts as a VERSION other than 1 (base spec, section 4).
- TTL is a finite number greater than 0. The engine never uses a TTL below 1 second, so a TTL between 0 and 1 counts as 1. The Steering Manifest stays valid. No spec defines a minimum, and the base spec and the DASH spec allow a longer wait.
- PATHWAY-PRIORITY has at least one string. The engine keeps the first of each string and ignores other values. The base spec forbids a duplicate ID but does not say what a client does with one, so the engine keeps the first position. The DASH spec requires PATHWAY-PRIORITY in clause 6.2 and lists it as optional with the default `[]` in Table 6.3-1. The engine follows clause 6.2.
- A relative RELOAD-URI resolves.

An invalid clone does not make the Steering Manifest invalid (see Clones). An absent or empty `PATHWAY-CLONES` array means no clones. The base spec requires an element in a present array. The DASH spec gives `[]` as the default, so the engine accepts the empty array. `isValidSteeringManifest` does not change. It remains strict, for the check of what a steering server sends.

Until the first valid Steering Manifest, the previous TTL is `DEFAULT_TTL`. Retry-After can be a number of seconds, or an HTTP date that ends in `GMT`. A Retry-After that asks for no wait, such as `0` or a date in the past, counts as absent. A 429 without a Retry-After, or with a Retry-After that counts as absent or is not finite, gets the same action as any other status.

The engine applies a valid Steering Manifest in this order:

1. It stores TTL, RELOAD-URI, and PATHWAY-PRIORITY.
2. It checks the clones, and calls `acceptClone` for each valid clone.
3. It calls `onManifest` with the accepted clones.
4. It selects a pathway.

A 410, and a VERSION other than 1 for DASH, end steering: the engine sends no more requests. If the priority list comes from `update({ priority })`, the end of steering keeps it. Otherwise, after a 410, the engine keeps the priority list of the last valid Steering Manifest (base spec, step 7A). If no valid Steering Manifest arrived, the engine uses the fallback priority list: the selected pathway first, then `pathways` in their order. A VERSION other than 1 for DASH keeps a list from `update({ priority })` and the clones of the last valid Steering Manifest. Without such a list, the engine drops the clones and uses the fallback priority list.

A response to a request that the engine sent before `update({ uri })` changed the URI applies its Steering Manifest, but not its RELOAD-URI. A 410 or a VERSION other than 1 for DASH in such a response does not end steering. Instead, the engine requests the current URI at once.

```ts
type SteeringError =
	| {
		readonly type: typeof STEERING_ERROR_TYPE_LOAD | typeof STEERING_ERROR_TYPE_PARSE
		readonly code: 2040 | 2041      // the SVTA2070 code. See below
		readonly url: string            // the request URI
		readonly status?: number        // the HTTP status, if the server responded
		readonly cause?: unknown        // the exception, for network and JSON errors
		readonly message: string
		readonly retryDelay?: number    // milliseconds until the next request. Absent when no request follows
	}
	| {
		readonly type: typeof STEERING_ERROR_TYPE_CALLBACK
		readonly callback: 'acceptClone' | 'getReportedPathways' | 'getThroughput' | 'onManifest' | 'onPathwayChange'
		readonly cause: unknown         // the exception of the callback
		readonly message: string
	}
```

`code` holds the SVTA2070 code: `SVTA_CONTENT_STEERING_MANIFEST_LOAD_ERROR` (2040) for `load`, and `SVTA_CONTENT_STEERING_MANIFEST_PARSE_ERROR` (2041) for `parse`. The engine imports the two constants from `@svta/cml-error-codes`, not the enum object, so an adopter bundles only the two numbers. `callback` is an error of the player and has no SVTA2070 code. To read `url`, `status`, or `retryDelay`, a player first checks that `type` is not `callback`.

### Callback errors

The engine never calls `console`. It handles an exception from a callback like the CMCD session RFC ([#486](https://github.com/streaming-video-technology-alliance/common-media-library/pull/486)), except inside `start()`:

- **With a caller.** A callback that throws inside `penalize()` or `update()` throws to the caller, after the engine has finished the call.
- **Without a caller.** A callback that throws after a response, in a timer, or inside `start()` goes to `onError` as a `callback` error. The engine continues. For example, it still selects a pathway after `onManifest` throws.
- **Without `onError`.** The engine throws the exception from a timer callback, so the host reports it. The engine also throws an exception of `onError` itself from a timer callback.

`start()` never throws. The engine rejects none of its own promises.

### Pathway selection

A pathway is known when `pathways` contains it, or when it is an accepted clone of the current Steering Manifest. The engine selects the first pathway in the priority list that is known and not penalized. If no pathway qualifies, the selection does not change (base spec, step 5).

Before the first valid Steering Manifest, the priority list is the fallback priority list when `pathway` is set. Without `pathway`, the list is empty, so the engine selects nothing before the first Steering Manifest.

`priority` returns the selected pathway first, then the other pathways of the priority list that are known and not penalized, in order. When every other pathway is penalized, `priority` holds only the selected pathway. A player that needs more pathways for failover in that case keeps its own list of all pathways.

### Clones

The engine checks the clones of each valid Steering Manifest in array order. A clone is valid when all of these conditions are true:

- The clone has a string `ID`, a string `BASE-ID`, and a `URI-REPLACEMENT` object (`isValidPathwayClone`).
- `BASE-ID` is a known pathway or the `ID` of an earlier accepted clone.
- `ID` is a legal pathway ID (base spec, section 2).
- No pathway in `pathways` and no earlier accepted clone has the same `ID`.
- `HOST` is absent, or it is a hostname without a port.
- Each `PARAMS` name is not empty, and each value is a string.

The engine ignores a clone that is not valid, and a valid clone that `acceptClone` refuses. A refused clone cannot be the base of a later clone. When `acceptClone` throws, the engine refuses the clone, and the exception follows the rules of Callback errors. Only the clones of the current Steering Manifest are known (base spec, section 5). If a later Steering Manifest omits a clone, the engine stops selecting it. If a clone keeps its `ID` but changes its `URI-REPLACEMENT`, the player must build the URIs again. The player finds the change by comparing the clones of `onManifest`.

### Penalties

`penalize()` excludes a pathway from the selection until the penalty ends. The default duration depends on the protocol:

| Protocol | Default penalty duration |
|---|---|
| HLS | `DEFAULT_PATHWAY_PENALTY`, 5 minutes |
| DASH | the current TTL (DASH spec, step 19) |

The current TTL is the TTL of the last valid Steering Manifest. Before the first valid Steering Manifest, the current TTL is `DEFAULT_TTL`. For DASH, a 429 with a valid Retry-After also sets the current TTL (see Responses). The `penalty` property of the configuration replaces the default for both protocols: a number of milliseconds, or `'ttl'` for the current TTL.

A new Steering Manifest does not end a penalty, and `update()` does not end a penalty either. When a penalty ends, the engine selects a pathway again (base spec, step 4). A second call for the same pathway restarts its penalty.

A player may call `penalize()` inside `onPathwayChange`. The engine then applies the penalty and selects again at once, inside that `onPathwayChange` call. So the `onPathwayChange` call for the next pathway runs inside the first call. If no pathway qualifies, the selection does not change (base spec, step 5), and the engine does not call `onPathwayChange` again. The player then uses its own list of all pathways (see Pathway selection).

### URI replacement

```ts
type UriReplacementOptions = {
	baseUri?: string           // resolves a relative uri
	stableVariantId?: string   // HLS STABLE-VARIANT-ID of the variant stream
	stableRenditionId?: string // HLS STABLE-RENDITION-ID of the rendition
}

function applyUriReplacement(uri: string, replacement: UriReplacement, options?: UriReplacementOptions): string
```

`applyUriReplacement` follows these steps:

1. If `PER-VARIANT-URIS` has `stableVariantId`, or `PER-RENDITION-URIS` has `stableRenditionId`, return that URI (HLS spec, section 7.3).
2. If `HOST` is absent, and `PARAMS` is absent or empty, return `uri` as given, even when `uri` is relative. The function does not parse `uri`. A parse with `URL` changes a URI that is not canonical, and dash.js calls the function for every segment request.
3. Resolve `uri` against `baseUri`.
4. If `HOST` is present, replace the hostname. The port does not change. The function normalizes `HOST` like a URL hostname: lowercase ASCII, and punycode for an internationalized name.
5. Take the `PARAMS` names in code point order, which is the same as UTF-8 order. For each name, replace the existing query parameter of that name, or append a new parameter. The server sends names and values percent-encoded (base spec, section 5), so the function does not encode them again.
6. Return the absolute URI.

Step 1 applies only when `PER-VARIANT-URIS` or `PER-RENDITION-URIS` is an object, and the URI for the stable ID is absolute. Otherwise, the function applies `HOST` and `PARAMS`.

When `HOST` or `PARAMS` applies, the function throws a `TypeError` for a relative `uri` without `baseUri`. The function also throws a `TypeError` when `HOST` is not a hostname. A DASH player passes no stable IDs. The DASH spec tells the player to ignore the per-variant and per-rendition keys (step 13).

### Changes to existing exports

`UriReplacement` gets two optional HLS keys:

```ts
type UriReplacement = {
	HOST?: string
	PARAMS?: Record<string, string>
	'PER-VARIANT-URIS'?: Record<string, string>
	'PER-RENDITION-URIS'?: Record<string, string>
}
```

The package documentation links to the spec versions of this RFC.

## Drawbacks

- The engine owns its timers. A player cannot run the request timer on its own scheduler.
- The player still does the work that needs its model of the content. This work includes applying the pathway, creating clones, and detecting failures.
- `@svta/cml-utils` and `@svta/cml-error-codes` become the first peer dependencies of the package. The package imports only types from `@svta/cml-utils`, and two constants from `@svta/cml-error-codes`.
- The HLS and DASH rules ship together, so a player that uses one protocol also bundles the rules of the other.
- The engine is larger than the steering code of the players. The table shows the sizes of the engine, bundled with rolldown and minified.
- `SteeringError` is a union, so a player checks `type` before it reads `url`, `status`, or `retryDelay`.
- Some wire behavior differs from the current players. The differences are the `_DASH_pathway` value without quotes, the PARAMS values without a second encoding, and the base URI of RELOAD-URI. dash.js sends the quotes. A steering server that depends on one player can see a difference.

| Import | Minified | gzip | brotli |
|---|---|---|---|
| `createSteeringEngine` and `applyUriReplacement` | 10.3 KB | 4.3 KB | 3.9 KB |
| `applyUriReplacement` only | 1.5 KB | 0.8 KB | 0.7 KB |

The four player spikes of the integration map measured the brotli size of each player bundle in three parts:

- The player removed 0.7 KB to 1.9 KB of its own steering code.
- The player added 0.7 KB to 1.8 KB of adapter code.
- The engine added 2.8 KB to 3.9 KB.

So the net growth is 2.6 KB to 4.4 KB brotli. The growth comes from rules that the old steering code of the players skipped:

- Clone checks: 0.5 KB.
- The 429 rules: 0.2 KB.
- `update()`: 0.2 KB.
- The callback error rules: 0.2 KB.
- Configuration checks: 0.3 KB.

The engine also fixes bugs in the old code of three players. The integration map has the full tables. The file `libs/content-steering/config/size-budget.json` sets a size budget for the engine. `npm run size -- --check` fails when a change makes the engine larger than its budget.

## Rationale and alternatives

- **Three public layers.** The earlier design proposed 17 new exports in three layers: pure functions, a state processor without I/O, and the engine. No player has asked for the lower layers. A later release can export them without a breaking change, but a later removal is a breaking change.
- **A processor without I/O.** Each player would implement the timers, the rules for error responses, and the RELOAD-URI resolution. The Motivation table shows that these parts differ the most between the players.
- **Protocol descriptor objects.** The earlier design used `HLS_CDP` and `DASH_CDP` objects with format callbacks. The protocols differ in behavior as well as format, for example in the 429 rule and the penalty duration. A descriptor would need a callback for each difference. A `protocol` value keeps both behaviors inside the package, where the tests cover them. No third protocol uses content steering today.
- **A class.** `createSteeringEngine` returns an object type, like `createCmcdSession` in the CMCD session RFC ([#486](https://github.com/streaming-video-technology-alliance/common-media-library/pull/486)). The implementation can change without a change to the public type.
- **An injected scheduler.** Tests use the fake timers of Vitest. A player controls the request timing with `start()` and `stop()`.
- **Cancellation.** `HttpRequest` has no abort signal. `stop()` ignores late responses instead.
- **A timeout only in the requester.** The earlier contract required that the promise of the requester settles. A requester without a timeout can break that contract, and the engine then sends no more requests and reports no error. `fetchRequester` has no timeout, and dash.js sets none for its steering requests. A timer in the engine works with every requester.
- **A `setPriority()` method.** The `priority` getter returns the effective order, not the list that a player sets. A method named as a pair of the getter would suggest that the getter returns that list. `update({ priority })` keeps one method for every input of the engine.
- **A `refresh()` method.** dash.js has a public `triggerSteeringRequest()` that always sends a request. The base spec says that the client MUST wait TTL seconds before it reloads. So this RFC has no method to force a request. The dash.js player can map `triggerSteeringRequest()` to `start()`.
- **A list for `pathway`.** `@defaultServiceLocation` can be a list. The player can pass the first value that is in `pathways`.
- **A `destroy()` method.** `update()` removes the need to replace an engine. `stop()` and the release of the reference end an engine.
- **An engine without `uri`.** hls.js also fails over between redundant streams without content steering. That behavior is not content steering, so this RFC keeps `uri` required.
- **A second `onPathwayChange` for a changed clone.** `onPathwayChange` means that the selection changed. `onManifest` gives every clone definition, so the player can compare.
- **Accepted clone IDs as the return value of `onManifest`.** The lint rules of the repository forbid a `void` union. A return type without `void` would reject the usual callback without a `return`. `acceptClone` gives the same control.
- **Callback errors through `console`.** CML never logs from code that runs in a player. The rules of [Callback errors](#callback-errors) apply instead.

## Prior art

- The design record compares the four players of the Motivation table rule by rule, with links to fixed commits.
- The integration map describes the adoption in each player, with the requester adapters and the changes to the tests.
- A 2024 prototype by Qualabs, on the `content-steering-refactoring` branch of `qualabs/common-media-library`, added a request function and a URL builder. It was not merged.
- `CmcdReporter` and the CMCD session also have a `requester` argument, a function that takes an `HttpRequest`. The CMCD session reads only `status` from the response, so its `requester` has a wider type than `HttpRequester`.

## Unresolved questions

1. **Quotes in `_HLS_pathway`.** Resolved on 2026-11-02: the engine sends the pathway IDs without quotes for both protocols. The HLS spec, section 7.4, shows the pathway ID in quotes. The examples of the DASH spec show no quotes, except in clause A.2. The players hls.js, Shaka Player, and VHS send none.
2. **HLS penalty duration.** Resolved on 2026-11-02: the default stays `DEFAULT_PATHWAY_PENALTY`, which is also the value of hls.js. The HLS spec, section 7.5, says that two minutes is generally enough. A player that wants another duration sets `penalty` to a number of milliseconds or to `'ttl'`.
3. **End of steering in DASH.** Resolved on 2026-11-02: the engine keeps the pathway selection with the fallback priority list. The DASH spec abandons all steering in two cases:
   - A VERSION other than 1 (step 11).
   - A 410 response to the first request (step 17).

   Step 17 says to proceed "as if the ContentSteering element were not present". A player without steering uses the MPD order with the default service location first, which is the fallback priority list. So the player sees the same order, and `penalize()` continues to work on that list.
4. **SVTA2070 codes.** Resolved on 2026-11-03: a `load` or `parse` error has `code`, the SVTA2070 code as a number. The engine imports the two constants from `@svta/cml-error-codes`, which becomes a peer dependency. The field costs 13 bytes brotli in a bundle that includes that package.
5. **Release tag.** Resolved on 2026-11-03: every export of the package is `@public`, as the repository rules require. Before, the exports of the package used `@beta`. The API report is the only output of api-extractor, so the tag trims nothing. A `@beta` type raises `ae-incompatible-release-tags` in a player that bundles the package types, as the hls.js spike showed.

## Future possibilities

- Export the Steering Manifest parser and the pathway selection, if a player needs its own request loop.
- An `onPriorityChange` callback, if a player needs a push instead of the `priority` getter.
- A `refresh()` method, if DASH-IF needs the current behavior of `triggerSteeringRequest()`.
- Support the DASH `proxyServerURL` attribute if a published DASH spec defines it. Only the 2022 community review draft of DASH-IF defines it today.

## Revision history

- v1 (2026-09-28): initial draft. It replaces an unpublished design from April 2026. The design record lists the changes.
- v2 (2026-09-28): maintainer decisions on the findings of the integration map:
  - New methods: `update()` and `setPriority()`. New getter: `priority`.
  - New options: `queryBeforeStart`, `getReportedPathways`, and `acceptClone`.
  - `onManifest` gets a context argument with `url` and `reloadUri`.
  - The fallback priority list applies from creation when `pathway` is set.
  - The engine checks the Steering Manifest with its own rules. It skips invalid clones, and it accepts an empty `PATHWAY-CLONES` array.
  - A response without `status` counts as status 200.
  - Callback errors follow the rule of the CMCD session API RFC. `SteeringError` becomes a union with a `callback` type, and `SteeringErrorType` names the types.
  - The RFC documents the synchronous selection, the `data` URI rule, the checks that depend on the content, the DASH `PARAMS` rule, and the measured sizes.
- v3 (2026-09-28): `setPriority()` becomes the `priority` value of `update()`, so one method changes every input of the engine.
- v4 (2026-10-30): changes from the review of the implementation and from the four player spikes:
  - `update({ pathways })` only removes clones, a refused clone cannot be a base, and an exception of `acceptClone` refuses the clone.
  - A response to a request from before `update({ uri })` applies no RELOAD-URI and does not end steering.
  - The end of steering keeps a priority list from `update({ priority })`.
  - A VERSION other than 1 for DASH keeps a list from `update({ priority })` and the clones of the last valid Steering Manifest.
  - A TTL must be finite and counts as at least 1 second, and a Retry-After delay must be positive and finite.
  - `requester` is required, `fetchRequester` is a new export, and the RFC states the contract of the response.
  - The engine percent-encodes the pathway IDs in the steering query parameters.
  - `applyUriReplacement` uses a per-variant or per-rendition URI only when the HLS key is an object and the URI is absolute.
  - The Drawbacks section has the measured sizes, the growth of the four players, and the size budget.
  - The error messages no longer repeat the URL that `error.url` holds.
  - `applyUriReplacement` returns `uri` as given when `HOST`, `PARAMS`, and the stable-ID URIs do not apply.
  - A player may call `penalize()` inside `onPathwayChange` to refuse a pathway that it cannot play.
  - `priority` holds only the selected pathway when every other pathway is penalized.
  - The guide describes `stop()` for media that is ended or detached, and the source of the DASH `pathways`.
- v5 (2026-11-02): `fetchRequester` moves to `@svta/cml-utils`, and `SteeringRequester` is the `HttpRequester` type of that package. The CMCD session takes the same function as its requester.
- v6 (2026-11-03): the RFC branch takes the edits from the review of the implementation ([#608](https://github.com/streaming-video-technology-alliance/common-media-library/pull/608)):
  - Question 1 is resolved: the pathway parameter has no quotes.
  - Question 2 is resolved: `DEFAULT_PATHWAY_PENALTY` remains the HLS default, and `penalty` accepts `'ttl'`.
  - Question 3 is resolved: after a 410 or a DASH VERSION other than 1, the engine keeps the pathway selection.
  - A `penalty` number must be greater than 0. A TTL between 0 and 1 counts as 1. A duplicate ID in PATHWAY-PRIORITY keeps the first position. A Retry-After that asks for no wait counts as absent.
  - Penalties defines the current TTL. Tests use the fake timers of Vitest.
- v7 (2026-11-03): question 4 is resolved. `SteeringError` has `code`, with the two SVTA2070 constants from `@svta/cml-error-codes`. The size table has the current sizes.
- v8 (2026-11-03): question 5 is resolved. Every export of the package is `@public`.
- v9 (2026-12-23): the engine limits the wait for a response to the current TTL, with a minimum of 10 seconds. After that time, it reports a `load` error and sends the next request. Before, a request without a response stopped the requests until `stop()` and `start()`. The text about quotes now names the exception in clause A.2 of the DASH spec.
- v10 (2026-12-23): changes for consistency with the CMCD session RFC ([#486](https://github.com/streaming-video-technology-alliance/common-media-library/pull/486)):
  - `acceptClone` and `onManifest` receive `DeepReadonly` data.
  - The configuration errors have the message form of the CMCD session.
  - The RFC refers to the accepted CMCD session RFC, which replaces [#455](https://github.com/streaming-video-technology-alliance/common-media-library/pull/455).
  - The size table has the current sizes.

## Final Decision

Accepted on 2026-12-23. [Unresolved questions](#unresolved-questions) has the decision on each of the five questions. [Rationale and alternatives](#rationale-and-alternatives) records the design decisions and the alternatives.

One engine gives every player the same implementation of the three specs. Today each player has its own implementation, with the differences that [Motivation](#motivation) shows. The player keeps its own model of the content. The engine is a new export, so the release that adds it has no breaking change. [Drawbacks](#drawbacks) lists the costs, which include the growth of each player bundle.

The implementation is in [#608](https://github.com/streaming-video-technology-alliance/common-media-library/pull/608). `fetchRequester` and `HttpRequester` are in [#609](https://github.com/streaming-video-technology-alliance/common-media-library/pull/609).
