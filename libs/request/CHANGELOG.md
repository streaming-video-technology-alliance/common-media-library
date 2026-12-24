# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.23-rc.0] - 2026-12-24

### Changed

- The README now has a When to use section. The section names the tasks that the package covers and the entry point of each task.
- The README and the `homepage` field of `package.json` now link to the package page on the website, [cml.svta.org/packages/request](https://cml.svta.org/packages/request/).
- Update `@svta/cml-xml` to 1.2.5-rc.0
- Update `@svta/cml-cmcd` to 2.9.0-rc.0
- Update `@svta/cml-utils` to 1.10.0-rc.0

## [1.0.22] - 2026-10-18

### Changed

- Update `@svta/cml-cmcd` to 2.8.3
- Update `@svta/cml-xml` to 1.2.2
- Update `@svta/cml-utils` to 1.6.2
- Peer dependency ranges are now caret ranges, for example `^1.6.2` instead of `1.6.2`. A later patch or minor release of a peer no longer requires a new release of this package.

## [1.0.21] - 2026-10-08

### Changed

- Update `@svta/cml-cmcd` to 2.8.2

## [1.0.20] - 2026-10-01

### Changed

- Update `@svta/cml-cmcd` to 2.8.1

## [1.0.19] - 2026-10-01

### Changed

- Update `@svta/cml-cmcd` to 2.8.0

## [1.0.18] - 2026-09-15

### Changed

- Update `@svta/cml-cmcd` to 2.7.0
- Update `@svta/cml-xml` to 1.2.1
- Update `@svta/cml-utils` to 1.6.1

## [1.0.17] - 2026-09-07

### Changed

- Update `@svta/cml-cmcd` to 2.6.1

## [1.0.16] - 2026-09-03

### Changed

- Update `@svta/cml-cmcd` to 2.6.0
- Update `@svta/cml-xml` to 1.2.0
- README: a usage example replaces the empty code block.

## [1.0.15] - 2026-07-28

### Changed

- Update `@svta/cml-cmcd` to 2.5.0
- Update `@svta/cml-xml` to 1.1.6
- Update `@svta/cml-utils` to 1.6.0

## [1.0.14] - 2026-07-21

### Changed

- Update `@svta/cml-cmcd` to 2.4.1
- Update `@svta/cml-xml` to 1.1.5
- Update `@svta/cml-utils` to 1.5.1

## [1.0.13] - 2026-05-23

### Changed

- Update `@svta/cml-cmcd` to 2.4.0

## [1.0.12] - 2026-05-13

### Changed

- Update `@svta/cml-cmcd` to 2.3.2
- Update `@svta/cml-xml` to 1.1.4
- Update `@svta/cml-utils` to 1.5.0

## [1.0.11] - 2026-04-30

### Changed

- Update `@svta/cml-cmcd` to 2.3.1

## [1.0.10] - 2026-03-12

### Changed

- Update `@svta/cml-cmcd` to 2.3.0

## [1.0.9] - 2026-02-22

### Changed

- Update `@svta/cml-cmcd` to 2.2.0

## [1.0.8] - 2026-02-11

### Changed

- Update `@svta/cml-cmcd` to 2.1.2
- Update `@svta/cml-xml` to 1.1.3
- Update `@svta/cml-utils` to 1.4.0

## [1.0.7] - 2026-02-09

### Changed

- Add `@svta/cml-cmcd` peer dependency

## [1.0.6] - 2026-02-06

### Changed

- Update `CommonMediaRequest` generic signature to use a constrained type parameter

## [1.0.5] - 2026-02-04

### Changed

- Rename `RequestType` re-export to `RequestResponseType`
- Add `stream` type to `ResponseTypeMap`
- Re-export `ResponseTypeMap` type from `@svta/cml-utils`
- Refactor `CommonMediaRequest` to extend `HttpRequest` from `@svta/cml-utils`
- Refactor `CommonMediaResponse` to extend `HttpResponse` from `@svta/cml-utils`
- Move `resourceTiming` property from `CommonMediaResponse` to `HttpResponse` in `@svta/cml-utils`
- Update `@svta/cml-utils` to 1.3.0
- Update `@svta/cml-xml` to 1.1.2

## [1.0.4] - 2026-02-03

### Changed

- Update `@svta/cml-utils` to 1.2.0

## [1.0.3] - 2026-01-20

### Changed

- Update `@svta/cml-xml` to 1.1.0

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

[Unreleased]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.23-rc.0...HEAD
[1.0.23-rc.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.22...request-v1.0.23-rc.0
[1.0.22]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.21...request-v1.0.22
[1.0.21]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.20...request-v1.0.21
[1.0.20]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.19...request-v1.0.20
[1.0.19]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.18...request-v1.0.19
[1.0.18]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.17...request-v1.0.18
[1.0.17]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.16...request-v1.0.17
[1.0.16]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.15...request-v1.0.16
[1.0.15]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.14...request-v1.0.15
[1.0.14]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.13...request-v1.0.14
[1.0.13]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.12...request-v1.0.13
[1.0.12]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.11...request-v1.0.12
[1.0.11]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.10...request-v1.0.11
[1.0.10]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.9...request-v1.0.10
[1.0.9]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.8...request-v1.0.9
[1.0.8]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.7...request-v1.0.8
[1.0.7]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.6...request-v1.0.7
[1.0.6]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.5...request-v1.0.6
[1.0.5]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.4...request-v1.0.5
[1.0.4]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.3...request-v1.0.4
[1.0.3]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.2...request-v1.0.3
[1.0.2]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.1...request-v1.0.2
[1.0.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/request-v1.0.0...request-v1.0.1
[1.0.0]: https://github.com/streaming-video-technology-alliance/common-media-library/tree/request-v1.0.0
