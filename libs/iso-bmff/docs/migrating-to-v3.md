---
title: Migrating to Version 3
description: Update code from version 2 to version 3.0.0
---

# Migrating to Version 3

Version 3.0.0 changes the result of a built-in reader for a box with an unknown version. Version 3.0.0 also makes the `subs` and `emsg` box types unions on `version`. The compiler reports each line that needs a change.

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

## The `subs` and `emsg` box types

In version 3.0.0 of the package, `SubSampleInformationBox` (`subs`) and `EventMessageBox` (`emsg`) are unions on `version`. The set of fields of the two boxes differs between the versions. Every other box type keeps `version: number`.

- **`EventMessageBox`.** The version 0 form has `presentationTimeDelta`, and the version 1 form has `presentationTime`.
- **`SubSampleInformationBox`.** The form of versions 0 and 1 does not change. The new form of version 2 has the fields that ISO/IEC 14496-12:2026, clause 8.7.7, defines for that version.

The change is at compile time, with one exception: `writeSubs` throws a `RangeError` for a box object of version 2. No result of a reader changes. `readSubs` returns `undefined` for a box of version 2, so no built-in reader returns the version 2 form.

Test `version` before you read a field that only one version has:

```typescript
import {
	createDefaultReaderConfig,
	isIsoBoxType,
	readIsoBoxes,
} from "@svta/cml-iso-bmff";

for (const box of readIsoBoxes(buffer, createDefaultReaderConfig())) {
	if (isIsoBoxType("subs", box) && box.version !== 2) {
		// A box of version 0 or 1: every sub-sample has every field.
		console.log(box.entries[0]?.subsamples[0]?.subsamplePriority);
	}

	if (isIsoBoxType("emsg", box)) {
		// Version 0 has `presentationTimeDelta`, and version 1 has `presentationTime`.
		console.log(
			box.version === 1 ? box.presentationTime : box.presentationTimeDelta,
		);
	}
}
```

In the table, the column headings name the version of the package. Each other version is the version of a box.

| Package version 2 | Package version 3.0.0 |
|---|---|
| `subsamplePriority`, `discardable`, and `codecSpecificParameters` of a `subs` sub-sample are numbers | The three fields are `number \| undefined` before a test of `version`. After the test `box.version !== 2`, the three fields are numbers. `subsampleSize` and `sampleDelta` need no test. |
| A read of `presentationTimeDelta` or `presentationTime` of an `emsg` box is `number \| undefined` | No change, so `box.presentationTimeDelta ?? box.presentationTime` still compiles. After a test of `version`, the time field of that version is a number. |
| An `emsg` box object of version 0 with no `presentationTimeDelta`, or of version 1 with no `presentationTime`, compiles | The box object is an error. Add the time field of the version. |
| A `subs` or `emsg` box object in a variable with no type compiles at the write call | The write call is an error, because `version` is a `number` in that variable. Give the variable the box type, or use `satisfies`. See [Type safety](writing-boxes.md#type-safety). |
| A custom reader for `subs` or `emsg` returns the result of `readUint8` as `version` | The result is an error. Test the value with `!==`, such as `if (version !== 0) { return }`, or use a cast. A test with `>` does not narrow a `number`. |
| `writeSubs` writes a box object of version 2 with the layout of version 0, or throws a `RangeError` from `writeUint8` | `writeSubs` throws a `RangeError`: `writeSubs: no layout for version 2` |
| `FullBox` and `SubSampleInformationEntry` have no type parameter | Each has one type parameter with a default. A use with no type argument does not change. |

A later minor release adds the version 2 layout to `readSubs` and `writeSubs`. A `subs` box of version 2 is then a box object in place of a raw box. See [Changes in a minor release](reading-boxes.md#changes-in-a-minor-release).
