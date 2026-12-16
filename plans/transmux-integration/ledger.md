# Ledger: transmux integration

The lead session is the only writer of this file. It updates a row after each merge and after each ruling. It commits a change of this file directly to `feat/transmux`. Every other change uses a pull request.

[steps.md](steps.md) defines each step.

## Recorded commits

| Item | Commit | Date |
|---|---|---|
| `feat/transmux` base on `main` | 319447003 | 2026-12-16 |
| RFC 826, `rfc/mpeg-ts-transmuxer` | d6ae9410f | 2026-12-16 |
| RFC 827, `rfc/iso-bmff-segment-writers` | fdd5e5316 | 2026-12-16 |

## Steps

States: `todo`, `in progress`, `in review`, `merged`, `done`, `blocked`. A step with no pull request ends as `done`.

| Step | State | Branch | Pull request | Merge commit | Note |
|---|---|---|---|---|---|
| R1 | done | `feat/transmux` | 826, 827 | | The branch is pushed. Both RFC pull requests have the new base (2026-12-16). |
| R2 | done | `rfc/mpeg-ts-transmuxer` | 826 | | Rulings 1 to 3 are commit d6ae9410f of RFC 826. |
| F1 | done | | | | The survey is in "Fixture sources". Ruling 8 has the decision. |
| A1 | in review | `worktree/iso-bmff-codec-config-boxes-d4b75b` | | | Head fdfa65b1a, pushed 2026-12-16. No pull request yet. Root `npm test` passed in the session. Open decisions 1 to 4 and 7. |
| A2 | todo | | | | |
| B1 | in review | `worktree/transmux-package-types-526fdb` | | | Head d76af7781, pushed 2026-12-16. No pull request yet. Root `npm test` passed in the session. Open decision 5. |
| B2 | in progress | | | | Session `transmux-readers`, started 2026-12-16. The branch starts at the head of B1. |
| B3 | todo | | | | Needs A1, B2, and open decision 6 |
| B4 | todo | | | | Needs A2 |
| B5 | todo | | | | |
| B6 | todo | | | | |
| M1 | todo | | | | |
| M2 | todo | | | | |
| M3 | todo | | | | |
| M4 | todo | | | | Human step: TV |
| M5 | todo | | | | Human step: Firefox, Safari |
| M6 | todo | | | | Human step: TV, Firefox, Safari |
| M7 | todo | | | | |
| M8 | todo | | | | |
| M9 | todo | | | | |
| R3 | todo | | | | |
| R4 | todo | | | | |
| R5 | todo | | | | Condition: iso-bmff 3.0.0 published |
| R6 | todo | | | | |

## Rulings

The maintainer ruled on each row. The words in quotation marks are the selected answer.

| Number | Date | Ruling | Answer | Applies to |
|---|---|---|---|---|
| 1 | 2026-12-16 | `createTsDemuxer` takes its own type, `TsDemuxerConfig`, with the field `codecs`. | "Own type" | RFC 826, B1 |
| 2 | 2026-12-16 | The first release writes no MP3 track in MP4. `mpegAudioCodec` works with `createTsDemuxer` only. The caller appends the frames to an `audio/mpeg` buffer. | "Demuxer only" | RFC 826, B3, B4, B5 |
| 3 | 2026-12-16 | `mpegAudioCodec` in the config of a transmuxer is a compile error. A codec for a transmuxer has its own type. | "Compile error" | RFC 826, B1 |
| 4 | 2026-12-16 | Each RFC pull request merges into `feat/transmux` at its Final Decision. A ruling is a commit on the RFC branch. | "At Final Decision" | R2, R4 |
| 5 | 2026-12-16 | The first release of `@svta/cml-transmux` has the version 0.1.0. | "0.1.0" | R6 |
| 6 | 2026-12-16 | The fixtures are `ffmpeg` files, the test files of Shaka Player, and other test files of other projects and sites, such as the HLS examples of Apple. | "ffmpeg plus Shaka files, and any other test/demo assets we can find in other projects or site" | F1, B3 |
| 7 | 2026-12-16 | The lead session commits a change of this file directly to `feat/transmux`. | "Direct commit" | This file |
| 8 | 2026-12-16 | Third-party test files are committed, with an entry in `NOTICE.md` for each source. The files of the Apple examples are included. | "All, Apple included" | B3 |

Additions of the lead that have no ruling:

