# Research: MPEG-2 TS transmuxers in JavaScript

Date: 2026-12-11. This file is a working artifact. Delete it before the RFC pull request merges.

Three studies produced this file: a read of the hls.js code, a read of the Shaka Player code, and a survey of other libraries. A statement marked "inference" is a conclusion from the code, not a tested fact.

## Platform support

A probe page ran in three desktop browsers on 2026-12-11.

| `MediaSource.isTypeSupported` | Chrome 159 | Edge 159 | Firefox 162 |
|---|---|---|---|
| `video/mp2t` with `avc1.42E01E,mp4a.40.2` | true | true | false |
| `video/mp2t` with `mp4a.69` (MP3) | true | true | false |
| `video/mp2t` with `hvc1` or `ac-3` | false | false | false |
| `audio/aac`, `audio/mpeg` | true | true | false |
| `MediaSource.canConstructInDedicatedWorker` | true | true | absent |

- A Chromium 156 build accepted one public H.264 and AAC segment in a `video/mp2t` `SourceBuffer`. The append produced a buffered range and a video width.
- The Chromium build file `media/media_options.gni` enables the TS parser of MSE when the HLS demuxer is enabled. The parser accepts H.264, AAC, and MP3 only.
- Shaka Player rejects `video/mp2t` in every browser. Its comment says that TS content does not work in browsers in general (`lib/polyfill/mediasource.js`, issues 4955, 5278, 6334).
- Video.js 10 treats the Chromium answer as wrong and reports that an append produces no buffered range (`packages/spf/src/media/dom/capabilities.ts:52-53`). The one append test above did not show that result.
- Not tested: Safari, Tizen, Chromecast, a TV with Chrome 53, and the old Edge.
- A second probe ran on an LG TV with webOS 22 (Chrome 87) on 2026-12-11. A script evaluated the tests in a page of an installed app, through the inspector.
  - `isTypeSupported` is false for every `video/mp2t` type: no codecs, H.264, AAC, MP3, AC-3, E-AC-3, and HEVC. `addSourceBuffer` threw `NotSupportedError` for each of five TS files.
  - `audio/aac` and `audio/mpeg` are true. `audio/ac3` and `audio/eac3` are false.
  - One packed AAC segment in an `audio/aac` buffer gave a buffered range of 0 to 9.985 s. Playback advanced 1.86 s in 2.5 s.
  - In MP4, `avc1`, `avc3`, `hvc1`, `hev1`, `mp4a.40.2`, `ac-3`, and `ec-3` are true. `mp3` and `mp4a.69` are false.
  - The TS and packed audio files are test assets of Shaka Player (`test/test/assets`).
- MSE in a Worker exists in Chrome and Edge from version 108. Firefox does not have it. The package must therefore also run on the main thread.
- WebCodecs decodes access units and does not read a container. A TS reader can feed WebCodecs without the MP4 step, but the player loses EME and the buffer of the `video` element.

Conclusion: a transmuxer is still necessary for Firefox, for the tested TV, and for HEVC and AC-3 in TS. It is also necessary for a player that does not use the TS parser of Chromium. For H.264 with AAC on a current Chromium, the browser can read TS without a transmuxer.

## hls.js

Commit `cd338d2fa` of 2026-10-12. Paths are under `src/`.

| Topic | Finding |
|---|---|
| Stages | `TransmuxerInterface` → optional Worker → `Transmuxer` → demuxer → `MP4Remuxer` → `MP4` generator (`demux/transmuxer.ts:41-50`) |
| Size | 6,954 lines for the main path. `tsdemuxer.ts`, `mp4-remuxer.ts`, and `mp4-generator.ts` have about 1,300 lines each. |
| Input | A whole segment by default (`config.progressive` is false). Chunks of any size in progressive mode (`tsdemuxer.ts:269-294`). |
| TS stream types | 0x0f, 0x1b, 0x03, 0x04, 0x15, 0x24, 0x81, and 0x06 with a descriptor. E-AC-3 raises an error (`tsdemuxer.ts:953-1101`). |
| Build flag | `__USE_M2TS_ADVANCED_CODECS__` removes HEVC and AC-3 from the light build. |
| State between calls | Partial PES packets, a split AAC frame, a split NAL unit, the next expected timestamp of each track |
| Timestamps | The `tfdt` box holds the extended stream time. The caller sets `timestampOffset` to the negative initial PTS. Video uses 90000 and audio uses the sample rate. |
| Rollover | `normalizePts` adds or subtracts 2^33 until the value is near a reference time (`mp4-remuxer.ts:1215-1236`). |
| Copies | PES assembly, then one `mdat` allocation. The controller then joins `moof` and `mdat` in a third copy. |
| Encryption | Decrypts a whole segment inside `push`. SAMPLE-AES covers H.264 and AAC only (`sample-aes.ts`). |
| Captions | Returns the raw bytes of SEI payload types 4 and 5. Decoding is outside the transmuxer. |
| MP4 boxes | Byte literals with fixed values: compressor name, `btrt` values, a 16-bit sample rate (`mp4-generator.ts`). |

