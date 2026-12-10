---
title: Migrating to Version 3
description: Update code from version 2 to version 3.0.0
---

# Migrating to Version 3

Version 3.0.0 changes the result of a built-in reader for a box with an unknown version. It also changes the result of a reader of an audio sample entry for an entry with no ISO layout. The compiler reports each use of the result of a direct call as a box.

The guide uses two terms:

- A **box object** is an object with a `type` field and the fields of the box, such as the result of `readTfdt`.
- A **raw box** is `{ type, bytes, headerSize }`. `readIsoBoxes` returns a raw box for a box with no reader and a type outside `CONTAINERS`. `readIsoBoxes` also returns a raw box if the reader of the box returns `undefined`.

## Unknown box versions

ISO/IEC 14496-12:2026, clause 4.2.2, requires a reader to skip a full box if the reader does not know the version of the box. In version 2 of the package, every built-in reader returns a box object for every box version. A `tfdt` box with a `version` of 2 then gives a decode time from the layout of version 0.

In version 3.0.0, 41 built-in readers return `undefined` for an unknown version. [Unknown box versions](reading-boxes.md#unknown-box-versions) in the reading guide defines that term and lists the 41 readers with their known versions. `readPssh`, `readTenc`, and the writers do not change.

The change has three effects:

- **A use of the result as a box does not compile.** The result type of each of the 41 readers includes `undefined`. A field read on the result is an error. An assignment of the result to a variable of the box type is also an error.
- **A direct call returns `undefined` for an unknown version.** JavaScript code that reads a field of the result with no test throws a `TypeError`.
- **A list of boxes has a raw box for an unknown version.** Code that tests `box.type` and then reads a field gets `undefined` for the field.

The last two effects apply only to a box with an unknown version.

The compiler does not report two patterns: a spread of the result, and an argument that accepts `undefined`.

Test the result of a direct call before you read a field. In a list of boxes, narrow each box with `isIsoBoxType`. The function returns `false` for a raw box. [Unknown box versions](reading-boxes.md#unknown-box-versions) in the reading guide has an example of each case. The table shows each pattern and its replacement:

| Package version 2 | Package version 3.0.0 |
|---|---|
| `readTfdt(cursor).baseMediaDecodeTime` | `readTfdt(cursor)?.baseMediaDecodeTime`, or a test of the result for `undefined` |
| `const box: MovieFragmentHeaderBox = readMfhd(cursor)` | `const box = readMfhd(cursor)`, then a test of `box` |
| A custom reader that spreads a built-in result: `{ ...readEmsg(cursor), frames }` | Return `undefined` if the built-in reader returns `undefined`. See [Extending a built-in reader](reading-boxes.md#extending-a-built-in-reader). The compiler reports the spread only for a reader in a `readers` map. In JavaScript, the reader returns an object with no `type`, and `readIsoBoxes` keeps that object in the list. |
| A reader result as an argument that accepts `undefined`, such as `resolveTrunSamples(trun, readTfhd(cursor), trex)` | The call compiles with no change. For an unknown version, the call uses only the defaults of the `trex` box. Test the result of `readTfhd` before the call. |
| A call through the `IsoBoxReader` type | The result type is `B \| undefined`. Test the result. |
| A call through the `IsoUuidBoxReader` type | The result type includes `undefined`. Test the result. |
| `IsoBoxReaderMap<IsoInt64>` with a `uuid` reader that takes `IsoBoxReadCursor<number>` | The map does not compile. Give the reader the cursor type `IsoBoxReadCursor<IsoInt64>`, as for every other key. |
| A test of `version` after a read, such as `tfdt.version > 1`, to reject an unknown version | A test of the result for `undefined`, or `isIsoBoxType` in a list |
| `readEmsg` returns empty strings, zeros, and all bytes in `messageData` for version 2 or above | `readEmsg` returns `undefined`. In a list, the box is a raw box. The bytes of the earlier `messageData` are `box.bytes.subarray(box.headerSize + 4)`. |
| `readCtts` returns `entryCount` and an empty `entries` list for version 2 or above | `readCtts` returns `undefined`. In a list, the box is a raw box. |
| A `tfhd` box of version 1, or another box of the 41 types with an unknown version, is a box object | The box is a raw box |

A custom reader of any box type can also return `undefined`. `readIsoBoxes` then returns a raw box for that box.

To write a box with an unknown version, pass a raw box. The write functions copy its bytes. A read and then a write of such a box return the source bytes.

## Audio sample entries with no ISO layout

In version 2 of the package, `readAudioSampleEntry` reads the child boxes after 28 bytes for every entry. For a sound description of a QuickTime file with an `entry_version` of 1 or 2, the child boxes are then wrong. A write of that result drops bytes.

In version 3.0.0, `readAudioSampleEntry`, `readMp4a`, and `readEnca` return `undefined` for an entry with no ISO layout. [Audio sample entries with no ISO layout](reading-boxes.md#audio-sample-entries-with-no-iso-layout) in the reading guide defines that term and has the rules. The rules apply to each audio key of `createDefaultReaderConfig`. `AudioSampleEntry`, `readVisualSampleEntry`, and the writers do not change.

The change has three effects:

- **A use of the result as a box does not compile.** The result type of the three readers includes `undefined`. A field read on the result is an error.
- **A direct call returns `undefined` for an entry with no ISO layout.** JavaScript code that reads a field of the result with no test throws a `TypeError`.
- **A list of boxes has a raw box for an entry with no ISO layout.** The raw box has every byte of the entry box, and a write returns the source bytes.

The last two effects apply only to an entry with no ISO layout.

Test the result of a direct call before you read a field. In a list of boxes, narrow each entry with `isIsoBoxType`. The section of the reading guide has an example of each case. The table shows each pattern and its replacement:

| Package version 2 | Package version 3.0.0 |
|---|---|
| `readMp4a(cursor).channelCount` | `readMp4a(cursor)?.channelCount`, or a test of the result for `undefined` |
| `const entry: AudioSampleEntry<"mp4a"> = readMp4a(cursor)` | `const entry = readMp4a(cursor)`, then a test of `entry` |
| A custom reader that spreads a built-in result: `{ ...readMp4a(cursor), codec }` | Return `undefined` if the built-in reader returns `undefined` |
| A test of `entry.type` in `stsd.boxes`, then a read of `entry.channelCount` | `isIsoBoxType("mp4a", entry)`, which returns `false` for a raw box |
| A sound description of a QuickTime file with an `entry_version` of 1 or 2 is an entry with wrong child boxes | The entry is a raw box. A custom reader returns its fields and its child boxes. See [Reading a field of the parent box](reading-boxes.md#reading-a-field-of-the-parent-box). |
| An `AudioSampleEntryV1` in an `stsd` box of version 0 is an entry with its child boxes | The entry is a raw box. To read its child boxes, add a custom reader that reads them after the 28 bytes of fields. |