- Ruling 2: a track of `mpegAudioCodec` has no `config` box, so `DemuxedTrack.config` is optional.
- Ruling 3: the type names are `DemuxCodec` and `TransmuxCodec`. A `TransmuxCodec` has the public member `container: 'mp4'`. The question dialog showed both.
- Ruling 6: step F1 lists the licence statement of each source, and the maintainer decides for each source.

## Evidence for ruling 2

| Probe | MP3 in MP4 | `audio/mpeg` |
|---|---|---|
| A Chromium 156 build of a desktop application, 2026-12-16 | Not supported: `mp3`, `mp4a.6b`, `mp4a.69`, `mp4a.40.34` | Supported |
| LG TV with webOS 22, 2026-12-11 | Not supported. The record of that probe does not list the tested codec strings. | Supported |

Both players write the `.mp3` sample entry: `mp4-generator.ts:781` of hls.js and `mp4_generator.js:385` of Shaka Player. hls.js selects an `audio/mpeg` buffer first (`mp4-remuxer.ts:402`). `AudioSampleEntryType` of `@svta/cml-iso-bmff` has no `.mp3`.

## Fixture sources

A subagent of the lead made this survey on 2026-12-16. It downloaded no media file.

| Source | Licence | Files of use | Checked by |
|---|---|---|---|
| Apple advanced example, `img_bipbop_adv_example_ts` | No licence found. The page says "This example is for testing only." | TS with H.264 video only, packed AAC, packed AC-3, packed E-AC-3 | The survey read the playlists. |
| Shaka Player, `test/test/assets` | Apache-2.0 for the repository. No origin for a file. | TS with H.264 and AAC, MP3, AC-3, E-AC-3, HEVC, ID3, B-frames, a rollover, a gap. Packed AAC, MP3, AC-3, E-AC-3. | The survey ran `ffprobe`. |
| mux.js, `test/segments` | Apache-2.0 for the repository. No origin for a file. | TS with captions (by the file name), packed AAC, a PAT and PMT in the middle of a file | The survey read the file list only. |
| videojs/http-streaming, `test/segments` | Apache-2.0 for the repository. No origin for a file. | Packed AAC and AC-3 with ID3, ID3 in TS, captions, PTS and DTS cases | The survey read the file list only. |

Facts that the lead checked:

- `captions-test.ts` of Shaka Player has 453 `GA94` marks, so the file has caption data.
- `hls-ts-h264/fileSequence0.ts` of Shaka Player has 282,376 bytes. The survey reports the same size for the first segment of the Apple example. That file has 180 `GA94` marks.
- The TS and packed audio files of Shaka Player have 44 MB in total. Step B3 selects a small set.

No source has four cases. The cases are a segment that does not start with a key frame, a changed SPS or PPS, an audio gap, and SAMPLE-AES in TS. The tests make the first three cases from `ffmpeg` files and byte edits. SAMPLE-AES is not part of the first release.

Before a download, step B3 reports each file with its URL and its size.

## Open decisions

Steps A1 and B1 and the review of A1 found these points. The RFC text states none of them.

| Number | RFC | Point | Behaviour in the code today | Ruling |
|---|---|---|---|---|
| 1 | 827 | An `esds` box with the descriptors in another order, with a byte after the last descriptor, or with a length that does not match the content | `readEsds` returns `undefined`, so the box stays a raw box | |
| 2 | 827 | An `avcC` or `esds` box that ends inside a field | `readAvcC` throws a `RangeError`, as the other readers of the package do. `readEsds` throws in some cases and returns `undefined` in others: a box that ends after the flags, and an ES_Descriptor length that passes the end of the box. | |
| 3 | 827 | The reserved bits of the `avcC` box | `writeAvcC` writes 1 in each reserved bit. `readAvcC` does not return them. | |
| 4 | 827 | The largest `decoderSpecificInfo` | `writeEsds` throws above 2^28 - 30 bytes | |
| 5 | 826 | The two code types | `StreamDefectCode` and `TransmuxErrorCode` are unions of string literals. Most packages also export a constant object with the same name. | |
| 6 | 826 | The limits of a video access unit in a PES stream | Not written yet. The RFC has no rule. Step B3 needs one. | |
| 7 | 827 | An `avcC` box with bytes after its last field | `readAvcC` returns the fields and ignores the bytes. A write of the result does not have them. `readEsds` returns `undefined` for the same case. No test has this case. | |

The questions of both RFCs are part of step R3.

## Changes of a recorded RFC commit

| Date | RFC | Old commit | New commit | Steps added |
|---|---|---|---|---|
| 2026-12-16 | 826 | 3b0b21aaf | d6ae9410f | None. No step had started. The commit has rulings 1 to 3. |
