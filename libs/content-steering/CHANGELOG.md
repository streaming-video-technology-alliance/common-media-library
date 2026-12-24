# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.24.0-rc.0] - 2026-12-24

### Added

- `applyUriReplacement`, which builds a URI of a pathway clone from a URI of its base pathway ([#61](https://github.com/streaming-video-technology-alliance/common-media-library/issues/61))
- `createSteeringEngine`, a content steering engine for HLS and DASH players ([#61](https://github.com/streaming-video-technology-alliance/common-media-library/issues/61))
- The guide `docs/steering-engine.md`, which covers the player integration of the engine ([#608](https://github.com/streaming-video-technology-alliance/common-media-library/pull/608))
- The tutorial `docs/player-tutorial.md`, which adds content steering to an HLS or DASH player step by step ([#608](https://github.com/streaming-video-technology-alliance/common-media-library/pull/608))
- The page `docs/spec-rules.md`, which lists the rules of the content steering specifications and the behavior of the engine for each rule ([#608](https://github.com/streaming-video-technology-alliance/common-media-library/pull/608))
- `SteeringProtocol`, `STEERING_PROTOCOL_HLS`, and `STEERING_PROTOCOL_DASH` ([#61](https://github.com/streaming-video-technology-alliance/common-media-library/issues/61))
- `SteeringErrorType`, `STEERING_ERROR_TYPE_LOAD`, `STEERING_ERROR_TYPE_PARSE`, and `STEERING_ERROR_TYPE_CALLBACK` ([#61](https://github.com/streaming-video-technology-alliance/common-media-library/issues/61))
- `code` on a `load` or `parse` `SteeringError`. The value is the SVTA2070 code from `@svta/cml-error-codes` ([#471](https://github.com/streaming-video-technology-alliance/common-media-library/pull/471))

### Changed

- `UriReplacement` has the optional HLS keys `PER-VARIANT-URIS` and `PER-RENDITION-URIS` ([#61](https://github.com/streaming-video-technology-alliance/common-media-library/issues/61))
- The package has peer dependencies on `@svta/cml-error-codes` and `@svta/cml-utils`. The package imports only types from `@svta/cml-utils` ([#61](https://github.com/streaming-video-technology-alliance/common-media-library/issues/61))
- The README now has a When to use section. The section names the tasks that the package covers and the entry point of each task.
- Every export has the `@public` release tag. Before, the exports had `@beta` ([#471](https://github.com/streaming-video-technology-alliance/common-media-library/pull/471))
- The README and the `homepage` field of `package.json` now link to the package page on the website, [cml.svta.org/packages/content-steering](https://cml.svta.org/packages/content-steering/).

### Fixed

- `isValidPathwayClone` rejects a clone whose `URI-REPLACEMENT` is an array ([#608](https://github.com/streaming-video-technology-alliance/common-media-library/pull/608))

## [0.23.1] - 2025-12-22

### Fixed

- Use fixed version numbers for all CML peer dependencies ([#277](https://github.com/streaming-video-technology-alliance/common-media-library/issues/277))

## [0.23.0] - 2025-10-24

### Changed

- Remove CommonJS exports ([#192](https://github.com/streaming-video-technology-alliance/common-media-library/issues/192))
- Convert to mono-repo ([#238](https://github.com/streaming-video-technology-alliance/common-media-library/issues/238))
- Produce single bundled export for each package ([#260](https://github.com/streaming-video-technology-alliance/common-media-library/issues/260))

[Unreleased]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/content-steering-v0.24.0-rc.0...HEAD
[0.24.0-rc.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/content-steering-v0.23.1...content-steering-v0.24.0-rc.0
[0.23.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/content-steering-v0.23.0...content-steering-v0.23.1
[0.23.0]: https://github.com/streaming-video-technology-alliance/common-media-library/tree/content-steering-v0.23.0
