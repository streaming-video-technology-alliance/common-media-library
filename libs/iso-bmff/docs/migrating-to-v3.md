---
title: Migrating to Version 3
description: Update code from version 2 to version 3.0.0
---

# Migrating to Version 3

Version 3.0.0 uses the names of ISO/IEC 14496-12:2026. Version 2 uses the names of the 2015 edition.

The compiler reports most changes. The tables in this guide list each change and its replacement.

A **raw box** is the result of `readIsoBoxes` for a box with no reader and a type outside `CONTAINERS`: `{ type, bytes, headerSize }`.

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

The compiler reports an old field name on a typed box. The compiler does not report an old field name on a value of the type `any`. At run time, a read of an old field name returns `undefined`.

`writeElst` and `writeTfra` throw a `RangeError` for an entry that has only the old field name. `writeMfro` throws a `RangeError` for a box that has only `mfraSize`.

## Renamed types

Two box types have the class name of the 2026 edition. The package has no alias for an old type name.

| Box | Version 2 | Version 3.0.0 |
|---|---|---|
| `strk` | `SubTrack` | `SubTrackBox` |
| `strd` | `SubTrackDefinition` | `SubTrackDefinitionBox` |

`readStrk`, `writeStrk`, `readStrd`, and `writeStrd` keep their names. Their parameter types and return types use the new type names.

`SubTrackBox` is also the version 1 name of the `strk` type. The guide [Migrating to version 2](migrating-to-v2.md) renames `SubTrackBox` to `SubTrack`. For a migration from version 1 to version 3.0.0, skip that rename.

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

To read the child boxes, declare the box type and add a reader to the configuration. A write of the result of that reader also needs a writer for `meco`:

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

With no writer for `meco`, `writeIsoBoxes` throws an `Error` with the message "No writer found for box type: meco".

The example reads with no `int64` option. With `readInt64AsBigInt`, call `createDefaultReaderConfig({ int64: readInt64AsBigInt })`. Also declare the `boxes` field of `MecoBox` as `ParsedIsoBox<bigint>[]` and the cursor of the reader as `IsoBoxReadCursor<bigint>`. See [Custom readers and the option](reading-boxes.md#custom-readers-and-the-option).
