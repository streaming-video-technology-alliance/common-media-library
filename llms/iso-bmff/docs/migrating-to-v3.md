---
title: Migrating to Version 3
description: Update code from version 2 to version 3.0.0
---

# Migrating to Version 3

Version 3.0.0 changes the result of a built-in reader for a box with an unknown version. It also changes the result of a reader of an audio sample entry for an entry with no ISO layout. It also changes the result of `readMeta` for a `meta` box with the QuickTime layout. The compiler reports each use of the result of a direct call as a box.

The compiler reports a result that can be `undefined` only with the `strictNullChecks` option. The `strict` option includes that option. Without that option, search for each direct call of a reader that [Unknown box versions](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#unknown-box-versions) in the reading guide lists. Search also for `readAudioSampleEntry`, `readMp4a`, and `readEnca`.

Version 3.0.0 also makes the `subs` and `emsg` box types unions on `version`. Version 3.0.0 also reads and writes version 2 of the `subs` box. The compiler reports each use of the two box types that needs a change.

Version 3.0.0 also reads and writes the `ssrt` box of ISO/IEC 14496-12:2026.

Version 3.0.0 also reads and writes three boxes of an encrypted fragment: `saio`, `saiz`, and `senc`. Code that finds a raw box of these types with the test `"bytes" in box` still compiles, and no longer finds the box.

Version 3.0.0 also reads and writes three child boxes of a sample entry: `avcC`, `esds`, and `pasp`. The same test then finds only an `avcC` or `esds` box that the type cannot hold.

Version 3.0.0 also makes the `value` field of the `kind` box optional.

Version 3.0.0 also uses the names of ISO/IEC 14496-12:2026. Version 2 uses the names of the 2015 edition. The compiler reports most of the changed names.

Version 3.0.0 also finds a writer only as an own property of the `writers` map. The compiler does not report this change.

The tables in this guide list each change and its replacement.

If your program uses `@svta/cml-drm` or `@svta/cml-c2pa`, update that package in the same step. `@svta/cml-drm` 1.2.0 and `@svta/cml-c2pa` 1.8.1 require version 2 of `@svta/cml-iso-bmff`.

The guide uses two terms:

- A **box object** is an object with a `type` field and the fields of the box, such as the result of `readTfdt`.
- A **raw box** is `{ type, bytes, headerSize }`. `readIsoBoxes` returns a raw box for a box with no reader and a type outside `CONTAINERS`. `readIsoBoxes` also returns a raw box if the reader of the box returns `undefined`.

## Unknown box versions

ISO/IEC 14496-12:2026, clause 4.2.2, requires a reader to skip a full box if the reader does not know the version of the box. In version 2 of the package, every built-in reader reads a box of every version. A `tfdt` box with a `version` of 2 then gives a decode time from the layout of version 0. A read of some boxes with a version that the reader does not know then throws a `RangeError`.

Version 3.0.0 changes 41 built-in readers. Each of the 41 readers now returns `undefined` for an unknown version. [Unknown box versions](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#unknown-box-versions) in the reading guide defines that term and lists each reader with its known versions. That table also lists five new readers with the same rule: `readEsds`, `readSaio`, `readSaiz`, `readSenc`, and `readSsrt`. `readPssh`, `readTenc`, and the writers do not change.

The change has three effects:

- **A use of the result as a box does not compile.** The result type of each of the 41 readers includes `undefined`. A field read on the result is an error. An assignment of the result to a variable of the box type is also an error.
- **A direct call returns `undefined` for an unknown version.** JavaScript code that reads a field of the result with no test throws a `TypeError`.
- **A list of boxes has a raw box for an unknown version.** Code that tests `box.type` and then reads a field gets `undefined` for the field.

The last two effects apply only to a box with an unknown version.

The compiler does not report two patterns: a spread of the result, and an argument that accepts `undefined`.

Test the result of a direct call before you read a field. In a list of boxes, narrow each box with `isIsoBoxType`. The function returns `false` for a raw box. [Unknown box versions](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#unknown-box-versions) in the reading guide has an example of each case. The table shows each pattern and its replacement:

| Package version 2 | Package version 3.0.0 |
|---|---|
| `readTfdt(cursor).baseMediaDecodeTime` | `readTfdt(cursor)?.baseMediaDecodeTime`, or a test of the result for `undefined` |
| `const box: MovieFragmentHeaderBox = readMfhd(cursor)` | `const box = readMfhd(cursor)`, then a test of `box` |
| A custom reader that spreads a built-in result: `{ ...readEmsg(cursor), frames }` | Return `undefined` if the built-in reader returns `undefined`. See [Extending a built-in reader](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#extending-a-built-in-reader). The compiler reports the spread only for a reader in a `readers` map. In JavaScript, the reader returns an object with no `type`, and `readIsoBoxes` keeps that object in the list. |
| A reader result as an argument that accepts `undefined`, such as `resolveTrunSamples(trun, readTfhd(cursor), trex)` | The call compiles with no change. For an unknown version, the call uses only the defaults of the `trex` box. Test the result of `readTfhd` before the call. |
| A call through the `IsoBoxReader` type | The result type is `B \| undefined`. Test the result. |
| A call through the `IsoUuidBoxReader` type | The result type includes `undefined`. Test the result. |
| `IsoBoxReaderMap<IsoInt64>` with a `uuid` reader that takes `IsoBoxReadCursor<number>` | The map does not compile. Give the reader the cursor type `IsoBoxReadCursor<IsoInt64>`, as for every other key. |
| A test of `version` after a read, such as `tfdt.version > 1`, to reject an unknown version | A test of the result for `undefined`, or `isIsoBoxType` in a list. To report the version, read `cursor.view.getUint8(cursor.pos)` before the call. In a list, the version is `box.bytes.subarray(box.headerSize)[0]` of the raw box. |
| `readEmsg` returns empty strings, zeros, and all bytes in `messageData` for version 2 or above | `readEmsg` returns `undefined`. In a list, the box is a raw box. The bytes of the earlier `messageData` are `box.bytes.subarray(box.headerSize).subarray(4)`. |
| `readCtts` returns `entryCount` and an empty `entries` list for version 2 or above | `readCtts` returns `undefined`. In a list, the box is a raw box. |
| A `tfhd` box of version 1, or another box of the 41 types with an unknown version, is a box object | The box is a raw box |
| A read of some boxes with an unknown version throws a `RangeError`. An example is a `tfdt` box of version 2 with no bytes after `flags`. | The read throws no error. In a list, the box is a raw box. |

A custom reader of any box type can also return `undefined`. `readIsoBoxes` then returns a raw box for that box.

To write a box with an unknown version, pass a raw box. The write functions copy its bytes. A read and then a write of such a box return the source bytes.

## Audio sample entries with no ISO layout

In version 2 of the package, `readAudioSampleEntry` reads the child boxes after 28 bytes for every entry. For a sound description of a QuickTime file with an `entry_version` of 1 or 2, the child boxes are then wrong. A write of that result drops bytes.

In version 3.0.0, `readAudioSampleEntry`, `readMp4a`, and `readEnca` return `undefined` for an entry with no ISO layout. [Audio sample entries with no ISO layout](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#audio-sample-entries-with-no-iso-layout) in the reading guide defines that term and has the rules. The rules apply to each audio key of `createDefaultReaderConfig`. `AudioSampleEntry`, `readVisualSampleEntry`, and the writers do not change.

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
| A sound description of a QuickTime file with an `entry_version` of 1 or 2 is an entry with wrong child boxes | The entry is a raw box. A custom reader returns its fields and its child boxes. See [Reading a field of the parent box](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#reading-a-field-of-the-parent-box). |
| With the `truncated` option `'throw'`, a read of that sound description can throw a `RangeError` | The read throws no error |
| An `AudioSampleEntryV1` in an `stsd` box of version 0 is an entry with its child boxes | The entry is a raw box. To read its child boxes, add a custom reader that reads them after the 28 bytes of fields. |

## `meta` boxes with the QuickTime layout

The QuickTime file format defines a `meta` box with no `version` and `flags`. In version 2 of the package, `readMeta` reads `version` and `flags` from every `meta` box. A write of the result for a box with the QuickTime layout drops the child boxes.

In version 3.0.0, `readMeta` returns `undefined` for a `meta` box with the QuickTime layout. [`meta` boxes with the QuickTime layout](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#meta-boxes-with-the-quicktime-layout) in the reading guide has the test for the layout and its limits. The result type of `readMeta` includes `undefined` for an unknown box version. The QuickTime layout adds no other compiler error. `MetaBox` and `writeMeta` do not change.

| Package version 2 | Package version 3.0.0 |
|---|---|
| A `meta` box with the QuickTime layout is a box object with wrong `flags` and no child boxes | The box is a raw box, and a write returns the source bytes. A custom reader returns the child boxes. See [`meta` boxes with the QuickTime layout](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#meta-boxes-with-the-quicktime-layout). |
| A direct call of `readMeta` for that box returns the same box object | The call returns `undefined` |
| With the `truncated` option `'throw'`, a read of that box throws a `RangeError` | The read throws no error |

## The `subs` and `emsg` box types

In version 3.0.0 of the package, `SubSampleInformationBox` (`subs`) and `EventMessageBox` (`emsg`) are unions on `version`. The set of fields of the two boxes differs between the versions. Every other box type keeps `version: number`.

Version 3.0.0 also reads and writes version 2 of the `subs` box. ISO/IEC 14496-12:2026, clause 8.7.7, defines that version. The unions change no result of `readEmsg`.

Test `version` before you read a field that only one version has. [Fields that depend on the version](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#fields-that-depend-on-the-version) in the reading guide has an example and the fields of version 2.

In the table, the column headings name the version of the package. Each other version is the version of a box.

| Package version 2 | Package version 3.0.0 |
|---|---|
| `subsamplePriority`, `discardable`, and `codecSpecificParameters` of a `subs` sub-sample are numbers | The three fields are `number \| undefined` before a test of `version`. After the test `box.version !== 2`, the three fields are numbers. `subsampleSize` and `sampleDelta` need no test. |
| A read of `presentationTimeDelta` or `presentationTime` of an `emsg` box is `number \| undefined` | No change before a test of `version`, so `box.presentationTimeDelta ?? box.presentationTime` still compiles. After a test of `version`, the time field of that version is a number. After the test `box.version === 0`, the expression is an error. Read `box.presentationTimeDelta` alone. |
| An `emsg` box object of version 0 with no `presentationTimeDelta`, or of version 1 with no `presentationTime`, compiles | The box object is an error. Add the time field of the version. |
| A `subs` or `emsg` box object in a variable needs only a literal `type` at the write call, such as `{ type: "emsg" as const, version: 1, ... }` | The write call is an error, because `version` is a `number` in that variable. Give the variable the box type, or use `satisfies`. See [Type safety](https://cml.svta.org/llms/iso-bmff/docs/writing-boxes.md#type-safety). |
| An `emsg` box object with a `version` that the code selects at run time, such as `version: useV1 ? 1 : 0`, compiles | The box object is an error, also with the box type or `satisfies`. Write one box object for each version, such as `useV1 ? { ...fields, version: 1, presentationTime } : { ...fields, version: 0, presentationTimeDelta }`. A `subs` box object needs the same change if one of the versions is 2. A `subs` box object with a `version` of the type `number` is also an error. Give that `version` the type `0 \| 1`, or test that `version` with `!==`. |
| A custom reader for `subs` or `emsg` returns the result of `readUint8` as `version` | The result is an error. Declare the result type of the reader, such as `EventMessageBox \| undefined`. Then test the value with `!==`, such as `if (version !== 0) { return }`. With an inferred result type, also add a cast, such as `version: version as 0`. A test with `>` does not narrow a `number`. |
| `readSubs` reads a `subs` box of version 2 with the layout of version 0 | `readSubs` returns a box object with `isSize16Bits`, `isShortRef`, and sub-samples of the type `SubSampleInformationSubsampleV2` |
| `writeSubs` writes a box object of version 2 with the layout of version 0, or throws a `RangeError` from `writeUint8` | `writeSubs` writes the layout of version 2. The writer throws a `RangeError` for a value that does not fit its field. |
| `writeSubs` throws a `RangeError` for a `subsamplePriority` that is not an integer from 0 to 255. For a `subs` box object of version 0 or 1, the message names `writeUint8: value`. | The message names `subsamplePriority`, such as `subsamplePriority must be an integer from 0 to 255, received 256` |
| `FullBox` and `SubSampleInformationEntry` have no type parameter | `FullBox` has a type parameter for `version`, and `SubSampleInformationEntry` has one for the sub-sample. Each parameter has a default, so a use with no type argument does not change. |

## The `ssrt` box

Version 3.0.0 has `readSsrt`, `writeSsrt`, and the type `SubSampleReferenceTableBox` for the Sub-Sample Reference Table Box (`ssrt`). ISO/IEC 14496-12:2026, clause 8.7.10, defines that box. `referenceIdx` of a `subs` sub-sample is the index of an entry in the `ssrt` table.

`readSsrt` returns `undefined` for a box version other than 0, as [Unknown box versions](#unknown-box-versions) describes.

| Package version 2 | Package version 3.0.0 |
|---|---|
| An `ssrt` box with the default readers is a raw box | The box is a box object with `isShortRef` and `entries`. `createDefaultWriterConfig` has `writeSsrt` for that box object. To get a raw box, pass a `readers` map with no `ssrt` key. See [Using specific readers](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#using-specific-readers). |
| A program declares `ssrt` in `IsoCustomBoxMap` | The declaration compiles. `IsoBoxMap["ssrt"]` then requires the fields of both types. The compiler reports your reader under the `ssrt` key. The compiler also reports a box object of your type. A read of one of your fields after `isIsoBoxType("ssrt", box)` compiles and returns `undefined`. Delete the declaration. See [Changes in a minor release](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#changes-in-a-minor-release). |

## The `saio`, `saiz`, and `senc` boxes

Version 3.0.0 has a reader, a writer, and a type for each of three boxes of an encrypted fragment:

| Box | Reader and writer | Type |
|---|---|---|
| `saio` | `readSaio`, `writeSaio` | `SampleAuxiliaryInformationOffsetsBox` |
| `saiz` | `readSaiz`, `writeSaiz` | `SampleAuxiliaryInformationSizesBox` |
| `senc` | `readSenc`, `writeSenc` | `SampleEncryptionBox` |

`decodeSencSamples` returns the samples of a `senc` box, and `encodeSencSamples` creates a `senc` box from samples. See [Reading the samples of a `senc` box](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#reading-the-samples-of-a-senc-box) and [Writing the boxes of an encrypted fragment](https://cml.svta.org/llms/iso-bmff/docs/writing-boxes.md#writing-the-boxes-of-an-encrypted-fragment).

| Package version 2 | Package version 3.0.0 |
|---|---|
| A `saio`, `saiz`, or `senc` box with the default readers is a raw box | The box is a box object with no `bytes` field. Read the fields of the box object. To get a raw box, pass a `readers` map without the key. See [Using specific readers](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#using-specific-readers). |
| With the default readers, a box of the three types that is shorter than its fields is a raw box | `readIsoBoxes` throws a `RangeError` and returns no boxes. If your code does not need the three boxes, pass a `readers` map without the three keys. |
| A write of a `saio`, `saiz`, or `senc` box from the default readers returns the source bytes, also for a box with a `largesize` field | The write omits the `largesize` field, so the header is 8 bytes shorter. The offsets in the `saio` and `trun` boxes of the fragment can then address other bytes. To keep the source bytes, pass a `readers` map without the three keys. See [Writing a source box with a `largesize` field](https://cml.svta.org/llms/iso-bmff/docs/writing-boxes.md#writing-a-source-box-with-a-largesize-field). |
| A program declares `saio`, `saiz`, or `senc` in `IsoCustomBoxMap` | The declaration compiles. The key of `IsoBoxMap` then requires the fields of both types, and the compiler reports your reader and a box object of your type. Delete the declaration. See [Changes in a minor release](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#changes-in-a-minor-release). |

Version 1 of the package has other types with the names of the three box types. The guide [Migrating to version 2](https://cml.svta.org/llms/iso-bmff/docs/migrating-to-v2.md) tells you to declare a type of your own. For a migration from version 1 to version 3.0.0, use the types of the package.

## The `avcC`, `esds`, and `pasp` boxes

Version 3.0.0 has a reader, a writer, and a type for each of three child boxes of a sample entry:

| Box | Reader and writer | Type |
|---|---|---|
| `avcC` | `readAvcC`, `writeAvcC` | `AvcConfigurationBox` |
| `esds` | `readEsds`, `writeEsds` | `EsdBox` |
| `pasp` | `readPasp`, `writePasp` | `PixelAspectRatioBox` |

See [Reading `avcC`, `esds`, and `pasp` boxes](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#reading-avcc-esds-and-pasp-boxes) and [Writing `avcC`, `esds`, and `pasp` boxes](https://cml.svta.org/llms/iso-bmff/docs/writing-boxes.md#writing-avcc-esds-and-pasp-boxes).

| Package version 2 | Package version 3.0.0 |
|---|---|
| An `avcC`, `esds`, or `pasp` box with the default readers is a raw box | The box is a box object with no `bytes` field. `readAvcC` and `readEsds` return `undefined` for a box that the type cannot hold, and that box is still a raw box. To get a raw box for every box, pass a `readers` map without the key. See [Using specific readers](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#using-specific-readers). |
| With the default readers, a box of the three types that is shorter than its fields is a raw box | `readIsoBoxes` can throw a `RangeError`, and then returns no boxes. If your code does not need the three boxes, pass a `readers` map without the three keys. |
| A write of an `avcC` box from the default readers returns the source bytes | The write sets each reserved bit to 1. To keep the source bytes, pass a `readers` map with no `avcC` key. |
| A write of an `avcC` box from the default readers throws no error | `writeAvcC` throws a `RangeError` for a `lengthSizeMinusOne` of 2 and for a bit depth field of 7. It also throws for parameter sets that are not in the ascending order of their identifiers. To keep the source bytes, pass a `readers` map with no `avcC` key. |
| A write of an `esds` box from the default readers returns the source bytes | The write sets the reserved bit after `upStream` to 1. To keep the source bytes, pass a `readers` map with no `esds` key. |
| A write of a `pasp` box from the default readers returns the source bytes, also for a value of 0 | `writePasp` throws a `RangeError` for a value of 0. The write also omits bytes after the two fields. To keep the source bytes, pass a `readers` map with no `pasp` key. |
| A write of a box of the three types from the default readers keeps a `largesize` field | The write omits the `largesize` field, so the header is 8 bytes shorter. See [Writing a source box with a `largesize` field](https://cml.svta.org/llms/iso-bmff/docs/writing-boxes.md#writing-a-source-box-with-a-largesize-field). |
| A program declares `avcC`, `esds`, or `pasp` in `IsoCustomBoxMap` | The declaration compiles. The key of `IsoBoxMap` then requires the fields of both types, and the compiler reports your reader and a box object of your type. Delete the declaration. See [Changes in a minor release](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#changes-in-a-minor-release). |

## The `value` field of the `kind` box

ISO/IEC 14496-12:2026, clause 8.10.4.2, marks the `value` string of the `kind` box as optional. In version 3.0.0, `KindBox` declares `value?: string`. Version 2 declares `value: string`.

With the `strictNullChecks` option, the compiler reports a use of `value` as a `string`, such as `box.value.length`. The compiler does not report `value` in a template literal or in a `+` with a string.

| Package version 2 | Package version 3.0.0 |
|---|---|
| `readKind` returns the `value` `""` for a box with no bytes after `schemeUri` | `readKind` returns the `value` `undefined`. Test the value for `undefined`, or read `box.value ?? ""`. |
| A read and then a write of that box add one null byte | The write returns the source bytes |
| A box object with no `value` does not compile, and `writeKind` throws a `RangeError` for that box object | `writeKind` writes only `schemeUri`. Pass no `value` to write a box with no bytes after `schemeUri`. |

A box with a null byte after `schemeUri` still has the `value` `""`.

## Renamed fields

Three fields have the name of the 2026 edition. The value of each field does not change.

| Box | Type | Version 2 | Version 3.0.0 |
|---|---|---|---|
| `elst` | `EditListEntry` | `segmentDuration` | `editDuration` |
| `tfra` | `TrackFragmentRandomAccessEntry` | `sampleNumber` | `sampleDelta` |
| `mfro` | `MovieFragmentRandomAccessOffsetBox` | `mfraSize` | `parentSize` |

`sampleNumber` of the `stss` box does not change.

```typescript
import { findIsoBox, isIsoBoxType, readElst, readIsoBoxes } from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(initSegment, { readers: { elst: readElst } });
const elst = findIsoBox(boxes, (box) => isIsoBoxType("elst", box));

// Version 2: elst?.entries[0]?.segmentDuration
console.log(elst?.entries[0]?.editDuration);
```

The compiler reports an old field name on a typed box. With a string key, such as `entry["segmentDuration"]`, the compiler reports the name only with the `noImplicitAny` option. The `strict` option includes that option. The compiler does not report an old field name on a value of the type `any`. At run time, a read of an old field name returns `undefined`.

`writeElst` and `writeTfra` throw a `RangeError` for an entry that has only the old field name. `writeMfro` throws a `RangeError` for a box that has only `mfraSize`.

## Renamed types

Two box types have the class name of the 2026 edition. The package has no alias for an old type name.

| Box | Version 2 | Version 3.0.0 |
|---|---|---|
| `strk` | `SubTrack` | `SubTrackBox` |
| `strd` | `SubTrackDefinition` | `SubTrackDefinitionBox` |

`readStrk`, `writeStrk`, `readStrd`, and `writeStrd` keep their names. Their parameter types and return types use the new type names.

`SubTrackBox` is also the version 1 name of the `strk` type. The guide [Migrating to version 2](https://cml.svta.org/llms/iso-bmff/docs/migrating-to-v2.md) renames `SubTrackBox` to `SubTrack`. For a migration from version 1 to version 3.0.0, skip that rename.

## The `meco` box

The 2026 edition no longer defines the `meco` box. Version 3.0.0 removes each part of the package for that box.

| Version 2 | Version 3.0.0 |
|---|---|
| `readMeco`, `writeMeco` | A custom reader and a custom writer. See the example in this section. |
| `AdditionalMetadataContainerBox` | A box type of your program in `IsoCustomBoxMap` |
| The `meco` key of `IsoBoxMap` and `IsoBoxContainerMap` | No key. `IsoBoxMap` has the key again after a declaration in `IsoCustomBoxMap`. |
| The `meco` item of `CONTAINERS` | No item |

With no declaration of `meco` in `IsoCustomBoxMap`, the compiler reports the call `isIsoBoxType("meco", box)`. The compiler also reports a `meco` key in a `readers` map or a `writers` map.

With no reader for `meco` in the configuration, a `meco` box is a raw box:

| Call | Version 2 | Version 3.0.0 |
|---|---|---|
| `readIsoBoxes` | A box object with the child boxes in `boxes` | A raw box with `bytes` |
| `writeIsoBoxes` with that result | The same bytes | The same bytes |
| `isContainer` with that result | `true` | `false` |
| `findIsoBox`, `filterIsoBoxes`, or `traverseIsoBoxes` for a box inside the `meco` box | Finds the box | Does not find the box |
| `seekIsoBox` or `seekIsoBoxes` with a path through `meco` | Finds the box | Finds the box |

To read the child boxes, declare the box type and add a reader to the configuration:

```typescript
import {
	beginIsoBox,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	endIsoBox,
	readChildBoxes,
	readIsoBoxes,
	writeChildBoxes,
	writeIsoBoxes,
	type IsoBoxReadCursor,
	type IsoBoxWriteCursor,
	type ParsedIsoBox,
} from "@svta/cml-iso-bmff";

type MecoBox = { type: "meco"; boxes: ParsedIsoBox[] };

declare module "@svta/cml-iso-bmff" {
	interface IsoCustomBoxMap {
		meco: MecoBox;
	}
}

const readMeco = (cursor: IsoBoxReadCursor): MecoBox => ({
	type: "meco",
	boxes: readChildBoxes(cursor),
});

const writeMeco = (cursor: IsoBoxWriteCursor, box: MecoBox) => {
	const start = beginIsoBox(cursor, box.type);
	writeChildBoxes(cursor, box.boxes);
	endIsoBox(cursor, start);
};

const readConfig = createDefaultReaderConfig();
const boxes = readIsoBoxes(buffer, {
	...readConfig,
	readers: { ...readConfig.readers, meco: readMeco },
});

const writeConfig = createDefaultWriterConfig();
const bytes = writeIsoBoxes(boxes, {
	...writeConfig,
	writers: { ...writeConfig.writers, meco: writeMeco },
});
```

A write of the result of the custom reader needs the custom writer. With no writer for `meco`, `writeIsoBoxes` throws an `Error` with the message "No writer found for box type: meco".

The example reads with no `int64` option. With `readInt64AsBigInt`, call `createDefaultReaderConfig({ int64: readInt64AsBigInt })`. Also declare the `boxes` field of `MecoBox` as `ParsedIsoBox<bigint>[]` and the cursor of the reader as `IsoBoxReadCursor<bigint>`. See [Custom readers and the option](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#custom-readers-and-the-option).

## Inherited writers

Version 3.0.0 finds a writer only as an own property of the `writers` map. Version 2 also finds a writer that the map inherits from a prototype.

| `writers` map | Version 2 | Version 3.0.0 |
|---|---|---|
| An object literal, or a spread of another map | Finds the writer | Finds the writer |
| `Object.create(map)` or a class instance, with the writer on the prototype | Finds the writer | Does not find the writer |

A write of a box with no writer, no `bytes` field, and a type outside `CONTAINERS` throws an `Error`. The message starts with "No writer found for box type". For a box type in `CONTAINERS`, such as `moof`, the write throws no error. Version 3.0.0 writes the header and the child boxes, and does not call the inherited writer.

To use the writers of another map, copy that map with a spread, such as `{ ...map }`. The example in [The `meco` box](#the-meco-box) copies the default writers in that way.

The `readers` map has no change. A read still finds a reader that the `readers` map inherits from a prototype.