### Corrective behaviours

`remuxVideo` and `remuxAudio` in `remux/mp4-remuxer.ts` contain 19 behaviours. Five depend on the user agent.

| # | Track | Behaviour | Option |
|---|---|---|---|
| 1 | Video | Sorts the samples when a DTS goes backward | none |
| 2 | Video | Moves the first DTS back to close a hole between contiguous segments | none |
| 3 | Video | Shifts the first samples forward on an overlap. Always on Chrome. | none |
| 4 | Video | Chrome: treats a segment within 15000 ticks of the expected DTS as contiguous | none |
| 5 | Video | Replaces a backward DTS with the running value | none |
| 6 | Video | Gives the last sample the previous duration or the average | none |
| 7 | Video | Extends the last frame when the audio ends later | `stretchShortVideoTrack` |
| 8 | Video | Chrome: pads a composition offset that is one tick short | none |
| 9 | Video | Chrome before 70: marks the first sample as a sync sample | none |
| 10 | Video | Safari: writes durations from the PTS when the DTS steps are irregular | none |
| 11 | Video | Removes the samples before the first key frame after a jump | `forceKeyFrameOnDiscontinuity` |
| 12 | Video | Writes a new initialization segment when the size changes | none |
| 13 | Video | Sets PTS to DTS when the difference exceeds 60 s | none |
| 14 | Audio | Removes samples with a negative PTS after a jump | none |
| 15 | Audio | Chooses the start time from the video offset | none |
| 16 | Audio | Inserts silent AAC frames in a gap of less than 10 s | `maxAudioFramesDrift` |
| 17 | Audio | Moves the timeline at an AAC overlap. The comment says "drop", and the code drops nothing. | none |
| 18 | Audio | Rewrites every AAC timestamp to a step of 1024 samples | none |
| 19 | Audio | Adds explicit SBR signalling to implicit HE-AAC | none |

MP3 and AC-3 get no gap handling. Most behaviours log a warning and return no count to the caller.

### Errors

- A packet without the sync byte raises one non-fatal error for each call. The code does not search for the next sync byte.
- The code ignores continuity counter errors by default.
- The PAT reader uses the first program only. PSI has no CRC check.
- A missing key frame produces a warning only.

## Shaka Player

Commit `2ed47645f` of 2026-08-25.

| Topic | Finding |
|---|---|
| Stages | `TsParser.parse` → one function for each codec → `Mp4Generator` (`lib/transmuxer/ts_transmuxer.js:211-277`) |
| Size | 6,922 lines for the main path |
| Input | One whole segment for each call. No chunk input. |
| Output | One track for each call. A segment with audio and video goes through the parser two times. With captions and the timestamp probe, the code reads the segment five times. |
| TS stream types | 0x1b, 0x24, 0x0f, 0x11, 0x03, 0x04, 0x81, 0x84, 0x87, 0x15, and 0x06 with a descriptor (`lib/util/ts_parser.js:288-443`) |
| State between calls | PIDs, codecs, and the rollover reference. No partial PES packet and no parameter sets. |
| Initialization segment | Returned as a separate value, and only when it differs from the last one (`base_transmuxer.js:99-108`) |
| Timestamps | The `tfdt` box holds the first DTS of the stream. `MediaSourceEngine` sets `timestampOffset` from a second parser. |
| Rollover | Extends PTS against DTS, then against the previous PES. A seek of more than about 13 hours breaks the method, by its own comment (`ts_parser.js:1422-1423`). |
| Encryption | The caller decrypts a whole segment. The HLS parser rejects SAMPLE-AES in TS. |
| Errors | One public code, `TRANSMUXING_FAILED` (3018). No check of the continuity counter. |
| History | Replaced mux.js in 4.4.0 and 4.5.0 (2023). No commit message gives the reason. |

Shaka Player contains seven corrective behaviours. None changes a timestamp between segments.

- Joins an AAC frame that two PES packets share.
- Writes silent AAC frames for a segment with no audio PES.
- Searches byte by byte for the next AC-3, E-AC-3, or MP3 frame.
- Joins a PES packet that repeats the timestamps of the previous one.
- Groups H.264 NAL units by the access unit delimiter.
- Gives the last sample the previous duration.
- Returns an empty buffer for a segment with no video frame.

Shaka Player does not fill an audio gap, sort by DTS, clamp a PTS, or remove the frames before a key frame. A video segment without parameter sets fails. A negative DTS step is written as a wrapped 32-bit value (`ts_transmuxer.js:829`).

