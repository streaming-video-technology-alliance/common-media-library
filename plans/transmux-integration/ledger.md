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
| F1 | in progress | | | | Survey of public test files, started 2026-12-16. The maintainer decides for each source. |
| A1 | in progress | | | | Session `iso-bmff-a1`, started 2026-12-16 |
| A2 | todo | | | | |
| B1 | in progress | | | | Session `transmux-readers`, started 2026-12-16 |
| B2 | todo | | | | |
| B3 | todo | | | | Needs A1 and F1 |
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

## Open decisions

None. The questions of both RFCs are part of step R3.

## Changes of a recorded RFC commit

| Date | RFC | Old commit | New commit | Steps added |
|---|---|---|---|---|
| 2026-12-16 | 826 | 3b0b21aaf | d6ae9410f | None. No step had started. The commit has rulings 1 to 3. |
