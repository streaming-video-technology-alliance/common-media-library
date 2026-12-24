# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.10.0-rc.0] - 2026-12-24

### Added

- `fetchRequester` sends an `HttpRequest` with `fetch` and resolves with an `HttpResponse`. The response has the response text as `data` and every response header in `headers`
- `HttpRequester`, the type of a function that sends an `HttpRequest` and resolves with an `HttpResponse`

## [1.9.0] - 2026-12-07

### Added

- `decodeUtf8` accepts `DecodeUtf8Options` with `ignoreBom` and `fatal`. The options work like `ignoreBOM` and `fatal` of `TextDecoder`.

### Changed

- `decodeText`, `decodeUtf8`, and `encodeText` create each `TextDecoder` or `TextEncoder` one time, at the first call that needs it. Before, every call created a new one.
- A bundler can remove the fallback decoder of `decodeText` and `decodeUtf8`. Replace `typeof TextDecoder` with `"function"` at build time. The README shows the configuration for webpack and Rollup.
- `decodeText` and `decodeUtf8` check for `TextDecoder` only until they have a decoder. On Chrome 53, each call is about 170 ns faster.
- Without `TextDecoder`, `decodeUtf8` now removes a leading byte order mark by default, like `TextDecoder`. Pass `{ ignoreBom: true }` to keep it.
- Without `TextDecoder`, `decodeText` now removes a leading byte order mark when the `encoding` option is `UTF_8`, like `TextDecoder`.

## [1.8.0] - 2026-11-17

### Added

- `decodeUtf8` converts UTF-8 bytes in a `DataView` or a `Uint8Array` to a string. Its bundle is smaller than the bundle of `decodeText`.

### Fixed

- Without `TextDecoder`, `decodeText` replaces each invalid UTF-8 byte sequence with U+FFFD, like `TextDecoder`. Before, some sequences gave other characters, and a code point above U+10FFFF threw a `RangeError`.
- The TSDoc of `encodeText` states that the function needs `TextEncoder`.

## [1.7.1] - 2026-11-16

### Changed

