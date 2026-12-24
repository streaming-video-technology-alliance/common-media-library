---
title: Spec Rules
description: The rules of the content steering specifications and the behavior of the engine for each rule
---

# Spec Rules

This page lists the client rules of the content steering specifications. For each rule, it gives the behavior of `createSteeringEngine` and `applyUriReplacement`. Three specifications define the rules:

- The **base spec** is [draft-pantos-content-steering-05](https://datatracker.ietf.org/doc/html/draft-pantos-content-steering-05). It applies to both protocols.
- The **HLS spec** is [draft-pantos-hls-rfc8216bis-22](https://datatracker.ietf.org/doc/html/draft-pantos-hls-rfc8216bis-22). It adds the rules for HLS.
- The **DASH spec** is [ETSI TS 103 998 V1.1.1](https://www.etsi.org/deliver/etsi_ts/103900_103999/103998/01.01.01_60/ts_103998v010101p.pdf). It adds the rules for DASH. The step numbers are the steps of clause 7.

To add the engine to a player, read the [tutorial](https://cml.svta.org/llms/content-steering/docs/player-tutorial.md) first.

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
