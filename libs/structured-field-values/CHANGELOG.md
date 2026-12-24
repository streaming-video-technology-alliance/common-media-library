# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.9-rc.0] - 2026-12-24

### Changed

- Update `@svta/cml-utils` to 1.10.0-rc.0

### Fixed

- The published package includes `NOTICE.md`.

## [1.1.8] - 2026-11-16

### Changed

- `parseByteSequence` throws a parse error instead of a `TypeError` when the byte sequence contains a line break. Every other input reports the same error as before.
- The README now has a When to use section. The section names the tasks that the package covers and the entry point of each task.
- The README and the `homepage` field of `package.json` now link to the package page on the website, [cml.svta.org/packages/structured-field-values](https://cml.svta.org/packages/structured-field-values/).

### Fixed

- The encoders now round every Decimal tie to the even digit, as RFC 9651 section 4.1.5 requires. `encodeSfItem(2.0005)` returns `2.0` instead of `2.001`. The fix is in `roundToEven` of `@svta/cml-utils`, so install `@svta/cml-utils` 1.7.1 or later ([#665](https://github.com/streaming-video-technology-alliance/common-media-library/issues/665))
- The decoders now throw a parse error for a Date outside the range of a JS `Date`. `decodeSfItem('@999999999999999')` throws instead of returning an item with an Invalid Date. A JS `Date` holds at most 8,640,000,000,000 seconds before or after 1970-01-01.
- The encoders now throw a serialize error for an Invalid Date. `encodeSfItem(new Date(NaN))` throws instead of returning `@NaN`.

## [1.1.7] - 2026-10-18

### Changed

- Update `@svta/cml-utils` to 1.6.2
- Peer dependency ranges are now caret ranges, for example `^1.6.2` instead of `1.6.2`. A later patch or minor release of a peer no longer requires a new release of this package.

## [1.1.6] - 2026-09-15

### Changed

- TSDoc: the comment prose is rewritten for readers who do not read English as a first language. Signatures, examples, tags, and links are unchanged. The `encodeSfDict` and `encodeSfList` summaries now say that the output is a string. They named a dictionary as the output.
- README: the usage example prints its result instead of calling an undefined `assert`.
- `parseIntegerOrDecimal` creates its `Error` only when parsing fails. Before this change, every call created an `Error` and captured a stack trace, also when parsing succeeded. Every Integer and Decimal in a parsed field passes through this function. Error messages do not change.
- The encoder allocates less and runs faster. `encodeSfDict`, `encodeSfList`, and `encodeSfItem` no longer wrap bare values in `SfItem` objects, and the dictionary and parameter serializers no longer copy their entries through `Object.entries`, `Array.from`, and `map`. `serializeString` returns a string that needs no escape after one regex test. `serializeKey` checks the character codes in a loop. For a 17-key CMCD request dictionary, one encode takes about 40% less time and allocates 2.1 KB instead of 6.5 KB. The output does not change. The error for `encodeSfItem([1, 2])` now quotes the array as passed, `[1,2]`, instead of the wrapped items.
- `serializeInnerList` also accepts the list and its parameters as two arguments: `serializeInnerList([1, 2], { a: 1 })`. The `SfInnerList` object form still works.
- A benchmark for the encoder: `npm run bench -w libs/structured-field-values`. The header of `bench/bench.ts` describes the options.

### Fixed

- Remove the module-scope template literal that built the `Integer or Decimal` error type name. Rolldown-based bundlers such as tsdown kept that statement and two constants in bundles that never used the parser. `parseIntegerOrDecimal` now builds the name inside the function. Error messages do not change.
- `serializeDecimal` fails on values of `1e21` and above. Before this change, the magnitude check used the length of `Number.prototype.toString`, which switches to exponent notation at `1e21`, so `serializeDecimal(1e21)` returned `1e+21.0`. RFC 8941 allows at most 12 digits before the decimal point.


## [1.1.5] - 2026-07-28

### Fixed

- `encodeSfDict` and `encodeSfList` no longer drop the whitespace RFC 8941 emits after each comma when they are given a partial options object. `whitespace` was applied via a default parameter, so any options object without that property (for example `encodeSfDict(data, {})`) silently produced compact output; it is now treated as `true` unless explicitly set to `false`. Callers that passed an options object without `whitespace` and relied on compact output must now pass `whitespace: false`

## [1.1.4] - 2026-07-21

### Changed

- Update `@svta/cml-utils` to 1.5.1

## [1.1.3] - 2026-05-13

### Changed

- Update `@svta/cml-utils` to 1.5.0

## [1.1.2] - 2026-02-11

### Changed

- Update `@svta/cml-utils` to 1.4.0

## [1.1.1] - 2026-02-04

### Changed

- Update `@svta/cml-utils` to 1.3.0

## [1.1.0] - 2026-02-03

### Added

- Add optional generic type parameters to `SfItem` class for improved type inference

## [1.0.2] - 2025-12-26

### Changed

- Update `@svta/cml-utils` to 1.1.0 ([#279](https://github.com/streaming-video-technology-alliance/common-media-library/issues/279))

## [1.0.1] - 2025-12-22

### Fixed

- Use fixed version numbers for all CML peer dependencies ([#277](https://github.com/streaming-video-technology-alliance/common-media-library/issues/277))

## [1.0.0] - 2025-10-24

### Changed

- Remove CommonJS exports ([#192](https://github.com/streaming-video-technology-alliance/common-media-library/issues/192))
- Convert to mono-repo ([#238](https://github.com/streaming-video-technology-alliance/common-media-library/issues/238))
- Produce single bundled export for each package ([#260](https://github.com/streaming-video-technology-alliance/common-media-library/issues/260))

[Unreleased]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.1.9-rc.0...HEAD
[1.1.9-rc.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.1.8...structured-field-values-v1.1.9-rc.0
[1.1.8]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.1.7...structured-field-values-v1.1.8
[1.1.7]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.1.6...structured-field-values-v1.1.7
[1.1.6]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.1.5...structured-field-values-v1.1.6
[1.1.5]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.1.4...structured-field-values-v1.1.5
[1.1.4]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.1.3...structured-field-values-v1.1.4
[1.1.3]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.1.2...structured-field-values-v1.1.3
[1.1.2]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.1.1...structured-field-values-v1.1.2
[1.1.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.1.0...structured-field-values-v1.1.1
[1.1.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.0.2...structured-field-values-v1.1.0
[1.0.2]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.0.1...structured-field-values-v1.0.2
[1.0.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/structured-field-values-v1.0.0...structured-field-values-v1.0.1
[1.0.0]: https://github.com/streaming-video-technology-alliance/common-media-library/tree/structured-field-values-v1.0.0
