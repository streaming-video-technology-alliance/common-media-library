---
title: Migrating to Version 3
description: Update code from version 2 to version 3.0.0
---

# Migrating to Version 3

Version 3.0.0 changes the result of a built-in reader for a box with an unknown version. It also changes the result of the audio sample entry readers for an entry with a layout that ISO/IEC 14496-12 does not define. The compiler reports each direct call that needs a change.

The guide uses two terms:

- A **box object** is an object with a `type` field and the fields of the box, such as the result of `readTfdt`.
- A **raw box** is the result of `readIsoBoxes` for a box that no reader read: `{ type, bytes, headerSize }`.

## Unknown box versions

ISO/IEC 14496-12:2026, clause 4.2.2, requires a reader to skip a full box with an unrecognized version. In version 2, every built-in reader returns a box object for every version. A `tfdt` box of version 2 then gives a decode time from the layout of version 0.

In version 3.0.0, 41 built-in readers return `undefined` for a version that the syntax of the box does not define. [Unknown box versions](reading-boxes.md#unknown-box-versions) in the reading guide lists the 41 readers and their known versions. `readPssh`, `readTenc`, and the writers do not change.

The change has three effects:

- **A direct call does not compile.** The result type of each of the 41 readers is `Box | undefined`. A field read on the result is an error. An assignment of the result to a variable of the box type is also an error.
- **A direct call returns `undefined` for an unknown version.** JavaScript code that reads a field of the result with no test throws a `TypeError`.
- **A list of boxes has a raw box for an unknown version.** Code that tests `box.type` and then reads a field gets `undefined` for the field.

The last two effects apply only to a box with a version that the spec does not define.

Test the result of a direct call before you read a field:

```typescript
import { readTfdt, seekIsoBox } from "@svta/cml-iso-bmff";

const cursor = seekIsoBox(buffer, ["moof", "traf", "tfdt"]);

// Version 2: const time = cursor ? readTfdt(cursor).baseMediaDecodeTime : null;
const time = cursor ? readTfdt(cursor)?.baseMediaDecodeTime : null;
```

In a list of boxes, narrow each box with `isIsoBoxType`. The function returns `false` for a raw box:

```typescript
import { isIsoBoxType, readIsoBoxes, readTfdt } from "@svta/cml-iso-bmff";

for (const box of readIsoBoxes(buffer, { readers: { tfdt: readTfdt } })) {
	if (isIsoBoxType("tfdt", box)) {
		console.log(box.baseMediaDecodeTime);
	}
}
```

| Version 2 | Version 3.0.0 |
|---|---|
| `readTfdt(cursor).baseMediaDecodeTime` | `readTfdt(cursor)?.baseMediaDecodeTime`, or a test of the result for `undefined` |
| `const box: MovieFragmentHeaderBox = readMfhd(cursor)` | `const box = readMfhd(cursor)`, then a test of `box` |
| A custom reader that spreads a built-in result: `{ ...readEmsg(cursor), frames }` | Return `undefined` if the built-in reader returns `undefined`. See [Extending a built-in reader](reading-boxes.md#extending-a-built-in-reader). |
| A call through the `IsoBoxReader` type | The result type is `B \| undefined`. Test the result. |
| A test of `version` after a read, such as `tfdt.version > 1`, to reject an unknown version | A test of the result for `undefined`, or `isIsoBoxType` in a list |
| `readEmsg` returns empty strings, zeros, and all bytes in `messageData` for version 2 or above | `readEmsg` returns `undefined`. In a list, the box is a raw box, and the body is `box.bytes.subarray(box.headerSize)`. |
| `readCtts` returns `entryCount` and an empty `entries` list for version 2 or above | `readCtts` returns `undefined`. In a list, the box is a raw box. |
| A `tfhd` box of version 1, or another box of the 41 types with an unknown version, is a box object | The box is a raw box |

A custom reader of any box type can also return `undefined`. `readIsoBoxes` then returns a raw box for that box.

To write a box with a version that the package does not know, pass a raw box. The write functions copy its bytes. A read and then a write of such a box return the source bytes.

## Audio sample entries with no ISO layout

ISO/IEC 14496-12, clause 12.2.3, defines two layouts of an audio sample entry. Both layouts have 28 bytes of fields, then child boxes. Some files have another layout. The sound description of a QuickTime file with an `entry_version` of 1 or 2 has 16 or 36 more bytes before its child boxes.

In version 2, `readAudioSampleEntry` reads the child boxes after 28 bytes for every entry. For such a sound description, the child boxes are wrong, and a write of the result drops bytes.

In version 3.0.0, `readAudioSampleEntry`, `readMp4a`, and `readEnca` return `undefined` for an entry with a layout that the specification does not define. [Audio sample entries with no ISO layout](reading-boxes.md#audio-sample-entries-with-no-iso-layout) in the reading guide has the rules. The rules apply to each audio key of `createDefaultReaderConfig`. `AudioSampleEntry`, `readVisualSampleEntry`, and the writers do not change.

The change has three effects:

- **A direct call does not compile.** The result type of the three readers is `AudioSampleEntry | undefined`. A field read on the result is an error.
- **A direct call returns `undefined` for an entry with no ISO layout.** JavaScript code that reads a field of the result with no test throws a `TypeError`.
- **A list of boxes has a raw box for an entry with no ISO layout.** The raw box has every byte of the entry, and a write returns the source bytes.

The last two effects apply only to an entry with no ISO layout. That entry has an `entry_version` of 2 or above, or an `entry_version` of 1 in a parent box of version 0.

Test the result of a direct call before you read a field:

```typescript
import { readMp4a, seekIsoBox } from "@svta/cml-iso-bmff";

const stsd = seekIsoBox(buffer, ["moov", "trak", "mdia", "minf", "stbl", "stsd"]);

if (stsd) {
	stsd.pos += 8; // version, flags, and entry_count

	const cursor = seekIsoBox(stsd, ["mp4a"]);

	// Version 2: const channels = cursor ? readMp4a(cursor).channelCount : null;
	const channels = cursor ? readMp4a(cursor)?.channelCount : null;
}
```

In a list of boxes, narrow each entry with `isIsoBoxType`:

```typescript
import {
	createDefaultReaderConfig,
	findIsoBox,
	isIsoBoxType,
	readIsoBoxes,
} from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(buffer, createDefaultReaderConfig());
const stsd = findIsoBox(boxes, (box) => isIsoBoxType("stsd", box));

for (const entry of stsd?.boxes ?? []) {
	if (isIsoBoxType("mp4a", entry)) {
		console.log(entry.channelCount);
	}
}
```

| Version 2 | Version 3.0.0 |
|---|---|
| `readMp4a(cursor).channelCount` | `readMp4a(cursor)?.channelCount`, or a test of the result for `undefined` |
| `const entry: AudioSampleEntry<"mp4a"> = readMp4a(cursor)` | `const entry = readMp4a(cursor)`, then a test of `entry` |
| A custom reader that spreads a built-in result: `{ ...readMp4a(cursor), codec }` | Return `undefined` if the built-in reader returns `undefined` |
| A test of `entry.type` in `stsd.boxes`, then a read of `entry.channelCount` | `isIsoBoxType("mp4a", entry)`, which returns `false` for a raw box |
| A QuickTime sound description of version 1 or 2 is an entry with wrong child boxes | The entry is a raw box. A custom reader returns its fields and its child boxes. See [Reading a field of the parent box](reading-boxes.md#reading-a-field-of-the-parent-box). |
| An `AudioSampleEntryV1` in an `stsd` box of version 0 is an entry with its child boxes | The entry is a raw box. To read its child boxes, add a custom reader that reads them after the 28 bytes of fields. |
