---
title: Migrating to Version 3
description: Update code from version 2 to version 3.0.0
---

# Migrating to Version 3

Version 3.0.0 changes the result of a built-in reader for a box with an unknown version. The compiler reports each use of the result of a direct call as a box. Version 3.0.0 also makes the `subs` and `emsg` box types unions on `version`.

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
| A test of `version` after a read, such as `tfdt.version > 1`, to reject an unknown version | A test of the result for `undefined`, or `isIsoBoxType` in a list |
| `readEmsg` returns empty strings, zeros, and all bytes in `messageData` for version 2 or above | `readEmsg` returns `undefined`. In a list, the box is a raw box. The bytes of the earlier `messageData` are `box.bytes.subarray(box.headerSize + 4)`. |
| `readCtts` returns `entryCount` and an empty `entries` list for version 2 or above | `readCtts` returns `undefined`. In a list, the box is a raw box. |
| A `tfhd` box of version 1, or another box of the 41 types with an unknown version, is a box object | The box is a raw box |

A custom reader of any box type can also return `undefined`. `readIsoBoxes` then returns a raw box for that box.

To write a box with an unknown version, pass a raw box. The write functions copy its bytes. A read and then a write of such a box return the source bytes.

## The `subs` and `emsg` box types

In version 3.0.0 of the package, `SubSampleInformationBox` (`subs`) and `EventMessageBox` (`emsg`) are unions on `version`. The set of fields of the two boxes differs between the versions. Every other box type keeps `version: number`.

- **`EventMessageBox`.** The version 0 form has `presentationTimeDelta`, and the version 1 form has `presentationTime`.
- **`SubSampleInformationBox`.** The form of versions 0 and 1 does not change. The new form of version 2 has the fields that ISO/IEC 14496-12:2026, clause 8.7.7, defines for that version.

The change is at compile time, with one exception: `writeSubs` throws a `RangeError` for a box object of version 2. No result of a reader changes. `readSubs` returns `undefined` for a box of version 2, so no built-in reader returns the version 2 form.

Test `version` before you read a field that only one version has. [Fields that depend on the version](reading-boxes.md#fields-that-depend-on-the-version) in the reading guide has an example.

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
