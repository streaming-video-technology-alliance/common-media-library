# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.0.12-rc.0] - 2026-12-24

### Changed

- Update `@svta/cml-utils` to 1.10.0-rc.0

## [1.0.11] - 2026-12-16

### Changed

- `toUint8` accepts `AllowSharedBufferSource`, the type that `TextDecoder.decode` uses. The view check uses `ArrayBuffer.isView`, so a view created in another realm keeps its `byteOffset`.
- The README now has a When to use section. The section names the tasks that the package covers and the entry point of each task.
- The README and the `homepage` field of `package.json` now link to the package page on the website, [cml.svta.org/packages/id3](https://cml.svta.org/packages/id3/).

### Fixed

- The published package includes `NOTICE.md`.

### Security

- `getId3Frames` and `getId3Timestamp` stop at the end of the data when the size in the tag header is larger than the data ([GHSA-f2r7-rp6p-m9jw](https://github.com/streaming-video-technology-alliance/common-media-library/security/advisories/GHSA-f2r7-rp6p-m9jw)).

## [1.0.10] - 2026-10-18

### Changed

- README: the usage example is complete. The tag bytes are a function parameter.
- Peer dependency ranges are now caret ranges, for example `^1.6.2` instead of `1.6.2`. A later patch or minor release of a peer no longer requires a new release of this package.

## [1.0.9] - 2026-09-15

### Changed

- Update `@svta/cml-utils` to 1.6.1

## [1.0.8] - 2026-07-28

### Changed

- Update `@svta/cml-utils` to 1.6.0

## [1.0.7] - 2026-07-21

### Changed

- Update `@svta/cml-utils` to 1.5.1

## [1.0.6] - 2026-05-13

### Changed

- Update `@svta/cml-utils` to 1.5.0

## [1.0.5] - 2026-02-11

### Fixed

- Loosen typed array generic parameters in frame parsing functions
- Add type predicate to `isId3TimestampFrame`

### Changed

- Update `@svta/cml-utils` to 1.4.0

## [1.0.4] - 2026-02-04

### Changed

- Update `@svta/cml-utils` to 1.3.0

## [1.0.3] - 2026-02-03

### Changed

- Update `@svta/cml-utils` to 1.2.0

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

[Unreleased]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.12-rc.0...HEAD
[1.0.12-rc.0]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.11...id3-v1.0.12-rc.0
[1.0.11]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.10...id3-v1.0.11
[1.0.10]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.9...id3-v1.0.10
[1.0.9]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.8...id3-v1.0.9
[1.0.8]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.7...id3-v1.0.8
[1.0.7]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.6...id3-v1.0.7
[1.0.6]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.5...id3-v1.0.6
[1.0.5]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.4...id3-v1.0.5
[1.0.4]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.3...id3-v1.0.4
[1.0.3]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.2...id3-v1.0.3
[1.0.2]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.1...id3-v1.0.2
[1.0.1]: https://github.com/streaming-video-technology-alliance/common-media-library/compare/id3-v1.0.0...id3-v1.0.1
[1.0.0]: https://github.com/streaming-video-technology-alliance/common-media-library/tree/id3-v1.0.0