- The README and the `homepage` field of `package.json` now link to the package page on the website, [cml.svta.org/packages/utils](https://cml.svta.org/packages/utils/).

### Fixed

- `roundToEven` now rounds every decimal tie to the even value. `roundToEven(2.0005, 3)` returns `2` instead of `2.001` ([#665](https://github.com/streaming-video-technology-alliance/common-media-library/issues/665))
- `roundToEven` now rounds a value next to a decimal tie to the nearest value. `roundToEven(0.07050000000000001, 3)` returns `0.071` instead of `0.07` ([#665](https://github.com/streaming-video-technology-alliance/common-media-library/issues/665))

## [1.7.0] - 2026-10-26

### Added

- `getTransferDuration` returns the milliseconds from `responseStart` to the end of a `ResourceTiming` sample, or `duration` when the sample has no `responseStart` ([#587](https://github.com/streaming-video-technology-alliance/common-media-library/issues/587))
- `getTimeToFirstByte` returns the milliseconds from `startTime` to `responseStart` of a `ResourceTiming` sample, or `NaN` when the sample has no `responseStart` inside the response. The result and `getTransferDuration` add up to `duration` ([#587](https://github.com/streaming-video-technology-alliance/common-media-library/issues/587))

### Changed

- `getBandwidthBps` divides the body size by the transfer duration from `getTransferDuration`. For a sample with `responseStart`, the wait for the first byte no longer lowers the rate. A 112 kB body that waited 800 ms and transferred in 50 ms now measures 17.9 Mbps instead of 1.05 Mbps ([#587](https://github.com/streaming-video-technology-alliance/common-media-library/issues/587))
- `decodeBase64` and `encodeText` now return `Uint8Array<ArrayBuffer>`. The result passes to Web APIs such as `crypto.subtle.digest` without a cast under TypeScript 6 and later. The type declarations now need TypeScript 5.7 or later.
- The README now has a When to use section. The section names the tasks that the package covers and the entry point of each task.

## [1.6.2] - 2026-10-18

### Changed

- `urlToRelativePath` no longer throws and catches a `TypeError` for a relative `url`. A call with a relative `url` now runs about 100 times faster in Node.js. CMCD encoding calls `urlToRelativePath` for `nor` values when the `baseUrl` option is set. The output does not change.

## [1.6.1] - 2026-09-15

### Changed

- TSDoc: the comment prose is rewritten for readers who do not read English as a first language. Signatures, examples, tags, and links are unchanged.
- README: the usage example prints its results instead of calling an undefined `assert`. Several of those calls compared typed arrays with `===`.

### Fixed

- `urlToRelativePath` removes every shared leading path segment. A base directory such as `/v/1080p/` returned `../1080p/seg-2.m4s` for a target in the same directory. The correct result is `seg-2.m4s`. A path that diverged and matched again deeper resolved to a wrong URL
- `urlToRelativePath` adds a `./` prefix when the result is empty, starts with `/`, or has `:` in its first segment. Without the prefix, the reference resolved to a wrong URL (RFC 3986 section 4.2)
- `encodeBase64` encodes inputs of any length. Before this change, it spread every byte into one `String.fromCharCode` call, which threw `RangeError: Maximum call stack size exceeded` at about 125 KB. It now converts the bytes in 32 KB chunks, which also runs about four times faster on small inputs. The output does not change.


## [1.6.0] - 2026-07-28

### Added

- `DeepReadonly<T>` — marks every property of `T` as `readonly`, recursively. `Readonly<T>` stops at the top level, so a nested object stays writable and `value.nested.field = …` still compiles; this applies at every depth, including through arrays. Functions are left unchanged so callbacks carried on a value stay callable, and primitives are returned as they are

## [1.5.1] - 2026-07-21

### Fixed

- `uuid` no longer falls back to `Math.random`: when `crypto.randomUUID` is unavailable it derives the UUID from `crypto.getRandomValues` with RFC 4122 version/variant bits, keeping the blob-URL trick only as a last resort ([#388](https://github.com/streaming-video-technology-alliance/common-media-library/issues/388))

## [1.5.0] - 2026-05-13

### Added

- Add `getBaseUrl(fullUrl)` to extract the origin and directory path from a full URL

### Fixed

- `urlToRelativePath` now returns the input unchanged when it is already a relative path, instead of throwing `TypeError: Invalid URL` ([#364](https://github.com/streaming-video-technology-alliance/common-media-library/issues/364))

## [1.4.0] - 2026-02-11

### Added

- Add `isArrayBufferLike` type guard utility function

### Fixed

- Loosen typed array generic parameters in `decodeText` and `stringToUint16`

## [1.3.0] - 2026-02-04

### Added

- Add `HttpResponse` type
- Add `HttpRequest` type
- Add `ResponseTypeMap` type
- Add `XmlNode` type
- Add `stream` response type to `RequestResponseType`

### Changed

- Rename `RequestType` to `RequestResponseType`
- Rename `Request` to `HttpRequest`
- Deprecate `Request` type

## [1.2.0] - 2026-02-03

### Added

- Add `ExclusiveRecord` type for creating records with exclusive keys

## [1.1.0] - 2025-12-26

### Added

- Add encodeText function to @svta/cml-utils ([#279](https://github.com/streaming-video-technology-alliance/common-media-library/issues/279))

## [1.0.1] - 2025-12-22

### Fixed

- Use fixed version numbers for all CML peer dependencies ([#277](https://github.com/streaming-video-technology-alliance/common-media-library/issues/277))

## [1.0.0] - 2025-10-24

### Changed

- Remove CommonJS exports ([#192](https://github.com/streaming-video-technology-alliance/common-media-library/issues/192))
- Convert to mono-repo ([#238](https://github.com/streaming-video-technology-alliance/common-media-library/issues/238))
- Produce single bundled export for each package ([#260](https://github.com/streaming-video-technology-alliance/common-media-library/issues/260))

[Unreleased]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.10.0-rc.0...HEAD
[1.10.0-rc.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.9.0...utils-v1.10.0-rc.0
[1.9.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.8.0...utils-v1.9.0
[1.8.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.7.1...utils-v1.8.0
[1.7.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.7.0...utils-v1.7.1
[1.7.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.6.2...utils-v1.7.0
[1.6.2]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.6.1...utils-v1.6.2
[1.6.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.6.0...utils-v1.6.1
[1.6.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.5.1...utils-v1.6.0
[1.5.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.5.0...utils-v1.5.1
[1.5.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.4.0...utils-v1.5.0
[1.4.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.3.0...utils-v1.4.0
[1.3.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.2.0...utils-v1.3.0
[1.2.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.1.0...utils-v1.2.0
[1.1.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.0.1...utils-v1.1.0
[1.0.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/utils-v1.0.0...utils-v1.0.1
[1.0.0]: https://github.com/streaming-video-technology-alliance/common-media-library/tree/utils-v1.0.0
