# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- The package `@svta/cml-transmux`, with the public types of the demuxer and the transmuxers.
- The `TransmuxError` class, with a `code` of the type `TransmuxErrorCode`.
- A constant for each defect code and each error code, such as `STREAM_DEFECT_CODE_AUDIO_GAP`. The objects `StreamDefectCode` and `TransmuxErrorCode` collect the constants.
