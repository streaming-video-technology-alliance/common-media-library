# Requirements: MPEG-2 TS transmuxer package

Status: draft for review. This file is a working artifact. Delete it before the RFC pull request merges.

## Purpose

A new CML package converts HLS segments in MPEG-2 Transport Stream format into fragmented MP4. A player appends the result to a `SourceBuffer` of Media Source Extensions (MSE). The package also converts HLS packed audio segments.

The research that supports each requirement is in [research.md](research.md).

## Who needs the package

| Adopter | State today | Source |
|---|---|---|
| Video.js 10 (`packages/spf`) | Removes every TS rendition before selection. The engine has no TS pipeline. | `packages/spf/src/media/dom/capabilities.ts:48-53`, commit `fdeaafa85` |
| A new player, or a player without a transmuxer | Must copy the hls.js code or depend on mux.js | [research.md](research.md#standalone-libraries) |
| hls.js | Has a transmuxer of about 7,000 lines inside the player | [research.md](research.md#hlsjs) |
| Shaka Player | Has a transmuxer of about 6,900 lines inside the player | [research.md](research.md#shaka-player) |

Current desktop Chromium accepts TS with H.264 and AAC in MSE. Firefox does not. The need for the package is therefore smaller on Chromium than on other browsers. See [research.md](research.md#platform-support).

hls.js and Shaka Player are possible later adopters. They are not the first adopters, because each has a working transmuxer.

The first adopter is a player engine for smart TVs and desktop browsers (decision of 2026-12-11). [Constraints from the first adopter](#constraints-from-the-first-adopter) lists what that engine needs.

## Terms

- **TS segment**: an HLS Media Segment in MPEG-2 Transport Stream format. RFC 8216, section 3.2.
- **Packed audio segment**: an HLS Media Segment of audio frames with an ID3 timestamp tag. RFC 8216, section 3.4.
- **Sample**: one video access unit or one audio frame, with its timestamps.
- **Repair**: a change to a timestamp or to the sample list that hides a defect of the stream.

## Functional requirements

### Input

| ID | Requirement |
|---|---|
| F1 | Read a TS segment with 188-byte packets and one program, with PAT and PMT (ISO/IEC 13818-1). |
| F2 | Accept the input as one whole segment or as chunks of any size. A chunk can end inside a packet, inside a PES packet, or inside a frame. |
| F3 | Keep a partial PES packet, a partial audio frame, and the last parameter sets between calls. The caller clears this state with one call. |
| F4 | Read a packed audio segment. Take the first timestamp from the ID3 PRIV frame `com.apple.streaming.transportStreamTimestamp`. |
| F5 | Read a PMT that arrives after the first media packet. |

### Codecs

Each codec is a separate export. An adopter that imports only H.264 and AAC receives no HEVC code.

| ID | Codec | TS `stream_type` | Packed audio | Release |
|---|---|---|---|---|
| C1 | H.264 | 0x1b | no | First |
| C2 | AAC with ADTS | 0x0f | yes | First |
| C3 | MPEG-1 and MPEG-2 audio (MP3) | 0x03, 0x04 | no conversion | First, demuxer only |
| C4 | ID3 timed metadata | 0x15 | not applicable | First |
| C5 | HEVC | 0x24 | no | Second |
| C6 | AC-3 | 0x81 | yes | Second |
| C7 | E-AC-3 | 0x87 | yes | Second |

The owner of the first adopter requires C1 to C7 (answer of 2026-12-11). The [production sample](#production-sample) contains C1, C2, and C4 only. The first release therefore has C1 to C4. The second release has C5 to C7, and it needs a production sample of each codec for its tests.

The first release needs the codec interface that C5 to C7 use. The second release adds a codec with no change to the public types.

### Output

| ID | Requirement |
|---|---|
| O1 | Write fragmented MP4 that conforms to ISO/IEC 14496-12 and to the ISO BMFF byte stream format of MSE. |
| O2 | Return every track from one pass over the input. A segment with audio and video needs one call, not one call for each track. |
| O3 | Return one initialization segment for each track. Return it again only when the codec configuration changes. |
| O4 | Return the tracks as separate byte arrays, for one `SourceBuffer` each. |
| O5 | Return the timed metadata samples (ID3) with their timestamps. `@svta/cml-id3` decodes them. |
| O6 | Keep the SEI NAL units in the video samples. `extractCta608DataFromSample` of `@svta/cml-608` then reads the caption bytes of each sample of the output. The caller finds each sample with the `tfhd` and `trun` boxes, and sorts the caption bytes by PTS. The package contains no caption code. |
| O7 | Return the start times and the end times of each track. An end time includes the duration of a sample. The caller uses them for `timestampOffset`. |
| O8 | Write boxes with the writers of `@svta/cml-iso-bmff`. The package contains no second box writer. |

### Timestamps

| ID | Requirement |
|---|---|
| T1 | Extend 33-bit PTS and DTS values past a rollover. The caller reports a discontinuity, and the package then starts a new timeline. |
| T2 | Write the extended stream time to `tfdt`. Do not move the timeline to zero. |
| T3 | Use 90000 as the timescale of a video track and the sample rate as the timescale of an audio track. |
| T4 | Take the duration of an audio sample from the codec frame size. Take the duration of a video sample from the DTS of the next sample. |
| T5 | Document the one estimate: at the end of the input, the last video sample takes the duration of the sample before it. |
| T6 | Accept an expected time at a reset. The TS transmuxer and the packed audio transmuxer of one stream then choose the same multiple of 2^33. A live channel passes a rollover every 26.5 hours. |

### Encryption

| ID | Requirement | Release |
|---|---|---|
| E1 | The caller decrypts an `AES-128` segment before the call. The README shows this step with the Web Crypto API. | First |
| E2 | SAMPLE-AES. The owner of the first adopter requires it (answer of 2026-12-11). No sample exists yet. The design depends on the key format. The package can decrypt samples only with an `identity` key. | Own RFC section, after a sample |

### Stream defects

| ID | Requirement |
|---|---|
| D1 | The default does no repair. The result reports each defect of the stream. |
| D2 | Report each defect in the result, with a code and a position. Defects include an audio gap, an audio overlap, a continuity counter error, and a segment that does not start with a key frame. |
| D3 | Each repair is a separate export that the adopter enables. No repair runs from a user agent check. |
| D4 | Expose the samples between the read step and the write step. An adopter can then apply its own repair. |
| D5 | Throw an error with a code when the specification defines no output. Examples are a lost sync byte, a missing PAT or PMT, and an invalid ADTS header. A DTS that does not increase is another example. |

### Not in scope

- Decryption of a whole segment (AES-128). See E1.
- Trick play from an I-frame playlist, where the input is a byte range of a TS segment.
- MPEG-2 video, LATM AAC, DTS, Opus, and AV1 in TS.
- More than one program, more than one video PID, and packets of 192 or 204 bytes.
- FLV, and MPEG-TS over WebSocket or HTTP as a live transport.
- A Worker wrapper. The functions run in a Worker that the adopter creates.
- Decoding of captions and of ID3 frames. `@svta/cml-608` and `@svta/cml-id3` do that work.

## Quality requirements

| ID | Requirement | Check |
|---|---|---|
| Q1 | No dependency outside CML. No DOM API. The code runs in a window, a Worker, and Node. | Package manifest, tests in Node |
| Q2 | Copy each payload byte at most two times: one time into the PES packet and one time into the `mdat` box. | Review, allocation count in the benchmark |
| Q3 | Convert a segment at least as fast as hls.js and mux.js. Measure on Node, on Chrome 53, and on an LG webOS TV. | Benchmark with shared inputs |
| Q4 | Measure the bundle size of each codec and of each repair. Record the sizes in the RFC and add a size check. | Bundle probe with Rollup and tsdown |
| Q5 | Every allocated result has the type `Uint8Array<ArrayBuffer>`, so the caller can transfer it from a Worker. | Type test |
| Q6 | No log output. Defects go to the result, and errors go to the caller. | Lint rule, review |
| Q7 | Every public export has a test and a TSDoc example. The README has a `## When to use` section. | Root `npm test` |
| Q8 | Each rule in the code names its clause in ISO/IEC 13818-1, RFC 8216, ISO/IEC 14496-12, 14496-15, 14496-3, or ETSI TS 102 366. | Review |
| Q9 | Use no API that Chrome 53 lacks and a polyfill cannot add. `BigInt` is such an API. Pass every 64-bit value to the box writers as a `number`. | Lint rule, test in Chrome 53 |
| Q10 | Report the longest main thread task for one segment on the TV. A caller can divide the work with `push` and chunks. | Benchmark on the TV |

Q3 and Q4 need a trial build. The RFC records the numbers before the Final Decision.

## Constraints from the first adopter

The engine was read on 2026-12-11. Each row is a fact of its code or of its written rules.

| Fact | Effect on the package |
|---|---|
| The minimum browser is Chrome 53 (LG webOS 4 and Samsung Tizen 4). The release build converts the syntax. | Q9 |
| The engine does not run in a Worker. | The package runs on the main thread of a TV. Q3 and Q10 use a TV. |
| The engine accepts a design by a measurement on a TV, not on a desktop computer. | Q3 and Q10 |
| The engine rejects a media playlist with no `EXT-X-MAP` tag. | O3 supplies the initialization segment. The engine must change its playlist parser. |
| The engine rejects HLS with audio and video in one segment. | O2 and O4 supply two tracks from one segment. The engine must change its loader. |
| The engine computes the offset of a track from `mdhd` and `tfdt`. | T2 and T3 fit with no change. |
| The engine reads timed metadata from `emsg` with `getId3Frames`. | O5 fits. |
| The engine uses `@svta/cml-iso-bmff` 1.0.7. | The new package needs version 3. The engine must move two major versions. |
| HLS in TS format is a production stream that the engine must play (statement of the owner, 2026-12-11). | See [Production sample](#production-sample). |

## Production sample

The playlists of one live stream of the first adopter were read on 2026-12-11. The segments are encrypted, so nobody read their content.

| Property | Value | Requirement |
|---|---|---|
| Playlist | HLS version 4, live, 473 segments of about 6 s, `EXT-X-INDEPENDENT-SEGMENTS` | T1, T6 |
| Video | H.264 High profile, 480x270 to 1920x1080, up to 59.94 frames per second. TS segments with video only. | C1 |
| Audio | One separate rendition, AAC-LC stereo, packed audio segments (`.aac`) | C2, F4 |
| Encryption | `AES-128` with `KEYFORMAT="identity"` and an explicit IV | E1 |
| `EXT-X-MAP` | None | O3 |
| Captions | `CLOSED-CAPTIONS=NONE` | O6 has no sample |
| Ads | Server-side ad insertion. The player requests a list of ID3 events from the ad service. The segments may also contain ID3. | C4, O5 |
| Discontinuities | None in the playlist at the time of the read. One SCTE-35 tag. | No sample of a join |
| I-frame playlist | Present | Not in scope |

Effects on the design:

- The stream needs two transmuxers: one for the TS video and one for the packed audio. Both must put their timestamps on one timeline. T6 exists for this case.
- The stream does not use O2 (audio and video in one TS segment). The tests need another stream for O2.

### Second production sample

The playlists and three segments of a second production live stream were read on 2026-12-15. The segments are not encrypted.

| Property | Value | Requirement |
|---|---|---|
| Playlist | HLS version 5, live, segments of 4.004 s, `EXT-X-INDEPENDENT-SEGMENTS`, no `EXT-X-MAP` | O3 |
| Container | One TS segment with H.264, ADTS AAC, and ID3. Each segment has a PAT and a PMT. | O2, O5 |
| First video sample | AUD, SPS, PPS, SEI, and IDR NAL units | C1 |
| Captions | `CLOSED-CAPTIONS` with `INSTREAM-ID="CC1"`. Each of the 120 video frames of a segment has a SEI message with CEA-608 bytes. | O6 |
| Frame order | 116 of 120 PES packets have a DTS. The caption bytes are in decode order. | O6 |

Effects on the design:

- The stream is a sample for O2 and for O6.
- The text of field 1 is correct only after a sort of the caption bytes by PTS.
- Field 2 and the CEA-708 bytes are present. Nobody decoded them.
- The first release (C1 to C4, E1) covers this stream.

## Work in other packages

| Package | Work |
|---|---|
| `@svta/cml-iso-bmff` | Has no segment writer and no writer for `avcC`, `hvcC`, `esds`, `dac3`, `dec3`, `btrt`, or `pasp`. A separate RFC adds the segment writers, and readers and writers for `avcC` and `esds`. The first release of the new package waits for that release. |
| `@svta/cml-id3` | No change. `getId3Timestamp` reads the PRIV timestamp. |
| `@svta/cml-608` | No change, if O6 holds for the samples that the new package writes. A test proves it. |
| `@svta/cml-mse` | Empty and not published. Not used. |

## Decisions of 2026-12-11

The maintainer decided these points. The RFC has the reasons.

| Point | Decision |
|---|---|
| Repair policy | The first release reports defects and repairs nothing. |
| Thrown errors | A DTS that does not increase throws. A PTS before its DTS is a defect, and the `trun` box holds a negative offset. |
| Codec configuration boxes | `@svta/cml-iso-bmff` gains exported readers and writers. |
| Segment writers | `@svta/cml-iso-bmff` gains them. The new package has the demuxer, the codec parsers, and the two transmuxers. |
| H.264 sample entry | `avc1`. A parameter set equal to a set of the last `init` is in `avcC` only. A changed set stays in its sample (revised 2026-12-15). |
| Call form | `flush(data?)` |
| Reset form | `reset(expectedTime?)`, and one reset function |
| Package name | `@svta/cml-transmux` |

## Decisions of 2026-12-15

The maintainer decided these points after a review of the RFC. The RFC has the reasons.

| Point | Decision |
|---|---|
| Audio sample time | Each audio sample has the frame size as its duration. A gap or an overlap of one frame or more is a defect. |
| Video sample before its parameter sets | The sample is absent, with a defect. No error. |
| Unit of time | Every PTS and DTS of the API is in 90 kHz units. |
| Captions | The package has no caption code. The RFC has an example that reads the caption bytes from the output. |
| Demuxer result | `config` is an `IsoRawBox`. The RFC has an example that passes the result to the segment writers. |
| Range of a track | `startPts` is the lowest PTS. An end time includes the duration of a sample. |
| Packed audio codec | The codec type has a media type. A video codec is a compile error. |
| Equal video DTS | An error, by clause 8.6.1.1 of ISO/IEC 14496-12:2026. |
| Value outside the range of a field | A `TransmuxError` with the code `VALUE_OUT_OF_RANGE`. No error of `@svta/cml-iso-bmff` reaches the caller. |

## Decisions of 2026-12-16

| Point | Decision |
|---|---|
| TS playlist with `EXT-X-MAP` | Not supported in the first release. A segment with no PAT and no PMT is an error. |
| Parameter sets in the demuxer result | The demuxer removes no parameter set. Only the transmuxer removes a set. |
| Fraction of a 90 kHz unit | An audio end time and the `duration` of an audio defect can have a fraction. No rounding. |
| Parameter type of `createTsDemuxer` | Its own type, `TsDemuxerConfig`, with the field `codecs`. |
| MP3 output | The first release writes no MP3 track in MP4. `mpegAudioCodec` is a codec for the demuxer only. |
| `mpegAudioCodec` in a transmuxer | A compile error. A codec for a transmuxer has its own type. |
| Constants for the codes | One constant for each code, an object that collects them, and the type of the values. |
| Start of a video sample | At each access unit delimiter. With no access unit delimiter since the last reset, at each PES packet. |
| Change of an input buffer | The caller must not change a buffer of `push` before the next `flush` or `reset` returns. |
| Invalid adaptation field | The defect `INVALID_ADAPTATION_FIELD`. The packet is absent. |
| PES packet with no start code prefix | The defect `INVALID_PES_PACKET`. The PES packet is absent. |
| Partial PES packet at the start or at `flush` | The defect `PARTIAL_PES_PACKET`. The bytes are absent. |
| Duplicate packet | The demuxer removes one duplicate of a packet, with no report. Every other counter difference is a `CONTINUITY_ERROR`. |
| Valid audio that the package cannot convert | The error `UNSUPPORTED_AUDIO_FORMAT`. |
| Pixel aspect ratio | The demuxer reads the ratio of the SPS. The transmuxer writes a `pasp` box if the ratio is not 1:1. |

The LG TV with webOS 22 does not accept `video/mp2t` in MSE. See `research.md`.

## Open decisions

1. **Samples for the second release.** No sample exists for AC-3, E-AC-3, HEVC, MP3, SAMPLE-AES, an on-demand stream, or an ad join. Which production streams have them, and which key format do the SAMPLE-AES streams use?
2. **TS parser of the other target TVs.** Do Tizen and a TV with Chrome 53 accept `video/mp2t` in MSE? Nobody tested it.
3. **Codec list of the first release.** HEVC and AC-3 in TS are in the full build of hls.js only, behind a build flag.
4. **Packed AAC without conversion.** The tested TV played packed AAC from an `audio/aac` buffer. Does the first release need the packed audio transmuxer?
