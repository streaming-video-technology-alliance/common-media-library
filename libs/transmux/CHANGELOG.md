# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Added

- The package `@svta/cml-transmux`, with the public types of the demuxer and the transmuxers.
- The `TransmuxError` class, with a `code` of the type `TransmuxErrorCode`.
- A constant for each defect code and each error code, such as `STREAM_DEFECT_CODE_AUDIO_GAP`. The objects `StreamDefectCode` and `TransmuxErrorCode` collect the constants.
- The defect codes `INVALID_ADAPTATION_FIELD`, `INVALID_PES_PACKET`, `PARTIAL_PES_PACKET`, `PARTIAL_PACKET`, and `SCRAMBLED_PACKET`, and the error code `UNSUPPORTED_AUDIO_FORMAT`.
- The `hSpacing` and `vSpacing` fields of `DemuxedTrack`, with the pixel aspect ratio of the SPS.
- The `createTsDemuxer` function. It reads the samples of MPEG-2 TS segments, and the result lists each defect of the stream.
- The `avcCodec` constant, the video codec for H.264. A track of this codec has an `avcC` box as its `config`.
- The `aacCodec` constant, the audio codec for AAC in ADTS frames. A track of this codec has an `esds` box as its `config`.
- The `mpegAudioCodec` constant, the audio codec for MP3. The codec works with `createTsDemuxer` only, and a track of this codec has no `config`.
- The `metadata` of a demuxer result has the payload of each PES packet of the ID3 stream, with its PTS. The ID3 stream is the first stream of the PMT with the `stream_type` 0x15.
- A demuxer result can have two tracks of one type. An audio format change inside one input ends the track and starts a new track.