## Standalone libraries

| Library | Licence | Last release | Input → output | Codecs from TS | API | Use in parts |
|---|---|---|---|---|---|---|
| mux.js | Apache-2.0 | 7.1.1, 2026-10-29 | TS, ADTS → fMP4 | H.264, AAC | Stream classes with events | Deep imports, no `exports` field |
| mpegts.js | Apache-2.0 | 1.8.2, 2026-08-14 | TS, FLV → fMP4 → MSE | H.264, H.265, AV1, AAC, MP3, AC-3, E-AC-3, Opus | Player only | No |
| vinyl-transmux | Apache-2.0 | 5.0.0, 2026-11-16 | TS, ADTS → fMP4 | H.264, AAC | `transmux(bytes)`, Rust in WASM | One WASM file |
| mediabunny | MPL-2.0 | 1.66.7, 2026-12-10 | TS, MP4, others → MP4, fMP4 | H.264, HEVC, AAC, MP3, AC-3, E-AC-3, DTS | `Input`, `Output`, `Conversion` | Yes, by format |
| mp4box.js | BSD-3-Clause | 2.6.0, 2026-11-20 | MP4 only | none | Callbacks | No TS input |
| ffmpeg.wasm | GPL-2.0-or-later core | 0.12.15, 2025-01-07 | Any | Any | Command line in a Worker | No. The core is 32.2 MB. |
| libav.js | LGPL-2.1 | 6.11.9, 2026-11-16 | Configurable | Configurable | Promise wrappers | Custom builds |

- **mux.js** has 52 open issues. Its stream type list has 0x1b, 0x0f, and 0x15 only. The package includes caption and ID3 code in the transmuxer. The minified bundle is 118 kB. The npm `latest` tag is 6.3.0 of 2023.
- **Video.js VHS** runs mux.js in a Worker.
- **Video.js 10** has no transmuxer. Its design notes put MPEG-TS outside the near-term scope.
- **mpegts.js** is a live player. Its demuxer and remuxer are internal.
- **vinyl-transmux** is the closest in shape to the planned package. It has no HEVC, no AC-3, and no captions. Its documents do not state a gap policy.
- **mediabunny** is a file conversion toolkit. Its documents do not describe output for MSE one segment at a time.
- The survey found no public description of the transmuxers in Bitmovin, THEOplayer, or JW Player.

## Specifications

| Document | Parts for the package | Read for this file |
|---|---|---|
| RFC 8216 | 3.2 TS segments, 3.4 packed audio, 4.3.2.3 discontinuity, 4.3.2.4 keys | yes |
| draft-pantos-hls-rfc8216bis-22 | 3.1.1, 3.1.3, 4.4.4.3, 4.4.4.4 | yes |
| W3C MSE Byte Stream Format Registry | `video/mp4`, `video/mp2t`, `audio/aac`, `audio/mpeg` | yes |
| ISO/IEC 13818-1 | Packet, adaptation field, PES, PSI, `stream_type` table | no |
| ISO/IEC 14496-12 | Movie fragments: `tfhd`, `tfdt`, `trun` | no |
| ISO/IEC 14496-15 | `avcC`, `hvcC`, sample entries `avc1` and `avc3` | no |
| ISO/IEC 14496-3 | AudioSpecificConfig, ADTS | no |
| ETSI TS 102 366 | `dac3`, `dec3`, TS carriage | no |
| Apple "Timed Metadata for HTTP Live Streaming" | ID3 in PES, stream type 0x15 | no |

The RFC must cite a clause only after someone reads that clause.

## Findings for the design

Copy:

1. Views over the input until one allocation for `moof` and `mdat` (both players).
2. A separate initialization segment that the result contains only after a change (Shaka Player).
3. The sample rate as the audio timescale, so durations are whole numbers (both players).
4. State for a partial PES packet, a split AAC frame, and a split NAL unit (hls.js).
5. Two different resets: one for a jump in position and one for a discontinuity (hls.js).
6. A probe that reads the first timestamp from PES headers only (Shaka Player).

Avoid:

1. User agent checks inside the remuxer (hls.js, five places).
2. Player types in the signatures (`Fragment`, `HlsConfig`, `shaka.extern.Stream`).
3. One output track for each call (Shaka Player).
4. Track objects that two stages change (hls.js).
5. One generic error code (Shaka Player).
6. Changes to timestamps that the result does not report (hls.js).
7. A box generator with byte literals. `@svta/cml-iso-bmff` has the writers.
8. Encryption boxes in the initialization segment without `senc`, `saiz`, and `saio` (Shaka Player).

No surveyed library has all of these properties:

- One import for each codec.
- A typed API with no player types.
- Caption and ID3 handling outside the transmuxer.
- A written rule for discontinuity, rollover, and audio gaps.
- Defect reports in the result.
