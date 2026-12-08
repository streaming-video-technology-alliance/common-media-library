---
status: accepted
---

# RFC: Unparsed bytes of an audio sample entry

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-07 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | No |
| **Issue** | [#788](https://github.com/streaming-video-technology-alliance/common-media-library/issues/788) |

## Summary

`AudioSampleEntry` gets one new optional field, `data`. `readAudioSampleEntry` fills the field for an entry that does not have a layout of ISO/IEC 14496-12: an entry with an `entry_version` other than 0 in an `stsd` box of version 0. The field has every byte after the 28 fixed bytes, with no parsing. The reader then reads no child boxes. `writeAudioSampleEntry` writes the field after the fixed bytes.

```ts
import { createDefaultReaderConfig, findIsoBox, isIsoBoxType, readIsoBoxes } from '@svta/cml-iso-bmff'

const boxes = readIsoBoxes(init, createDefaultReaderConfig())
const mp4a = findIsoBox(boxes, box => isIsoBoxType('mp4a', box))

if (mp4a?.data) {
	// The entry is not an ISO entry. `mp4a.boxes` is empty, and `mp4a.data` has the bytes.
}
```

This RFC depends on the [parent position RFC](iso-bmff-cursor-parent.md). The reader reads the version of the `stsd` box through `cursor.parent`.

## Motivation

ISO/IEC 14496-12:2015, clause 12.2.3, defines two layouts of an audio sample entry. Both have 28 fixed bytes, then child boxes. `AudioSampleEntryV1` has `entry_version` 1, and the clause states that it must not occur in an `stsd` box of version 0.

Some files have an `entry_version` of 1 or 2 in an `stsd` box of version 0. The sound description of a QuickTime file is the known case: it has 16 or 36 more bytes before its child boxes. The [parent position RFC](iso-bmff-cursor-parent.md#motivation) has the table of the layouts.

`readAudioSampleEntry` in 2.1.0 reads child boxes after 28 bytes for every entry. For such an entry, the result is wrong and the function reports nothing:

| Input | Result of 2.1.0 |
|---|---|
| `entry_version` 1, 16 more bytes, `esds` | `boxes` is empty, or a `RangeError` with `truncated: 'throw'` |
| `entry_version` 2, 36 more bytes, `esds` | `boxes` has one raw box with a wrong type and a wrong size |
| Either input, read then write | The output has no extra bytes and no `esds` box |

The parent position RFC lets an adopter replace the reader. That fix helps only an adopter who knows about the problem. An adopter with the default readers still gets wrong data. The package can detect the entry with a rule of ISO/IEC 14496-12 alone, and it needs no rule of a vendor format for that.

## Guide-level explanation

### Read

For an ISO entry, nothing changes. For another entry, `boxes` is empty and `data` has the bytes after the fixed fields:

```ts
// An entry with entry_version 1 in an stsd box of version 0
{
	type: 'mp4a',
	dataReferenceIndex: 1,
	entryVersion: 1,
	channelCount: 2,
	sampleSize: 16,
	preDefined: 0,
	sampleRate: 48000,
	boxes: [],
	data: Uint8Array, // 16 bytes of the vendor layout, then the esds box
}
```

A caller tests `data` to detect the case. A caller that knows the layout parses the field:

```ts
import { readIsoBoxes } from '@svta/cml-iso-bmff'

// A sound description of a QuickTime file, version 1: the child boxes start after 16 bytes.
const children = readIsoBoxes(entry.data.subarray(16))
```

A caller that wants the parsed child boxes on the entry replaces the reader. The parent position RFC has that reader.

### Write

`writeAudioSampleEntry` writes the fixed fields, then `data` if the entry has the field, then `boxes`. So a read and a write of such an entry give the same bytes.

A caller can also split the bytes: `data` keeps the bytes of the vendor layout, and `boxes` gets the parsed child boxes. The writer then writes both, in that order.

## Reference-level explanation

### Type

```ts
export type AudioSampleEntry<T extends IsoBoxType = AudioSampleEntryType, V extends IsoInt64 = number> = SampleEntry<T, V> & {
	entryVersion?: number
	channelCount: number
	sampleSize: number
	preDefined?: number
	sampleRate: number
	/**
	 * The bytes after the fixed fields of an entry that has no layout of ISO/IEC 14496-12:
	 * an `entry_version` other than 0 in an `stsd` box of version 0. `boxes` is then empty.
	 * `writeAudioSampleEntry` writes the bytes after the fixed fields and before `boxes`.
	 */
	data?: Uint8Array
}
```

The name follows the `data` field of the `free`, `mdat`, `imda`, and `pssh` boxes.

### Reader

`readAudioSampleEntry` reads the 28 fixed bytes as in 2.1.0. Then it applies this rule:

| `entry_version` | `cursor.parent` | Version of the parent box | Result |
|---|---|---|---|
| 0 | Any | Any | Child boxes in `boxes`, no `data` |
| Not 0 | `undefined` | None | Child boxes in `boxes`, no `data` |
| Not 0 | A position | Not 0 | Child boxes in `boxes`, no `data` |
| Not 0 | A position | 0 | `boxes` is empty, `data` has the bytes from `cursor.pos` to `cursor.end` |

- The version of the parent box is the first byte after its header. The header has 8 bytes, or 16 bytes if its `size` field is 1.
- The function does not check the type of the parent box. ISO/IEC 14496-12 allows a sample entry only in an `stsd` box.
- `data` shares memory with the input, like the result of `readBytes`.
- For an entry with no byte after the fixed fields, `data` is an empty array.
- The rule applies to every box type that reads through `readAudioSampleEntry`: `readMp4a`, `readEnca`, and the audio keys of `createDefaultReaderConfig`.
- A reader on a cursor with no `parent` cannot apply the rule. The parent position RFC lists those cursors.

The rule is not specific to QuickTime. An `AudioSampleEntryV1` in an `stsd` box of version 0 breaks the same clause. Its child boxes are then in `data`, and `readIsoBoxes(entry.data)` reads them.

### Writer

`writeAudioSampleEntry` writes `data` with `writeBytes` after `sampleRate`, then calls `writeChildBoxes` with `boxes`. The writer does not check `entryVersion` or the `stsd` version. `writeMp4a` and `writeEnca` call the same function.

### Change for existing code

The types of existing code do not change, because the field is optional. The values change for the entries of the [Motivation](#motivation) table: `boxes` was wrong, and it is now empty. `readVisualSampleEntry` does not change.

### Implementation

The implementation has the rule in `readAudioSampleEntry` and one call of `writeBytes` in `writeAudioSampleEntry`. A new test file, `audioSampleEntryData.test.ts`, has 11 tests for the rules of this section. The tests read and write four `stsd` boxes with the default readers and writers:

| Input | `boxes` | `data` | Write gives the input |
|---|---|---|---|
| `stsd` version 0, `entry_version` 0 | `esds` | None | Yes |
| `stsd` version 0, `entry_version` 1, 16 more bytes | Empty | 31 bytes | Yes |
| `stsd` version 0, `entry_version` 2, 36 more bytes | Empty | 51 bytes | Yes |
| `stsd` version 1, `entry_version` 1, `srat` | `srat`, `esds` | None | Yes |

`readMp4a` on a cursor from `seekIsoBox` gives the same `data`. The 1612 tests of the package pass, and the lint and the type check pass.

## Drawbacks

- `AudioSampleEntry` gets one more public field.
- A caller that reads `boxes` of an audio entry gets an empty array for such an entry, and must test `data`. In 2.1.0 the array was wrong, so no correct code depends on it.
- **Size.** The table has the bundles of the implementation against the tree of the parent position RFC.

  | Bundle | Minified before | Minified change | Gzipped before | Gzipped change |
  |---|---|---|---|---|
  | `readMp4a` | 2169 B | +217 B | 1185 B | +82 B |
  | `readIsoBoxes`, `readStsd`, `readMp4a` | 2894 B | +217 B | 1437 B | +83 B |
  | `readIsoBoxes` and `createDefaultReaderConfig` | 13831 B | +128 B | 4681 B | +50 B |
  | `writeMp4a` | 2348 B | +20 B | 1160 B | +7 B |
  | `writeIsoBoxes` and `createDefaultWriterConfig` | 15157 B | +20 B | 5033 B | +10 B |

  The bundler is `vp pack` with `--minify`, ESM output, and the browser platform. `gzip -9` counted the bytes from standard input, with no source map comment. In the first two rows, `readBytes` is new in the bundle. A prototype that creates the array with no call of `readBytes` saved 8 bytes in the first row and cost 16 more bytes in the third row.

- **Time.** An ISO entry with `entry_version` 0 has one more comparison. Another entry has two reads of the parent header. No benchmark measured the time.

## Rationale and alternatives

### A raw box for the whole entry

The reader could return `undefined`, and `readChildBoxes` would then return the entry as a raw box with all its bytes. `readAudioSampleEntry`, `readMp4a`, and `readEnca` would then return `AudioSampleEntry | undefined`, and `IsoBoxReaderMap` allows `undefined` only for the `uuid` key. Code such as `readMp4a(cursor).channelCount` would no longer compile. The caller would also lose the parsed fixed fields. Rejected for a minor release.

### A raw box for the bytes after the fixed fields

A raw box is a complete box, and its bytes start with a size and a type. The bytes after the fixed fields have no header. The package cannot find the first child box without the rule of the vendor format. Not possible.

### Empty `boxes` and no `data`

The reader could return the fixed fields and an empty `boxes`, with no new field. The types do not change. But a write drops the bytes, as in 2.1.0, and a caller has no access to them. Rejected.

### A `RangeError`

Clause 12.2.3 states that the entry must not occur, so the reader could throw. `readIsoBoxes` then returns no box for a file that reads today. Each adopter with such a file would need a custom reader before any box of the file reads. Rejected.

### Fields of the QuickTime layout

Issue [#788](https://github.com/streaming-video-technology-alliance/common-media-library/issues/788) proposed a `quickTime` field and a skip of 16 or 36 bytes. The package would then have a rule of a vendor format. The [parent position RFC](iso-bmff-cursor-parent.md#a-quicktime-field-in-readaudiosampleentry) rejected that design.

## Prior art

- hls.js and shaka-player read 28 bytes for every audio sample entry.
- moq-playa skips 16 or 36 bytes by `entry_version` alone, with no test of the `stsd` version.
- The `free`, `mdat`, `imda`, and `pssh` boxes of this package keep bytes that the package does not parse in a `data` field.

## Unresolved questions

The maintainer decided each question on 2026-12-07.

1. **Name.** `data` follows four boxes of the package. In those boxes, the field is the whole body or a defined field of the specification. Here the field has bytes with no definition in the specification. A name such as `rest` or `unparsed` states that, and has no precedent in the package. **Decision (2026-12-07):** keep `data`.
2. **Type of the parent box.** The reader reads the version of the parent box and does not check that its type is `stsd`. A check is one more read of 4 bytes. It protects only a file with an audio sample entry outside an `stsd` box. **Decision (2026-12-07):** no check.
3. **Release.** The field is optional and no type breaks. But `boxes` of an affected entry changes from wrong boxes to an empty array. Is that change acceptable in a minor release, with a changelog entry under "Changed"? **Decision (2026-12-07):** a minor release, with the entry under "Changed".

## Final Decision

Accepted on 2026-12-07. The maintainer decided the three [unresolved questions](#unresolved-questions) on the same date.

The default readers stop returning wrong child boxes for an entry that ISO/IEC 14496-12 does not allow. The rule needs no vendor format, breaks no type, and loses no byte in a read and a write. An adopter who needs the parsed child boxes writes a custom reader with `cursor.parent`.
