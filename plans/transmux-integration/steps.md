# Steps: transmux integration

This plan covers two RFCs:

- [RFC 826](https://github.com/streaming-video-technology-alliance/common-media-library/pull/826): the new package `@svta/cml-transmux`.
- [RFC 827](https://github.com/streaming-video-technology-alliance/common-media-library/pull/827): the segment writers and the `avcC` and `esds` boxes of `@svta/cml-iso-bmff`.

This folder is a working artifact. Step R5 deletes it before the pull request to `main`.

Related files: [workers.md](workers.md) assigns each step to a session and a model. [ledger.md](ledger.md) records the state of each step.

## Branches

| Branch | Base | Purpose |
|---|---|---|
| `feat/transmux` | `main` at 319447003 | The integration branch. Every pull request for `@svta/cml-transmux` and for RFC 826 targets it. |
| `rfc/mpeg-ts-transmuxer` | `feat/transmux` | RFC 826. Base changes from `main` in step R1. |
| `rfc/iso-bmff-segment-writers` | `main` | RFC 827. Ruling 31 changes the base to `main` again. |
| `worktree/iso-bmff-segment-writers-v3` | `main` | The code of steps A1 and A2 and of rulings 28 to 30 |
| One branch for each step of `@svta/cml-transmux` | `feat/transmux` | The code of that step |

Rules:

1. No pull request for `@svta/cml-transmux` or for RFC 826 targets `main`, except the pull request of step R5. The pull requests for RFC 827 and for its code target `main` (ruling 31).
2. Both RFCs have the status `draft`, and both need a trial build before the Final Decision. The code on `feat/transmux` is that trial build.
3. Each RFC pull request stays open for review until the maintainer records the Final Decision. The pull request of RFC 826 then merges into `feat/transmux`. The pull request of RFC 827 then merges into `main`.
4. The ledger records one commit of each RFC. Each step implements the text of that commit. If an RFC branch gets a new commit, the lead session compares the two commits. It adds a step for each changed rule.
5. Steps of one package merge in order, one at a time. Two open pull requests of one package conflict in the changelog, the API report, and the skills reference.
6. Merge `main` into `feat/transmux` after each release on `main`, and after the iso-bmff code merges into `main`.

## Conditions for the merge to `main`

1. Both RFCs have the status `accepted`.
2. `@svta/cml-iso-bmff` 3.0.0 is published with the exports of RFC 827 (ruling 27). `feat/transmux` has a merge of that `main`.
3. The `plans/` folders of this work are deleted.
4. Root `npm test` passes on `feat/transmux`.

## Route of RFC 827 since ruling 31

Rulings 27 to 31 put RFC 827 and its code on `main` before release 3.0.0. The steps A1 and A2 keep their content. Their code is on one branch, `worktree/iso-bmff-segment-writers-v3`. The two older branches of steps A1 and A2 start at `feat/transmux` and are out of date.

| Step | Content | Who |
|---|---|---|
| A3 | Write rulings 27 to 30 into RFC 827. Change the base of pull request 827 to `main`. | Lead, after approval |
| A4 | Trial build of the two segment writers alone: playback of their output on Chrome 53 and on the TV. Question 10 of RFC 827 needs the result. | Measurements session |
| A5 | Record the Final Decision of RFC 827. Merge pull request 827 into `main`. | Maintainer |
| A6 | Open the pull request from `worktree/iso-bmff-segment-writers-v3` to `main`, and merge it. | Maintainer |
| A7 | Merge `main` into `feat/transmux`. Step B3 can use step A1 after this merge. | Lead |
| A8 | Release prep: a release candidate 3.0.0-rc.1, a check of the candidate in moq-playa, then 3.0.0. RFC 827 gets the status `implemented`. | Maintainer, lead |

## Steps for `@svta/cml-iso-bmff` (RFC 827)

| Step | Title of the pull request | Content | Needs |
|---|---|---|---|
| A1 | `feat(iso-bmff): add readers and writers for the avcC and esds boxes` | `readAvcC`, `writeAvcC`, `AvcConfigurationBox`, `readEsds`, `writeEsds`, `EsdBox`, and the two keys of `IsoBuiltInBoxMap` | None |
| A2 | `feat(iso-bmff): add writeInitSegment and writeMediaSegment` | Both segment writers, their three input types, and a guide `docs/writing-segments.md` | A1 |

Done criteria for A1:

- Each numbered rule of the two box sections of RFC 827 has a test that names the rule.
- A test reads a box, writes it, and compares the bytes. The descriptor lengths and the reserved bit can differ, by the RFC.
- A type test shows the TS2322 case of the Compatibility section.
- The default configurations do not change. A test proves that `readIsoBoxes` with `createDefaultReaderConfig` still returns both boxes as raw boxes.

Done criteria for A2:

- Each rule of the three rule lists of RFC 827 has a test that names the rule.
- `writeMediaSegment` exists in the two implementations of rows E and F of the Costs section. The step measures both in Node and keeps one. The pull request body has the numbers.
- A test proves that each result owns its buffer and shares no memory with the input.
- A test checks the size formula of rule 7 against the written bytes.
- `ffprobe` reads the output of the Summary example with no error.

## Steps for `@svta/cml-transmux` (RFC 826)

| Step | Title of the pull request | Content | Needs |
|---|---|---|---|
| B1 | `feat(transmux): add the package and its public types` | `libs/transmux` with the manifest, the build files, a short README, and every type of RFC 826. `TransmuxError` and the two code types. No function. | None |
| B2 | `feat(transmux): add the readers for TS packets, H.264, ADTS, and MPEG audio` | Internal code only: packets, PAT, PMT, PES packets, the rollover extension, NAL units, SPS fields, ADTS headers, MPEG audio headers | B1 |
| B3 | `feat(transmux): add createTsDemuxer and the three codecs` | `createTsDemuxer`, `avcCodec`, `aacCodec`, `mpegAudioCodec`, every defect, every error other than `VALUE_OUT_OF_RANGE`, and the ID3 samples | B2, A1 |
| B4 | `feat(transmux): add createTsTransmuxer` | Rules 13 to 17 of the contract, `PARAMETER_SET_CHANGE`, and `VALUE_OUT_OF_RANGE` | B3, A2 |
| B5 | `feat(transmux): add createPackedAudioTransmuxer` | Packed audio with the ID3 timestamp | B4 |
| B6 | `docs(transmux): add the README and the guide` | The probe table, `## When to use`, the AES-128 example, the caption example, and the demuxer example. Each example is a test region or a checked block. | B5 |

Notes for the steps:

- B1 adds the package to `tsconfig.typedoc.json`, next to the entry of `libs/mse`. The entries in `scripts/projects.ts` and `site/scripts/groups.ts` belong to release prep.
- B2 has no dependency on `@svta/cml-iso-bmff`, so B2 runs at the same time as A1.
- The SPS reader of B2 returns the chroma format and both bit depths. `writeAvcC` throws for a High profile box without them, and the first production sample has the High profile.
- B3 keeps the timestamp rules 7 to 11 and the state rules 5 and 6 in the demuxer.
- B3 has tests with defective input. The cases are a lost sync byte, a truncated packet, and a PES length that exceeds the input. One more case is a PMT that never arrives. Each test must end, and each test checks the thrown code or the defect. The advisory GHSA-f2r7 of `@svta/cml-id3` was a loop on defective input.
- B4 compares its output with the demuxer example of RFC 826, which keeps every parameter set.
- B4 and B5 write no MP3 track. `mpegAudioCodec` is a codec for the demuxer only (ruling of 2026-12-16).
- Each step adds its changelog entry, its TSDoc examples, and the regenerated API report.

Done criteria for B3 and B4:

- Each row of the two tables under "Defects and errors" has a test that names the code.
- Each numbered rule of the contract has a test that names the rule.
- A test passes one fixture as a whole segment, and again as chunks of 1, 187, 188, and 4096 bytes. The samples are equal.
- `ffprobe` reads the same PTS and DTS from the input and from the output.

### Fixtures

The repository has no TS file. The maintainer ruled on three sources (2026-12-16):

- Files from `ffmpeg` with synthetic video and audio. The script that makes them is in the repository.
- The test files of Shaka Player, with an entry in `NOTICE.md`.
- Test files and example streams of other projects and sites, such as the HLS examples of Apple.

Step F1 is a survey of the third source. The survey lists each source with its URL, its codecs, its size, and its licence statement. The maintainer then decides for each source: a committed file, or a file that a script downloads to a local folder. F1 ends before B3 starts. F1 also looks for a sample of each codec of the second release.

The production samples stay outside the repository.

## Steps for the measurements

Both RFCs list the measurements in a "Trial build" table. One session runs them after B4 merges. It writes the results to `measurements.md` in this folder.

| Step | Measurement | RFC | Runs on |
|---|---|---|---|
| M1 | Bundle size of each codec and of each new function, with Rollup and tsdown. Add a size check. | 826, 827 | Node |
| M2 | Time and allocated bytes for one segment, against hls.js and mux.js. `writeMediaSegment` against `MP4.moof` of hls.js and `segmentData` of Shaka Player. | 826, 827 | Node |
| M3 | Time and playback on Chrome 53 | 826, 827 | Electron 1.4.16 |
| M4 | Time, longest main thread task, and playback on the TV. The `iso6` brand, the duration 0, and no `sdtp` box. | 826, 827 | LG webOS TV |
| M5 | Playback in Chrome, Firefox, and Safari | 826, 827 | Three browsers |
| M6 | A stream with a changed parameter set, with and without a key frame | 826 | Every target of M3 to M5 |
| M7 | Caption text equal to the text of hls.js | 826 | Node |
| M8 | `readAvcC` and `readEsds` against the conformance files of MPEG and a second parser | 827 | Node |
| M9 | Range errors: a check of each value against a `catch` around the writer | 826 | Node |

Rules for the measurements:

- A time measurement runs alone, with one process for each variant.
- M3 to M6 need a device or a browser that an agent cannot reach alone. The ledger lists each as a human step.
- A harness that the package keeps goes to `libs/transmux/bench`. Every other harness stays in this folder.

## Steps for the RFCs and the release

| Step | Content | Who |
|---|---|---|
| R1 | Push `feat/transmux`. Change the base of pull requests 826 and 827 to that branch. | Lead, after approval |
| R2 | Get a ruling for each row of "Gaps in the RFC text" in the ledger. Commit each ruling to the RFC branch. | Maintainer, lead |
| R3 | Write the numbers of M1 to M9 into both RFCs. Answer questions 1 to 4 of RFC 826. Ruling 28 answers question 13 of RFC 827. | Lead, maintainer |
| R4 | Record the Final Decision of RFC 826. Merge its pull request into `feat/transmux`. Compare the merged RFC with its recorded commit. Step A5 has the Final Decision of RFC 827. | Maintainer, lead |
| R5 | File an issue for each follow-up. Delete `plans/transmux-integration` and `plans/mpeg-ts-transmuxer`. Open the pull request from `feat/transmux` to `main` with a merge commit. | Lead, maintainer |
| R6 | Release prep: `@svta/cml-transmux` 0.1.0 with the peer `@svta/cml-iso-bmff` 3.0.0. RFC 826 gets the status `implemented`. Then follow "Publishing a New Package" of `AGENTS.md`. | Lead, maintainer |

Follow-up issues of step R5: the second release (HEVC, AC-3, E-AC-3, with `hvcC`, `dac3`, and `dec3`), SAMPLE-AES, and the repairs as separate exports.

## Order

| Phase | iso-bmff session | transmux sessions | Lead session |
|---|---|---|---|
| 1 | A1 | B1, then B2 | R1, R2, F1 |
| 2 | A2 | B3 | Reviews |
| 3 | | B4, then B5 | Reviews |
| 4 | | B6 | M1 to M9 start, R3 |
| 5 | | | R4, R5, R6 |

A1 and B2 decide the length of phase 1. B4 is the first step that needs both packages.
