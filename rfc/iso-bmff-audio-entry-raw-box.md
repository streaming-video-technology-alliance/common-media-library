---
status: accepted
---

# RFC: An audio sample entry with no ISO layout is a raw box

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-07 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | Yes, for a direct call of the audio sample entry readers. The release is a major version, 3.0.0. See [Compatibility](#compatibility). |
| **Issue** | [#788](https://github.com/streaming-video-technology-alliance/common-media-library/issues/788) |

## Summary

`readAudioSampleEntry` returns `undefined` for an audio sample entry with a layout that ISO/IEC 14496-12 does not define. The functions that read a list of boxes then keep the entry as a raw box, with every byte. The package adds no field and no rule of a vendor format.

```ts
import { createDefaultReaderConfig, findIsoBox, isIsoBoxType, readIsoBoxes } from '@svta/cml-iso-bmff'

declare const init: Uint8Array

const boxes = readIsoBoxes(init, createDefaultReaderConfig())
const mp4a = findIsoBox(boxes, box => isIsoBoxType('mp4a', box))

if (mp4a) {
	// The entry has a layout of ISO/IEC 14496-12, and `mp4a.boxes` has its child boxes.
}
```

This RFC depends on two other RFCs:

- The [parent position RFC](iso-bmff-cursor-parent.md) adds `cursor.parent`. The reader reads the version of the `stsd` box through that field.
- The [unknown box version RFC](iso-bmff-unknown-box-version.md) lets every entry of `IsoBoxReaderMap` return `undefined`.

## Motivation

ISO/IEC 14496-12 defines two layouts of an audio sample entry (clause 12.2.3). Both have 28 fixed bytes, then child boxes. `AudioSampleEntry` has the value 0 in the 16 bits after `data_reference_index`. `AudioSampleEntryV1` has `entry_version` 1 there.

Some files have another layout. The sound description of a QuickTime file is the known case. It has 16 more bytes for version 1, or 36 more bytes for version 2, before its child boxes.

| `stsd` version | `entry_version` | Layout | Bytes before the child boxes |
|---|---|---|---|
| 0 | 0 | ISO `AudioSampleEntry` | 28 |
| 0 | 1 | QuickTime sound description, version 1 | 44 |
| 0 | 2 | QuickTime sound description, version 2 | 64 |
| 1 | 1 | ISO `AudioSampleEntryV1` | 28 |

`readAudioSampleEntry` in 2.1.0 reads child boxes after 28 bytes for every entry. For a QuickTime entry, the result is wrong and the function reports nothing:

| Input | Result of 2.1.0 |
|---|---|
| `entry_version` 1, 16 more bytes, `esds` | `boxes` is empty, or a `RangeError` with `truncated: 'throw'` |
| `entry_version` 2, 36 more bytes, `esds` | `boxes` has one raw box with a wrong type and a wrong size |
| Either input, read then write | The output has no extra bytes and no `esds` box |

moq-playa skips 16 or 36 bytes by `entry_version` alone. That rule is wrong for `AudioSampleEntryV1` ([openmoq/moq-playa#107](https://github.com/openmoq/moq-playa/issues/107)).

## Guide-level explanation

### A list of boxes

An entry with no ISO layout is a raw box in the result. `isIsoBoxType('mp4a', box)` returns `false` for it, so code that narrows with `isIsoBoxType` skips the entry. The raw box has the bytes of the complete entry. A write of the result returns the source bytes.

### A direct call

A direct call of `readAudioSampleEntry`, `readMp4a`, or `readEnca` has the result type `AudioSampleEntry | undefined`. Test the result before you use it as a box.

### The fields of a vendor layout

An adopter who needs the fields or the child boxes of a QuickTime entry registers a custom reader for the entry type. The parent position RFC has that reader. It returns the correct child boxes for the four layouts of the table.

## Reference-level explanation

### Reader

`readAudioSampleEntry` reads the first 10 bytes of the entry: 6 reserved bytes, `data_reference_index`, and `entry_version`. Then it applies two rules. If no rule gives `undefined`, the reader reads the other 18 fixed bytes and the child boxes, as in 2.1.0.

| Rule | `entry_version` | `cursor.parent` | Version of the parent box | Result |
|---|---|---|---|---|
| | 0 | Any | Any | The entry, with its child boxes |
| 1 | 2 or above | Any | Any | `undefined` |
| 2 | 1 | A position | 0 | `undefined` |
| | 1 | A position | Not 0 | The entry, with its child boxes |
| | 1 | `undefined` | None | The entry, with its child boxes |

- **Rule 1.** The specification defines no layout for an `entry_version` above 1. The rule needs no field of the parent box.
- **Rule 2.** The syntax of `AudioSampleEntryV1` states that the entry is in an `stsd` box of version 1 (clause 12.2.3.2). So an entry with `entry_version` 1 in an `stsd` box of version 0 has no ISO layout. [Unresolved questions](#unresolved-questions) has a conflict in the 2026 edition that affects this rule.
- For a result of `undefined`, the reader reads no other byte of the entry. After the call, `cursor.pos` is 10 bytes after the start of the entry body. So an entry with no ISO layout and fewer than 28 bytes is a raw box too.
- An entry with fewer than 10 bytes throws a `RangeError`, as every box that is too short for its fields.
- The version of the parent box is the first byte after its header. The header has 8 bytes, or 16 bytes if its `size` field is 1.
- The function does not check the type of the parent box. ISO/IEC 14496-12 allows a sample entry only in an `stsd` box.
- The rules apply to every box type that reads through `readAudioSampleEntry`: `readMp4a`, `readEnca`, and the audio keys of `createDefaultReaderConfig`.
- A reader on a cursor with no `parent` cannot apply rule 2. The parent position RFC lists those cursors.

`readVisualSampleEntry` does not change.

### Types

- The return type of `readAudioSampleEntry`, `readMp4a`, and `readEnca` gets `| undefined`.
- `AudioSampleEntry` does not change. The type gets no new field.
- `ParsedIsoBox`, the result type of `readIsoBoxes` and `readChildBoxes`, does not change.

### Writers

No writer changes. A raw box writes its bytes.

### Compatibility

- **Run time, a list of boxes.** For an entry with no ISO layout, the result has a raw box where 2.1.0 has an entry with wrong child boxes. Code that tests `box.type` and then reads `channelCount` gets `undefined`.
- **Run time, a direct call.** For such an entry, the reader returns `undefined` where 2.1.0 returns an entry.
- **Compile time.** Every use of the result of a direct call as a box is an error, such as `readMp4a(cursor).channelCount`.
- **Run time, `@svta/cml-drm`.** `ensureEncryptedInit` skips a raw box. So the function adds no `enca` entry for an entry with no ISO layout. An `AudioSampleEntryV1` in an `stsd` box of version 0 is one such entry.

Migration: test the result of a direct call for `undefined`. For a list of boxes, narrow each box with `isIsoBoxType`.

## Drawbacks

- **No parsed fixed fields.** For an entry with no ISO layout, the caller gets no `channelCount` and no `sampleRate`. The fixed fields have the same positions in the QuickTime layouts. A custom reader returns them.
- **A valid entry can become a raw box.** See question 1 of [Unresolved questions](#unresolved-questions).
- **Size and time.** The change adds bytes to every bundle with a reader of an audio sample entry. The table shows the size of a minified bundle after gzip.

| Bundle | Before the change | After the change |
|---|---|---|
| `readMp4a` | 1216 B | 1254 B |
| `readIsoBoxes` with `createDefaultReaderConfig` | 4720 B | 4762 B |

The read time of an entry with an ISO layout shows no change. [Pull request 809](https://github.com/streaming-video-technology-alliance/common-media-library/pull/809) has the method and the other rows.

## Rationale and alternatives

### A `data` field on the entry

An earlier RFC proposed an optional `data` field on `AudioSampleEntry`, for a minor release. The reader returned the fixed fields, an empty `boxes`, and the bytes after the fixed fields in `data`. The writer wrote `data` again. That RFC was accepted on 2026-12-07 as part of [pull request 801](https://github.com/streaming-video-technology-alliance/common-media-library/pull/801). It rejected the raw box only because a minor release cannot change the return type of a reader. The maintainer moved the change to version 3.0.0 on the same date.

This RFC prefers the raw box for a major version:

- The package then has one signal for a layout that it does not know. The unknown box version RFC uses the same signal.
- `AudioSampleEntry` gets no field for bytes that the specification does not define.
- An empty `boxes` can look like an entry with no child boxes. A raw box fails the `isIsoBoxType` test.
- The writer does not change. The earlier RFC measured 82 more bytes after gzip in a bundle with `readMp4a`.

The `data` design keeps the parsed fixed fields. This RFC does not.

### Empty `boxes` and no new field

The reader could return the fixed fields and an empty `boxes`. A write then drops the bytes, as in 2.1.0. Rejected.

### A `RangeError`

The reader could throw. `readIsoBoxes` then returns no box for a file that reads today. Rejected.

### Fields of the QuickTime layout

Issue [#788](https://github.com/streaming-video-technology-alliance/common-media-library/issues/788) proposed a `quickTime` field and a skip of 16 or 36 bytes. The package would then have a rule of a vendor format. The parent position RFC rejected that design.

## Prior art

- hls.js and shaka-player read 28 bytes for every audio sample entry.
- moq-playa skips 16 or 36 bytes by `entry_version` alone, with no test of the `stsd` version.
- FFmpeg reads the fields of the QuickTime layouts if the `stsd` box has version 0 and the entry has a version above 0 (`sc->stsd_version == 0 && version > 0` in `libavformat/mov.c`). FFmpeg also reads them for a file that is not an ISO file, and for a file with the brand `qt  `.

## Unresolved questions

The maintainer decided each question on 2026-12-07.

1. **The `stsd` version in the 2026 edition.** Rule 2 needs the version of the `stsd` box to separate `AudioSampleEntryV1` from a QuickTime entry of version 1. The two editions state different rules for that version:

   | Edition | Clause 8.5.2.3, semantics of `stsd` | Clause 12.2.3.2, comment on `entry_version` |
   |---|---|---|
   | 2015 | The version is 0, or 1 if the box has an `AudioSampleEntryV1` | The entry must be in an `stsd` box of version 1 |
   | 2026 | The version is 0, and a reader treats version 1 as version 0 | The entry shall be in an `stsd` box of version 1 |

   The two clauses of the 2026 edition disagree. A writer that follows clause 8.5.2.3 of 2026 writes an `AudioSampleEntryV1` in an `stsd` box of version 0. With rule 2, that entry is a raw box. In 2.1.0, the reader returns its child boxes. The options:

   - Keep rule 2, as this RFC proposes. The rule follows clause 12.2.3.2 of both editions.
   - Remove rule 2. The package then reads every entry with `entry_version` 1 as `AudioSampleEntryV1`, as in 2.1.0. A QuickTime entry of version 1 keeps its wrong child boxes, and an adopter with such files needs the custom reader. This RFC then does not need `cursor.parent`.

   A scan of 169 media files found no audio sample entry with an `entry_version` other than 0. The files are from the local copies of shaka-player, moq-playa, dash.js, video.js, and this repository.

   **Decision:** keep rule 2. The rule follows clause 12.2.3.2 of both editions. FFmpeg separates the two layouts with the same test.

2. **Type of the parent box.** The reader reads the version of the parent box and does not check that its type is `stsd`. The earlier RFC decided on no check. Is that decision still correct? **Decision:** yes, no check.

## Future possibilities

- A guide example with the custom reader of the parent position RFC for QuickTime files.

## Final Decision

Accepted on 2026-12-09. The maintainer decided the two [unresolved questions](#unresolved-questions) on 2026-12-07.

The raw box keeps every byte of an audio sample entry with a layout that ISO/IEC 14496-12 does not define. The package adds no field and no rule of a vendor format. The change is part of version 3.0.0.

Amended on 2026-12-09, with the implementation in [#809](https://github.com/streaming-video-technology-alliance/common-media-library/pull/809). [Drawbacks](#drawbacks) now has the measured size and time. [Compatibility](#compatibility) now has the effect on `@svta/cml-drm`. The reader rules and the types have no change.
