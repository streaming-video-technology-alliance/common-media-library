# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [2.9.0-rc.0] - 2026-12-24

### Added

- `createCmcdSession()` reports CMCD for one `sid`. The player passes its CMCD data with each call, and the session keeps the sequence numbers, the queues, and the timers. The session guide and the migration guide describe the API
- `createCmcdSession()` takes the requester as the second argument. An event target with a `url` needs the requester. `fetchRequester` from `@svta/cml-utils` sends with `fetch`
- `CmcdSessionRequestReportConfig` and `CmcdSessionEventReportConfig`, the configuration types of a session. Both derive from the `CmcdReporter` types without `transform`. The `filter` of an event target selects the reports of the target
- `CmcdEventSender` and `CmcdEventSendResult`. An event target has a collector `url` or a `send` function, for a transport that is not HTTP
- `CmcdSnapshot`, the type of the player state. `snapshot` returns it for the `t` reports, and the player can pass it with each call. It rejects the keys that the session writes, `bs`, `bsd`, `ec`, and `cen`
- `CMCD_EVENT_HOSTNAME` and `CmcdEventType.HOSTNAME` for the `h` event of CTA-5004-B. `validateCmcd()` accepts `h` as a value of `e`
- `onError` of `CmcdSessionConfig` receives an error of a `t` report timer. Without the handler, the error throws from the timer callback

### Changed

