# Ledger: transmux integration

The lead session is the only writer of this file. It updates a row after each merge and after each ruling. It commits a change of this file directly to `feat/transmux`. Every other change uses a pull request.

[steps.md](steps.md) defines each step.

## Recorded commits

| Item | Commit | Date |
|---|---|---|
| `feat/transmux` base on `main` | 319447003 | 2026-12-16 |
| RFC 826, `rfc/mpeg-ts-transmuxer` | 084fd5ba4 | 2026-12-16 |
| RFC 827, `rfc/iso-bmff-segment-writers` | c07c92d1f | 2026-12-16 |

## Steps

States: `todo`, `in progress`, `in review`, `merged`, `done`, `blocked`. A step with no pull request ends as `done`.

| Step | State | Branch | Pull request | Merge commit | Note |
|---|---|---|---|---|---|
| R1 | done | `feat/transmux` | 826, 827 | | The branch is pushed. Both RFC pull requests have the new base (2026-12-16). |
| R2 | done | Both RFC branches | 826, 827 | | Rulings 1 to 3 and 13 to 14 are in RFC 826 at 084fd5ba4. Rulings 9 to 12 are in RFC 827 at c07c92d1f. |
| F1 | done | | | | The survey is in "Fixture sources". Ruling 8 has the decision. |
| A1 | in progress | `worktree/iso-bmff-codec-config-boxes-d4b75b` | | | Head fdfa65b1a. The session adds the changes of rulings 9 to 12, then starts A2. |
| A2 | todo | | | | The contract is RFC 827 at 919ca034a, with the `pssh` input of `writeInitSegment`. |
| B1 | in progress | `worktree/transmux-package-types-526fdb` | | | Head d76af7781. The session adds the constants of ruling 13 after B2. |
| B2 | in review | `worktree/transmux-internal-readers` | | | Head 27a607c37, pushed 2026-12-16. No pull request yet. The session merges the constants of ruling 13 into this branch. Nine points for step B3 are open. |
| B3 | todo | | | | Needs A1 and B2 |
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
| 9 | 2026-12-16 | `readEsds` returns `undefined` for another descriptor order, for a byte after the last descriptor, and for a length that does not match. | "undefined for all" | RFC 827, A1 |
| 10 | 2026-12-16 | `readAvcC` returns `undefined` for bytes after its last field. | "Return undefined" | RFC 827, A1 |
| 11 | 2026-12-16 | A field that passes the end of a box throws a `RangeError`. A length that does not match returns `undefined`. The code of `readEsds` does not change. | "Keep the code, state it" | RFC 827, A1 |
| 12 | 2026-12-16 | `writeAvcC` writes 1 in each reserved bit, and `readAvcC` accepts both values. | "Accept both, write 1" | RFC 827, A1 |
| 13 | 2026-12-16 | Each code has a constant. An object collects the constants, and the type is the type of its values. | "Full repo pattern" | RFC 826, B1 |
| 14 | 2026-12-16 | A video sample starts at each access unit delimiter. If the demuxer found no access unit delimiter since the last reset, a sample starts at each PES packet. The sample has the PTS and the DTS of that PES packet. | "AUD, else PES packet" | RFC 826, B3 |

Additions of the lead that have no ruling:

- Ruling 2: a track of `mpegAudioCodec` has no `config` box, so `DemuxedTrack.config` is optional.
- Ruling 3: the type names are `DemuxCodec` and `TransmuxCodec`. A `TransmuxCodec` has the public member `container: 'mp4'`. The question dialog showed both.
- Ruling 6: step F1 lists the licence statement of each source, and the maintainer decides for each source.
- Ruling 13: the names of the constants are `STREAM_DEFECT_CODE_` and `TRANSMUX_ERROR_CODE_` plus the code, after the pattern of `libs/error-codes`.
- The largest `decoderSpecificInfo` of `writeEsds` has 2^28 - 30 bytes. That number follows from rules 4 and 7 of the `esds` box, so it had no question.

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

## Evidence for rulings 9 to 12

The lead read 267 local MP4 files with the build of step A1 on 2026-12-16.

| Count | Fact |
|---|---|
| 16 | Different `esds` boxes. Each one reads as an `EsdBox`. |
| 27 | Different `avcC` boxes. None has bytes after its last field, and none ends inside a field. |
| 8 | `avcC` boxes with a High profile and no last four fields |
| 1 | `avcC` box with a reserved bit of 0 |

## Check of step B2

The lead compared the two audio readers of commit 27a607c37 with `ffprobe` on 30 files. The frame count, the sample rate, the channel count, and the byte total are equal for each file.

| Files | Content |
|---|---|
| 9 | MP3 from `ffmpeg`: MPEG-1, MPEG-2, and MPEG-2.5 sample rates, 8 to 320 kbit/s |
| 4 | MPEG audio layer 2 from `ffmpeg` |
| 8 | ADTS AAC from `ffmpeg`: 8 sample rates, 1, 2, and 6 channels |
| 9 | Packed AAC and packed MP3 of Shaka Player |

No file has MPEG audio layer 1. The B2 session wrote the TS and PES readers from Wikipedia pages and the audio tables with no document. No reader names a clause of ISO/IEC 13818-1, 14496-3, or 11172-3.

## Open decisions

One point of the A1 review has no ruling: the error message of `avcC` rule 5 names `chromaFormat` and does not name the profile.

Step B2 reported these points for step B3. The RFC text states none of them.

| Number | Point | Behaviour of the readers today |
|---|---|---|
| 1 | The readers keep views of the input between calls. The RFC does not say that the caller must not change a buffer after `push`. | Views of a partial packet and of a partial PES payload |
| 2 | Invalid input with no code: an invalid adaptation field, a PES packet that the input cuts short, a PES packet with no start code prefix, an invalid SPS | A flag or `undefined`. No defect and no error. |
| 3 | A repeated continuity counter on a packet with a payload | An error value for `CONTINUITY_ERROR`, as in hls.js |
| 4 | The PSI reader does not check the CRC_32 and reads one section for each packet | No report |
| 5 | A payload before the first PES packet start, such as a segment that starts inside a PES packet | Skipped with no report |
| 6 | Audio: a free format MP3 frame, lost sync, an ADTS frame with more than one raw data block, `channel_configuration` 0, an ID3 tag between frames | The first two and the last throw `INVALID_AUDIO_HEADER`. The others give one frame. |
| 7 | H.264: no pixel aspect ratio, no range check of the width and the height, profiles 134, 135, and 139 not in the list for the chroma format | Not read |
| 8 | Contract rule 3: where the demuxer keeps the packets before the PMT | Not written. A choice of step B3. |
| 9 | Contract rule 7 for a difference of exactly 2^32 | No change of the timestamp |

The questions of both RFCs are part of step R3.

## Changes of a recorded RFC commit

| Date | RFC | Old commit | New commit | Steps added |
|---|---|---|---|---|
| 2026-12-16 | 826 | 3b0b21aaf | d6ae9410f | None. No step had started. The commit has rulings 1 to 3. |
| 2026-12-16 | 827 | fdd5e5316 | 919ca034a | None. The maintainer added the `pssh` input of `writeInitSegment` and dash.js as a caller. Step A2 had not started. |
| 2026-12-16 | 827 | 919ca034a | c07c92d1f | None. The commit has rulings 9 to 12. The A1 session has the changes. |
| 2026-12-16 | 826 | d6ae9410f | 084fd5ba4 | None. The commit has rulings 13 and 14. The B1 session has the change of ruling 13. |
