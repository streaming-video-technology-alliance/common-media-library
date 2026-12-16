# Ledger: transmux integration

The lead session is the only writer of this file. It updates a row after each merge and after each ruling. It commits a change of this file directly to `feat/transmux`. Every other change uses a pull request.

[steps.md](steps.md) defines each step.

## Recorded commits

| Item | Commit | Date |
|---|---|---|
| `feat/transmux` base on `main` | 319447003 | 2026-12-16 |
| RFC 826, `rfc/mpeg-ts-transmuxer` | 3b0b21aaf | 2026-12-16 |
| RFC 827, `rfc/iso-bmff-segment-writers` | fdd5e5316 | 2026-12-16 |

## Steps

States: `todo`, `in progress`, `in review`, `merged`, `done`, `blocked`. A step with no pull request ends as `done`.

| Step | State | Branch | Pull request | Merge commit | Note |
|---|---|---|---|---|---|
| R1 | done | `feat/transmux` | 826, 827 | | The branch is pushed. Both RFC pull requests have the new base (2026-12-16). |
| A1 | todo | | | | |
| A2 | todo | | | | |
| B1 | todo | | | | |
| B2 | todo | | | | |
| B3 | todo | | | | Needs A1 |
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
| R2 | todo | | | | |
| R3 | todo | | | | |
| R4 | todo | | | | |
| R5 | todo | | | | Condition: iso-bmff 3.0.0 published |
| R6 | todo | | | | |

## Gaps in the RFC text

The lead found these gaps in the recorded text during the plan. Each needs a ruling before its step.

| Gap | RFC | Blocks | Ruling |
|---|---|---|---|
| `createTsDemuxer` has no parameter type. The RFC shows `TsTransmuxerConfig` only. | 826 | B1 | |
| The RFC names no sample entry for an MP3 track. Rule 16 covers H.264 only. RFC 827 lists the `.mp3` sample entry as not in scope. Question 3 of RFC 826 is also open. | 826 | The MP3 part of B4 and B5 | |

## Open decisions

| Decision | Recommendation of the lead | Ruling |
|---|---|---|
| When do the RFC pull requests merge into `feat/transmux`? | At the Final Decision. The pull request is the place of the review. | |
| First version of `@svta/cml-transmux` | 0.1.0. The first release repairs nothing, and four questions are open. | |
| Source of the committed fixtures | `ffmpeg` with synthetic input. The caption stream stays local. | |
| Does the lead commit this file directly to `feat/transmux`? | Yes | |

## Rulings

| Date | Ruling | Source |
|---|---|---|

## Changes of a recorded RFC commit

| Date | RFC | Old commit | New commit | Steps added |
|---|---|---|---|---|