- `enabledKeys` of `CmcdReportConfig` accepts a read-only array
- `events` of `CmcdEventReportConfig` accepts a read-only array
- `encodeCmcd()` accepts a deeply read-only object
- `prepareCmcdData()` returns a copy. The result shares no list, `SfItem`, or parameter object with the input. Before, the result shared the parameter objects and the lists of custom keys with the input
- The README and the `homepage` field of `package.json` now link to the package page on the website, [cml.svta.org/packages/cmcd](https://cml.svta.org/packages/cmcd/).
- Update `@svta/cml-utils` to 1.10.0-rc.0
- Update `@svta/cml-structured-field-values` to 1.1.9-rc.0

### Deprecated

- `CmcdReporter` and `CmcdReporterConfig`. Use `createCmcdSession()`. The migration guide maps each member to the session API, and version 3.0.0 removes both
- `CmcdReporterCustomData`, `CmcdTransformRequest`, `CmcdRequestReportTransform`, `CmcdEventReportTransform`, and the `transform` members of `CmcdRequestReportConfig` and `CmcdEventReportConfig`. A `filter` on an event target drops reports, and the data of each call changes them. Version 3.0.0 removes them
- `CMCD_REQUEST_PROVENANCE` and `CmcdRequestProvenance`. With a session, the player keeps the old session object and records late responses there. Version 3.0.0 removes both

## [2.8.4] - 2026-10-26

### Changed

- `recordResponseReceived` derives `ttfb` with `getTimeToFirstByte` from `@svta/cml-utils`. The report omits `ttfb` when `responseStart` is before `startTime` or after the end of the response, or when `duration` is missing. Before, the report held `responseStart - startTime` for any `responseStart` ([#587](https://github.com/streaming-video-technology-alliance/common-media-library/issues/587)).
- The `validateCmcdEventReport` doc now renders the example code block. The docs build no longer warns about the `@example` tag.
- The README now has a When to use section. The section names the tasks that the package covers and the entry point of each task.
- Every code example in the guides now typechecks. The `recordResponseReceived` examples now include `encodedBodySize` ([#565](https://github.com/streaming-video-technology-alliance/common-media-library/issues/565)).

## [2.8.3] - 2026-10-18

### Changed

- Both overloads of `decodeCmcd`, `fromCmcdHeaders`, `fromCmcdQuery`, and `fromCmcdUrl` now have a doc comment.
- The `CmcdTransformRequest` doc now links to `DeepReadonly` in `@svta/cml-utils`.
- Peer dependency ranges are now caret ranges, for example `^1.6.2` instead of `1.6.2`. A later patch or minor release of a peer no longer requires a new release of this package.

## [2.8.2] - 2026-10-08

### Fixed

- `dist/index.js` now parses as ES2021. A bundler no longer needs to transpile the package for an ES2021 target
- A webpack bundle with a bare import of the package no longer contains code from the package

## [2.8.1] - 2026-10-01

### Fixed

- The `CMCD` query parameter uses the encoding of the CTA-5004-B query examples. Only letters, digits, `-`, `.`, `_`, and `~` stay unencoded. A space becomes `%20`, and `(` and `)` become `%28` and `%29`. This is a wire output change. It covers `toCmcdUrl`, `toCmcdQuery`, `appendCmcdQuery`, and `CmcdReporter`. Before, `CmcdReporter` wrote a space as `+`, and the other functions sent `(` and `)` unencoded. A decoder that uses `URLSearchParams` reads the old and the new output as the same value. If a test compares exact URLs, update its expected strings. An unpaired surrogate in a string becomes U+FFFD. Before, it made `toCmcdUrl`, `toCmcdQuery`, and `appendCmcdQuery` throw `URIError`
- `CmcdReporter` adds the `CMCD` query parameter and makes no other change to the request URL. Before, it parsed and serialized the whole URL. The serialization changed other query parameters, such as `~` to `%7E` and `flag` to `flag=`. It also lowercased the host, removed a default port, and resolved `./` and `../` in the path. A CDN that checks a token against the raw query could reject such a request. The `url` key of an `rr` event is the request URL without the `CMCD` parameter, also with no other change. `createRequestReport` and `recordResponseReceived` accept a relative URL. Before, they threw `Invalid URL`
- `appendCmcdQuery` adds the parameter before the fragment. Before, it added the parameter after the fragment, so the request carried no CMCD data. It reads only the `CMCD` parameter of the query. Before, it replaced the value of a parameter such as `XCMCD`, or text that starts with `CMCD=` in the path. It removes every `CMCD` parameter after the first. If the data has no keys to send, it returns the URL unchanged. Before, it wrote a `CMCD` parameter with no value
- `fromCmcdUrl` decodes a `+` as a space, as `fromCmcdQuery` does. CTA-5004-B refers to the `application/x-www-form-urlencoded` format for the `CMCD` query argument. In this format, a `+` is a space. `CmcdReporter` 2.8.0 and earlier write a space as `+`. Before, `fromCmcdUrl` threw `failed to parse ... as Dict` for an inner list with two or more items, such as `nor=("a.m4s" "b.m4s")`. It decoded the string `"a b"` as `a+b`. A `%2B` still decodes as a `+`

## [2.8.0] - 2026-10-01

### Changed

- The encoder reads its key rules from one internal table. It no longer reads `CMCD_FORMATTER_MAP`. To change a value, use `CmcdEncodeOptions.formatters`. A formatter runs at most once in a call, and only for a key that the encoder can send. The `ot` and `e` formatters also run when a rule needs their value. The encoder no longer calls a `v` formatter. `CmcdReporter` applies the same rules and has no option to change them. `CMCD_FORMATTER_MAP` has an entry for each integer key and for `pr`. `prepareCmcdData` returns a symbol token as an `SfToken`. It returns a `nor` value that is one `SfItem` as a list. Both shapes give the same wire output as before

### Fixed

- The encoder applies the value rules of CTA-5004 and CTA-5004-B. This is a wire output change. It covers `prepareCmcdData`, `encodeCmcd`, `toCmcdHeaders`, `toCmcdQuery`, and `CmcdReporter`:
  - It rounds every integer key, also inside an inner list with parameters. `tbl` rounds to 100 ms, like `bl`. A fractional `ts` and a `bl`, `br`, `mtp`, or `tb` list with parameters no longer make encoding throw
  - It drops a value of the wrong type and a number that is not finite. In a list, it drops only that element. It also drops a string over the maximum length of its key. In version 2, a custom string has at most 64 characters. A number that is not finite in the data of `CmcdReporter` made each later request report throw
  - It drops a plain object, a `Date`, or a byte sequence in a custom key. A plain object made encoding throw. It also drops an empty `nor` entry
  - It omits a default value with parameters, such as `pr=1;x`, as it omits the bare value
  - It reads the version from the value inside `v`, and it sends `v` without parameters
  - It ignores a `baseUrl` that is not a valid URL or that has an opaque origin. Before, it threw `Invalid URL`
  - In version 1, an inner list becomes one value. The encoder selects the item by its object type flag, such as `br=(5000;v 320;a)`. An item without parameters matches any `ot`. If no item matches, the encoder omits the key
  - In version 1, `nor` sends its first item. The `r` parameter of that item becomes `nrr`
  - In version 1, `cid` has at most 64 characters, and a custom string has no length limit. `st=ll` becomes `st=l`, and `sf=e` becomes `sf=o`
  - In version 1, event mode sends only version 1 keys and custom keys
  - In version 2, one value on a list key is sent as a list. `br: 3000` becomes `br=(3000)`
  - In version 2, `baseUrl` applies to a `nor` inner list with parameters. It also applies to a `nor` value that is one `SfItem`
  - An `h` event carries `h`, also when the key filter removes it. In event mode, a report without `e` drops the response keys, such as `ttfb` and `url`
  - The event rules and the object type rules read `e` and `ot` after their formatters. An event report keeps a `ts` with parameters
- The validators apply the rules of CTA-5004 and CTA-5004-B more closely. The changes cover `validateCmcd`, `validateCmcdRequest`, `validateCmcdHeaders`, `validateCmcdEvents`, `validateCmcdEventReport`, `validateCmcdStructure`, and `validateCmcdValues`:
  - They accept a `b` event without `bg`, and `pr`, `c`, and `bc` events without their state keys. A `ps` event still requires `sta`. Its message now begins with "Play state change event"
  - A rounding rule stated with MUST gives an error, and a rule stated with SHOULD gives a warning. A payload that passed with a warning can now fail
  - They check the rounding of each element of a version 2 inner list. They also check that `br` and `tb` are integers
  - They accept a value with parameters, and they check the value inside its `SfItem`
- `decodeCmcd` with `convertToLatest` keeps an inner list with parameters, such as `br=(3000 6000);p=2`. Before, it put the list inside a second list, and the encoder dropped the key. A payload with parameters on `v`, such as `v=2;x`, no longer converts as version 1 data. The fix also applies to `fromCmcdHeaders`, `fromCmcdQuery`, and `fromCmcdUrl`
- `CmcdReporter`:
  - `recordResponseReceived()` again reports a response without a provenance record, under the current session, as in version 2.4.0. Since version 2.6.0, hls.js and dash.js lost every `rr` event
  - The exit from backgrounded mode is a `b` event without `bg`. The reporter sent `bg=?0`. A receiver that checks for the key read `bg=?0` as an entry. This is a wire output change. If a receiver reads the exit from `bg=?0`, change it to accept a `b` event without `bg`. A target transform can add `bg: false` to send `bg=?0`. `encodeCmcd` still writes `bg: false` on a `b` event as `?0`
  - A first `bg: false` in a session fires no `b` event. A transform that sets `bg: false` on an entry report no longer turns it into an exit
  - `update()` accepts a `br` inner list with parameters. It threw `v.slice is not a function`. A `BITRATE_CHANGE` event fires only when a bitrate or an object type flag changes

### Documentation

- The user guide describes the value that `decodeCmcd` returns for a member with parameters. It also lists the values that the encoder drops and the version 1 limits. The TSDoc of `CmcdReporter.recordEvent` and `CmcdReportConfig.enabledKeys` no longer says that CTA-5004-B requires a key on every state-change event

## [2.7.0] - 2026-09-15

### Changed

- TSDoc: the comment prose is rewritten for readers who do not read English as a first language. Signatures, examples, tags, and links are unchanged. Some comments had wrong facts. The `appendCmcdHeaders` summary said query args. The `isCmcdResponseReceivedKey` return description said request key. The `CmcdEventType` constants called their values keys. The `CmcdV1` `mtp` title had a stray key name.
- The `Cmcd` type documentation links to the CTA-5004-B specification. It linked only to the version 1 PDF

### Fixed

- A bare import of the package no longer runs code at module scope. `CmcdReporter` built its required-event-key table with an array spread of `CMCD_STATE_EVENT_FIELDS`. `prepareCmcdData` built its key filter table with computed keys. Bundlers kept one or both tables in every bundle that imports the package, even when the bundle uses neither function
- `validateCmcdRequest` reports an error when a request carries CMCD data in both the headers and the `CMCD` query parameter. CTA-5004-B allows one transmission mode per request. The validator still checks the headers and returns their data
- `validateCmcdRequest` reads the `CMCD` parameter from the query string and ignores the URL fragment. A relative URL no longer throws. When the fragment is the only place with a `CMCD` parameter, the error message says so
- The encoder applies the "MUST NOT" rules of CTA-5004-B to version 2 payloads. The change covers `encodeCmcd`, `toCmcdHeaders`, `toCmcdQuery`, and `CmcdReporter`, which share `prepareCmcdData`
- `d` is sent only when `ot` is `a`, `v`, `av`, `tt`, `c`, or `o`. `tpb` is sent only when `ot` is `a`, `v`, `av`, or `c`. The check reads the formatted `ot` from the data, even when `ot` is filtered out of the report. An absent or empty `ot` does not remove either key. CTA-5004 (version 1) has no such rule, so version 1 payloads are unchanged
- `ab`, `lab`, and `tab` are omitted when `br`, `lb`, or `tb` is sent in the same payload. The check runs after formatting, so a formatter that empties the exact key keeps the aggregate key
- `cen` is omitted unless the event type is `ce`
- An empty value is omitted instead of formatted. `null` on `br`, `d`, `bl`, `dl`, `mtp`, `rtp`, or `tb` was sent as `0`. `''` on `nor` was sent as `nor=("")`. A custom formatter is no longer called for an empty value
- An empty array is omitted. `br: []` was sent as `br=()`
- `CmcdReporter` event report bodies no longer end with a line feed. CTA-5004-B separates records with a single line feed and forbids a trailing one
- `validateCmcdStructure` reports an error when `d` or `tpb` is present with an `ot` that the key does not allow. It also reports an error when `ab`, `lab`, or `tab` is present with `br`, `lb`, or `tb`. The message names the keys and the allowed object types. The checks apply to version 2 payloads and run in every validator
- `validateCmcdEvents` and `validateCmcdEventReport` report an error when the body ends with a line feed. Every earlier `CmcdReporter` sent that line feed. A receiver that upgrades marks reports from those players as invalid
- `nor` is the shortest relative path when the request URL and `baseUrl` share two or more leading path segments. A `baseUrl` directory such as `/v/1080p/` produced `nor=("../1080p/seg-2.m4s")` for a segment in the same directory. The value is now `nor=("seg-2.m4s")`. A value that is empty, starts with `/`, or has `:` in its first segment gets a `./` prefix. This is a wire output change

## [2.6.1] - 2026-09-07

### Fixed

- `encodeCmcd` now writes a token field as a bare token when its value is an `SfItem` that wraps a string. The token fields are `ot`, `sf`, `st`, `e`, and `sta`. `decodeCmcd` returns that shape for a member with parameters, such as `ot=m;com.example-p=1`. The encoder wrote the field as a quoted string, which is not valid CMCD ([#419](https://github.com/streaming-video-technology-alliance/common-media-library/issues/419))
- `encodeCmcd` compares the `e` value by token text. `decodeCmcd` with `useSymbol` returns `e` as a `Symbol` or an `SfToken`. Such an event report now keeps its response-received keys on `e=rr`, `bg=?0` on `e=b`, and `pr=1` on `e=pr`. The version 1 down-conversion also matches the `ot` parameter of an inner-list item by token text ([#419](https://github.com/streaming-video-technology-alliance/common-media-library/issues/419))
- `validateCmcdValues` accepts a token field whose value is an `SfItem`, a `Symbol`, or an `SfToken`. Since 2.6.0, `validateCmcdEvents` and the other string validators rejected a valid member such as `ot=m;com.example-p=1`. The message was `invalid token value "[object Object]"`. `validateCmcdStructure` applies the event rules (`cen`, `url`, response keys, state-change fields, `ec`) when `e` is a `Symbol` or an `SfToken` ([#419](https://github.com/streaming-video-technology-alliance/common-media-library/issues/419))

## [2.6.0] - 2026-09-03

### Added

- `CmcdReporterConfig.sessionRetention` — the number of ended sessions the reporter retains state for, in addition to the current one (default `2`; `0` disables retention, `Infinity` never evicts; only `number` values are accepted and floored, anything else falls back to the default). The reporter now keeps per-session state (data snapshot, sequence numbers, `msd` gate, dedup baseline, unsent queues) for recently ended sessions, so a media request that completes after a `sid` change reports under the session that issued it: its own `sid`, its next per-target sequence number, its still-unsent `msd`, and its frozen data snapshot, which is detached at the transition so mutating an array previously passed to `update()` cannot rewrite an ended session's late reports. A `sid` change also drains an ended session's unsent event reports (each keeps its own `sid` and sequence number) before eviction can discard them. Implements the accepted RFC in `rfc/cmcd-session-retention.md` ([#416](https://github.com/streaming-video-technology-alliance/common-media-library/pull/416))
- `CMCD_REQUEST_PROVENANCE` — the symbol key (backed by `Symbol.for('@svta/cml-cmcd/request-provenance')`) under which `createRequestReport()` stamps a frozen session-provenance record (`CmcdRequestProvenance`) on every request it returns, including requests it does not decorate (request reporting disabled, or a transform cancels decoration). The record carries `sid`, the issuing session's ID and the attribution key; `cid`, the content ID in effect when the request was issued; and `data`, the request's per-call data encoded as a CMCD string, captured before the key filter and transform run so it rides undecorated requests too. `recordResponseReceived()` attributes by the record's `sid`, and only by it: a response whose record does not name a retained session is dropped rather than relabeled, and a per-call `data.sid` is not an attribution key. The record is honored wherever its `sid` resolves, so a hand-built record attributes, as does a split topology where one reporter decorates and another configured with the same session records. Session identity is the `sid` itself, which CTA-5004-B expects to be unique per playback session: reusing one replaces the retained namesake and relabels its late responses onto the replacement. The `RESPONSE_RECEIVED` event is rebuilt from the record: the decoded per-call snapshot supplies the caller's request-time report keys (never re-ingesting the player-facing, player-mutable `customData.cmcd` object, so token-typed values like `ot`, `sf`, `st`, and custom-key `SfToken`s keep their RFC 8941 wire type across serialization boundaries), and the record's `cid` reports in place of the session's current one, so a response that completes after a mid-session content change keeps the meaning it had when its request was issued. Spread and `Object.assign` carry the record through request clones; `JSON.stringify` and structured clone drop symbol keys, so read the value before such a boundary and restore it afterward — the record itself survives JSON and is read by value rather than object identity, so a revived copy behaves exactly like the original. The member is typed optional on `CmcdRequestReport` so the type stays constructible by consumers; every request the reporter returns carries it ([#416](https://github.com/streaming-video-technology-alliance/common-media-library/pull/416))

- `CmcdDecodeOptions.useSymbol` — controls how RFC 8941 token values are represented by `decodeCmcd` (and `fromCmcdQuery`/`fromCmcdHeaders`/`fromCmcdUrl`). When omitted, tokens reduce to plain strings as before, which cannot be told apart from string values on re-encoding. `true` decodes tokens as registry `Symbol`s, `false` as `SfToken` instances; either preserved representation re-encodes as a bare token, making the codec symmetric: `encodeCmcd(decodeCmcd(s, { useSymbol: false }))` returns the input bytes. `CmcdReporter` decodes provenance snapshots this way, so request-time token values keep their wire type on `RESPONSE_RECEIVED` reports

### Changed

- README: the `CmcdReportRecorder` paragraph is rewritten for readers who do not read English as a first language. The code examples are unchanged.
- User Guide, Report Recorder Guide, and Validation Guide: the prose is rewritten for readers who do not read English as a first language. The code examples and tables are unchanged.
- User Guide and Validation Guide: one heading, one table cell, and one code comment no longer use a contraction or an em dash.

### Fixed

- `decodeCmcd` no longer discards RFC 8941 parameters carried on a dictionary member or an inner list (`com.example-x=1;p=2`, `tab=(3000);p=2`): a params-bearing member now decodes as an `SfItem` with its value reduced as usual, matching how inner-list members with params were already preserved. The value inside a params-bearing item is also reduced consistently now (previously an inner token leaked as a raw `Symbol` instead of a string). Affects `decodeCmcd`, `fromCmcdQuery`, `fromCmcdHeaders`, and `fromCmcdUrl`
- `CmcdReporter` event reports are encoded when they are queued rather than when a batch is sent. A report whose values cannot be serialized (RFC 8941 rejects them) now throws synchronously from the recording call that produced it, attributable to its caller, instead of rejecting the asynchronous batch send, where the failure was swallowed by the retry path and the un-encodable report re-queued forever, silently blocking every later report on batched targets. Queued reports are also finished wire bytes, immune to later mutation of caller-held values, so the per-target deep copy of report data is now made only where a `transform` is configured
- `CmcdReporter` now stamps the session-owned keys `sid` and `msd` after per-call data and transforms in both reporting modes, so neither `recordEvent()`/`recordResponseReceived()`/`createRequestReport()` data nor a `transform` return value can substitute the session ID or put `msd` on the wire outside the once-per-session gate. Transforms still see the canonical `sid` in their input. This also makes `update({ sid: undefined })` a no-op; previously the explicit `undefined` was merged into the data store and every later report went out with no `sid` at all. On `recordResponseReceived()` per-call session keys have no effect either: attribution is by the request's provenance record alone (see Added) ([#408](https://github.com/streaming-video-technology-alliance/common-media-library/issues/408))
- `msd` lifecycle fixes ([#409](https://github.com/streaming-video-technology-alliance/common-media-library/issues/409)):
  - `update({ msd })` now accepts `0` (a valid instant-start value), rounds fractional values to integer milliseconds per CTA-5004-B, and rejects `Infinity`, negatives, `NaN`, and values whose rounded form exceeds the RFC 8941 structured-field integer maximum of `999_999_999_999_999`. Previously `0` was rejected while fractions and negatives reached the wire as-is; an accepted `Infinity` consumed the once-per-session gate without ever being encodable, so `msd` was silently never sent; and an over-range value consumed the gate and then threw in the serializer, poisoning event batches on every retry
  - A `sid` change now clears the stored `msd` and re-arms every send gate: `msd` is once per Session ID, so a value supplied for the new session is sent again, and a stored-but-unsent value from the old session no longer leaks forward
  - The send gate is consumed only when the prepared report actually retains `msd`. Previously both modes flipped the flag before the `enabledKeys` filter ran, so a target that filtered `msd` out still consumed its gate
- HTTP 410 disposal of an event target is now scoped per CTA-5004-B: suppression covers every event target configured with the matching URL, lasts for the remainder of the session that received the 410, and no longer outlives it. A `sid` change restores disposed targets (re-arming their intervals when the reporter is started), a 410 response that resolves after a session change silences the session that sent the batch instead of the one that replaced it, and a batch re-queued after a 429/5xx failure retries only within its own session, so a batch invalidated by a disposal in an ended session is never replayed into the new one ([#410](https://github.com/streaming-video-technology-alliance/common-media-library/issues/410))
- Corrected the `CmcdEncodeOptions.version` documentation, which still claimed a default of `1`. Encoding has defaulted to `CMCD_V2` since 2.0.0: when `version` is not set, the version is inferred from the data's `v` key, falling back to `CMCD_V2`, which is why `encodeCmcd({ br: 1000 })` emits `br=1000,v=2`. Documentation-only change; runtime behavior is unchanged

## [2.5.0] - 2026-07-28

### Added

- `transform` on the request-report config and on each event-target config: a synchronous `(data, request) => Cmcd | null` hook that modifies a single CMCD report before it goes to the wire, or cancels it by returning `null`. Placement scopes the hook the same way `enabledKeys` does — the top-level `transform` applies to `createRequestReport()` reports, and each event target's `transform` applies to that target's event reports, so targets sharing a collector URL can filter independently. For `RESPONSE_RECEIVED` events the transform also receives the request that triggered them, which is how a player filters reports by its own request taxonomy on `customData`. Implements the accepted RFC in `rfc/cmcd-reporter-middleware.md` ([#390](https://github.com/streaming-video-technology-alliance/common-media-library/pull/390))

  The contract is bounded so a transform cannot produce an invalid or cross-contaminated report:

  - `e`, `sn`, and `msd` are stamped after the transform runs, so a cancelled report leaves no sequence-number gap and `msd` rides the next report that is sent.
  - Keys the event requires (`ts` always, the signalled field for state-change events, `cen` for custom events, `ec` for errors, `url` for response-received) are restored if a transform removes them, so a transform cannot emit a report `validateCmcdEvents()` would reject. Keys already absent beforehand are not fabricated.
  - The report data is copied for each target, nested values included, so mutating an array or an `SfItem`'s `params` in place cannot reach the reporter's persistent data or another target's report.
  - Transform exceptions propagate rather than being swallowed, but are isolated per target: the remaining targets still receive the report and the error surfaces after the reporter finishes the event. This covers `start()`'s initial time-interval event as well as `recordEvent()`, so a throwing transform cannot leave later targets without armed intervals. See the user guide.
  - The `request` argument is a read-only view (`CmcdTransformRequest`): it is context for the decision and must not be mutated, since it belongs to the caller. Members are `readonly`, and `customData` values are `unknown` unless the reporter is given the player's `customData` type (see below). A mutable `FormData`/`URLSearchParams` body and JavaScript callers are outside what the type can enforce
- `CmcdReporterConfig.customHeaderMap` — routes custom keys into specific CMCD header shards (`CMCD-Session`, `CMCD-Object`, `CMCD-Status`) when the transmission mode is `HEADERS`. Custom keys not listed in any shard still default to `CMCD-Request`; standard keys keep their spec-defined shards and cannot be re-routed. The option previously existed on `CmcdEncodeOptions` but was not reachable through `CmcdReporter`

### Fixed

- `prepareCmcdData` now force-includes `ec` on error events and `url` on response-received events after the per-target `enabledKeys` filter, completing the set started in 2.4.0 for state-change fields and `cen`. A target whose `enabledKeys` omitted `ec` previously emitted `e=e,sid="…",sn=0,ts=…,v=2`, which `validateCmcdEvents()` rejects for the missing required key; `rr` targets lost `url` the same way. This affects any such target, with or without a report transform configured

### Changed

- `CmcdTransformRequest`, `CmcdRequestReportTransform`, `CmcdEventReportTransform`, `CmcdRequestReportConfig`, `CmcdEventReportConfig`, `CmcdReporterConfig`, and `CmcdReporter` now take a type parameter describing the player's `customData`, so a transform reads player fields with typed dot access instead of bracket access on `unknown`. The parameter is inferred from the configuration: annotating a single transform as `CmcdEventReportTransform<PlayerData>` types the `request` argument in every other transform on the same reporter, and `new CmcdReporter<PlayerData>({ … })` does the same explicitly. Every declaration defaults to `Record<string, unknown>`, so existing code compiles unchanged and un-parameterized spellings such as `CmcdRequestReportTransform` keep their current `unknown`-valued behavior. This closes the asymmetry left by the generic `recordResponseReceived()` below, where the call site preserved the player's `customData` type but the transform reading that same request did not

  `customData` is readonly at every depth rather than only at the top level, so describing a nested shape does not trade the request's no-mutation guarantee for typed reads. `Readonly<C>` would have left `request.customData.nested.field = …` compiling, which the opaque-record default had always rejected

  `createRequestReport()` and `recordResponseReceived()` require the request's `customData` to satisfy the reporter's type, so a request the configured transforms could not read is rejected at the call site instead of reaching them and reading `undefined`. A reporter left on the default constrains nothing and accepts any `customData`, exactly as before; the rule is expressed by the new `CmcdReporterCustomData` type
- `CmcdReporterCustomData<C>` — the `customData` a `CmcdReporter` method accepts for a reporter typed `C`. Exported because it appears in the signatures of `createRequestReport()` and `recordResponseReceived()`
- `CmcdReporter.recordResponseReceived()` is now generic over the request's `customData`, so a player can pass a request carrying only its own keys (e.g. `{ requestType: 'segment' }`) without declaring a `cmcd` key it does not own and without a cast. The parameter was previously pinned to `HttpResponse<HttpRequest<{ cmcd?: Cmcd }>>`; because `{ cmcd?: Cmcd }` is a weak type (every property optional), a `customData` sharing no properties with it was rejected outright. This pairs with the per-target `transform`, which reads the player's taxonomy off the triggering request. Type-only widening: the reporter still reads just `customData.cmcd`, and existing callers passing `HttpRequest<{ cmcd?: Cmcd }>` continue to compile
- `isCmcdCustomKey` and the `CmcdCustomKey` type now only accept custom keys that survive RFC 8941 key serialization: a lowercase first letter, then characters from `a-z 0-9 . -`, with a hyphen that is neither the first nor the last character. Uppercase and digit-leading names were never serializable as CMCD; they are now rejected by the type, the validators, and key filtering instead of being dropped at encode preparation

### Documentation

- The user guide now documents custom reverse-DNS keys end to end: naming rules (including the runtime constraints the `CmcdCustomKey` type cannot express), the explicit `enabledKeys` opt-in required in both request mode and per event target (no wildcard exists), value types and wire-format behavior (`true` as a bare key, `false` dropped), and the fixed `CMCD-Request` header placement in headers mode
- The custom-event (`e=ce`) documentation now shows a complete working configuration: `CmcdEventType.CUSTOM_EVENT` must be listed in the target's `events` for delivery, `cen` is force-included without an `enabledKeys` entry, and any accompanying payload remains subject to the target's `enabledKeys`. Also documents that response-received keys are stripped from non-`rr` events
- The user guide and validation guide custom-key sections now cross-link each other

## [2.4.1] - 2026-07-21

### Fixed

- Module-scope key-table `Set`/`Map` initializers (and the `CmcdReporter` state-field tables) are now marked side-effect free so consumer bundlers can drop them when unused; a bare import of the package previously retained ~4.9 KB of eagerly-built tables (follow-up to the module-scope side-effect audit in [#382](https://github.com/streaming-video-technology-alliance/common-media-library/issues/382))
- `isCmcdCustomKey` no longer backtracks quadratically on hostile inputs (CodeQL polynomial ReDoS): the ambiguous regex was replaced with an unambiguous character-class check plus an interior-hyphen test; accepted inputs are unchanged ([#388](https://github.com/streaming-video-technology-alliance/common-media-library/issues/388))

### Documentation

- Clarify recommended event-firing patterns in `CmcdReporter`: state-change events are fired via `update()`, with snapshot context attached by combining the state field and continuous metrics in a single call. `recordEvent()`'s `data` argument is documented as intended for non-state-change events (custom, error, ad-lifecycle, mute/unmute, expand/collapse, skip). Calling `recordEvent()` for a state-change event after `update()` has auto-fired it silently drops the second call's data; see the user guide for the recommended pattern.

## [2.4.0] - 2026-05-22

### Added

- `CmcdEventType.PLAYBACK_RATE` (token `'pr'`) for playback-rate-change events, per CTA-5004-B.
- `CmcdReportRecorder` — test helper that records CMCD-bearing
  reports across XHR and fetch transports for assertion in e2e tests.
  Includes `waitForReports`, `waitForManifest`, `waitForSegments`,
  and `waitForEvents` wait primitives that accept a
  `CmcdReportRecorderWaitOptions` object (`{ count?, timeout? }`,
  `count` defaults to `1`, reject on timeout) plus a `waitTimeout`
  attach option that sets the per-recorder default timeout, and
  event-target POST stubbing.
- `CmcdRecordedRequestType` const-enum and supporting types
  (`CmcdRecordedReport`, `CmcdRecordedReportMode`, `CmcdTransportAdapter`,
  `CmcdReportRecorderOptions`, `CmcdReportRecorderWaitOptions`).
- `createXhrTransport` and `createFetchTransport` default adapter
  factories.

### Changed

- `CmcdReporter.update()` now auto-fires the corresponding state-change event (`PLAY_STATE`, `PLAYBACK_RATE`, `CONTENT_ID`, `BACKGROUNDED_MODE`, `BITRATE_CHANGE`) when a tracked field's value changes. A subsequent `recordEvent()` call for the same state-change event is deduplicated, which silently drops any enrichment data passed to it.
- `CmcdReporter.recordEvent()` with a state-change event now persists the dedup field from its `data` argument into the persistent data store (write-through), keeping `this.data` consistent with the most recently reported value.
- Consecutive state-change events with the same effective field value are now suppressed, matching CTA-5004-B's definition of these events as state transitions.

### Fixed

- `prepareCmcdData` now force-includes the required field (`sta`, `pr`, `cid`, `bg`, `br`) for state-change events (`ps`, `pr`, `c`, `b`, `bc`) after the per-target `enabledKeys` filter, preventing CTA-5004-B-non-compliant payloads like `e=ps` with no `sta` ([#368](https://github.com/streaming-video-technology-alliance/common-media-library/issues/368)).
- `prepareCmcdData` preserves `pr=1` when encoding an `e=pr` state-change event in event mode. The v1 default-omission for `pr=1` still applies in request mode and in non-`pr` event-mode payloads.
- `prepareCmcdData` now emits an explicit `?0` token for `bg: false` on a backgrounded-mode (`e=b`) state-change event in event mode. Previously the field was stripped by the `isValid` filter, producing a CTA-5004-B-non-compliant payload on backgrounded-mode exit. The carve-out is scoped tightly to this case (`bg` is the only state-change required field typed as boolean); `''`/nullish/`NaN` and `false` on other state-change required fields remain stripped, and request-mode default-omission is unchanged ([#372](https://github.com/streaming-video-technology-alliance/common-media-library/issues/372)).
- `validateCmcdStructure` now reports missing required fields for all five state-change events; previously only `e=ps` was checked for `sta`.

## [2.3.2] - 2026-05-13

### Fixed

- Fix `nor` formatter crash (`TypeError: Invalid URL`) when the value is already a relative path and `baseUrl` is configured ([#364](https://github.com/streaming-video-technology-alliance/common-media-library/issues/364))

### Changed

- `CmcdReporter` now uses the current request URL's directory (via `getBaseUrl`) as the base for `nor` relative-path conversion, producing sibling-relative paths per the CMCD specification (previously the origin was used, yielding root-relative paths)
- Clarify TSDoc for `nor` and `CmcdEncodeOptions.baseUrl` / `CmcdFormatterOptions.baseUrl` to document the absolute-URL convenience conversion

## [2.3.1] - 2026-04-30

### Fixed

- Fix memory leak in `CmcdReporter` from orphaned `setInterval` after HTTP 410 response ([#360](https://github.com/streaming-video-technology-alliance/common-media-library/issues/360))
- Fix `CmcdReporter.start()` not being idempotent — repeated calls leaked the previous time-interval timer

## [2.3.0] - 2026-03-12

### Added

- Add `CMCD_MIME_TYPE` constant for the CMCD event report MIME type
- Add `validateCmcdEventReport(request, options?)` to validate full HTTP requests as event-mode payloads
- Add `@see` links to JSDoc comments referencing CTA-5004-B spec sections

### Changed

- Update event report MIME type from `text/cmcd` to `application/cmcd` per CTA-5004-B spec ([#332](https://github.com/streaming-video-technology-alliance/common-media-library/issues/332))

## [2.2.0] - 2026-02-18

### Added

- Add `validateCmcd(data, options?)` orchestrator that runs key, value, and structure validation
- Add `validateCmcdKeys(data, options?)` to check keys against recognized v1/v2 spec keys
- Add `validateCmcdValues(data, options?)` to validate value types, constraints, and rounding rules
- Add `validateCmcdStructure(data, options?)` to validate structural rules (event mode, version key, response-received keys)
- Add `validateCmcdHeaders(headers)` to validate CMCD HTTP headers including shard placement
- Add `validateCmcdEvents(cmcd)` to validate multi-line event-mode payloads
- Add `validateCmcdRequest(request)` to validate CMCD data from a `Request` or `HttpRequest`
- Add `CmcdValidationResult`, `CmcdDataValidationResult`, `CmcdEventsValidationResult`, `CmcdValidationIssue`, `CmcdValidationOptions`, and `CmcdValidationSeverity` types
- Add `CmcdData`, `CmcdV1Data`, and `CmcdV2Data` discriminated union types using `v` as the discriminator property
- Add `isCmcdV1Data(data)` type guard to narrow `CmcdData` to `CmcdV1Data`
- Add `isCmcdV2Data(data)` type guard to narrow `CmcdData` to `CmcdV2Data`
- Add `CmcdDecodeOptions` type with `convertToLatest` option to up-convert v1 data to v2 format during decoding
- Add optional `options` parameter to `decodeCmcd`, `fromCmcdHeaders`, `fromCmcdQuery`, and `fromCmcdUrl`

### Changed

- Change `decodeCmcd`, `fromCmcdHeaders`, `fromCmcdQuery`, and `fromCmcdUrl` return type from `Cmcd` to `CmcdData`

### Fixed

- Fix `CMCD_EVENT_BITRATE_CHANGE` value from `'br'` to `'bc'`

## [2.1.2] - 2026-02-11

### Changed

- Improve TSDoc for `CmcdReporter` methods
- Update `@svta/cml-utils` to 1.4.0

## [2.1.1] - 2026-02-09

### Fixed

- Fix `CmcdReporter.start()` dispatching time interval events to all targets instead of only the target with the event enabled

## [2.1.0] - 2026-02-06

### Added

- Add `CmcdReporter.recordResponseReceived(response, data?)` method for automated `rr` event reporting
- Add `CmcdReporter.createRequestReport(request, data?)` method with generic type support and per-request CMCD data
- Add `CmcdReporter.isRequestReportingEnabled()` method to check if request reporting is enabled
- Add `CmcdRequestReport` type

### Changed

- `CmcdReporter.recordEvent` data parameter is now scoped to the event instead of being persisted via `update()`
- `CmcdReporter.recordEvent` now respects caller-supplied `ts` values instead of always overriding with `Date.now()`
- `CmcdReporter.stop` now accepts an optional `flush` parameter

### Deprecated

- `CmcdReporter.applyRequestReport` in favor of `CmcdReporter.createRequestReport`

## [2.0.1] - 2026-02-04

### Changed

- Update `@svta/cml-structured-field-values` to 1.1.1
- Update `@svta/cml-utils` to 1.3.0
- Update `CmcdReporter` to use `HttpRequest` from `@svta/cml-utils` (renamed from `Request`)

### Fixed

- Missing `CmcdVersion` and `CMCD_HEADER_MAP` exports

## [2.0.0] - 2026-02-03

### Added

- CMCD Version 2 support ([#143](https://github.com/streaming-video-technology-alliance/common-media-library/issues/143))

## [1.0.2] - 2025-12-26

### Changed

- Update `@svta/cml-utils` to 1.1.0 ([#279](https://github.com/streaming-video-technology-alliance/common-media-library/issues/279))

## [1.0.1] - 2025-12-22

### Changed

- Removed `response mode` from CMCD encoding
- Added `response received` event and filtering

### Fixed

- Use fixed version numbers for all CML peer dependencies ([#277](https://github.com/streaming-video-technology-alliance/common-media-library/issues/277))

## [1.0.0] - 2025-10-24

### Changed

- Remove CommonJS exports ([#192](https://github.com/streaming-video-technology-alliance/common-media-library/issues/192))
- Convert to mono-repo ([#238](https://github.com/streaming-video-technology-alliance/common-media-library/issues/238))
- Produce single bundled export for each package ([#260](https://github.com/streaming-video-technology-alliance/common-media-library/issues/260))

[Unreleased]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.9.0-rc.0...HEAD
[2.9.0-rc.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.8.4...cmcd-v2.9.0-rc.0
[2.8.4]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.8.3...cmcd-v2.8.4
[2.8.3]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.8.2...cmcd-v2.8.3
[2.8.2]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.8.1...cmcd-v2.8.2
[2.8.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.8.0...cmcd-v2.8.1
[2.8.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.7.0...cmcd-v2.8.0
[2.7.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.6.1...cmcd-v2.7.0
[2.6.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.6.0...cmcd-v2.6.1
[2.6.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.5.0...cmcd-v2.6.0
[2.5.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.4.1...cmcd-v2.5.0
[2.4.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.4.0...cmcd-v2.4.1
[2.4.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.3.2...cmcd-v2.4.0
[2.3.2]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.3.1...cmcd-v2.3.2
[2.3.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.3.0...cmcd-v2.3.1
[2.3.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.2.0...cmcd-v2.3.0
[2.2.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.1.2...cmcd-v2.2.0
[2.1.2]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.1.1...cmcd-v2.1.2
[2.1.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.1.0...cmcd-v2.1.1
[2.1.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.0.1...cmcd-v2.1.0
[2.0.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v2.0.0...cmcd-v2.0.1
[2.0.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v1.0.2...cmcd-v2.0.0
[1.0.2]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v1.0.1...cmcd-v1.0.2
[1.0.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/cmcd-v1.0.0...cmcd-v1.0.1
[1.0.0]: https://github.com/streaming-video-technology-alliance/common-media-library/tree/cmcd-v1.0.0
