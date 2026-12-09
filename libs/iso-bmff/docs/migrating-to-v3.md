---
title: Migrating to Version 3
description: Update code from version 2 to version 3.0.0
---

# Migrating to Version 3

Version 3.0.0 changes the result of a built-in reader for a box with an unknown version. The compiler reports each use of the result of a direct call as a box.

The guide uses two terms:

- A **box object** is an object with a `type` field and the fields of the box, such as the result of `readTfdt`.
- A **raw box** is the result of `readIsoBoxes` for a box that no reader read: `{ type, bytes, headerSize }`.

## Unknown box versions

ISO/IEC 14496-12:2026, clause 4.2.2, requires a reader to skip a full box with an unrecognized version. In version 2, every built-in reader returns a box object for every version. A `tfdt` box of version 2 then gives a decode time from the layout of version 0.

In version 3.0.0, 41 built-in readers return `undefined` for a version that the syntax of the box does not define. [Unknown box versions](reading-boxes.md#unknown-box-versions) in the reading guide lists the 41 readers and their known versions. `readPssh`, `readTenc`, and the writers do not change.

The change has three effects:

- **A use of the result as a box does not compile.** The result type of each of the 41 readers is `Box | undefined`. A field read on the result is an error. An assignment of the result to a variable of the box type is also an error.
- **A direct call returns `undefined` for an unknown version.** JavaScript code that reads a field of the result with no test throws a `TypeError`.
- **A list of boxes has a raw box for an unknown version.** Code that tests `box.type` and then reads a field gets `undefined` for the field.

The last two effects apply only to a box with a version that the spec does not define.

The compiler does not report two patterns: a spread of the result, and an argument that accepts `undefined`. The table at the end of this section has the replacement for each pattern.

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
| A custom reader that spreads a built-in result: `{ ...readEmsg(cursor), frames }` | Return `undefined` if the built-in reader returns `undefined`. See [Extending a built-in reader](reading-boxes.md#extending-a-built-in-reader). The compiler reports the spread only for a reader in a `readers` map. In JavaScript, the reader returns an object with no `type`, and `readIsoBoxes` keeps that object in the list. |
| A reader result as an argument that accepts `undefined`, such as `resolveTrunSamples(trun, readTfhd(cursor), trex)` | The call compiles with no change. For an unknown version, the call uses only the defaults of the `trex` box. Test the result of `readTfhd` before the call. |
| A call through the `IsoBoxReader` type | The result type is `B \| undefined`. Test the result. |
| A test of `version` after a read, such as `tfdt.version > 1`, to reject an unknown version | A test of the result for `undefined`, or `isIsoBoxType` in a list |
| `readEmsg` returns empty strings, zeros, and all bytes in `messageData` for version 2 or above | `readEmsg` returns `undefined`. In a list, the box is a raw box. The bytes of the earlier `messageData` are `box.bytes.subarray(box.headerSize + 4)`. |
| `readCtts` returns `entryCount` and an empty `entries` list for version 2 or above | `readCtts` returns `undefined`. In a list, the box is a raw box. |
| A `tfhd` box of version 1, or another box of the 41 types with an unknown version, is a box object | The box is a raw box |

A custom reader of any box type can also return `undefined`. `readIsoBoxes` then returns a raw box for that box.

To write a box with a version that the package does not know, pass a raw box. The write functions copy its bytes. A read and then a write of such a box return the source bytes.
