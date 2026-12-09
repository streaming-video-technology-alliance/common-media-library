---
status: implemented
implemented-in: @svta/cml-iso-bmff@2.2.0
implementation-pr: https://github.com/streaming-video-technology-alliance/common-media-library/pull/801
---

# RFC: Position of the parent box on the read cursor

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-07 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | No |
| **Issue** | [#788](https://github.com/streaming-video-technology-alliance/common-media-library/issues/788) |

## Summary

`IsoBoxReadCursor` gets one new field, `parent`. The value is the first byte of the header of the parent box, as a position in `cursor.view`. The value is `undefined` for a box with no parent box. A custom reader can then read a field of the parent box.

```ts
import type { IsoBoxReadCursor } from '@svta/cml-iso-bmff'

function readStsdVersion(cursor: IsoBoxReadCursor): number | undefined {
	const { view, parent } = cursor

	if (parent === undefined) {
		return undefined
	}

	// The version of a full box is the first byte after its header.
	return view.getUint8(parent + (view.getUint32(parent) === 1 ? 16 : 8))
}
```

## Motivation

The layout of some boxes depends on a field of their parent box. A reader gets a cursor for its own box and the box type. The cursor has no position of the parent box, so the reader cannot read that field.

Issue [#788](https://github.com/streaming-video-technology-alliance/common-media-library/issues/788) is the case that needs the field. A sound description of a QuickTime file with `entry_version` 1 or 2 has 16 or 36 more bytes before its child boxes. ISO/IEC 14496-12:2015, clause 12.2.3, uses `entry_version` 1 for `AudioSampleEntryV1`, which has no such bytes. The clause states that `AudioSampleEntryV1` must not occur in an `stsd` box of version 0. So the version of the `stsd` box separates the two layouts:

| `stsd` version | `entry_version` | Layout | Bytes before the child boxes |
|---|---|---|---|
| 0 | 0 | ISO `AudioSampleEntry` | 28 |
| 0 | 1 | QuickTime sound description, version 1 | 44 |
| 0 | 2 | QuickTime sound description, version 2 | 64 |
| 1 | 1 | ISO `AudioSampleEntryV1` | 28 |

`readAudioSampleEntry` reads the child boxes after 28 bytes for every entry. For a QuickTime entry, the function reads the extra bytes as box headers. The result has no `esds` box, or a raw box with a wrong type.

The issue proposed a `quickTime` field on the audio sample entry of the package. The package implements ISO/IEC 14496-12 and has no vendor formats. An adopter with a vendor format writes a custom reader. A custom `mp4a` reader cannot fix this case today, because the reader cannot read the version of the `stsd` box. moq-playa decides by `entry_version` alone, and that rule is wrong for `AudioSampleEntryV1`.

## Guide-level explanation

A reader reads the field of the parent box from `cursor.view` at `cursor.parent`. The reader below returns the correct child boxes for the four layouts of the table.

```ts
import {
	readBytes,
	readChildBoxes,
	readIsoBoxes,
	readStsd,
	readTemplate32,
	readUint16,
	type AudioSampleEntry,
	type IsoBoxReadCursor,
} from '@svta/cml-iso-bmff'

type SoundDescription = AudioSampleEntry<'mp4a'> & { quickTime?: Uint8Array }

function readSoundDescription(cursor: IsoBoxReadCursor): SoundDescription {
	const { view, parent } = cursor
	// With no parent box, the reader uses the layout of ISO/IEC 14496-12.
	let stsdVersion = 1

	if (parent !== undefined) {
		stsdVersion = view.getUint8(parent + (view.getUint32(parent) === 1 ? 16 : 8))
	}

	cursor.pos += 6

	const dataReferenceIndex = readUint16(cursor)
	const entryVersion = readUint16(cursor)

	cursor.pos += 6

	const channelCount = readUint16(cursor)
	const sampleSize = readUint16(cursor)

	cursor.pos += 4

	const sampleRate = readTemplate32(cursor)
	const extension = stsdVersion ? 0 : entryVersion === 1 ? 16 : entryVersion === 2 ? 36 : 0
	const entry: SoundDescription = {
		type: 'mp4a',
		dataReferenceIndex,
		entryVersion,
		channelCount,
		sampleSize,
		sampleRate,
		boxes: [],
	}

	if (extension) {
		entry.quickTime = readBytes(cursor, extension)
	}

	entry.boxes = readChildBoxes(cursor)

	return entry
}

const boxes = readIsoBoxes(data, { readers: { stsd: readStsd, mp4a: readSoundDescription } })
```

The reader also works on a cursor from `seekIsoBox`:

```ts
const stsd = seekIsoBox(data, ['moov', 'trak', 'mdia', 'minf', 'stbl', 'stsd'])

if (stsd) {
	stsd.pos += 8 // version, flags, and entry_count
	const mp4a = seekIsoBox(stsd, ['mp4a'])
	const entry = mp4a && readSoundDescription(mp4a)
}
```

The write functions need no change. A custom writer of the entry writes its `quickTime` bytes after the 28 bytes, then the child boxes.

## Reference-level explanation

### Type

```ts
export type IsoBoxReadCursor<V extends IsoInt64 = number> = {
	readonly view: DataView
	readonly start: number
	pos: number
	readonly end: number
	/**
	 * The first byte of the header of the parent box. The value is `undefined` for a box with no parent box, and for a new cursor.
	 * The value is also `undefined` for a box that a function reads from a cursor that the package did not create.
	 * A reader can read a field of the parent box from `view` at this position.
	 */
	readonly parent?: number
	// readers, truncated, int64: no change
}
```

The field is optional. So an object that has the type today still has the type.

### Value

The parent box of a box is the box whose body has that box. `parent` counts bytes from the first byte of `view`, like `start`.

| Cursor | `parent` |
|---|---|
| Result of `createIsoBoxReadCursor` | `undefined` |
| Cursor of a reader, from `readIsoBoxes` or `readChildBoxes` | `start` of the cursor that `readChildBoxes` got, or `undefined` if that cursor has no box |
| Cursor from `iterateChildBoxes` | `start` of the input cursor, or `undefined` if the input cursor has no box |
| Cursor from `seekIsoBox` or `seekIsoBoxes` | `start` of the box one level above in the path. For the first level, `start` of the input cursor, or `undefined` if the input cursor has no box |
| `seekIsoBox` or `seekIsoBoxes` with an empty path | `parent` of the input cursor |
| Copy of a cursor, such as `{ ...cursor }` | `parent` of that cursor |

A cursor has no box if `createIsoBoxReadCursor` created it. `nextIsoBox` moves `pos` and does not change `parent`.

`readChildBoxes` uses one cursor for every box. Before the call of a reader, the function sets `parent`. After the function returns or throws, `parent` has its value from before the call. So a reader that calls `readChildBoxes` reads the same `parent` before and after that call.

A function gives each box at `pos` the `start` of its cursor as `parent`. If a caller moves `pos` of a box cursor to its own `start`, the function reads that box with its own position as `parent`.

### Header size of the parent box

`parent` is the first byte of the header, not of the body. A reader can then read the size and the type of the parent box too. The header has 8 bytes, or 16 bytes if the `size` field is 1. A `uuid` box has 16 more bytes for `usertype`.

### Cursor that the package did not create

A caller can create a cursor as an object literal with `view`, `start`, `pos`, and `end`. The package cannot tell whether that cursor has a box. So the boxes that a function reads from that cursor have `parent` `undefined`. The boxes below those boxes have the field.

### Depth limit

`readChildBoxes` throws for a box that is deeper than 128 levels. The package keeps the level of a cursor in an internal field, `depth`. `parent` needs the level: a cursor at level 0 has no box. In 2.1.0, a cursor from `seekIsoBox`, `seekIsoBoxes`, or `iterateChildBoxes` has no level, so its count starts at 0. With this RFC, those cursors have the level of their box. The count of levels then includes the levels above those cursors. The fix for a box with a `size` of 0 in a child list ([#799](https://github.com/streaming-video-technology-alliance/common-media-library/pull/799)) merged this part first.

### Cursor object

In 2.1.0, a cursor is an object literal with 7 keys, and `depth` is an eighth key on some cursors. This RFC adds `parent` and makes `depth` a key of every cursor. On V8 5.3, an object literal with 9 keys is slower than a literal with 8 keys. [A 9-key object literal](#a-9-key-object-literal) has the measurement.

So `createIsoBoxReadCursor` and the internal `createCursorAt` write a literal with 8 keys, and one statement after the literal sets `depth`. A cursor is still a plain object. `Object.keys` returns the keys of 2.1.0 in their order, with `parent` after `end` and `depth` as the last key.

## Drawbacks

- Each cursor has two more fields than in 2.1.0: `parent` and `depth`.
- The depth limit counts from the first box of the data after a seek. A file with more than 128 levels reads through `seekIsoBox` in 2.1.0 and throws with this RFC.
- A reader must compute the header size of the parent box.
- **Size.** Every bundle with a read function grows, also for an adopter who never reads the field.

  | Bundle | Minified before | Minified change | Gzipped before | Gzipped change |
  |---|---|---|---|---|
  | `readIsoBoxes` | 1875 B | +75 B | 1030 B | +40 B |
  | `iterateChildBoxes` and `createIsoBoxReadCursor` | 1301 B | +66 B | 705 B | +41 B |
  | `seekIsoBox` | 1459 B | +114 B | 752 B | +60 B |
  | `seekIsoBoxes` | 1450 B | +106 B | 753 B | +56 B |
  | `readIsoBoxes`, `nextIsoBox`, `iterateChildBoxes`, `seekIsoBox`, `seekIsoBoxes`, `createIsoBoxReadCursor` | 3420 B | +276 B | 1574 B | +119 B |

  The bundler is `vp pack` with `--minify`, ESM output, and the browser platform. Each bundle imports the `src` folder of the package. `gzip -9` counted the bytes from standard input, with no source map comment. Each "before" value is the same bundle at commit `c2439832f`, with the source of 2.1.0. So each change includes the cost of the `depth` key, and [#799](https://github.com/streaming-video-technology-alliance/common-media-library/pull/799) merged that key first.

- **Time in Node.** Node 24.22.3, one process for each variant and case, 7 rounds, order alternating. The value is the median of the process medians.

  | Case | 2.1.0 | This RFC | Change |
  |---|---|---|---|
  | `readIsoBoxes`, 20,000 flat boxes with a reader | 397.2 µs | 392.8 µs | -1.1% |
  | `readIsoBoxes`, `captions_fragmented.mp4`, default readers | 74.98 µs | 74.20 µs | -1.0% |
  | `readIsoBoxes`, `dash-chunks-prft.m4s`, default readers | 31.18 µs | 30.97 µs | -0.7% |
  | `seekIsoBox` to `stsd` | 277.2 ns | 285.1 ns | +2.8% |
  | `seekIsoBoxes`, 2,000 results | 68.05 µs | 58.57 µs | -13.9% |
  | `iterateChildBoxes`, 20,000 boxes | 826.1 µs | 903.9 µs | +9.4% |

  A full read does not change. `iterateChildBoxes` is about 4 ns slower for each cursor. A second series gave the same changes for the last three rows, within 0.5 points.

- **Time on Chrome 53.** Electron 1.4.16 (Chromium 53.0.2785.143, V8 5.3.332.47) under Rosetta, one launch for each sample, order alternating. The value is the median of six launch medians, in µs for each call, with the range of the six.

  | Case | 2.1.0 | This RFC | Change |
  |---|---|---|---|
  | `iterateChildBoxes`, 20,000 boxes | 20,129 (19,816 to 20,747) | 20,669 (19,976 to 21,148) | +2.7% |
  | `seekIsoBoxes`, 2,000 results | 689 (648 to 713) | 757 (732 to 847) | +9.7% |
  | `readIsoBoxes`, 12,000 nested boxes | 13,143 (13,084 to 13,313) | 13,100 (12,945 to 13,314) | -0.3% |

  `readIsoBoxes` does not change, and the ranges of `iterateChildBoxes` overlap. `seekIsoBoxes` is about 35 ns slower for each result, and its ranges do not overlap. Node and Chrome 53 disagree about the direction of the `seekIsoBoxes` change. No test found the cause.

## Rationale and alternatives

### A `quickTime` field in `readAudioSampleEntry`

The issue proposed that `readAudioSampleEntry` returns the extra bytes in a `quickTime` field, and that `readStsd` passes its version to the entry reader. The package would then have a field of a vendor format in a type of ISO/IEC 14496-12. Each adopter would also get the code, with or without QuickTime input. Rejected.

### A second argument for the reader

`readStsd` could pass its version to the reader of each entry. That argument serves one box type. A reader that an adopter calls on a cursor from `seekIsoBox` gets no argument. Rejected.

### A reference to the cursor of the parent box

`parent` could be the cursor of the parent box. `readChildBoxes` uses one cursor for every box and changes its fields for each box. So the cursor of the parent box does not exist as an object while a reader runs. A reference needs one new cursor for each box, or a copy of the fields. A position is one number, and `view` already has the bytes. Rejected.

### The first byte of the body of the parent box

The value could be the first byte after the header. A reader would then not compute the header size. But the reader could not read the size or the type of the parent box, and the body of a `uuid` box needs a second rule. Not proposed.

### A 9-key object literal

The first prototype added `parent` and `depth` to the object literal of the cursor. In Node, the functions that create cursors were 1 to 6 percent slower. On Chrome 53, `iterateChildBoxes` was 14 percent slower and `seekIsoBoxes` 16 percent slower. Variants with one change each found the cause: a literal with 9 keys. A literal with 8 keys, with `parent` or with `depth`, has the speed of 2.1.0. Rejected.

### An internal class

One internal class could create every cursor, with a constructor that sets the nine fields. On Chrome 53, the class has the speed of 2.1.0 within the noise of the test, like the 8-key literal. The class has no key limit. But its bundles are 26 to 52 bytes larger after gzip than the bundles of the 8-key literal. A cursor would also no longer be a plain object, so `assert.deepStrictEqual` of a cursor against a plain object would fail. Rejected.

## Prior art

- codem-isoboxer 0.3.10 gives each box a `_parent` field with the object of the parent box. Its parser creates one object for each box, so the reference costs nothing more.
- hls.js reads 28 bytes for every audio sample entry and has no rule for the QuickTime layouts.
- shaka-player and moq-playa skip 16 or 36 bytes by `entry_version` alone.

## Unresolved questions

The maintainer decided the question on 2026-12-07.

1. **Class or 8-key literal.** An internal class and an 8-key literal with one assignment both avoid the cost of a 9-key literal on V8 5.3. **Decision:** the 8-key literal. It has the smaller bundles and keeps a cursor a plain object. No test measured a literal with two assignments, so a tenth field needs a new measurement.

## Future possibilities

- `readAudioSampleEntry` still reads the child boxes of a QuickTime entry at the wrong position, with no error. ISO/IEC 14496-12:2015 does not allow an `entry_version` other than 0 in an `stsd` box of version 0. With `cursor.parent`, the function can read the version of the `stsd` box and detect such an entry. A separate RFC for version 3.0.0 proposes that change. The 2026 edition states a different rule for the version of the `stsd` box, and that RFC has the question.

## Final Decision

Accepted on 2026-12-07. The maintainer stated that the RFC is approved if it has no open question, and decided the one [unresolved question](#unresolved-questions) on the same date.

The field gives a custom reader the one value that it cannot get today: the position of its parent box. The package then needs no field of a vendor format for issue [#788](https://github.com/streaming-video-technology-alliance/common-media-library/issues/788). The implementation has the changelog entries and a section of the reading guide.
