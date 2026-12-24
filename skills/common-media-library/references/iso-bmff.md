<!-- libs/iso-bmff/README.md -->
# @svta/cml-iso-bmff

Read and write ISO Base Media File Format (ISO BMFF) boxes.

Documentation: [cml.svta.org/packages/iso-bmff](https://cml.svta.org/packages/iso-bmff/)

## When to use

- Read the boxes of an init or media segment, with the content or the position of each box: `readIsoBoxes`, `findIsoBox`, `filterIsoBoxes`, `traverseIsoBoxes`, `iterateChildBoxes`
- Read the track timescale, the sample entry type (such as `avc1`), the duration, size, and flags of each sample, or the duration of a whole `trun` box from moov and moof: `readMdhd`, `readStsd`, `readTrex`, `readTfhd`, `readTrun`, `resolveTrunSamples`, `decodeSampleFlags`, `readTrunTotals`
- Read the base media decode time, the segment index, or event messages, from one box or from every box at a path: `seekIsoBox`, `seekIsoBoxes`, `readTfdt`, `readSidx`, `readEmsg`
- Read a 64-bit field, such as a tfdt time at a 10 MHz timescale, exactly or with an overflow report: `readInt64AsBigInt`, `createInt64OverflowReader`
- Read the fields of a pssh box, the scheme and the default key ID of an encrypted track, or the initialization vector and the subsamples of each encrypted sample: `readPssh`, `readStsd`, `readEncv`, `readEnca`, `readSchm`, `readTenc`, `readSenc`, `decodeSencSamples`
- Write or patch boxes, such as inserting emsg, rewriting tfdt, setting the flags of a sample, or adding senc, saiz, and saio to an encrypted fragment, to a byte array or a ReadableStream: `writeIsoBoxes`, `writeIsoBox`, `writeEmsg`, `writeTfdt`, `encodeSampleFlags`, `encodeSencSamples`, `writeSenc`, `writeSaiz`, `writeSaio`, `createIsoBoxReadableStream`
- Write the init segment and the media segments of fragmented MP4 from encoded samples, or read and write the avcC, esds, and pasp boxes: `writeInitSegment`, `writeMediaSegment`, `readAvcC`, `writeAvcC`, `readEsds`, `writeEsds`, `readPasp`, `writePasp`
- Read or write a container box with an optional named function, or a box type that the package does not name: `readMoov`, `writeMoov`, `createIsoBoxReadCursor`, `readUint32`, `readChildBoxes`, `beginIsoBox`, `writeUint32`, `writeChildBoxes`

Do not write your own box parser, box walker, or box writer. Open an issue for a box that is missing. To find the pssh box of a key system, use `@svta/cml-drm`.

## Installation

```bash
npm i @svta/cml-iso-bmff
```

## Quick start

Read the boxes of a media segment, and find the `tfdt` box inside `moof` and `traf`:

```typescript
import { findIsoBox, isIsoBoxType, readIsoBoxes, readTfdt } from "@svta/cml-iso-bmff";

const buffer = await fetch("https://example.com/segment.m4s").then((r) =>
	r.arrayBuffer(),
);

const boxes = readIsoBoxes(buffer, { readers: { tfdt: readTfdt } });
const tfdt = findIsoBox(boxes, (box) => isIsoBoxType("tfdt", box));

console.log(tfdt?.baseMediaDecodeTime);
```

Write boxes to a byte array:

```typescript
import { writeFtyp, writeIsoBoxes } from "@svta/cml-iso-bmff";

const bytes = writeIsoBoxes(
	[{ type: "ftyp", majorBrand: "isom", minorVersion: 1, compatibleBrands: ["isom"] }],
	{ writers: { ftyp: writeFtyp } },
);
```

## Runtime requirements

Some exports need a runtime API:

| API | Exports | Fallback |
| --- | --- | --- |
| `TextEncoder` | Every writer of a UTF-8 string field, such as `writeHdlr` and `writeEmsg` | None |
| `BigInt` | `readInt64AsBigInt`, `readUint64`, `writeUint64`, the boxes with `bigint` fields, and `writeMediaSegment` with a `bigint` time | None, and no check |
| `DataView` methods `getBigUint64`, `setBigUint64`, and `setBigInt64` | `readInt64AsBigInt`, `readUint64`, `writeUint64`, `writeWideUint` and `writeWideInt` with a `bigint` of 8 bytes, and `writeMediaSegment` with a `bigint` time | None, and no check |
| `ReadableStream` | `createIsoBoxReadableStream` | None. The function throws an `Error` with the message "ReadableStream is not available in this environment" |

## Usage

- [Reading boxes](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md) - Read ISO BMFF boxes from a buffer
- [Writing boxes](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-boxes.md) - Write boxes to a byte array or a stream
- [Writing segments](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-segments.md) - Write the init segment and the media segments of fragmented MP4
- [Utilities](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/utilities.md) - Traverse boxes and type guards
- [Migrating to version 2](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/migrating-to-v2.md) - Update code from version 1 to version 2.0.0
- [Migrating to version 3](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/migrating-to-v3.md) - Update code from version 2 to version 3.0.0

<!-- libs/iso-bmff/docs/migrating-to-v2.md -->
---
title: Migrating to Version 2
description: Update code from version 1 to version 2.0.0
---

# Migrating to Version 2

Version 2.0.0 replaces the classes `IsoBoxReadView` and `IsoBoxWriteView` with two plain objects: the read cursor and the write cursor. A field function reads or writes one field at the position of a cursor. Every built-in reader and writer takes a cursor.

The guide uses two terms:

- A **box object** is an object with a `type` field and the fields of the box, such as the result of `readTfdt`.
- A **raw box** is the result of `readIsoBoxes` for a box with no reader and a type outside `CONTAINERS`: `{ type, bytes, headerSize }`.

The compiler reports most changes. The tables in this guide list each change and its replacement.

The type declarations of version 2.0.0 need TypeScript 5.7 or later.

## Reading boxes

`readIsoBoxes` keeps its arguments. Its result changes:

- A box with no reader and a type outside `CONTAINERS` is a raw box. `bytes` is the complete box, with its header. The body is `box.bytes.subarray(box.headerSize)`. The bytes share memory with the input.
- A box object has only `type` and its fields. The fields `view`, `size`, `largesize`, and `usertype` do not exist.
- A raw box has its four-character code in `type`, as a box object has. A test such as `box.type === "mdat"` matches a box object and a raw box.
- The result type does not follow the readers map. Every box has the type `ParsedIsoBox`, also a child in a `boxes` field. A test of `box.type` does not exclude a raw box, so narrow a box with `isIsoBoxType`.

```typescript
import { findIsoBox, isIsoBoxType, readIsoBoxes, readTfdt } from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(buffer, { readers: { tfdt: readTfdt } });

const tfdt = findIsoBox(boxes, (box) => isIsoBoxType("tfdt", box));

console.log(tfdt?.baseMediaDecodeTime);
```

| Version 1 | Version 2.0.0 |
|---|---|
| `box.view` | Omit the reader of the box, and use `box.bytes` of the raw box |
| `box.size` | `box.bytes.length` of a raw box |
| `box.largesize` | `box.bytes.length` of a raw box |
| `box.view` or `box.size` of a box with a type in `CONTAINERS`, such as `moof` | A custom reader for the box. The bytes of the box are from `cursor.start` to `cursor.end`. `seekIsoBox` returns a cursor with the same range. |
| `box.usertype` of a parsed `uuid` box | `box.userType` of a parsed `uuid` box, as a UUID string. Declare the user type in `IsoCustomUuidBoxMap` and read the box with `createUuidReader`. A raw `uuid` box has `box.userType` as 16 bytes. |
| `if (box.type === "tfdt")` before a field read | `if (isIsoBoxType("tfdt", box))` |
| `readStsd<Avc1Box>` | `readStsd`, then `isIsoBoxType` for each entry |
| `stsd.entries`, `dref.entries` | `stsd.boxes`, `dref.boxes` |
| A malformed `stsd` or `dref` box returns fewer entries | The read throws a `RangeError` |
| `readVlab`, `readPayl`, `readIden`, and `readSttg` stop at a null byte | The readers read to the end of the box. A box from release 1.0.7 or earlier gives a trailing U+0000. |
| A `co64` or `stz2` box with the default readers has no fields | The box has `chunkOffset`, or `fieldSize` and `entrySize` |
| A `ludt`, `rinf`, `strd`, or `trgr` box has `view` and no `boxes` field | The four types are in `CONTAINERS`. The box has its child boxes in `boxes`. |
| An error `Truncated box` from a custom reader. `readIsoBoxes` throws a `RangeError` when the data ends inside the `size`, `type`, or `largesize` field of a top-level box. | The error of the custom reader reaches the caller of `readIsoBoxes`. A truncated box stops the read with no error, also when the data ends inside a box header. In version 2.1.0 or later, the option `truncated: 'throw'` gives a `RangeError` before a truncated box. See [Throwing for an incomplete box](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#throwing-for-an-incomplete-box). |

`seekIsoBox` reads one box without a read of the other boxes. Use it in place of a full read when your code needs one box, such as `tfdt`. See [Reading one box](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#reading-one-box).

`seekIsoBoxes` finds every box at a path, such as the `tfdt` box of every fragment, and returns a read cursor for each box. See [Reading every box at a path](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#reading-every-box-at-a-path).

## Custom readers

A reader takes a read cursor and the box type, and returns the complete box object with its `type` field. The cursor of a reader starts at the first byte after the box header. For a `uuid` box, the cursor starts at the first byte of `usertype`.

```typescript
import {
	readIsoBoxes,
	readUint24,
	readUint32,
	readUint8,
	type IsoBoxReadCursor,
	type IsoInt64,
} from "@svta/cml-iso-bmff";

const readMfhd = (cursor: IsoBoxReadCursor<IsoInt64>) => ({
	type: "mfhd" as const,
	version: readUint8(cursor),
	flags: readUint24(cursor),
	sequenceNumber: readUint32(cursor),
});

const boxes = readIsoBoxes(buffer, { readers: { mfhd: readMfhd } });
```

The `readers` map takes a reader under a key of `IsoBoxMap`, and the reader returns the box type of that key. For a box type that the package does not name, add the type to `IsoCustomBoxMap`. See [Writing a custom reader](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#writing-a-custom-reader).

The table shows the replacement for each member of `IsoBoxReadView`. A method with a `size` parameter becomes one function for each size.

| `IsoBoxReadView` member | Version 2.0.0 |
|---|---|
| `new IsoBoxReadView(raw, config)` | `createIsoBoxReadCursor(raw, config)` |
| `view.readUint(1)`, `view.readUint(2)`, `view.readUint(3)`, `view.readUint(4)` | `readUint8(cursor)`, `readUint16(cursor)`, `readUint24(cursor)`, `readUint32(cursor)` |
| `view.readUint(8)` | `readWideUint(cursor, 8)` |
| `view.readInt(1)`, `view.readInt(2)`, `view.readInt(4)` | `readInt8(cursor)`, `readInt16(cursor)`, `readInt32(cursor)` |
| `view.readInt(8)` | `readWideInt(cursor, 8)` |
| `view.readTemplate(2)`, `view.readTemplate(4)` | `readTemplate16(cursor)`, `readTemplate32(cursor)` |
| `view.readString(4)` for a four-character code | `readFourCc(cursor)` |
| `view.readUtf8(size)` | `readUtf8(cursor, size)` |
| `view.readString(size)` for other sizes | `readUtf8(cursor, size)`. `readString` gave one character for each byte, so a byte above 0x7F now decodes as UTF-8. |
| `view.readUtf8(-1)`, `view.readString(-1)` | `readTerminatedUtf8(cursor)`. For `readString`, a byte above 0x7F now decodes as UTF-8. |
| `view.readUtf8()` | `readUtf8(cursor, cursor.end - cursor.pos)` |
| `view.readData(size)` | `readBytes(cursor, size)` |
| `view.readData(-1)` | `readBytes(cursor, cursor.end - cursor.pos)` |
| `view.readFullBox()` | `readUint8(cursor)` for the version, then `readUint24(cursor)` for the flags |
| `view.readArray(...)`, `view.readEntries(...)` | A loop in the reader |
| `view.readBoxes()` | `readChildBoxes(cursor)` |
| `view.readBoxes(count)` | `readChildBoxes(cursor, count)` |
| `view.readBoxes(-1)` | `readChildBoxes(cursor)`. A negative count now throws a `RangeError`. |
| `view.readBox()` | `readChildBoxes(cursor, 1)[0]`. To skip the box, `nextIsoBox(cursor)` returns its type and moves past it. |
| `for (const box of view)` | `for (const box of readChildBoxes(cursor))` |
| `view.jump(size)` | `cursor.pos += size` |
| `view.bytesRemaining` | `cursor.end - cursor.pos` |
| `view.done` | `cursor.pos >= cursor.end`. Before a truncated box, `nextIsoBox(cursor)` returns `null`. |
| `view.cursor` | `cursor.pos - cursor.start` |
| `view.slice(offset, size)` | `readBytes`, then `createIsoBoxReadCursor` |
| `view.buffer`, `view.byteOffset`, `view.byteLength` | `cursor.view.buffer`, `cursor.view.byteOffset + cursor.start`, `cursor.end - cursor.start`. `cursor.view` covers the complete input, not one box. |

A read past `cursor.end` throws a `RangeError`, so a reader cannot read the bytes of the next box. A length below 0 and a length that is not an integer throw a `RangeError` too. No length value has a special meaning.

The `int64` option of the configuration is new in version 2.0.0. The function of the option takes a read cursor. The package exports `readInt64AsBigInt` and `createInt64OverflowReader` for the option. See [Reading 64-bit fields](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#reading-64-bit-fields).

## Writing boxes

`writeIsoBoxes` keeps its arguments and returns one `Uint8Array` with every box. Remove the code that joins the arrays of version 1:

```typescript
import { createDefaultWriterConfig, readIsoBoxes, writeIsoBoxes } from "@svta/cml-iso-bmff";

const bytes = writeIsoBoxes(readIsoBoxes(buffer), createDefaultWriterConfig());
```

| Version 1 | Version 2.0.0 |
|---|---|
| `writeIsoBoxes` returns one `Uint8Array` for each box | `writeIsoBoxes` returns one `Uint8Array` |
| A writer in the map comes before the bytes of a parsed box | The bytes of a raw box come before a writer. To change a raw box, build a box object with no `bytes` field. |
| A box object with a reader and no writer writes the bytes of `view` | Add the writer of the type, or remove the reader so that the box stays a raw box |
| `writeIsoBox` returns a view of the input for an `ArrayBufferView` | `writeIsoBox` returns a new array |
| `writeFtyp(box)` and every other built-in writer returns an `IsoBoxWriteView` | `writeFtyp(cursor, box)` writes to a write cursor and returns nothing. For the bytes of one box, call `writeIsoBox(box, { writers: { ftyp: writeFtyp } })`. |
| `createIsoBoxReadableStream` throws an error of the first box | The error rejects the first read |
| `new IsoBoxReadableStream(boxes, config)` | `createIsoBoxReadableStream(boxes, config)` |
| `writeSidx` writes the low 16 bits of a reference count above 65535 | `writeSidx` throws a `RangeError` |
| `writeEmsg` writes the text after a U+0000 in `schemeIdUri` or `value` | `writeEmsg` throws a `RangeError` for a string with U+0000 |
| `writeSubs` writes the low 16 bits of a subsample count above 65535 | `writeSubs` throws a `RangeError` |
| `writeFtyp`, `writeStyp`, and `writeHdlr` write a code that does not have 4 characters | The writers throw a `RangeError`. A character above U+00FF throws too. |
| `writeMdhd` writes 0 or a wrong code for a `language` that is not 3 characters from U+0060 to U+007F | `writeMdhd` throws a `RangeError` |
| `writeHdlr` writes the text after a U+0000 in `name` | `writeHdlr` throws a `RangeError` |
| `writeSchm` writes the text after a U+0000 in `schemeUri` | `writeSchm` throws a `RangeError` |
| `writePrsl`, `writeLabl`, `writeKind`, and `writeElng` write the text after a U+0000 | Each writer throws a `RangeError` |
| A writer writes the low bits of a number that does not fit its field, and 0 for `NaN` | The writer throws a `RangeError`. `version` and `flags` follow the same rule. |
| A writer writes 0 for a field that a flag selects when the box has no value for it, such as `sampleDuration` of `trun` | The writer throws a `RangeError` |
| `writePssh` and `writeTenc` write 16 bytes for a `systemId` or a `defaultKid` of another length | The writers throw a `RangeError` |
| A byte field takes any value | A byte field takes a `Uint8Array` or an array of integers from 0 to 255. An `ArrayBuffer` throws a `RangeError`. |

The stream writes one box for each read and writes no box before the first read.

## Custom writers

A writer takes a write cursor and the box object, and returns nothing. The writer writes the header with `beginIsoBox` or `beginIsoFullBox`, then the fields, then the size with `endIsoBox`. A writer of a box with child boxes writes them with `writeChildBoxes`. The writers of the cursor then apply to the child boxes.

```typescript
import {
	beginIsoFullBox,
	endIsoBox,
	writeIsoBox,
	writeUint32,
	type IsoBoxWriteCursor,
	type MovieFragmentHeaderBox,
} from "@svta/cml-iso-bmff";

const writeMfhd = (cursor: IsoBoxWriteCursor, box: MovieFragmentHeaderBox) => {
	const start = beginIsoFullBox(cursor, "mfhd", box.version, box.flags);
	writeUint32(cursor, box.sequenceNumber);
	endIsoBox(cursor, start);
};

const bytes = writeIsoBox(
	{ type: "mfhd", version: 0, flags: 0, sequenceNumber: 1 },
	{ writers: { mfhd: writeMfhd } },
);
```

The table shows the replacement for each member of `IsoBoxWriteView`:

| `IsoBoxWriteView` member | Version 2.0.0 |
|---|---|
| `new IsoBoxWriteView(type, size)` | `const start = beginIsoBox(cursor, type)` at the start, and `endIsoBox(cursor, start)` at the end |
| `writer.writeFullBox(version, flags)` | `beginIsoFullBox(cursor, type, version, flags)` in place of `beginIsoBox` |
| `writer.writeBoxHeader(type, size)` | `beginIsoBox(cursor, type)` and `endIsoBox(cursor, start)` |
| `writer.writeUint(value, 1)`, `2`, `3`, `4` | `writeUint8`, `writeUint16`, `writeUint24`, `writeUint32` |
| `writer.writeUint(value, 8)` | `writeWideUint(cursor, value, 8)` |
| `writer.writeInt(value, 1)`, `2`, `4` | `writeInt8`, `writeInt16`, `writeInt32` |
| `writer.writeInt(value, 8)` | `writeWideInt(cursor, value, 8)` |
| `writer.writeTemplate(value, 2)`, `writer.writeTemplate(value, 4)` | `writeTemplate16(cursor, value)`, `writeTemplate32(cursor, value)` |
| `writer.writeString(code)` for a four-character code | `writeFourCc(cursor, code)` |
| `writer.writeString(text)` for ASCII text | `writeUtf8(cursor, text)` |
| `writer.writeTerminatedString(text)`, `writer.writeUtf8TerminatedString(text)` | `writeTerminatedUtf8(cursor, text)` |
| `writer.writeBytes(data)` | `writeBytes(cursor, data)` |
| `writer.writeBytes([a, b])` | `writeBytes(cursor, a)`, then `writeBytes(cursor, b)` |
| `writer.writeArray(...)` | A loop in the writer |
| `writer.buffer`, `writer.byteOffset`, `writer.byteLength` | `cursor.bytes.subarray(0, cursor.pos)` |

A writer does not compute the size of its box. `endIsoBox` writes the size, and throws a `RangeError` for a box above 2^32 - 1 bytes. `writeFourCc`, `beginIsoBox`, and `beginIsoFullBox` throw a `RangeError` for a code that does not have 4 characters of 1 byte each.

The writers of the boxes with child boxes, such as `writeStsd` and `writeMoov`, have no `config` parameter. They write the child boxes with the writers of the cursor. To call a writer directly, create the cursor with `createIsoBoxWriteCursor({ writers })`.

## Types

### Renamed exports and fields

The names of the box types, entry types, and fields follow the names of the specification.

| Version 1 | Version 2.0.0 |
|---|---|
| `HandlerReferenceBox` | `HandlerBox` |
| `DecodingTimeToSampleBox` | `TimeToSampleBox` |
| `CompositionTimeToSampleBox` | `CompositionOffsetBox` |
| `ProtectionSchemeInformationBox` | `ProtectionSchemeInfoBox` |
| `TrackKindBox` | `KindBox` |
| `SubsampleInformationBox` | `SubSampleInformationBox` |
| `SubTrackBox` | `SubTrack`. Version 3.0.0 names the type `SubTrackBox` again. For a migration to version 3.0.0, skip this rename. See [Renamed types](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/migrating-to-v3.md#renamed-types). |
| `SampleEntryBox`, `AudioSampleEntryBox`, `VisualSampleEntryBox` | `SampleEntry`, `AudioSampleEntry`, `VisualSampleEntry` |
| `writeAudioSampleEntryBox` | `writeAudioSampleEntry` |
| `writeVisualSampleEntryBox` | `writeVisualSampleEntry` |
| `DecodingTimeSample` | `TimeToSampleEntry` |
| `CompositionTimeToSampleEntry` | `CompositionOffsetEntry` |
| `SubsampleEntry`, `Subsample` | `SubSampleInformationEntry`, `SubSampleInformationSubsample` |
| `Subsegment`, `SubsegmentRange` | `SubsegmentIndexSubsegment`, `SubsegmentIndexRange` |
| `channelcount`, `samplesize`, `samplerate` | `channelCount`, `sampleSize`, `sampleRate` |
| `horizresolution`, `vertresolution` | `horizResolution`, `vertResolution` |
| `graphicsmode`, `opcolor` | `graphicsMode`, `opColor` |
| `defaultIvSize` | `defaultPerSampleIvSize` |
| `IsoBoxReadViewConfig`, `IsoBoxWriteViewConfig` | `IsoBoxReadConfig`, `IsoBoxWriteConfig` |
| `defaultReaderConfig`, `defaultWriterConfig` | `createDefaultReaderConfig`, `createDefaultWriterConfig` |

A field rename changes the keys of a reader result. The compiler reports an old field name on a typed box. With a string key, such as `entry["channelcount"]`, the compiler reports the name only with the `noImplicitAny` option. The `strict` option includes that option. The compiler does not report an old field name on a value of the type `any`. At run time, a read of an old field name returns `undefined`.

### Removed exports

| Version 1 | Version 2.0.0 |
|---|---|
| `IsoBoxReadView`, `IsoBoxWriteView` | The read cursor and the write cursor. See [Custom readers](#custom-readers) and [Custom writers](#custom-writers). |
| `ParsedBox`, `IsoTypedParsedBox` | `ParsedIsoBox` |
| `IsoBoxReaderReturn` | `ParsedIsoBox`. The result type of `readIsoBoxes` does not follow the readers map. |
| `IsoFieldTypeMap`, `UINT`, `INT`, `TEMPLATE`, `STRING`, `UTF8`, `DATA`, `IsoBoxFields` | The field functions, such as `readUint32` |
| `IsoBoxReadableStream` | `createIsoBoxReadableStream` |
| `fourCcToUint32` | A field with a four-character code is a string. To convert a code, compute `new DataView(Uint8Array.from(code, char => char.charCodeAt(0)).buffer).getUint32(0)`. |
| `readAudioSampleEntryBox(type, view)`, `readVisualSampleEntryBox(type, view)` | `readAudioSampleEntry(cursor, type)` and `readVisualSampleEntry(cursor, type)`. The cursor is the first argument. |
| `createAudioSampleEntryReader(type)`, `createVisualSampleEntryReader(type)` | `readAudioSampleEntry` and `readVisualSampleEntry`. Put each function in the `readers` map under the key of a sample entry type, such as `{ av01: readVisualSampleEntry }`. |
| `EventMessageBoxBase`, `EventMessageBoxV0`, `EventMessageBoxV1` | `EventMessageBox`. Read the field of the version, such as `box.presentationTimeDelta ?? box.presentationTime`. |
| `isFullBox` | `isIsoBoxType`, or a test such as `'version' in box && 'flags' in box` |
| The child types, such as `MovieBoxChild` and `VisualSampleEntryBoxChild` | `ParsedIsoBox` |
| `TrackReferenceTypeBox` | A raw box. A child of a `tref` box is a raw box. |
| The aliases `co64`, `stz2`, `url`, and `urn` | `ChunkLargeOffsetBox`, `CompactSampleSizeBox`, `DataEntryUrlBox`, `DataEntryUrnBox`, or a key of `IsoBoxMap` such as `IsoBoxMap['co64']` |
| `SyncSample`, `Entity` | A `number` in `sampleNumber` and `entityId` |
| The types of 16 boxes with no reader and no writer: `HintMediaHeaderBox` (`hmhd`), `ItemInfoBox` (`iinf`), `ItemLocationBox` (`iloc`), `IpmpInfoBox` (`imif`), `ItemInfoEntry` (`infe`), `ItemProtectionBox` (`ipro`), `ItemReferenceBox` (`iref`), `NullMediaHeaderBox` (`nmhd`), `PrimaryItemBox` (`pitm`), `SampleAuxiliaryInformationOffsetsBox` (`saio`), `SampleAuxiliaryInformationSizesBox` (`saiz`), `SampleToGroupBox` (`sbgp`), `SampleEncryptionBox` (`senc`), `SampleGroupDescriptionBox` (`sgpd`), `DegradationPriorityBox` (`stdp`), and `ShadowSyncSampleBox` (`stsh`) | A type that your code declares and adds to `IsoCustomBoxMap`, with a custom reader. Version 3.0.0 has types for `saio`, `saiz`, and `senc` again. For a migration to version 3.0.0, use those types. See [The `saio`, `saiz`, and `senc` boxes](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/migrating-to-v3.md#the-saio-saiz-and-senc-boxes). |
| The types that those 16 boxes use: `EncryptedSample`, `SubsampleEncryption`, `ItemExtent`, `ItemLocation`, `SampleToGroupEntry`, `ShadowSyncEntry`, and `SingleItemTypeReferenceBox` | A type that your code declares |

### Changed fields

| Version 1 | Version 2.0.0 |
|---|---|
| `stss.entries: { sampleNumber }[]` | `stss.sampleNumber: number[]` |
| `prsl.entities: { entityId }[]` | `prsl.entityId: number[]` |
| `reserved1`, `reserved2`, `reserved3` of `mvhd`, `tkhd`, and the sample entries | Removed. The writers write 0. |
| `reserved` of `smhd`, `sidx`, and `tfra` | Removed. The writers write 0. |
| `preDefined` of `hdlr`, `mdhd`, `mvhd`, and the audio sample entries is required. `preDefined1`, `preDefined2`, and `preDefined3` of the visual sample entries are required. | The fields are optional. A writer writes 0 for a missing value, and -1 for a missing `preDefined3`. |
| `reserved` of `hdlr` is required | The field is optional. The writer writes 0 for a missing value. |
| `defaultIsEncrypted` of `tenc` | `defaultIsProtected`, with the pattern in `defaultCryptByteBlock` and `defaultSkipByteBlock` |
| `isGroupLabel` of `labl` | `(box.flags & 0x1) !== 0` |
| `reference` and `sap` of a `sidx` reference | The decoded fields, such as `referenceType` and `sapType` |
| `sampleCount` of `trun` | `samples.length`. A box with none of the flags 0x000100 to 0x000800 keeps `sampleCount` and has no `samples`. The writer writes the length of `samples`, or `sampleCount`. |
| `numberOfEntry` of `tfra` | `entries.length` |
| `subsegmentCount` of `ssix`, `rangesCount` of a subsegment | `subsegments.length`, `ranges.length` |
| `sampleDependencyTable: number[]` of `sdtp` | A `Uint8Array`, a view of the input. Wrap a list in `new Uint8Array(...)`. |
| `entryCount` of `stts`, `stsc`, `stco`, `stss`, and `subs` | The length of the list: `entries`, `chunkOffset`, or `sampleNumber` |
| `subsampleCount` of a `subs` entry | `subsamples.length` |
| `entryCount` of a `ctts` box of version 0 or 1 | `entries.length`. A box of version 2 or above keeps `entryCount`. In version 3.0.0, `readCtts` returns `undefined` for a box of those versions. |
| `sampleCount` of a `stsz` box with a `sampleSize` of 0 | `entrySize.length`. A box with a `sampleSize` above 0 keeps `sampleCount`. |
| `entryCount` of `co64`, `sampleCount` of `stz2` | `chunkOffset.length`, `entrySize.length` |
| `entryCount` of `elst` | `entries.length` |
| `entryCount` of `stsd` and `dref` | `boxes.length` |
| `numEntitiesInGroup` of `prsl` | `entityId.length` |
| `compressorName: number[]` of a visual sample entry | `compressorName: string`. The writer writes the length byte and the padding. A name above 31 bytes in UTF-8 throws a `RangeError`. |
| `location: string` of `url ` and `urn ` | `location?: string`. A box with no bytes after the flags or after `name` has no `location`. |
| `kidCount` and `kid: number[]` of `pssh` | `kid: Uint8Array[]`, one entry for each key ID. The count is `kid.length`. |
| `dataSize` and `data: number[]` of `pssh` | `data: Uint8Array`. The size is `data.length`. |
| `systemId: number[]` of `pssh`, `defaultKid: number[]` of `tenc` | A `Uint8Array` of 16 bytes |
| `dataFormat: number` of `frma`, `schemeType: number` of `schm` | A string, such as `'avc1'` or `'cenc'` |
| `matrix: number[]` of `mvhd` and `tkhd`, `opColor: number[]` of `vmhd` | Labeled tuples of 9 and 3 numbers. Annotate an array that your code builds, such as `matrix as MovieHeaderBox['matrix']`. |

### Changed values

The compiler does not report these changes.

| Version 1 | Version 2.0.0 |
|---|---|
| The `matrix` entries u, v, and w (indexes 2, 5, and 8) of `mvhd` and `tkhd` are 16.16 values. The entry w of the identity matrix is 16384. | The entries are 2.30 values, and w of the identity matrix is 1. Pass 1 for w. The value 16384 throws a `RangeError`. |
| `balance` of `smhd` is 256 for full right and 65280 for full left | 1 for full right and -1 for full left. The value 256 throws a `RangeError`. |
| A `rate`, `volume`, `layer`, `alternateGroup`, or `matrix` entry of -1 reads as 65535 | The value reads as -1 |
| A fixed-point field with a fraction reads a wrong value, such as 8193 for 1.5 | The field reads 1.5 |
| The `emsg`, `hdlr`, `url `, `urn `, and `schm` readers give one character for each byte of a string. The writers write one byte for each character. | The readers and writers use UTF-8 for `schemeIdUri`, `value`, `name`, `location`, and `schemeUri`. A string with only ASCII characters does not change. |
| `findIsoBox`, `filterIsoBoxes`, and `traverseIsoBoxes` do not reach the entries of `stsd` and `dref` | If the readers map has `readStsd` or `readDref`, the functions reach those entries. A predicate for the type of an entry, such as `hvc1`, now matches that entry. |
| A reader omits the key of a field that the box does not have, such as `sampleDuration` of a `trun` sample or `presentationTime` of `emsg` | Every key is present, with `undefined` for an absent field. `"presentationTime" in box` is always `true`, so test the value for `undefined`. A spread of the box over default values sets each absent field to `undefined`. |

### Changed types

| Version 1 | Version 2.0.0 |
|---|---|
| The `boxes` field of a container has a list of child types | The `boxes` field of every box type is `ParsedIsoBox<V>[]`. Narrow a child with `isIsoBoxType`. |
| A child of a sample entry can be a `Uint8Array` | A child is a box object or a raw box, such as `{ type: "esds", bytes }` |
| `SampleEntry<T, C>` | `SampleEntry<T, V>` |
| `SampleDescriptionBox<E>` | `SampleDescriptionBox<V, E>` |
| `Box` with no type argument | `Box<"abcd">` for one box type, or `IsoBox` |
| The result type of `readIsoBoxes` has the return type of each reader | The result type is `ParsedIsoBox<V>[]`. `isIsoBoxType` narrows a box. Add the box type of a custom reader to `IsoCustomBoxMap`. |
| `IsoBoxStreamable` has `ParsedBox` and accepts a box object with missing fields | `IsoBoxStreamable` is the union of the box types of `IsoBoxMap`, `IsoRawBox`, and `ArrayBufferView`. The write functions check a box object against its box type. |
| `IsoBoxReader<B, T, V>`, with the box type `T` as the second parameter | `IsoBoxReader<B, V>`, with the type `V` of the 64-bit fields as the second parameter. Replace `IsoBoxReader<MyBox, 'abcd', bigint>` with `IsoBoxReader<MyBox, bigint>`. `B` has a `type` field. |
| `IsoBoxWriter<B>` returns an `ArrayBufferView` | `IsoBoxWriter<B>` takes the cursor and the box, and returns nothing |
| `IsoBoxReaderMap` and `IsoBoxWriterMap` accept a function under any key | The maps take a key of `IsoBoxMap` only. A reader returns the box type of that key, and a writer takes that box type. Add another box type to `IsoCustomBoxMap`. |
| `CONTAINERS` is a `string[]`, and code can add a type with `push` | `CONTAINERS` is a `readonly string[]`. To read another container box, add a reader that calls `readChildBoxes`. |

<!-- libs/iso-bmff/docs/migrating-to-v3.md -->
---
title: Migrating to Version 3
description: Update code from version 2 to version 3.0.0
---

# Migrating to Version 3

Version 3.0.0 changes the result of a built-in reader for a box with an unknown version. It also changes the result of a reader of an audio sample entry for an entry with no ISO layout. It also changes the result of `readMeta` for a `meta` box with the QuickTime layout. The compiler reports each use of the result of a direct call as a box.

The compiler reports a result that can be `undefined` only with the `strictNullChecks` option. The `strict` option includes that option. Without that option, search for each direct call of a reader that [Unknown box versions](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#unknown-box-versions) in the reading guide lists. Search also for `readAudioSampleEntry`, `readMp4a`, and `readEnca`.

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

Version 3.0.0 changes 41 built-in readers. Each of the 41 readers now returns `undefined` for an unknown version. [Unknown box versions](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#unknown-box-versions) in the reading guide defines that term and lists each reader with its known versions. That table also lists five new readers with the same rule: `readEsds`, `readSaio`, `readSaiz`, `readSenc`, and `readSsrt`. `readPssh`, `readTenc`, and the writers do not change.

The change has three effects:

- **A use of the result as a box does not compile.** The result type of each of the 41 readers includes `undefined`. A field read on the result is an error. An assignment of the result to a variable of the box type is also an error.
- **A direct call returns `undefined` for an unknown version.** JavaScript code that reads a field of the result with no test throws a `TypeError`.
- **A list of boxes has a raw box for an unknown version.** Code that tests `box.type` and then reads a field gets `undefined` for the field.

The last two effects apply only to a box with an unknown version.

The compiler does not report two patterns: a spread of the result, and an argument that accepts `undefined`.

Test the result of a direct call before you read a field. In a list of boxes, narrow each box with `isIsoBoxType`. The function returns `false` for a raw box. [Unknown box versions](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#unknown-box-versions) in the reading guide has an example of each case. The table shows each pattern and its replacement:

| Package version 2 | Package version 3.0.0 |
|---|---|
| `readTfdt(cursor).baseMediaDecodeTime` | `readTfdt(cursor)?.baseMediaDecodeTime`, or a test of the result for `undefined` |
| `const box: MovieFragmentHeaderBox = readMfhd(cursor)` | `const box = readMfhd(cursor)`, then a test of `box` |
| A custom reader that spreads a built-in result: `{ ...readEmsg(cursor), frames }` | Return `undefined` if the built-in reader returns `undefined`. See [Extending a built-in reader](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#extending-a-built-in-reader). The compiler reports the spread only for a reader in a `readers` map. In JavaScript, the reader returns an object with no `type`, and `readIsoBoxes` keeps that object in the list. |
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

In version 3.0.0, `readAudioSampleEntry`, `readMp4a`, and `readEnca` return `undefined` for an entry with no ISO layout. [Audio sample entries with no ISO layout](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#audio-sample-entries-with-no-iso-layout) in the reading guide defines that term and has the rules. The rules apply to each audio key of `createDefaultReaderConfig`. `AudioSampleEntry`, `readVisualSampleEntry`, and the writers do not change.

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
| A sound description of a QuickTime file with an `entry_version` of 1 or 2 is an entry with wrong child boxes | The entry is a raw box. A custom reader returns its fields and its child boxes. See [Reading a field of the parent box](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#reading-a-field-of-the-parent-box). |
| With the `truncated` option `'throw'`, a read of that sound description can throw a `RangeError` | The read throws no error |
| An `AudioSampleEntryV1` in an `stsd` box of version 0 is an entry with its child boxes | The entry is a raw box. To read its child boxes, add a custom reader that reads them after the 28 bytes of fields. |

## `meta` boxes with the QuickTime layout

The QuickTime file format defines a `meta` box with no `version` and `flags`. In version 2 of the package, `readMeta` reads `version` and `flags` from every `meta` box. A write of the result for a box with the QuickTime layout drops the child boxes.

In version 3.0.0, `readMeta` returns `undefined` for a `meta` box with the QuickTime layout. [`meta` boxes with the QuickTime layout](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#meta-boxes-with-the-quicktime-layout) in the reading guide has the test for the layout and its limits. The result type of `readMeta` includes `undefined` for an unknown box version. The QuickTime layout adds no other compiler error. `MetaBox` and `writeMeta` do not change.

| Package version 2 | Package version 3.0.0 |
|---|---|
| A `meta` box with the QuickTime layout is a box object with wrong `flags` and no child boxes | The box is a raw box, and a write returns the source bytes. A custom reader returns the child boxes. See [`meta` boxes with the QuickTime layout](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#meta-boxes-with-the-quicktime-layout). |
| A direct call of `readMeta` for that box returns the same box object | The call returns `undefined` |
| With the `truncated` option `'throw'`, a read of that box throws a `RangeError` | The read throws no error |

## The `subs` and `emsg` box types

In version 3.0.0 of the package, `SubSampleInformationBox` (`subs`) and `EventMessageBox` (`emsg`) are unions on `version`. The set of fields of the two boxes differs between the versions. Every other box type keeps `version: number`.

Version 3.0.0 also reads and writes version 2 of the `subs` box. ISO/IEC 14496-12:2026, clause 8.7.7, defines that version. The unions change no result of `readEmsg`.

Test `version` before you read a field that only one version has. [Fields that depend on the version](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#fields-that-depend-on-the-version) in the reading guide has an example and the fields of version 2.

In the table, the column headings name the version of the package. Each other version is the version of a box.

| Package version 2 | Package version 3.0.0 |
|---|---|
| `subsamplePriority`, `discardable`, and `codecSpecificParameters` of a `subs` sub-sample are numbers | The three fields are `number \| undefined` before a test of `version`. After the test `box.version !== 2`, the three fields are numbers. `subsampleSize` and `sampleDelta` need no test. |
| A read of `presentationTimeDelta` or `presentationTime` of an `emsg` box is `number \| undefined` | No change before a test of `version`, so `box.presentationTimeDelta ?? box.presentationTime` still compiles. After a test of `version`, the time field of that version is a number. After the test `box.version === 0`, the expression is an error. Read `box.presentationTimeDelta` alone. |
| An `emsg` box object of version 0 with no `presentationTimeDelta`, or of version 1 with no `presentationTime`, compiles | The box object is an error. Add the time field of the version. |
| A `subs` or `emsg` box object in a variable needs only a literal `type` at the write call, such as `{ type: "emsg" as const, version: 1, ... }` | The write call is an error, because `version` is a `number` in that variable. Give the variable the box type, or use `satisfies`. See [Type safety](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-boxes.md#type-safety). |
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
| An `ssrt` box with the default readers is a raw box | The box is a box object with `isShortRef` and `entries`. `createDefaultWriterConfig` has `writeSsrt` for that box object. To get a raw box, pass a `readers` map with no `ssrt` key. See [Using specific readers](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#using-specific-readers). |
| A program declares `ssrt` in `IsoCustomBoxMap` | The declaration compiles. `IsoBoxMap["ssrt"]` then requires the fields of both types. The compiler reports your reader under the `ssrt` key. The compiler also reports a box object of your type. A read of one of your fields after `isIsoBoxType("ssrt", box)` compiles and returns `undefined`. Delete the declaration. See [Changes in a minor release](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#changes-in-a-minor-release). |

## The `saio`, `saiz`, and `senc` boxes

Version 3.0.0 has a reader, a writer, and a type for each of three boxes of an encrypted fragment:

| Box | Reader and writer | Type |
|---|---|---|
| `saio` | `readSaio`, `writeSaio` | `SampleAuxiliaryInformationOffsetsBox` |
| `saiz` | `readSaiz`, `writeSaiz` | `SampleAuxiliaryInformationSizesBox` |
| `senc` | `readSenc`, `writeSenc` | `SampleEncryptionBox` |

`decodeSencSamples` returns the samples of a `senc` box, and `encodeSencSamples` creates a `senc` box from samples. See [Reading the samples of a `senc` box](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#reading-the-samples-of-a-senc-box) and [Writing the boxes of an encrypted fragment](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-boxes.md#writing-the-boxes-of-an-encrypted-fragment).

| Package version 2 | Package version 3.0.0 |
|---|---|
| A `saio`, `saiz`, or `senc` box with the default readers is a raw box | The box is a box object with no `bytes` field. Read the fields of the box object. To get a raw box, pass a `readers` map without the key. See [Using specific readers](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#using-specific-readers). |
| With the default readers, a box of the three types that is shorter than its fields is a raw box | `readIsoBoxes` throws a `RangeError` and returns no boxes. If your code does not need the three boxes, pass a `readers` map without the three keys. |
| A write of a `saio`, `saiz`, or `senc` box from the default readers returns the source bytes, also for a box with a `largesize` field | The write omits the `largesize` field, so the header is 8 bytes shorter. The offsets in the `saio` and `trun` boxes of the fragment can then address other bytes. To keep the source bytes, pass a `readers` map without the three keys. See [Writing a source box with a `largesize` field](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-boxes.md#writing-a-source-box-with-a-largesize-field). |
| A program declares `saio`, `saiz`, or `senc` in `IsoCustomBoxMap` | The declaration compiles. The key of `IsoBoxMap` then requires the fields of both types, and the compiler reports your reader and a box object of your type. Delete the declaration. See [Changes in a minor release](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#changes-in-a-minor-release). |

Version 1 of the package has other types with the names of the three box types. The guide [Migrating to version 2](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/migrating-to-v2.md) tells you to declare a type of your own. For a migration from version 1 to version 3.0.0, use the types of the package.

## The `avcC`, `esds`, and `pasp` boxes

Version 3.0.0 has a reader, a writer, and a type for each of three child boxes of a sample entry:

| Box | Reader and writer | Type |
|---|---|---|
| `avcC` | `readAvcC`, `writeAvcC` | `AvcConfigurationBox` |
| `esds` | `readEsds`, `writeEsds` | `EsdBox` |
| `pasp` | `readPasp`, `writePasp` | `PixelAspectRatioBox` |

See [Reading `avcC`, `esds`, and `pasp` boxes](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#reading-avcc-esds-and-pasp-boxes) and [Writing `avcC`, `esds`, and `pasp` boxes](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-boxes.md#writing-avcc-esds-and-pasp-boxes).

| Package version 2 | Package version 3.0.0 |
|---|---|
| An `avcC`, `esds`, or `pasp` box with the default readers is a raw box | The box is a box object with no `bytes` field. `readAvcC` and `readEsds` return `undefined` for a box that the type cannot hold, and that box is still a raw box. To get a raw box for every box, pass a `readers` map without the key. See [Using specific readers](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#using-specific-readers). |
| With the default readers, a box of the three types that is shorter than its fields is a raw box | `readIsoBoxes` can throw a `RangeError`, and then returns no boxes. If your code does not need the three boxes, pass a `readers` map without the three keys. |
| A write of an `avcC` box from the default readers returns the source bytes | The write sets each reserved bit to 1. To keep the source bytes, pass a `readers` map with no `avcC` key. |
| A write of an `avcC` box from the default readers throws no error | `writeAvcC` throws a `RangeError` for a `lengthSizeMinusOne` of 2 and for a bit depth field of 7. It also throws for parameter sets that are not in the ascending order of their identifiers. To keep the source bytes, pass a `readers` map with no `avcC` key. |
| A write of an `esds` box from the default readers returns the source bytes | The write sets the reserved bit after `upStream` to 1. To keep the source bytes, pass a `readers` map with no `esds` key. |
| A write of a `pasp` box from the default readers returns the source bytes, also for a value of 0 | `writePasp` throws a `RangeError` for a value of 0. The write also omits bytes after the two fields. To keep the source bytes, pass a `readers` map with no `pasp` key. |
| A write of a box of the three types from the default readers keeps a `largesize` field | The write omits the `largesize` field, so the header is 8 bytes shorter. See [Writing a source box with a `largesize` field](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-boxes.md#writing-a-source-box-with-a-largesize-field). |
| A program declares `avcC`, `esds`, or `pasp` in `IsoCustomBoxMap` | The declaration compiles. The key of `IsoBoxMap` then requires the fields of both types, and the compiler reports your reader and a box object of your type. Delete the declaration. See [Changes in a minor release](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#changes-in-a-minor-release). |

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

`SubTrackBox` is also the version 1 name of the `strk` type. The guide [Migrating to version 2](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/migrating-to-v2.md) renames `SubTrackBox` to `SubTrack`. For a migration from version 1 to version 3.0.0, skip that rename.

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

The example reads with no `int64` option. With `readInt64AsBigInt`, call `createDefaultReaderConfig({ int64: readInt64AsBigInt })`. Also declare the `boxes` field of `MecoBox` as `ParsedIsoBox<bigint>[]` and the cursor of the reader as `IsoBoxReadCursor<bigint>`. See [Custom readers and the option](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#custom-readers-and-the-option).

## Inherited writers

Version 3.0.0 finds a writer only as an own property of the `writers` map. Version 2 also finds a writer that the map inherits from a prototype.

| `writers` map | Version 2 | Version 3.0.0 |
|---|---|---|
| An object literal, or a spread of another map | Finds the writer | Finds the writer |
| `Object.create(map)` or a class instance, with the writer on the prototype | Finds the writer | Does not find the writer |

A write of a box with no writer, no `bytes` field, and a type outside `CONTAINERS` throws an `Error`. The message starts with "No writer found for box type". For a box type in `CONTAINERS`, such as `moof`, the write throws no error. Version 3.0.0 writes the header and the child boxes, and does not call the inherited writer.

To use the writers of another map, copy that map with a spread, such as `{ ...map }`. The example in [The `meco` box](#the-meco-box) copies the default writers in that way.

The `readers` map has no change. A read still finds a reader that the `readers` map inherits from a prototype.

<!-- libs/iso-bmff/docs/reading-boxes.md -->
---
title: Reading Boxes
description: Read ISO BMFF boxes from a buffer
---

# Reading Boxes

The `readIsoBoxes` function reads boxes from a buffer and returns an array of boxes. To read the fields of a box, provide a reader function for that box type. The result has two kinds of boxes:

- A **box object** has a `type` field and the fields of the box. A reader returns a box object.
- A **raw box** is a box with no reader: `{ type, bytes, headerSize }`. `type` is the four-character code of the box. `bytes` is the complete box, with its header. The body of the box is `box.bytes.subarray(box.headerSize)`. A raw `uuid` box also has `userType`, the 16 bytes of the `usertype` field. No other raw box has that field.

The bytes of a raw box share memory with the input. A box is also a raw box if its reader returns `undefined`. See [Unknown box versions](#unknown-box-versions), [Audio sample entries with no ISO layout](#audio-sample-entries-with-no-iso-layout), and [`meta` boxes with the QuickTime layout](#meta-boxes-with-the-quicktime-layout). See also [Reading `avcC`, `esds`, and `pasp` boxes](#reading-avcc-esds-and-pasp-boxes) and [Reading the samples of a `senc` box](#reading-the-samples-of-a-senc-box).

Every box has its four-character code in `type`. A test such as `box.type === "tfdt"` matches a box object and a raw box, so the test does not narrow the box. Narrow a box with `isIsoBoxType`, which returns `false` for a raw box. A box with no reader is a raw box, so add the reader of a box type before you narrow to that type. The test `"bytes" in box` narrows a box to a raw box.

> [!NOTE]
> The function reads container boxes automatically, so they do not need a reader function. The `CONTAINERS` constant lists the container box types that the function reads automatically. Each container type also has a named reader, such as `readMoov` and `readMoof`. A container reader in the `readers` map is optional and does not change the result.

## Using default config

If tree shaking is not a concern, use `createDefaultReaderConfig()`. It returns a configuration with every available reader except the container readers:

```typescript
import { createDefaultReaderConfig, readIsoBoxes } from "@svta/cml-iso-bmff";

const buffer = await fetch("https://example.com/bbb.mp4").then((r) =>
	r.arrayBuffer(),
);

const boxes = readIsoBoxes(buffer, createDefaultReaderConfig());
```

Each call of `createDefaultReaderConfig()` returns a new configuration object. A player can create the configuration once and pass it to every read.

A minor release can add a reader to the default configuration. See [Changes in a minor release](#changes-in-a-minor-release).

`readIsoBoxes` accepts an `ArrayBuffer` and any view, such as a `Uint8Array`, a `DataView`, or a Node.js `Buffer`. The function does not copy the data. Pass the view itself. Do not pass the `buffer` property of a view, because that buffer can contain other data.

## Using specific readers

For optimal bundle size with tree shaking, import only the readers you need:

```typescript
import { readFtyp, readIsoBoxes } from "@svta/cml-iso-bmff";

const buffer = await fetch("https://example.com/bbb.mp4").then((r) =>
	r.arrayBuffer(),
);

const boxes = readIsoBoxes(buffer, {
	readers: {
		ftyp: readFtyp,
	},
});
```

## Readers of the enclosing boxes

With no reader, `readIsoBoxes` reads the child boxes of a box only for a type in `CONTAINERS`. The `stsd`, `dref`, `meta`, and `prsl` boxes and the sample entries have fields before their child boxes. `CONTAINERS` does not list those types. With no reader, such a box is a raw box, and the function reads none of its child boxes.

To read a box inside one of those boxes, add a reader for each such enclosing box to the `readers` map. An enclosing box with a type in `CONTAINERS`, such as `moov` or `sinf`, needs no reader. The function reports no error for a reader that it never calls.

The `schm` and `tenc` boxes of an encrypted track are inside the `stsd` box and a sample entry, `encv` or `enca`. This example reads both boxes:

```typescript
import {
	findIsoBox,
	isIsoBoxType,
	readEnca,
	readEncv,
	readIsoBoxes,
	readSchm,
	readStsd,
	readTenc,
} from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(initSegment, {
	readers: { stsd: readStsd, encv: readEncv, enca: readEnca, schm: readSchm, tenc: readTenc },
});

const schm = findIsoBox(boxes, (box) => isIsoBoxType("schm", box));
const tenc = findIsoBox(boxes, (box) => isIsoBoxType("tenc", box));

console.log(schm?.schemeType, tenc?.defaultKid);
```

With only `readSchm` and `readTenc` in the map, both results are `null`.

## Reading the tracks of an init segment

A player often needs the track ID, the timescale, the handler type, and the sample entry type of each track. The `tkhd`, `mdhd`, `hdlr`, and `stsd` boxes of a `trak` box hold those values. The defaults of the samples are in the `trex` box, which is in the `mvex` box and not in the `trak` box. So the example finds the `trex` box with the track ID of the `tkhd` box:

```typescript
import {
	filterIsoBoxes,
	findIsoBox,
	isIsoBoxType,
	readHdlr,
	readIsoBoxes,
	readMdhd,
	readStsd,
	readTkhd,
	readTrex,
} from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(initSegment, {
	readers: { hdlr: readHdlr, mdhd: readMdhd, stsd: readStsd, tkhd: readTkhd, trex: readTrex },
});

const trexBoxes = filterIsoBoxes(boxes, (box) => isIsoBoxType("trex", box));

const tracks = filterIsoBoxes(boxes, (box) => isIsoBoxType("trak", box)).map((trak) => {
	const tkhd = findIsoBox(trak.boxes, (box) => isIsoBoxType("tkhd", box));
	const mdhd = findIsoBox(trak.boxes, (box) => isIsoBoxType("mdhd", box));
	const hdlr = findIsoBox(trak.boxes, (box) => isIsoBoxType("hdlr", box));
	const stsd = findIsoBox(trak.boxes, (box) => isIsoBoxType("stsd", box));
	const trex = trexBoxes.find((box) => box.trackId === tkhd?.trackId);

	return {
		trackId: tkhd?.trackId,
		timescale: mdhd?.timescale,
		handlerType: hdlr?.handlerType,
		sampleEntryType: stsd?.boxes[0]?.type,
		defaultSampleDuration: trex?.defaultSampleDuration,
	};
});

console.log(tracks);
```

A value is `undefined` if its box is missing or has an unknown version. The map has no reader of a sample entry, so each entry of the `stsd` box is a raw box. A raw box has `type`, which is the sample entry type, such as `avc1`.

## Optional fields

A box object from a built-in reader has every key of its type. A field that the flags, the version, or the size of the box excludes is `undefined`. To check for a field, test its value for `undefined`, or test the flags or the version. Do not test the key with `in` or `Object.keys`. The key is always present.

## Unknown box versions

ISO/IEC 14496-12:2026, clause 4.2.2, requires a reader to skip a full box if the reader does not know the version of the box. A built-in reader therefore returns `undefined` for an unknown version. The reader then reads only the version byte, and throws no error. An **unknown version** is a version outside the known versions of the reader. The table shows the versions that each reader knows:

| Readers | Known versions |
|---|---|
| `readCtts`, `readElst`, `readEmsg`, `readMdhd`, `readMehd`, `readMvhd`, `readPrft`, `readSaio`, `readSidx`, `readStsd`, `readTfdt`, `readTfra`, `readTkhd`, `readTrun` | 0 and 1 |
| `readSaiz`, `readSubs` | 0, 1, and 2 |
| `readArdi`, `readCo64`, `readDref`, `readElng`, `readEsds`, `readHdlr`, `readKind`, `readLabl`, `readMeta`, `readMfhd`, `readMfro`, `readPrsl`, `readSchm`, `readSdtp`, `readSenc`, `readSmhd`, `readSsix`, `readSsrt`, `readStco`, `readSthd`, `readStsc`, `readStss`, `readStsz`, `readStts`, `readStz2`, `readTfhd`, `readTrex`, `readUrl`, `readUrn`, `readVmhd` | 0 |
| `readPssh`, `readTenc` | Every version. The syntax of these boxes defines a layout for each version. |

A built-in reader of a box that is not a full box has no version to test. That reader returns a box object for every box, with three exceptions. A reader of an audio sample entry returns `undefined` for an entry with no ISO layout. See [Audio sample entries with no ISO layout](#audio-sample-entries-with-no-iso-layout). The reader of the `uuid` key returns `undefined` for a user type with no reader. `readAvcC` returns `undefined` for a box that its type cannot hold.

`readMeta` has a second cause for a result of `undefined`, a `meta` box with the QuickTime layout. See [`meta` boxes with the QuickTime layout](#meta-boxes-with-the-quicktime-layout). `readSenc` also has a second cause, a `senc` box with the flag 0x000001. See [Reading the samples of a `senc` box](#reading-the-samples-of-a-senc-box). `readEsds` also has other causes. See [Reading `avcC`, `esds`, and `pasp` boxes](#reading-avcc-esds-and-pasp-boxes).

In a list of boxes, a box with an unknown version is a raw box. A write of the list returns the source bytes of the box. `isIsoBoxType` returns `false` for a raw box, so code that narrows with `isIsoBoxType` skips the box:

```typescript
import { isIsoBoxType, readIsoBoxes, readTfdt, traverseIsoBoxes } from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(buffer, { readers: { tfdt: readTfdt } });

for (const box of traverseIsoBoxes(boxes)) {
	if (isIsoBoxType("tfdt", box)) {
		// The version is 0 or 1.
		console.log(box.baseMediaDecodeTime);
	}
}
```

The result type of a direct call of a reader in the first three rows of the table includes `undefined`. Test the result before you read a field:

```typescript
import { readTfdt, seekIsoBox } from "@svta/cml-iso-bmff";

const cursor = seekIsoBox(buffer, ["moof", "traf", "tfdt"]);
const tfdt = cursor ? readTfdt(cursor) : undefined;

if (tfdt) {
	// The version is 0 or 1.
	console.log(tfdt.baseMediaDecodeTime);
}
```

## Fields that depend on the version

`SubSampleInformationBox` (`subs`) and `EventMessageBox` (`emsg`) are unions on `version`, because the set of fields differs between the versions. Test `version` before you read a field that only one version has:

```typescript
import {
	createDefaultReaderConfig,
	findIsoBox,
	isIsoBoxType,
	readIsoBoxes,
} from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(buffer, createDefaultReaderConfig());

const emsg = findIsoBox(boxes, (box) => isIsoBoxType("emsg", box));
if (emsg) {
	// Version 0 has `presentationTimeDelta`, and version 1 has `presentationTime`.
	console.log(
		emsg.version === 1 ? emsg.presentationTime : emsg.presentationTimeDelta,
	);
}

const subs = findIsoBox(boxes, (box) => isIsoBoxType("subs", box));
if (subs && subs.version !== 2) {
	// Version 0 or 1: every sub-sample has every field.
	console.log(subs.entries[0]?.subsamples[0]?.subsamplePriority);
} else if (subs) {
	// Version 2: a sub-sample has `referenceIdx`, or the properties of the sub-sample.
	const subsample = subs.entries[0]?.subsamples[0];
	console.log(subsample?.referenceIdx ?? subsample?.discardable);
}
```

ISO/IEC 14496-12:2026 defines version 2 of the `subs` box. A sub-sample of a version 2 box has one of two forms:

- The first form has `referenceIdx`, the index of an entry in the table of an `ssrt` box. `readSsrt` reads that box. The `entries` field of the result is the table. A container box can have more than one `ssrt` box. The `subs` box uses the `ssrt` box with the same `flags` value.
- The second form has `discardable` and `cspLengthMinus1`. `subsamplePriority` and `codecSpecificParameters` are `undefined` if the box does not have the two fields.

Every other box type has `version: number`.

## Audio sample entries with no ISO layout

ISO/IEC 14496-12, clause 12.2.3, defines two layouts of an audio sample entry. Both layouts have 28 bytes of fields, then child boxes. `AudioSampleEntry` has an `entry_version` of 0. `AudioSampleEntryV1` has an `entry_version` of 1, and the clause requires an `stsd` box of version 1 for that entry.

Some files have another layout. The sound description of a QuickTime file with an `entry_version` of 1 or 2 has 16 or 36 more bytes before its child boxes. The package reads no vendor format. An **entry with no ISO layout** is an audio sample entry with a layout that ISO/IEC 14496-12 does not define. `readAudioSampleEntry`, `readMp4a`, and `readEnca` return `undefined` for that entry:

| `entry_version` | Version of the parent box | Result |
|---|---|---|
| 0 | Any | The entry, with its child boxes |
| 1 | 0 | `undefined` |
| 1 | Not 0, or no `cursor.parent` | The entry, with its child boxes |
| 2 or above | Any | `undefined` |

The rules apply to each audio key of the default configuration: `ac-3`, `ac-4`, `ec-3`, `enca`, `fLaC`, `mp4a`, and `Opus`.

In a list of boxes, an entry with no ISO layout is a raw box with every byte of the entry box. `isIsoBoxType` returns `false` for the raw box. A write of the list returns the source bytes of the entry:

```typescript
import {
	createDefaultReaderConfig,
	findIsoBox,
	isIsoBoxType,
	readIsoBoxes,
} from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(initSegment, createDefaultReaderConfig());
const mp4a = findIsoBox(boxes, (box) => isIsoBoxType("mp4a", box));

if (mp4a) {
	// The entry has a layout of ISO/IEC 14496-12, and `mp4a.boxes` has its child boxes.
	console.log(mp4a.channelCount);
}
```

The result type of a direct call of the three readers includes `undefined`. Test the result before you read a field:

```typescript
import { readMp4a, seekIsoBox } from "@svta/cml-iso-bmff";

const stsd = seekIsoBox(initSegment, ["moov", "trak", "mdia", "minf", "stbl", "stsd"]);

if (stsd) {
	stsd.pos += 8; // version, flags, and entry_count

	const cursor = seekIsoBox(stsd, ["mp4a"]);
	const mp4a = cursor ? readMp4a(cursor) : undefined;

	if (mp4a) {
		console.log(mp4a.sampleRate);
	}
}
```

The readers follow these rules:

- The reader reads the version of the parent box at `cursor.parent`. A cursor with no `parent` has no version to test. The reader then reads every entry with an `entry_version` of 1. [Reading a field of the parent box](#reading-a-field-of-the-parent-box) lists the cursors that have the field.
- The reader does not check the type of the parent box. ISO/IEC 14496-12 allows a sample entry only in an `stsd` box.
- For a result of `undefined`, the reader reads only the first 10 bytes of the entry body. An entry body with fewer than 10 bytes throws a `RangeError`.
- An `AudioSampleEntryV1` in an `stsd` box of version 0 is a raw box. [Reading a field of the parent box](#reading-a-field-of-the-parent-box) names the clause that lets a writer create that entry.
- To read the fields or the child boxes of an entry with no ISO layout, add a custom reader for the entry type. [Reading a field of the parent box](#reading-a-field-of-the-parent-box) has a reader for the sound description of a QuickTime file.

## `meta` boxes with the QuickTime layout

ISO/IEC 14496-12 defines the `meta` box as a full box. The body starts with `version` and `flags`, and the child boxes follow. The QuickTime file format defines a `meta` box with no `version` and `flags`. In that box, the child boxes start at the first byte of the body.

`readMeta` returns `undefined` for a `meta` box with the QuickTime layout. The reader finds that layout in a body with 8 bytes or more, with two conditions:

- The first 4 bytes of the body are not 0. In the ISO layout, those bytes are `version` and `flags`, and ISO/IEC 14496-12 defines the value 0 for both.
- The next 4 bytes are not the size of a child box that fits in the body. In the QuickTime layout, those bytes are the type of the first child box.

In a list of boxes, a `meta` box with the QuickTime layout is a raw box with every byte of the box. `isIsoBoxType` returns `false` for the raw box. A write of the list returns the source bytes of the box. With the `truncated` option `'throw'`, the read of that box throws no error.

The test has two limits. `readMeta` reads these two boxes as a `meta` box with the ISO layout. The child boxes of that box object are wrong, and a write of that box object drops bytes:

- A box with the QuickTime layout whose first child box has a size field of 0.
- A box with the QuickTime layout and a body of 500 MB or more. The type of the first child box can then be the size of a box that fits in the body.

A direct call of `readMeta` does not move the cursor for a box with the QuickTime layout. For an unknown version, the reader moves the cursor by 1 byte.

To read the child boxes of a `meta` box with the QuickTime layout, add a custom reader for the `meta` key:

```typescript
import {
	readChildBoxes,
	readIsoBoxes,
	readMeta,
	type IsoBoxReadCursor,
	type IsoInt64,
	type MetaBox,
} from "@svta/cml-iso-bmff";

function readMetaOfBothLayouts<V extends IsoInt64>(
	cursor: IsoBoxReadCursor<V>,
): MetaBox<V> | undefined {
	const { pos } = cursor;
	const box = readMeta(cursor);

	// For the QuickTime layout, readMeta returns undefined and does not move the cursor.
	if (box || cursor.pos !== pos) {
		return box;
	}

	return { type: "meta", version: 0, flags: 0, boxes: readChildBoxes(cursor) };
}

const boxes = readIsoBoxes(buffer, { readers: { meta: readMetaOfBothLayouts } });
```

`writeMeta` writes the ISO layout, with `version` and `flags`. So the written box is 4 bytes longer than a source box with the QuickTime layout.

A path of `seekIsoBox` or `seekIsoBoxes` through a `meta` box with the QuickTime layout needs no change of the cursor. So `seekIsoBox(buffer, ["moov", "meta", "keys"])` finds the `keys` box. For the ISO layout, see [Reading one box](#reading-one-box).

## Reading one box

`seekIsoBox` finds a box by its path and returns a read cursor for that box. The function reads no other box. Pass the cursor to the reader of the box:

```typescript
import { readTfdt, seekIsoBox } from "@svta/cml-iso-bmff";

const cursor = seekIsoBox(buffer, ["moof", "traf", "tfdt"]);
const time = cursor ? readTfdt(cursor)?.baseMediaDecodeTime : null;
```

The reader returns `undefined` for an unknown box version, so the example reads the field with `?.`.

The function returns `null` for a missing box. By default, the function also returns `null` for a truncated box. If your code reads partial data, a `null` result means that the box can be in the next bytes. The third argument takes the `int64` option and the `truncated` option, as `readIsoBoxes` does. See [Throwing for an incomplete box](#throwing-for-an-incomplete-box).

If a box of a type has no box at the rest of the path, `seekIsoBox` searches the next box of that type. So the path `["moov", "trak", "edts"]` finds the `edts` box of the second track if the first track has none. For a missing box, the function searches every box of each type in the path.

`seekIsoBox` treats the body of each box in the path as a list of boxes. Some boxes have fields before their child boxes, such as `meta`, `stsd`, and the sample entries. For such a box, move the position of the cursor past the fields, then call `seekIsoBox` again with the cursor. The second call does not move the first cursor:

```typescript
import { seekIsoBox } from "@svta/cml-iso-bmff";

const stsd = seekIsoBox(buffer, ["moov", "trak", "mdia", "minf", "stbl", "stsd"]);

if (stsd) {
	stsd.pos += 8; // version, flags, and entry_count
	const avc1 = seekIsoBox(stsd, ["avc1"]);
	console.log(avc1 && avc1.end - avc1.start);
}
```

A `meta` box with the QuickTime layout has no fields before its child boxes. See [`meta` boxes with the QuickTime layout](#meta-boxes-with-the-quicktime-layout).

## Reading every box at a path

`seekIsoBoxes` finds every box at a path and returns an array with a read cursor for each box. The array has the boxes in the order of the data. The function decodes no box. Use it for a list of boxes, such as the `tfdt` box of every fragment:

```typescript
import { readTfdt, seekIsoBoxes } from "@svta/cml-iso-bmff";

const times = seekIsoBoxes(buffer, ["moof", "traf", "tfdt"]).map(
	(cursor) => readTfdt(cursor)?.baseMediaDecodeTime,
);
```

An element of `times` is `undefined` for a `tfdt` box with an unknown version.

The function searches every box of each type in the path. So the path `["moov", "trak"]` returns a cursor for each track. The first cursor of the array is the box that `seekIsoBox` returns. Pass one of the cursors to `seekIsoBox` or to `seekIsoBoxes` to search inside that track:

```typescript
import { readMdhd, readTkhd, seekIsoBox, seekIsoBoxes } from "@svta/cml-iso-bmff";

for (const trak of seekIsoBoxes(initSegment, ["moov", "trak"])) {
	const tkhd = seekIsoBox(trak, ["tkhd"]);
	const mdhd = seekIsoBox(trak, ["mdia", "mdhd"]);

	if (tkhd && mdhd) {
		console.log(readTkhd(tkhd)?.trackId, readMdhd(mdhd)?.timescale);
	}
}
```

The example logs `undefined` for a `tkhd` box or an `mdhd` box with an unknown version.

The result is an empty array if the data has no box at the path. `seekIsoBoxes` also accepts a read cursor in place of the data. The search then starts at the position of that cursor, and the function does not move that cursor. The third argument takes the `int64` option. For a box with fields before its child boxes, move the position of a cursor past the fields first, as for `seekIsoBox`.

The search of a list of boxes stops before a truncated box. If that list is the body of a box, the search continues after that box. By default, a truncated box gives a shorter array and no error. If your code reads partial data, a missing cursor means that the box can be in the next bytes. To detect a truncated box, pass `truncated: 'throw'`. See [Throwing for an incomplete box](#throwing-for-an-incomplete-box).

`seekIsoBoxes` creates no object for a box that is not at the path. To read boxes of more than one type from one list, use `iterateChildBoxes`.

## Reading `pssh` boxes

`readPssh` returns the fields of one `pssh` box: the system ID, the key IDs, and the data. EME needs the complete `pssh` box of a key system. To find that box in a list of `pssh` boxes, use `parsePsshList` and `getPsshForKeySystem` of `@svta/cml-drm`.

Those functions read a list of boxes and do not search inside a `moov` or `moof` box. `seekIsoBoxes` finds each `pssh` box inside such a box. The cursor of a box gives the position of the complete box:

```typescript
import { readPssh, seekIsoBoxes } from "@svta/cml-iso-bmff";

for (const cursor of seekIsoBoxes(initSegment, ["moov", "pssh"])) {
	const { view, start, end } = cursor;
	const box = new Uint8Array(view.buffer, view.byteOffset + start, end - start);
	const pssh = readPssh(cursor);

	console.log(pssh.systemId, pssh.kid.length, box.length);
}
```

`box` is the complete `pssh` box with its header, and it shares memory with the input. `parsePsshList` accepts `box`. `getPsshForKeySystem` takes an `ArrayBuffer`, so pass a copy of the box, `box.slice().buffer`. `box.buffer` is the whole input, and the function then returns `null`.

For the `pssh` boxes of a media segment, use the path `["moof", "pssh"]`.

## Reading `avcC`, `esds`, and `pasp` boxes

Three child boxes of a sample entry have a reader:

- `readAvcC` reads the `avcC` box, which has the parameter sets of AVC.
- `readEsds` reads the `esds` box, which has the AudioSpecificConfig of AAC in `decSpecificInfo`.
- `readPasp` reads the `pasp` box, which has the aspect ratio of a pixel.

`createDefaultReaderConfig` has the three readers. In a `readers` map of your own, add the reader of the box, the reader of its sample entry, and `readStsd`:

```typescript
import {
	findIsoBox,
	isIsoBoxType,
	readAvc1,
	readAvcC,
	readEsds,
	readIsoBoxes,
	readMp4a,
	readStsd,
} from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(initSegment, {
	readers: { stsd: readStsd, avc1: readAvc1, avcC: readAvcC, mp4a: readMp4a, esds: readEsds },
});
const avcC = findIsoBox(boxes, (box) => isIsoBoxType("avcC", box));
const esds = findIsoBox(boxes, (box) => isIsoBoxType("esds", box));

console.log(avcC?.avcProfileIndication, avcC?.sequenceParameterSetNalUnit[0]);
console.log(esds?.objectTypeIndication, esds?.decSpecificInfo);
```

Each parameter set and `decSpecificInfo` is a view of the input. The readers do not read the content of these bytes.

`chromaFormat`, `bitDepthLumaMinus8`, `bitDepthChromaMinus8`, and `sequenceParameterSetExtNalUnit` are `undefined` for an `avcC` box that ends after the picture parameter sets. Some files have such a box for the profile 100.

`readAvcC` returns `undefined` in two cases, and `readIsoBoxes` then keeps the box as a raw box:

- `configurationVersion` is not 1.
- The box has bytes after the picture parameter sets that the fields of `AvcConfigurationBox` cannot hold. An example is a byte there in a box of the profiles 66, 77, and 88.

`readEsds` returns `undefined` in these cases:

- `version` is not 0.
- The box has a descriptor or an optional field that `EsdBox` cannot hold, such as a URL.
- The `DecoderConfigDescriptor` or the `SLConfigDescriptor` is missing, or the `SLConfigDescriptor` has a `predefined` value other than 2.
- The `ES_Descriptor` does not end at the end of the box.
- The descriptor sizes have different numbers of bytes, and one of them has more bytes than it needs.

`readIsoBoxes` throws a `RangeError` if the box ends before a field that the reader reads. If your code needs the bytes of a raw box, read its `bytes` field.

## Stepping over boxes

`nextIsoBox` returns the type of the box at the position of a cursor and moves the position past that box. The function reads no field of the box. The bytes from the old position to the new position are the complete box:

```typescript
import { createIsoBoxReadCursor, nextIsoBox } from "@svta/cml-iso-bmff";

const cursor = createIsoBoxReadCursor(buffer);
let start = cursor.pos;
let type = nextIsoBox(cursor);

while (type) {
	console.log(type, cursor.pos - start); // the type and the size of each box
	start = cursor.pos;
	type = nextIsoBox(cursor);
}
```

The function returns `null` at the end of the cursor. By default, the function also returns `null` before a truncated box. The position then stays at the first byte of that box.

`readIsoBoxSize` returns the size of the box at a position of a `DataView`. Use it for a loop that has no read cursor:

```typescript
import { readIsoBoxSize } from "@svta/cml-iso-bmff";

const view = new DataView(buffer);
let at = 0;
let size = readIsoBoxSize(view, at, view.byteLength);

while (size) {
	console.log(at, size); // the position and the size of each box
	at += size;
	size = readIsoBoxSize(view, at, view.byteLength);
}
```

The function returns 0 at the end of the data and for a truncated box. By default, the header of a `uuid` box includes the 16 bytes of `usertype`, as in `readIsoBoxes`. A `uuid` box with a size below that header is truncated. To get the size of that box, pass `true` as the fourth argument.

For a box with a `size` of 0, the function returns the bytes from the box to the third argument. The function does not know the depth of a list, so your code selects that end. The functions with a read cursor treat a `size` of 0 in a child list as a truncated box. See [Incomplete boxes](#incomplete-boxes).

## Reading some boxes of a list

`iterateChildBoxes` yields the type and a read cursor for each box from the position of a cursor to its end. The function reads no field of a box and does not move the input cursor. Each cursor of the result is a new object, with `start` at the box header, `pos` after the header, and `end` after the box. Use the function to read some boxes of a list, or to read the position of a box with its content. The function also reaches a box that `seekIsoBox` does not find, such as the second `traf` box of a `moof` box:

```typescript
import {
	iterateChildBoxes,
	readTfhd,
	readTrun,
	seekIsoBox,
} from "@svta/cml-iso-bmff";

const moof = seekIsoBox(buffer, ["moof"]);

if (moof) {
	for (const [type, traf] of iterateChildBoxes(moof)) {
		if (type !== "traf") {
			continue;
		}

		for (const [childType, child] of iterateChildBoxes(traf)) {
			if (childType === "tfhd") {
				console.log(readTfhd(child)?.trackId);
			} else if (childType === "trun") {
				// The position of the trun box, and its number of samples.
				const trun = readTrun(child);

				console.log(child.start, child.end, trun?.samples ? trun.samples.length : trun?.sampleCount);
			}
		}
	}
}
```

The example logs `undefined` for the fields of a `tfhd` box or a `trun` box with an unknown version.

By default, the iteration stops before a truncated box. The cursors have the readers map, the `int64` option, and the `truncated` option of the input. So `readChildBoxes(child)` reads the child boxes of a container with the same configuration. The function creates a cursor for each box. In a loop that reads no content, `nextIsoBox` steps over the boxes and creates no cursor.

## Extending a built-in reader

A custom reader can call a built-in reader and add fields to the result. If the built-in reader returns `undefined`, the custom reader returns `undefined` too. In the result of `readIsoBoxes`, the box has the built-in type. The loop narrows the box with `isIsoBoxType`, then casts the box to the result type of the reader.

HLS and DASH streams contain ID3 timed metadata in `emsg` boxes with the scheme `https://aomedia.org/emsg/ID3`. The built-in reader returns `messageData` as bytes. This reader decodes the frames once, when the box is read:

```typescript
import { ID3_SCHEME_ID_URI, getId3Frames, type Id3Frame } from "@svta/cml-id3";
import {
	isIsoBoxType,
	readEmsg,
	readIsoBoxes,
	type IsoBoxReadCursor,
} from "@svta/cml-iso-bmff";

const readEmsgWithId3 = (cursor: IsoBoxReadCursor) => {
	const emsg = readEmsg(cursor);

	if (!emsg) {
		return undefined;
	}

	const frames: Id3Frame[] =
		emsg.schemeIdUri === ID3_SCHEME_ID_URI
			? getId3Frames(emsg.messageData)
			: [];
	return { ...emsg, frames };
};

const segment = await fetch("https://example.com/segment.m4s").then((r) =>
	r.arrayBuffer(),
);

const boxes = readIsoBoxes(segment, {
	readers: {
		emsg: readEmsgWithId3,
	},
});

type EmsgWithId3 = NonNullable<ReturnType<typeof readEmsgWithId3>>;

for (const box of boxes) {
	if (isIsoBoxType("emsg", box)) {
		console.log((box as EmsgWithId3).frames);
	}
}
```

A byte field such as `messageData` is a view over the input data. The field shares memory with that data and is not a copy. To keep the bytes after your code releases or changes the input, call `slice()` on the field.

## Writing a custom reader

The package has readers for two codec configuration boxes, `avcC` and `esds`. For any other codec, such as HEVC with the `hvcC` box, the `boxes` field of the sample entry has a raw box with its bytes. To read the fields of the box, write a custom reader for its box type.

The `readers` map takes a reader under a key of `IsoBoxMap`. For a box type that the package does not name, add the type to `IsoCustomBoxMap` first. `readIsoBoxes` and the write functions then have that box type.

A reader takes a read cursor and the box type, and returns the box object with its `type` field. A field function reads one field at `cursor.pos` and moves the position past the field, such as `readUint32` or `readFourCc`:

```typescript
import {
	findIsoBox,
	isIsoBoxType,
	readFourCc,
	readIsoBoxes,
	readUint16,
	readUint32,
	type IsoBoxReadCursor,
	type IsoInt64,
} from "@svta/cml-iso-bmff";

// A box type that the package does not name.
type AbcdBox = { type: "abcd"; brand: string; count: number; flags: number };

// Add the box type to the map of custom box types.
declare module "@svta/cml-iso-bmff" {
	interface IsoCustomBoxMap {
		abcd: AbcdBox;
	}
}

const readAbcd = (cursor: IsoBoxReadCursor<IsoInt64>): AbcdBox => ({
	type: "abcd",
	brand: readFourCc(cursor),
	count: readUint32(cursor),
	flags: readUint16(cursor),
});

const boxes = readIsoBoxes(buffer, { readers: { abcd: readAbcd } });

// The guard narrows the box to `AbcdBox`.
console.log(findIsoBox(boxes, (box) => isIsoBoxType("abcd", box))?.brand);
```

The cursor follows these rules:

- `cursor.start` is the first byte of the box header, and `cursor.end` is the first byte after the box. The cursor of a reader starts at the first byte after the header. For a `uuid` box, the cursor starts at the first byte of `usertype`. [Reading `uuid` boxes](#reading-uuid-boxes) shows the reader of that box.
- `cursor.parent` is the first byte of the header of the parent box. The value is `undefined` for a box with no parent box. [Reading a field of the parent box](#reading-a-field-of-the-parent-box) shows a reader that uses the field.
- A read past `cursor.end` throws a `RangeError`, so a reader cannot read the bytes of the next box. A reader can stop before the end of its box.
- A length is an integer of 0 or more. Another length throws a `RangeError`.
- The bytes that remain are `cursor.end - cursor.pos`. To skip bytes, add to `cursor.pos`.
- A reader can return `undefined` for a box that it does not read. `readIsoBoxes` then returns a raw box for that box.
- A reader of a box with child boxes reads them with `readChildBoxes(cursor)`. The readers of the configuration then apply to the child boxes.
- `readIsoBoxes` uses one cursor for every box. A reader must not keep the cursor after it returns. A reader that needs bytes later keeps the result of `readBytes`.
- The declaration of `IsoCustomBoxMap` applies to every file of the program. Two declarations of one box type need the same type.
- Do not declare `uuid` in `IsoCustomBoxMap`. Declare the box types of `uuid` in `IsoCustomUuidBoxMap`.
- A minor release can add a box type to `IsoBoxMap`. See [Changes in a minor release](#changes-in-a-minor-release).
- A reader under a key returns the box type of that key. The reader can add fields. A reader with another result type is a compile error.

An error of a reader reaches the caller of `readIsoBoxes`. See [Incomplete boxes](#incomplete-boxes).

`readIsoBoxes` finds a reader by the exact type and by the trimmed type. A reader under the key `url` reads the `"url "` box. The box type has a trailing space.

`IsoBoxMap` names the sample entry types of these codecs: `ac-3`, `ac-4`, `av01`, `dav1`, `dva1`, `dvav`, `dvh1`, `dvhe`, `ec-3`, `fLaC`, `Opus`, and `vp09`. The default configuration reads these types with `readAudioSampleEntry` and `readVisualSampleEntry`. In a `readers` map of your own, add the function under the key of the sample entry type, such as `{ "ec-3": readAudioSampleEntry }`.

### Reading a field of the parent box

The layout of some boxes depends on a field of their parent box. `cursor.parent` is the position of the parent box in `cursor.view`, so a reader can read that field. The value is the first byte of the box header. A header has 8 bytes, or 16 bytes if its `size` field is 1.

A sound description of a QuickTime file is one such box. With an `entry_version` of 1 or 2, the box has 16 or 36 more bytes before its child boxes. ISO/IEC 14496-12:2015 allows an `entry_version` of 1 only in an `stsd` box of version 1. So the reader returns the bytes in `quickTime` only if the `stsd` box has version 0.

The 2026 edition states in clause 8.5.2.3 that the version of an `stsd` box is 0. A writer that follows that clause writes an `AudioSampleEntryV1` in an `stsd` box of version 0. For that entry, the custom reader returns the first 16 bytes of the child boxes in `quickTime`.

`readAudioSampleEntry` returns `undefined` for such an entry, so `readIsoBoxes` returns a raw box. [Audio sample entries with no ISO layout](#audio-sample-entries-with-no-iso-layout) has the rules. A custom reader returns the fields and the child boxes:

```typescript
import {
	readBytes,
	readChildBoxes,
	readIsoBoxes,
	readStsd,
	readTemplate32,
	readUint16,
	type AudioSampleEntry,
	type IsoBoxReadCursor,
} from "@svta/cml-iso-bmff";

type SoundDescription = AudioSampleEntry<"mp4a"> & { quickTime?: Uint8Array };

function readSoundDescription(cursor: IsoBoxReadCursor): SoundDescription {
	const { view, parent } = cursor;
	// With no parent box, the reader uses the layout of ISO/IEC 14496-12.
	let stsdVersion = 1;

	if (parent !== undefined) {
		// The version of a full box is the first byte after its header.
		stsdVersion = view.getUint8(parent + (view.getUint32(parent) === 1 ? 16 : 8));
	}

	cursor.pos += 6;

	const dataReferenceIndex = readUint16(cursor);
	const entryVersion = readUint16(cursor);

	cursor.pos += 6;

	const channelCount = readUint16(cursor);
	const sampleSize = readUint16(cursor);

	cursor.pos += 4;

	const sampleRate = readTemplate32(cursor);
	const extension = stsdVersion ? 0 : entryVersion === 1 ? 16 : entryVersion === 2 ? 36 : 0;
	const entry: SoundDescription = {
		type: "mp4a",
		dataReferenceIndex,
		entryVersion,
		channelCount,
		sampleSize,
		sampleRate,
		boxes: [],
	};

	if (extension) {
		entry.quickTime = readBytes(cursor, extension);
	}

	entry.boxes = readChildBoxes(cursor);

	return entry;
}

const boxes = readIsoBoxes(buffer, { readers: { stsd: readStsd, mp4a: readSoundDescription } });
```

The field follows these rules:

- `readIsoBoxes`, `readChildBoxes`, `iterateChildBoxes`, `seekIsoBox`, and `seekIsoBoxes` set the field. A copy of every key of a cursor, such as `{ ...cursor }`, keeps the field.
- The parent box is the box whose body has the box of the cursor. For a sample entry, the parent box is the `stsd` box.
- The field has the position of one parent box. To read a box above the parent box, start from the data with `seekIsoBox`.
- The package does not know the box of a cursor that your code creates as an object literal. The boxes that a function reads from that cursor have `parent` `undefined`. The boxes below those boxes have the field.

## Reading `uuid` boxes

Every `uuid` box has the box type `uuid`. The 16 bytes of `usertype` select the format of the body. The `readers` map has one key for all `uuid` boxes. `createUuidReader` creates the reader of that key from a map of user types.

Declare each user type in `IsoCustomUuidBoxMap`. A key is a UUID in lowercase hexadecimal digits with hyphens. The box type has `type: "uuid"` and the key as its `userType` field. The reader of a user type starts after the 16 bytes of `usertype`:

```typescript
import {
	createUuidReader,
	isIsoBoxType,
	readIsoBoxes,
	readTfdt,
	readUint24,
	readUint8,
	readWideUint,
	traverseIsoBoxes,
	type IsoBoxReadCursor,
} from "@svta/cml-iso-bmff";

// The tfxd box of Smooth Streaming.
const TFXD = "6d1d9b05-42d5-44e6-80e2-141daff757b2";

type TfxdBox = {
	type: "uuid";
	userType: typeof TFXD;
	version: number;
	flags: number;
	fragmentAbsoluteTime: number;
	fragmentDuration: number;
};

// Add the user type to the map of uuid box types.
declare module "@svta/cml-iso-bmff" {
	interface IsoCustomUuidBoxMap {
		[TFXD]: TfxdBox;
	}
}

const readTfxd = (cursor: IsoBoxReadCursor, userType: typeof TFXD): TfxdBox | undefined => {
	const version = readUint8(cursor);

	if (version > 1) {
		return undefined;
	}

	const flags = readUint24(cursor);
	const size = version === 1 ? 8 : 4;

	return {
		type: "uuid",
		userType,
		version,
		flags,
		fragmentAbsoluteTime: readWideUint(cursor, size),
		fragmentDuration: readWideUint(cursor, size),
	};
};

const boxes = readIsoBoxes(buffer, {
	readers: { tfdt: readTfdt, uuid: createUuidReader({ [TFXD]: readTfxd }) },
});

for (const box of traverseIsoBoxes(boxes)) {
	// The guard excludes a raw box, and the test of `userType` narrows the box to `TfxdBox`.
	if (isIsoBoxType("uuid", box) && box.userType === TFXD) {
		console.log(box.fragmentDuration);
	}
}
```

The reader follows these rules:

- For a user type with no reader, the reader returns `undefined`. `readIsoBoxes` then returns a raw box with the `userType` field.
- The reader of a user type can also return `undefined`, as `readTfxd` does for a version above 1. `readIsoBoxes` then returns the same raw box.
- `createUuidReader` throws a `RangeError` for a key that is not a UUID in lowercase hexadecimal digits with hyphens.
- The declaration of `IsoCustomUuidBoxMap` applies to every file of the program. Two declarations of one user type need the same type.
- A package that reads its own `uuid` boxes can export its map of user types. A caller then joins the maps of several packages in one call, as in `createUuidReader({ ...readersA, ...readersB })`. Do not call `createUuidReader` once for each package. The readers map has one `uuid` key, so one reader replaces the other.

## Incomplete boxes

A box is incomplete when the data ends inside the header or inside the body of the box. A box is also incomplete when its size is below the size of its header. In the child list of a box, a box with a `size` of 0 is also incomplete. `readIsoBoxes` stops before the first incomplete box and returns the boxes before that box. The function does not throw for an incomplete box.

`readIsoBoxes` returns no position. To continue a read with more data, read with a cursor. After `readChildBoxes` or `nextIsoBox` stops before an incomplete box, the position of the cursor is the first byte of that box. Keep the bytes from that position, add the new bytes, and read again:

```typescript
import { createIsoBoxReadCursor, readChildBoxes } from "@svta/cml-iso-bmff";

const cursor = createIsoBoxReadCursor(buffer);
const boxes = readChildBoxes(cursor);

// The first incomplete box starts at the first byte of `rest`.
const rest = buffer.slice(cursor.pos);
```

The position has two limits:

- The position applies to the boxes of one level. If a child box of a complete box is incomplete, the reader of the parent box stops before the child box. The read then continues after the parent box, and the position does not show the child box.
- The position does not separate an incomplete box from a box with a bad size. A wrong `size` value above the remaining data stops the read at the same position. More data then does not complete the box.

A box with a reader in the configuration and a body shorter than its fields is not an incomplete box. `readIsoBoxes` then throws a `RangeError` and returns no boxes. A box that is deeper than 128 levels also throws a `RangeError`. The count of levels starts at the first box of the data, also for a cursor from `seekIsoBox`. If the data comes from the network, call `readIsoBoxes` inside a `try` block.

The size of a box includes its header. The header has 8 bytes, or 16 bytes when `size` is 1 and a `largesize` field follows (ISO/IEC 14496-12, clause 4.2). The header of a `uuid` box has 16 more bytes for the `usertype` field. In a top-level list, a `size` of 0 is valid and means that the box extends to the end of the data.

The header sizes are the same for the child boxes of a container and of a sample entry. A `size` of 0 is not valid in a child list. The 2026 edition of ISO/IEC 14496-12 states in clause 4.2 that a box with that size is a top-level box. So in the child list of a box, the read functions treat a box with a `size` of 0 as an incomplete box. The reader stops before 8 or more zero bytes after the last child box. An `stsd` or `dref` box counts its entries, so an entry with a `size` of 0 gives a `RangeError` for the count.

The list of a cursor from `createIsoBoxReadCursor` is a top-level list, even if the data is the body of a box. The list of a cursor of a box is a child list, and stays a child list when your code moves `pos`. So after a move of `pos` back to `start`, the list at `pos` is still a child list.

Some QuickTime files have 4 zero bytes after the last child box of a `udta` box. Other QuickTime files have those bytes at the end of an `avc1` or `hvc1` sample entry. A box header has at least 8 bytes, so the reader stops before those bytes. The box object has the child boxes and no field for those bytes.

A writer builds a container or a sample entry from the child boxes of the box object. A write therefore omits those bytes. The written box is shorter than the source box by those bytes. If the `moov` box precedes the `mdat` box, the chunk offsets of the written file then address other bytes. The `parentSize` field of an `mfro` box has the same limit. See [Writing a changed `mfra` box](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-boxes.md#writing-a-changed-mfra-box). A write of a box object also omits the `largesize` field of the source box. See [Writing a source box with a `largesize` field](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-boxes.md#writing-a-source-box-with-a-largesize-field).

### Throwing for an incomplete box

A validator has complete data, so an incomplete box means that the data is malformed. Pass `truncated: 'throw'` in the configuration. The read functions then throw a `RangeError` before an incomplete box. The read functions are `readIsoBoxes`, `readChildBoxes`, `nextIsoBox`, `iterateChildBoxes`, `seekIsoBox`, and `seekIsoBoxes`. Each cursor that these functions create has the option of its input:

```typescript
import { createIsoBoxReadCursor, seekIsoBoxes } from "@svta/cml-iso-bmff";

const cursor = createIsoBoxReadCursor(buffer, { truncated: "throw" });

try {
	const truns = seekIsoBoxes(cursor, ["moof", "traf", "trun"]);
	console.log(truns.length);
} catch (error) {
	if (!(error instanceof RangeError)) throw error;
	console.log(error.message); // "Truncated box at 112: size 4 is below the header size"
}
```

The message has the position of the box and one of two causes. Either the size is below the header size, or the data ends inside the box. The default value of the option is `'stop'`, the behavior of the sections above.

The option has four limits:

- Do not use the option for partial data. A box that the download has not finished is an incomplete box, so the read throws for that box.
- `seekIsoBox` stops at the first box at the path. The function does not throw for an incomplete box after that box. To check every box of each list in the path, use `seekIsoBoxes`.
- `readChildBoxes` with a count does not read the bytes after the last box of the count. The readers of `stsd` and `dref` read their entries with a count.
- The 4 zero bytes after the last child box of a QuickTime `udta` box or sample entry are an incomplete box. So the read throws for those bytes.

## Resolving the samples of a `trun` box

The `trun` box omits a sample field that the `tfhd` box or the `trex` box supplies as a default. `resolveTrunSamples` returns one object for each sample with the resolved duration, size, flags, and composition time offset. A field of the `trun` box has priority, then the default of the `tfhd` box, then the default of the `trex` box. `firstSampleFlags` replaces the default flags of the first sample only. A missing composition time offset is 0. A `trun` box with none of the flags 0x000100 to 0x000800 has `sampleCount` and no `samples`. For that box, every sample takes the defaults:

```typescript
import {
	decodeSampleFlags,
	findIsoBox,
	isIsoBoxType,
	readIsoBoxes,
	readTfhd,
	readTrex,
	readTrun,
	resolveTrunSamples,
} from "@svta/cml-iso-bmff";

const readers = { tfhd: readTfhd, trex: readTrex, trun: readTrun };
const init = readIsoBoxes(initSegment, { readers });
const segment = readIsoBoxes(buffer, { readers });

const trex = findIsoBox(init, (box) => isIsoBoxType("trex", box));
const tfhd = findIsoBox(segment, (box) => isIsoBoxType("tfhd", box));
const trun = findIsoBox(segment, (box) => isIsoBoxType("trun", box));

if (trun && trex) {
	const samples = resolveTrunSamples(trun, tfhd, trex);
	const duration = samples.reduce((sum, sample) => sum + sample.sampleDuration, 0);
	const syncSamples = samples.filter(
		(sample) => decodeSampleFlags(sample.sampleFlags).sampleIsNonSyncSample === 0,
	);
	console.log(duration, syncSamples.length);
}
```

The `trex` box is the one of the track of the fragment, with `tfhd.trackId === trex.trackId`. The function does not check the track. With a `trex` box, every field of the result is a number. With no `trex` box, a field is `undefined` when no box has a value for it.

`sampleFlags` of a sample is the 32-bit number of the sample flags. `decodeSampleFlags` returns the fields of that number. A sample with `sampleIsNonSyncSample` of 0 is a sync sample.

The function reads only `defaultSampleDuration`, `defaultSampleSize`, and `defaultSampleFlags` of the two boxes. Each parameter also accepts an object with only those fields. The type of such an object is `TrackRunSampleDefaults`. For a number in every field of the result, the `trex` object needs all three fields. Use such an object for defaults that your code stores without the boxes:

```typescript
import {
	findIsoBox,
	isIsoBoxType,
	readIsoBoxes,
	readTfhd,
	readTrun,
	resolveTrunSamples,
	type TrackRunSampleDefaults,
} from "@svta/cml-iso-bmff";

const trackDefaults: Required<TrackRunSampleDefaults> = {
	defaultSampleDuration: 3000,
	defaultSampleSize: 0,
	defaultSampleFlags: 0x01010000,
};

const segment = readIsoBoxes(buffer, { readers: { tfhd: readTfhd, trun: readTrun } });
const tfhd = findIsoBox(segment, (box) => isIsoBoxType("tfhd", box));
const trun = findIsoBox(segment, (box) => isIsoBoxType("trun", box));

if (trun) {
	const samples = resolveTrunSamples(trun, tfhd, trackDefaults);
	const duration = samples.reduce((sum, sample) => sum + sample.sampleDuration, 0);
	console.log(duration);
}
```

### Reading the totals of a `trun` box

A player often needs the number of samples and the duration of a track fragment, and no field of one sample. `readTrunTotals` reads the number of samples of a `trun` box and the sum of the sample durations. The function creates no object for each sample. Find each `trun` box with `seekIsoBoxes`, then pass the cursor to the function:

```typescript
import { readTfhd, readTrex, readTrunTotals, seekIsoBox, seekIsoBoxes } from "@svta/cml-iso-bmff";

const trex = seekIsoBox(initSegment, ["moov", "mvex", "trex"]);
const trackDefaults = trex ? readTrex(trex) : undefined;
const traf = seekIsoBox(buffer, ["moof", "traf"]);
const tfhd = traf ? seekIsoBox(traf, ["tfhd"]) : null;
const fragmentDefaults = tfhd ? readTfhd(tfhd) : undefined;

if (traf && fragmentDefaults && trackDefaults) {
	const defaultDuration =
		fragmentDefaults.defaultSampleDuration ?? trackDefaults.defaultSampleDuration;
	let duration = 0;

	for (const cursor of seekIsoBoxes(traf, ["trun"])) {
		const totals = readTrunTotals(cursor);

		// A box with no sample durations takes the default for each sample.
		duration += totals.totalSampleDuration ?? totals.sampleCount * defaultDuration;
	}

	console.log(duration);
}
```

The total uses only the values of the sample records. `totalSampleDuration` is `undefined` for a box with no flag 0x000100. In that case, your code applies the default of the `tfhd` box. If the `tfhd` box has no default, your code applies the default of the `trex` box. The `trex` box is the one with the `trackId` of the `tfhd` box. `readTfhd` and `readTrex` return `undefined` for an unknown box version. The example then calculates no duration, because that box gives no default. `readTrunTotals` reads a `trun` box of every version, with the layout of versions 0 and 1. The result is not a box object, so the function is not a reader of the `readers` map. To read a field of one sample, use `readTrun` and `resolveTrunSamples`.

## Reading the samples of a `senc` box

The `senc` box of an encrypted fragment has the initialization vector and the subsamples of each sample. The box does not contain the size of the initialization vectors. So `readSenc` returns the number of samples in `sampleCount` and the bytes of the samples in `data`. `decodeSencSamples` returns the samples. Pass the size of the initialization vectors, which is `defaultPerSampleIvSize` of the `tenc` box of the track:

```typescript
import {
	decodeSencSamples,
	findIsoBox,
	isIsoBoxType,
	readEnca,
	readEncv,
	readIsoBoxes,
	readSenc,
	readStsd,
	readTenc,
} from "@svta/cml-iso-bmff";

const init = readIsoBoxes(initSegment, {
	readers: { stsd: readStsd, encv: readEncv, enca: readEnca, tenc: readTenc },
});
const segment = readIsoBoxes(buffer, { readers: { senc: readSenc } });

const tenc = findIsoBox(init, (box) => isIsoBoxType("tenc", box));
const senc = findIsoBox(segment, (box) => isIsoBoxType("senc", box));

// The largest number of samples that your player accepts in one fragment.
const MAX_SAMPLES = 10_000;

if (tenc && senc) {
	if (senc.sampleCount > MAX_SAMPLES) {
		throw new RangeError(`sampleCount must be at most ${MAX_SAMPLES}, received ${senc.sampleCount}`);
	}

	for (const sample of decodeSencSamples(senc, tenc.defaultPerSampleIvSize)) {
		const iv = sample.initializationVector ?? tenc.defaultConstantIv;
		console.log(iv, sample.subsamples);
	}
}
```

The example is for an init segment with one track. The size applies to every sample of the track, unless a `seig` sample group gives another size. The package does not read sample groups.

Each field of a sample can be `undefined`:

- `initializationVector` is `undefined` if the size is 0. The samples are then not protected, or they use a constant initialization vector. That vector is in the `tenc` box or in a `seig` sample group.
- `subsamples` is `undefined` if the box has no subsample lists. Each protected sample is then protected in full.

Each `initializationVector` is a view of `senc.data`, and `senc.data` is a view of the input.

`decodeSencSamples` throws a `RangeError` for a size other than 0, 8, and 16. The function also throws a `RangeError` if the samples do not end at the last byte of `data`. A wrong size gives that error in most cases. With a size of 0 and no subsample lists, a sample has 0 bytes. The size of the box then sets no limit on `sampleCount`, and the function creates one object for each sample. For data from the network, compare `sampleCount` with a limit of your own before the call, as the example does.

With a constant initialization vector and no subsample lists, a protected fragment can have no `senc` box. Each protected sample then uses the constant initialization vector and is protected in full.

`readSenc` returns `undefined` for a box with the flag 0x000001. PIFF 1.1 uses that flag for a layout with three more fields. In a list of boxes, that box is a raw box.

`readSaiz` reads the size of the information of each sample. A box with a `defaultSampleInfoSize` of 0 has `sampleInfoSize`. Any other box has `sampleCount`. `readSaio` reads the position of the information. In a `traf` box, that position is relative to the base data offset of the `tfhd` box.

## Reading 64-bit fields

The built-in readers return every integer field as a `number`. A `number` holds integers up to 2^53 - 1 exactly. A 64-bit field can exceed that limit, and the reader then returns a rounded value. One example is `baseMediaDecodeTime` in a version 1 `tfdt` box with a 10 MHz timescale and a wall-clock origin.

The `int64` option of the configuration takes a function that reads every 64-bit field of the built-in readers. The package exports two functions for the option. `readInt64AsBigInt` returns the exact value as a `bigint`. `createInt64OverflowReader` keeps the `number` and reports a rounded value.

The option applies to these fields:

| Box                    | Fields                                          |
| ---------------------- | ----------------------------------------------- |
| `tfdt`                 | `baseMediaDecodeTime`                           |
| `sidx`                 | `earliestPresentationTime`, `firstOffset`       |
| `tfra`                 | `time` and `moofOffset` of each entry           |
| `prft`                 | `mediaTime`                                     |
| `emsg`                 | `presentationTime`                              |
| `mehd`                 | `fragmentDuration`                              |
| `mvhd`, `mdhd`, `tkhd` | `creationTime`, `modificationTime`, `duration`  |
| `elst`                 | `editDuration` and `mediaTime` of each entry    |
| `tfhd`                 | `baseDataOffset`                                |
| `co64`                 | each entry of `chunkOffset`                     |
| `saio`                 | each entry of `offset`                          |

### Exact values as `bigint`

Pass `readInt64AsBigInt` as the `int64` option. The built-in readers then return each field of the table as a `bigint`. The result type of `readIsoBoxes` follows the option:

```typescript
import {
	createDefaultReaderConfig,
	isIsoBoxType,
	readInt64AsBigInt,
	readIsoBoxes,
} from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(
	buffer,
	createDefaultReaderConfig({ int64: readInt64AsBigInt }),
);

for (const box of boxes) {
	if (isIsoBoxType("sidx", box)) {
		// earliestPresentationTime is a bigint. The division of two bigints
		// drops the fraction, so add the remainder as a number.
		const scale = BigInt(box.timescale);
		const seconds =
			Number(box.earliestPresentationTime / scale) +
			Number(box.earliestPresentationTime % scale) / box.timescale;
		console.log(seconds);
	}
}
```

Pass the option as the argument of `createDefaultReaderConfig`. The readers of the returned configuration have the types of that option. If you add `readInt64AsBigInt` to the result of `createDefaultReaderConfig()` afterward, the code does not compile.

The option works the same way with specific readers:

```typescript
import {
	findIsoBox,
	isIsoBoxType,
	readInt64AsBigInt,
	readIsoBoxes,
	readTfdt,
} from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(buffer, {
	int64: readInt64AsBigInt,
	readers: {
		tfdt: readTfdt,
	},
});

// A tfdt box is inside a traf box, inside a moof box.
const tfdt = findIsoBox(boxes, (box) => isIsoBoxType("tfdt", box));

// baseMediaDecodeTime is a bigint.
console.log(tfdt?.baseMediaDecodeTime);
```

Each field has one type for every version of its box. A version 0 `tfdt` box stores `baseMediaDecodeTime` in 32 bits. The reader returns that field as a `bigint` too, so your code does not test `version`. The option also applies to the child boxes of a container.

`readInt64AsBigInt` needs `BigInt` and the `getBigUint64` method of `DataView`, and does not test for them. On a runtime without them, a read fails with the error of the runtime. If your code supports such a runtime, test `typeof DataView.prototype.getBigUint64 === "function"` before you pass the function. The test is `false` on a runtime without `BigInt` too.

`JSON.stringify` throws a `TypeError` for a `bigint`. To serialize a box with `bigint` fields, pass a replacer function that converts each `bigint` to a string.

### Reporting a rounded value

If your code keeps `number` fields, use `createInt64OverflowReader`. The function takes a callback and returns a function for the `int64` option. When a 64-bit value is outside the safe integer range, the callback receives a `RangeError`. If the callback returns, the read continues with the rounded value. If the callback throws, the read stops with that error.

A version 1 `mvhd`, `tkhd`, or `mdhd` box can have a `duration` with all bits set. ISO/IEC 14496-12 uses that value for a duration that cannot be determined. The callback receives a `RangeError` for that value too, and the field reads as `2 ** 64`. That report does not mean that the file is damaged. If your code reads such boxes, do not throw from the callback.

```typescript
import {
	createInt64OverflowReader,
	readIsoBoxes,
	readTfdt,
} from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(buffer, {
	int64: createInt64OverflowReader((error) => console.warn(error.message)),
	readers: {
		tfdt: readTfdt,
	},
});
```

The types of the result do not change, and the function does not need `BigInt`. The function checks the fields of the table above. The function does not check a field that a custom reader reads with `readUint32` and no `readWideUint`. A configuration takes one function for the option. The configuration selects `bigint` fields or the report, not both.

### Custom readers and the option

A custom reader of the type `(cursor: IsoBoxReadCursor) => ...` works with no option and with `createInt64OverflowReader`. With `readInt64AsBigInt`, that reader is a compile error, because the cursor then has `bigint` fields. Use one of two forms:

- A reader that reads no 64-bit field takes `IsoBoxReadCursor<IsoInt64>`. That type accepts the cursor of every configuration.
- A reader that follows the option is generic. That reader reads each 64-bit field with `readWideUint` or `readWideInt`.

`readWideUint` and `readWideInt` take the size of the field in bytes, 4 or 8. With no option, they return a `number`. With the option, they return the result of the `int64` function:

```typescript
import {
	readInt64AsBigInt,
	readIsoBoxes,
	readUint24,
	readUint8,
	readWideUint,
	type IsoBoxReadCursor,
	type IsoInt64,
} from "@svta/cml-iso-bmff";

const readTfdtWide = <V extends IsoInt64>(cursor: IsoBoxReadCursor<V>) => {
	const version = readUint8(cursor);

	if (version > 1) {
		return undefined;
	}

	const flags = readUint24(cursor);
	const baseMediaDecodeTime = readWideUint(cursor, version === 1 ? 8 : 4);
	return {
		type: "tfdt" as const,
		version,
		flags,
		baseMediaDecodeTime,
		source: "custom",
	};
};

// baseMediaDecodeTime is a bigint in this result.
const boxes = readIsoBoxes(buffer, {
	int64: readInt64AsBigInt,
	readers: {
		tfdt: readTfdtWide,
	},
});

// A readers map in a variable works the same way.
const readers = { tfdt: readTfdtWide };
const stored = readIsoBoxes(buffer, { int64: readInt64AsBigInt, readers });
```

The result type follows the `int64` option, not the readers map. With `isIsoBoxType("tfdt", box)`, the box has the built-in type with `bigint` fields. To read the `source` field, cast the box to `NonNullable<ReturnType<typeof readTfdtWide<bigint>>>`.

TypeScript reads the type of the `int64` function to select the type of the fields. Pass a named function, such as `readInt64AsBigInt`. For a function that you write inside the configuration object, give the `cursor` parameter the type `IsoBoxReadCursor<IsoInt64>`. Without that type, a function after a `readers` map with a generic reader can fail to compile.

The type of the fields also follows a type that your code writes, such as `readIsoBoxes<bigint>(buffer)` or a variable of the type `ParsedIsoBox<bigint>[]`. TypeScript does not check such a type against the `int64` option. Let TypeScript infer the type from the option.

### A function that forwards the option

Your code can have a function that takes a configuration and passes that configuration to `readIsoBoxes`. Give the function a type parameter for the type of the 64-bit fields. The result type then follows the configuration of each call:

```typescript
import {
	createDefaultReaderConfig,
	readInt64AsBigInt,
	readIsoBoxes,
	type IsoBoxData,
	type IsoBoxReadConfig,
	type IsoInt64,
	type ParsedIsoBox,
} from "@svta/cml-iso-bmff";

function readSegment<V extends IsoInt64 = number>(
	data: IsoBoxData,
	config: IsoBoxReadConfig<V>,
): ParsedIsoBox<V>[] {
	return readIsoBoxes(data, config);
}

// The 64-bit fields are numbers in this result.
const plain = readSegment(buffer, createDefaultReaderConfig());

// The 64-bit fields are bigints in this result.
const exact = readSegment(
	buffer,
	createDefaultReaderConfig({ int64: readInt64AsBigInt }),
);
```

Do not type the parameter as `IsoBoxReadConfig<IsoInt64>`. That type does not accept the result of `createDefaultReaderConfig({ int64: readInt64AsBigInt })`.

### A custom reader for one field

If your code needs the exact value of one field only, a custom reader can call `readUint64`. The function returns a `bigint` and needs no option. A reader under the key `tfdt` returns the `tfdt` box type, so the reader adds the exact value as a new field:

```typescript
import {
	isIsoBoxType,
	readIsoBoxes,
	readUint24,
	readUint32,
	readUint64,
	readUint8,
	traverseIsoBoxes,
	type IsoBoxReadCursor,
} from "@svta/cml-iso-bmff";

const readTfdtExact = (cursor: IsoBoxReadCursor) => {
	const version = readUint8(cursor);

	if (version > 1) {
		return undefined;
	}

	const flags = readUint24(cursor);
	const exactTime =
		version === 1 ? readUint64(cursor) : BigInt(readUint32(cursor));
	return {
		type: "tfdt" as const,
		version,
		flags,
		baseMediaDecodeTime: Number(exactTime),
		exactTime,
	};
};

const boxes = readIsoBoxes(buffer, {
	readers: {
		tfdt: readTfdtExact,
	},
});

type TfdtExact = NonNullable<ReturnType<typeof readTfdtExact>>;

for (const box of traverseIsoBoxes(boxes)) {
	if (isIsoBoxType("tfdt", box)) {
		console.log((box as TfdtExact).exactTime);
	}
}
```

The built-in writers write a `bigint` field with the exact value. See [Writing 64-bit fields](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-boxes.md#writing-64-bit-fields).

## Changes in a minor release

A minor release of the package can make two changes that affect existing code:

- **A new default reader or writer.** `createDefaultReaderConfig` can get a reader for a box type that had none. A box of that type was a raw box before, and it is a parsed box after. `createDefaultWriterConfig` gets the writer in the same release. If your code needs a fixed set of readers, pass a `readers` map of your own. See [Using specific readers](#using-specific-readers).
- **A new box type in `IsoBoxMap`.** If your program declares that box type in `IsoCustomBoxMap`, your declaration still compiles. The key of `IsoBoxMap` then requires the fields of both types. For a type that differs from the box type of the package, the compiler reports two uses. The first use is your reader under the key. The second use is a box object of your type. With the reader of the package, a read of one of your fields after `isIsoBoxType` compiles and returns `undefined`. Delete your declaration. Your reader and your writer can remain under the key if they use the box type of the package.

The changelog of each release lists the new readers, writers, and box types.

<!-- libs/iso-bmff/docs/utilities.md -->
---
title: Utilities
description: Traversing boxes and type guards
---

# Utilities

In the examples, `buffer` holds the bytes of a segment.

## Traversing boxes

The `traverseIsoBoxes` function traverses box iterators and returns a generator of boxes. It takes an iterable of boxes and one optional configuration with two options. `depthFirst` selects a depth-first or a breadth-first traversal, and the default is `true`. `maxDepth` is the maximum depth, and the default is `Infinity`. A maximum depth of 0 traverses only the root boxes. A negative value or `NaN` visits no box.

The read in these examples has no reader, so each box outside `CONTAINERS` is a raw box. Every box has its four-character code in `type`.

```typescript
import { readIsoBoxes, traverseIsoBoxes } from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(buffer);

for (const box of traverseIsoBoxes(boxes)) {
	console.log(box.type);
}
```

This example traverses breadth-first, and stops at the children of the root boxes:

```typescript
import { readIsoBoxes, traverseIsoBoxes } from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(buffer);

for (const box of traverseIsoBoxes(boxes, { depthFirst: false, maxDepth: 1 })) {
	console.log(box.type);
}
```

## Finding boxes

`findIsoBox` returns the first box that matches a callback, or `null`. `filterIsoBoxes` returns every box that matches. Both functions traverse the boxes as `traverseIsoBoxes` does and take the same configuration. A callback with `isIsoBoxType` narrows the result to that box type, and does not match a raw box. A callback that tests `box.type` also matches a raw box, and the result is not narrowed.

```typescript
import {
	createDefaultReaderConfig,
	filterIsoBoxes,
	findIsoBox,
	isIsoBoxType,
	readIsoBoxes,
} from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(buffer, createDefaultReaderConfig());

const tfdt = findIsoBox(boxes, (box) => isIsoBoxType("tfdt", box));
const trafs = filterIsoBoxes(boxes, (box) => isIsoBoxType("traf", box));

console.log(tfdt?.baseMediaDecodeTime, trafs.length);
```

The traversal follows the `boxes` field. If the `readers` map has `readStsd`, the search also reaches the sample entries. If the map has `readDref`, the search also reaches the data entries.

`isIsoBoxType` checks the type of one box and narrows the box to that type. The function returns `false` for a raw box. The function also takes `null`, `undefined`, and a value of an unknown type:

```typescript
import {
	isIsoBoxType,
	readIsoBoxes,
	readTfdt,
	traverseIsoBoxes,
} from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(buffer, { readers: { tfdt: readTfdt } });

for (const box of traverseIsoBoxes(boxes)) {
	if (isIsoBoxType("tfdt", box)) {
		console.log(box.baseMediaDecodeTime);
	}
}
```

## Type guards

The package provides type guards that check the type of a box. These guards narrow the type of a box in TypeScript.

`isContainer` checks whether a box has child boxes. The function returns `true` for a box with a `boxes` field and for a box with a type in `CONTAINERS`. In TypeScript, a `true` result narrows the box to the box types with a `boxes` field. These types are the container types, `meta`, `stsd`, `dref`, `prsl`, and the sample entries.

```typescript
import { isContainer, type IsoBox } from "@svta/cml-iso-bmff";

const box: IsoBox = { type: "moov", boxes: [] };
const container = isContainer(box);
```

After `isContainer` returns `true`, each element of `box.boxes` is a box or a raw box. Narrow a child with `isIsoBoxType` before you read a field of that child.

```typescript
import {
	createDefaultReaderConfig,
	isContainer,
	isIsoBoxType,
	readIsoBoxes,
} from "@svta/cml-iso-bmff";

for (const box of readIsoBoxes(buffer, createDefaultReaderConfig())) {
	if (isContainer(box)) {
		for (const child of box.boxes) {
			if (isIsoBoxType("mfhd", child)) {
				console.log(child.sequenceNumber);
			}
		}
	}
}
```

<!-- libs/iso-bmff/docs/writing-boxes.md -->
---
title: Writing Boxes
description: Write boxes to a byte array or a stream
---

# Writing Boxes

The `writeIsoBoxes` function writes boxes. It takes an iterable of streamable items and returns one `Uint8Array` with every box. Streamable items include:

- Box objects, such as `{ type: 'ftyp', majorBrand: 'isom', minorVersion: 1, compatibleBrands: ['isom'] }`
- `ArrayBufferView`s such as `Uint8Array` and `DataView`.
- Boxes that `readIsoBoxes` returns. A box with no reader and a type outside `CONTAINERS` is a raw box with a `bytes` field. The function copies those bytes, even if the `writers` map has a writer for the type. To change a raw box, build a box object with the fields and no `bytes` field. A box that a reader returns needs a writer in the `writers` map. The function also copies a raw box with a `size` of 0 unchanged. That box extends to the end of the file, so keep it as the last box of the output.

The write functions check a box object against its box type. A box object has the `type` of a box type of `IsoBoxMap` and every required field of that type. To write a box type that the package does not name, add the type to `IsoCustomBoxMap`. See [Writing a custom box](#writing-a-custom-box). The `boxes` field of a box type takes box objects and raw boxes. To put the bytes of a box in a `boxes` field, use a raw box, such as `{ type: "esds", bytes }`.

If you provide box objects, also provide a configuration object that names the writers for those box types. The key of the `writers` map is the exact four-character type. The keys `'url '` and `'urn '` have a trailing space. The keys `url` and `urn` also find the writers of those boxes.

A writer follows the `flags` and the `version` of the box. The writer writes a field only when the flags or the version select that field. A field that the flags or the version select must have a value.

A writer throws a `RangeError` for a value that its field cannot hold. A writer never writes other bytes in place of the value. The message has the function or the box field, the values that the field takes, and the received value. The rules:

- A number field takes an integer of its range. A fraction, `NaN`, a string, and `undefined` throw. `version` and `flags` follow the same rule.
- A fixed-point field, such as `width` of `tkhd`, rounds the value to the nearest value of the field. The rounded value must fit the field.
- A 64-bit field takes a `number` or a `bigint` of its range. [Writing 64-bit fields](#writing-64-bit-fields) states one exception.
- A four-character code has 4 characters, each at most U+00FF.
- A string field takes a string. A terminated string has no U+0000. `language` of `mdhd` has 3 characters from U+0060 to U+007F. `compressorName` has at most 31 bytes in UTF-8.
- A byte field takes a `Uint8Array` or an array of integers from 0 to 255. `systemId` and each `kid` of `pssh`, and `defaultKid` of `tenc`, have 16 bytes.
- Each part of a packed field fits its bits, such as `referencedSize` of a `sidx` reference with 31 bits.
- `fieldSize` of `stz2` is 4, 8, or 16.
- A list fits its count field. The limits are 65535 references in `sidx`, 65535 subsamples in one `subs` entry, and 255 bytes in `defaultConstantIv` of `tenc`. An `avcC` box has at most 31 sequence parameter sets, 255 picture parameter sets, and 255 sequence parameter set extensions. With an `isShortRef` of 1, the limit of an `ssrt` box is 127 entries. With an `isShortRef` of 0, the limit is 32767 entries.

A field with a default in the specification, such as `pre_defined`, is optional and writes that default. Two cases throw a `TypeError` of the JavaScript engine: a missing list field, such as `entries` of a `stts` box, and a `bigint` in a fixed-point field.

> [!NOTE]
> The function writes container boxes automatically, so they do not need a writer function. The `CONTAINERS` constant lists the container box types that the function writes automatically. Each container type also has a named writer, such as `writeMoov` and `writeMoof`. A container writer in the `writers` map is optional and does not change the written bytes.
>
> The function does not write a box of another type as a container, even if the box has a `boxes` field. Examples are `meta` and the sample entries. A raw box of such a type keeps its bytes. For any other box of such a type with no writer, the function throws `No writer found for box type`.

A write omits the bytes of a source box that the reader stops before. See [Incomplete boxes](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#incomplete-boxes).

## Using default config

If tree shaking is not a concern, use `createDefaultWriterConfig()`. It returns a configuration with every available writer except the container writers:

```typescript
import { createDefaultWriterConfig, writeIsoBoxes, type IsoBoxStreamable } from "@svta/cml-iso-bmff";

const boxes: IsoBoxStreamable[] = [
	{
		type: "ftyp",
		majorBrand: "isom",
		minorVersion: 1,
		compatibleBrands: ["isom"],
	},
	{
		type: "mdat",
		data: new Uint8Array([
			102, 105, 114, 115, 116, 115, 101, 99, 111, 110, 100, 116, 104, 105, 114,
			100,
		]),
	},
];

const bytes = writeIsoBoxes(boxes, createDefaultWriterConfig());

sourceBuffer.appendBuffer(bytes);
```

Each call of `createDefaultWriterConfig()` returns a new configuration object. A player can create the configuration once and pass it to every write.

A minor release can add a writer to the default configuration. See [Changes in a minor release](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#changes-in-a-minor-release).

## Using specific writers

For optimal bundle size with tree shaking, import only the writers you need:

```typescript
import { writeFtyp, writeIsoBoxes, writeMdat, type IsoBoxStreamable } from "@svta/cml-iso-bmff";

const boxes: IsoBoxStreamable[] = [
	{
		type: "ftyp",
		majorBrand: "isom",
		minorVersion: 1,
		compatibleBrands: ["isom"],
	},
	new Uint8Array([
		0x00, 0x00, 0x00, 0x14, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d,
		0x00, 0x00, 0x00, 0x01, 0x69, 0x73, 0x6f, 0x6d,
	]),
	{
		type: "mdat",
		data: new Uint8Array([
			102, 105, 114, 115, 116, 115, 101, 99, 111, 110, 100, 116, 104, 105, 114,
			100,
		]),
	},
];

const bytes = writeIsoBoxes(boxes, {
	writers: {
		ftyp: writeFtyp,
		mdat: writeMdat,
	},
});

sourceBuffer.appendBuffer(bytes);
```

## Setting the flags of a box

The package has a constant for each flag of the `tfhd`, `trun`, and `tkhd` boxes. Combine the constants of a box with `|`. `encodeSampleFlags` returns the sample flags for `defaultSampleFlags`, `firstSampleFlags`, or `sampleFlags`:

```typescript
import {
	encodeSampleFlags,
	TRUN_DATA_OFFSET_PRESENT,
	TRUN_FIRST_SAMPLE_FLAGS_PRESENT,
	TRUN_SAMPLE_DURATION_PRESENT,
	TRUN_SAMPLE_SIZE_PRESENT,
	writeIsoBox,
	writeTrun,
	type TrackRunBox,
} from "@svta/cml-iso-bmff";

const box: TrackRunBox = {
	type: "trun",
	version: 0,
	flags:
		TRUN_DATA_OFFSET_PRESENT |
		TRUN_FIRST_SAMPLE_FLAGS_PRESENT |
		TRUN_SAMPLE_DURATION_PRESENT |
		TRUN_SAMPLE_SIZE_PRESENT,
	dataOffset: 8,
	// The first sample is a sync sample.
	firstSampleFlags: encodeSampleFlags({ sampleDependsOn: 2, sampleIsNonSyncSample: 0 }),
	samples: [{ sampleDuration: 3000, sampleSize: 100 }],
};

const bytes = writeIsoBox(box, { writers: { trun: writeTrun } });

console.log(bytes.length); // 32
```

## Writing a `pssh` box

`writePssh` writes the `pssh` box of one key system. `systemId` and each item of `kid` have 16 bytes. The writer writes `kid` only for a box of version 1 or above. For a box of version 0, pass an empty array:

```typescript
import { writeIsoBox, writePssh } from "@svta/cml-iso-bmff";
import { uuidToArrayBuffer } from "@svta/cml-utils";

// The system ID of the W3C Clear Key system.
const systemId = new Uint8Array(uuidToArrayBuffer("1077efec-c0b2-4d02-ace3-3c1e52e2fb4b"));
const keyId = new Uint8Array(16).fill(1);

const pssh = writeIsoBox(
	{ type: "pssh", version: 1, flags: 0, systemId, kid: [keyId], data: new Uint8Array(0) },
	{ writers: { pssh: writePssh } },
);

console.log(pssh.length); // 52
```

To find the `pssh` box of a key system in init data, use `@svta/cml-drm`.

## Writing `avcC`, `esds`, and `pasp` boxes

A sample entry has its codec configuration in a child box: `avcC` for AVC and `esds` for AAC. The `pasp` box has the aspect ratio of a pixel. This example writes an `avc1` sample entry with two of the boxes:

```typescript
import {
	writeAvc1,
	writeAvcC,
	writeIsoBox,
	writePasp,
	type AvcConfigurationBox,
	type PixelAspectRatioBox,
} from "@svta/cml-iso-bmff";

const avcC: AvcConfigurationBox = {
	type: "avcC",
	configurationVersion: 1,
	avcProfileIndication: 77,
	profileCompatibility: 0,
	avcLevelIndication: 30,
	lengthSizeMinusOne: 3,
	sequenceParameterSetNalUnit: [sps],
	pictureParameterSetNalUnit: [pps],
};
const pasp: PixelAspectRatioBox = { type: "pasp", hSpacing: 32, vSpacing: 27 };

const avc1 = writeIsoBox(
	{
		type: "avc1",
		dataReferenceIndex: 1,
		width: 720,
		height: 480,
		horizResolution: 72,
		vertResolution: 72,
		frameCount: 1,
		compressorName: "",
		depth: 24,
		boxes: [avcC, pasp],
	},
	{ writers: { avc1: writeAvc1, avcC: writeAvcC, pasp: writePasp } },
);
```

To write a complete init segment, use `writeInitSegment`. See [Writing segments](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-segments.md).

`writeAvcC` has these rules:

- Each parameter set is a NAL unit with no start code.
- Your code supplies the profile and the level. The writer reads only the identifier of each parameter set. It throws a `RangeError` for an identifier below the identifier of the set before it.
- `chromaFormat`, `bitDepthLumaMinus8`, and `bitDepthChromaMinus8` are all present or all missing. The profiles 66, 77, and 88 do not have the fields.
- For any other profile, the writer accepts a box object with none of the fields. The written box then ends after the picture parameter sets.
- The writer writes 1 in each reserved bit. The reserved bits of a box can therefore change after a read and a write.

`writeEsds` writes the AudioSpecificConfig of AAC from `decSpecificInfo`:

```typescript
import { writeEsds, writeIsoBox } from "@svta/cml-iso-bmff";

const esds = writeIsoBox(
	{
		type: "esds",
		version: 0,
		flags: 0,
		objectTypeIndication: 0x40,
		streamType: 5,
		bufferSizeDb: 0,
		maxBitrate: 128000,
		avgBitrate: 128000,
		// The AudioSpecificConfig of AAC-LC with 48 kHz and 2 channels.
		decSpecificInfo: new Uint8Array([0x11, 0x90]),
	},
	{ writers: { esds: writeEsds } },
);

console.log(esds.length); // 39
```

The size of a descriptor has 1 to 4 bytes. By default, the writer writes the least number of bytes. With `sizeLength`, the writer writes each size in that number of bytes. `readEsds` sets `sizeLength` for a box with longer sizes, so a read and a write keep the sizes. The writer writes 1 in the reserved bit after `upStream`.

`writePasp` throws a `RangeError` for a value of 0.

## Writing the boxes of an encrypted fragment

To write a complete media segment from encrypted samples, use `writeMediaSegment`. See [Writing a protected track](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-segments.md#writing-a-protected-track). This section adds the boxes to a fragment that your code changes.

If the samples have initialization vectors or subsample lists, an encrypted fragment has three boxes in its `traf` box:

- The `senc` box has the initialization vector and the subsamples of each sample. `encodeSencSamples` creates that box from a list of samples.
- The `saiz` box has the number of bytes of each sample in the `senc` box.
- The `saio` box has the position of the first sample in the `senc` box.

The position is known after the first write of the `moof` box. So write the `moof` box, set the offset, and write the box again. In the example, `moof` is a box object with one `traf` box, `traf` is that box, and `samples` is an array of `SampleEncryptionSample`:

```typescript
import {
	createDefaultWriterConfig,
	encodeSencSamples,
	seekIsoBox,
	writeIsoBox,
	type SampleAuxiliaryInformationOffsetsBox,
	type SampleAuxiliaryInformationSizesBox,
} from "@svta/cml-iso-bmff";

const saiz: SampleAuxiliaryInformationSizesBox = {
	type: "saiz",
	version: 0,
	flags: 0,
	defaultSampleInfoSize: 0,
	sampleInfoSize: samples.map(
		({ initializationVector, subsamples }) =>
			(initializationVector?.length ?? 0) + (subsamples ? 2 + 6 * subsamples.length : 0),
	),
};
const saio: SampleAuxiliaryInformationOffsetsBox = {
	type: "saio",
	version: 0,
	flags: 0,
	offset: [0],
};

traf.boxes.push(saiz, saio, encodeSencSamples(samples));

const config = createDefaultWriterConfig();
const senc = seekIsoBox(writeIsoBox(moof, config), ["moof", "traf", "senc"]);

if (senc) {
	// 16 is the size of the box header, the version, the flags, and sample_count.
	saio.offset[0] = senc.start + 16;
}

const bytes = writeIsoBox(moof, config);
```

The offset is correct for a `tfhd` box with the `default-base-is-moof` flag and no `baseDataOffset`. The example does not change `dataOffset` of the `trun` box. Set that field too, because the `moof` box is now larger.

Two cases need other code:

- **More than one `traf` box.** Use `seekIsoBoxes`, because `seekIsoBox` returns the first match. Set the offset of each `saio` box from the `senc` box of the same `traf` box.
- **A size above 255 bytes.** Version 0 of the `saiz` box has a limit of 255 bytes for each sample. With an initialization vector of 16 bytes, that limit is 39 subsamples. For a larger size, use version 1 with a limit of 65535 bytes, or version 2 with 32 bits. `writeSaiz` throws a `RangeError` for a size that does not fit.

`encodeSencSamples` throws a `RangeError` in these cases:

- The initialization vectors have different sizes, or a size is not 0, 8, or 16 bytes.
- A subsample list is empty, or only some samples have a list. For a fully protected sample in a box with lists, pass one entry with 0 clear bytes and the size of the sample.
- A value does not fit its field.

With a constant initialization vector and no subsample lists, the fragment does not need the three boxes.

## Streaming boxes

The `createIsoBoxReadableStream` function writes boxes to a readable stream. It supports both the default config and specific writers. The stream writes one box for each read and writes no box before the first read. An error of a box rejects the read. The function needs `ReadableStream`. On a runtime without `ReadableStream`, the function throws an error.

```typescript
import {
	createIsoBoxReadableStream,
	createDefaultWriterConfig,
	type IsoBoxStreamable,
} from "@svta/cml-iso-bmff";

const boxes: IsoBoxStreamable[] = [
	{
		type: "ftyp",
		majorBrand: "isom",
		minorVersion: 1,
		compatibleBrands: ["isom"],
	},
	{
		type: "mdat",
		data: new Uint8Array([
			102, 105, 114, 115, 116, 115, 101, 99, 111, 110, 100, 116, 104, 105, 114,
			100,
		]),
	},
];

const readableStream = createIsoBoxReadableStream(boxes, createDefaultWriterConfig());

const stream = await transport.createBidirectionalStream();
readableStream.pipeTo(stream.writable);
```

## Writing a custom box

The `writers` map takes a writer under a key of `IsoBoxMap`. For a box type that the package does not name, add the type to `IsoCustomBoxMap` first. The write functions then check a box of that type, and `readIsoBoxes` has that box type too. A minor release can add a box type to `IsoBoxMap`. See [Changes in a minor release](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#changes-in-a-minor-release).

A writer takes a write cursor and a box object, and returns nothing. The writer writes the header with `beginIsoBox` or `beginIsoFullBox`, then the fields with the write field functions, then the size with `endIsoBox`. A writer does not compute the size of its box:

```typescript
import {
	beginIsoBox,
	endIsoBox,
	writeFourCc,
	writeIsoBox,
	writeUint16,
	writeUint32,
	type IsoBoxWriteCursor,
} from "@svta/cml-iso-bmff";

// A box type that the package does not name.
type AbcdBox = { type: "abcd"; brand: string; count: number; flags: number };

// Add the box type to the map of custom box types.
declare module "@svta/cml-iso-bmff" {
	interface IsoCustomBoxMap {
		abcd: AbcdBox;
	}
}

const writeAbcd = (cursor: IsoBoxWriteCursor, box: AbcdBox) => {
	const start = beginIsoBox(cursor, box.type);
	writeFourCc(cursor, box.brand);
	writeUint32(cursor, box.count);
	writeUint16(cursor, box.flags);
	endIsoBox(cursor, start);
};

const box: AbcdBox = { type: "abcd", brand: "isom", count: 1, flags: 0 };
const bytes = writeIsoBox(box, { writers: { abcd: writeAbcd } });
```

A writer of a box with child boxes writes them with `writeChildBoxes(cursor, box.boxes)`. The writers of the cursor then apply to the child boxes.

A `uuid` box has one key in the `writers` map for all user types. `createUuidWriter` creates the writer of that key from a map of user types. The writer selects a writer by the `userType` field of the box. It writes the header and the 16 bytes of `usertype`, then calls the writer of the user type, then writes the size. The writer of a user type writes only the fields after `usertype`. Declare each user type in `IsoCustomUuidBoxMap`, as [Reading `uuid` boxes](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#reading-uuid-boxes) shows:

```typescript
import {
	createUuidWriter,
	writeIsoBox,
	writeUint24,
	writeUint8,
	writeWideUint,
	type IsoBoxWriteCursor,
} from "@svta/cml-iso-bmff";

// The tfxd box of Smooth Streaming.
const TFXD = "6d1d9b05-42d5-44e6-80e2-141daff757b2";

type TfxdBox = {
	type: "uuid";
	userType: typeof TFXD;
	version: number;
	flags: number;
	fragmentAbsoluteTime: number;
	fragmentDuration: number;
};

// Add the user type to the map of uuid box types.
declare module "@svta/cml-iso-bmff" {
	interface IsoCustomUuidBoxMap {
		[TFXD]: TfxdBox;
	}
}

const writeTfxd = (cursor: IsoBoxWriteCursor, box: TfxdBox) => {
	const size = box.version === 1 ? 8 : 4;
	writeUint8(cursor, box.version);
	writeUint24(cursor, box.flags);
	writeWideUint(cursor, box.fragmentAbsoluteTime, size);
	writeWideUint(cursor, box.fragmentDuration, size);
};

const box: TfxdBox = {
	type: "uuid",
	userType: TFXD,
	version: 1,
	flags: 0,
	fragmentAbsoluteTime: 900,
	fragmentDuration: 20,
};
const bytes = writeIsoBox(box, { writers: { uuid: createUuidWriter({ [TFXD]: writeTfxd }) } });
```

For a box with a user type that has no writer, the writer throws an error. The message starts with "No writer found for box type". `createUuidWriter` throws a `RangeError` for a key that is not a UUID in lowercase hexadecimal digits with hyphens.

`writeFourCc`, `beginIsoBox`, and `beginIsoFullBox` throw a `RangeError` for a code that does not have 4 characters of 1 byte each. `endIsoBox` throws a `RangeError` for a box above 2^32 - 1 bytes.

## Writing with a cursor

`writeIsoBoxes` creates a write cursor, writes the boxes, and returns a new `Uint8Array` with the exact size. If `boxes` is an `Array`, the function copies each top-level `ArrayBufferView` and raw box one time, into the result. Every other box goes into the buffer of the cursor. Your code can also write on a cursor directly. The written bytes are `cursor.bytes.subarray(0, cursor.pos)`, with no copy:

```typescript
import {
	createIsoBoxWriteCursor,
	writeChildBoxes,
	writeMdat,
	writeMfhd,
} from "@svta/cml-iso-bmff";

const payload = new Uint8Array(1_000_000);

const cursor = createIsoBoxWriteCursor({
	capacity: payload.length + 1024,
	writers: { mfhd: writeMfhd, mdat: writeMdat },
});

writeChildBoxes(cursor, [
	{ type: "moof", boxes: [{ type: "mfhd", version: 0, flags: 0, sequenceNumber: 1 }] },
	{ type: "mdat", data: payload },
]);

const segment = cursor.bytes.subarray(0, cursor.pos);
```

The cursor doubles its buffer when a field does not fit. Each growth copies the written bytes. A `capacity` above the final size avoids the growth. The default capacity is 1024 bytes.

The growth replaces `cursor.view` and `cursor.bytes`. Write through the field functions, and read `cursor.bytes` after the last write.

A writer writes into the buffer of the cursor, so an `mdat` box with a `data` field goes into that buffer. To copy a large `mdat` box one time, put the complete box with its header in the `boxes` array of `writeIsoBoxes`. Use a raw box or an `ArrayBufferView`.

## Writing 64-bit fields

The built-in writers take each 64-bit field as a `number` or as a `bigint`. A `number` holds integers up to 2^53 - 1 exactly, and a `bigint` holds the exact value. The guide [Reading 64-bit fields](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#reading-64-bit-fields) lists the fields.

A box that `readIsoBoxes` reads with `readInt64AsBigInt` has `bigint` fields. The writers write that box with no conversion, and the writer configuration needs no option:

```typescript
import {
	findIsoBox,
	isIsoBoxType,
	readInt64AsBigInt,
	readIsoBoxes,
	readTfdt,
	writeIsoBoxes,
	writeTfdt,
} from "@svta/cml-iso-bmff";

const boxes = readIsoBoxes(buffer, {
	int64: readInt64AsBigInt,
	readers: {
		tfdt: readTfdt,
	},
});

// A tfdt box is inside a traf box, inside a moof box.
const tfdt = findIsoBox(boxes, (box) => isIsoBoxType("tfdt", box));

if (tfdt) {
	tfdt.baseMediaDecodeTime += BigInt(90000);

	// Write the whole segment. A player cannot append a lone tfdt box.
	const bytes = writeIsoBoxes(boxes, { writers: { tfdt: writeTfdt } });
}
```

A box object can hold a `bigint` too:

```typescript
import { writeIsoBox, writeTfdt } from "@svta/cml-iso-bmff";

const bytes = writeIsoBox(
	{
		type: "tfdt",
		version: 1,
		flags: 0,
		baseMediaDecodeTime: BigInt("17900000000000000"),
	},
	{ writers: { tfdt: writeTfdt } },
);
```

A writer throws a `RangeError` for a `bigint` that does not fit the field. One example is a value above 2^32 - 1 in a version 0 box.

A writer also throws a `RangeError` for a `number` that is not an integer of the field range. One value is an exception: in an unsigned 64-bit field, the `number` 2^64 writes all bits set. The default reader returns 2^64 for a field with all bits set, so a read and then a write keep that field. ISO/IEC 14496-12 uses that value for a duration that cannot be determined. See [Reporting a rounded value](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/reading-boxes.md#reporting-a-rounded-value) for the read of that value.

A custom writer takes a write cursor and a box. The writer calls the field functions `writeWideUint` or `writeWideInt`. Both functions take the cursor, a `number` or a `bigint`, and the size of the field in bytes, 4 or 8:

```typescript
import {
	beginIsoFullBox,
	endIsoBox,
	writeIsoBox,
	writeWideUint,
	type IsoBoxWriteCursor,
	type IsoInt64,
	type TrackFragmentBaseMediaDecodeTimeBox,
} from "@svta/cml-iso-bmff";

const writeTfdtWide = (
	cursor: IsoBoxWriteCursor,
	box: TrackFragmentBaseMediaDecodeTimeBox<IsoInt64>,
) => {
	const start = beginIsoFullBox(cursor, "tfdt", box.version, box.flags);
	writeWideUint(cursor, box.baseMediaDecodeTime, box.version === 1 ? 8 : 4);
	endIsoBox(cursor, start);
};

const bytes = writeIsoBox(
	{ type: "tfdt", version: 1, flags: 0, baseMediaDecodeTime: BigInt("17900000000000000") },
	{ writers: { tfdt: writeTfdtWide } },
);
```

`writeUint64` writes a 64-bit field from a `bigint` only:

```typescript
import { beginIsoFullBox, createIsoBoxWriteCursor, endIsoBox, writeUint64 } from "@svta/cml-iso-bmff";

const cursor = createIsoBoxWriteCursor();
const start = beginIsoFullBox(cursor, "tfdt", 1, 0);

writeUint64(cursor, BigInt("17900000000000000"));
endIsoBox(cursor, start);

const tfdt = cursor.bytes.slice(0, cursor.pos);
```

## Writing a source box with a `largesize` field

The write functions write no `largesize` field for a box object. For a box object from a source box with that field, the written header is 8 bytes shorter. An offset to a position after the header of that box then addresses other bytes. Examples are a chunk offset, an entry of `offset` in a `saio` box, and `dataOffset` of a `trun` box. To keep the header, write a raw box with the bytes of the complete source box, such as `{ type: "mdat", bytes }`.

## Writing a changed `mfra` box

The `parentSize` field of an `mfro` box is the size in bytes of the enclosing `mfra` box. `writeMfro` writes the stored value, and `writeMfra` does not change it. After a change to the children of an `mfra` box, set `parentSize` to the new size of the `mfra` box.

## Type safety

In TypeScript, give a box object a box type. Annotate the object with a box type from the package:

```typescript
import type { FileTypeBox } from "@svta/cml-iso-bmff";

const box: FileTypeBox = {
	type: "ftyp",
	majorBrand: "isom",
	minorVersion: 1,
	compatibleBrands: ["isom"],
};
```

Or get the same type from `IsoBoxMap` with the four-character type of the box:

```typescript
import type { IsoBoxMap } from "@svta/cml-iso-bmff";

const box: IsoBoxMap["ftyp"] = {
	type: "ftyp",
	majorBrand: "isom",
	minorVersion: 1,
	compatibleBrands: ["isom"],
};
```

The `satisfies` operator checks the object against the box type and keeps the literal types of the object:

```typescript
import type { FileTypeBox } from "@svta/cml-iso-bmff";

const box = {
	type: "ftyp",
	majorBrand: "isom",
	minorVersion: 1,
	compatibleBrands: ["isom"],
} satisfies FileTypeBox;
```

`SubSampleInformationBox` (`subs`) and `EventMessageBox` (`emsg`) are unions on `version`. For a box object of these two types in a variable, a literal `type` is not enough. TypeScript gives `version: 1` the type `number` in that variable, and the write call does not compile. Give the variable the box type, or use `satisfies`:

```typescript
import {
	createDefaultWriterConfig,
	writeIsoBoxes,
	type EventMessageBox,
} from "@svta/cml-iso-bmff";

const emsg = {
	type: "emsg",
	version: 1,
	flags: 0,
	schemeIdUri: "urn:example:event",
	value: "",
	timescale: 1000,
	presentationTime: 5000,
	eventDuration: 0,
	id: 1,
	messageData: new Uint8Array(0),
} satisfies EventMessageBox;

const bytes = writeIsoBoxes([emsg], createDefaultWriterConfig());
```

A box object of version 0 needs `presentationTimeDelta`, and a box object of version 1 needs `presentationTime`.

<!-- libs/iso-bmff/docs/writing-segments.md -->
---
title: Writing Segments
description: Write the initialization segment and the media segments of fragmented MP4
---

# Writing Segments

Two functions write fragmented MP4 from encoded samples, such as the output of a demuxer:

- `writeInitSegment` writes an initialization segment: an `ftyp` box, then a `moov` box with one `trak` box for each track.
- `writeMediaSegment` writes a media segment for one track: a `moof` box, then an `mdat` box.

Each function returns a `Uint8Array<ArrayBuffer>` that owns its buffer. The result shares no memory with the input, so a Worker can transfer the buffer. Neither function keeps state, and neither function changes its input.

Each function writes a fixed tree of boxes. To write another tree, call `writeIsoBoxes` with your own boxes. See [Writing boxes](https://github.com/streaming-video-technology-alliance/common-media-library/blob/main/libs/iso-bmff/docs/writing-boxes.md).

## Writing an initialization segment

A track has an ID, a timescale, a handler type, and the type of its sample entry. `boxes` has the child boxes of the sample entry. This example writes a video track:

```typescript
import { writeAvcC, writeInitSegment, type AvcConfigurationBox } from "@svta/cml-iso-bmff";

const avcC: AvcConfigurationBox = {
	type: "avcC",
	configurationVersion: 1,
	avcProfileIndication: sps[1],
	profileCompatibility: sps[2],
	avcLevelIndication: sps[3],
	lengthSizeMinusOne: 3,
	sequenceParameterSetNalUnit: [sps],
	pictureParameterSetNalUnit: [pps],
};

const init = writeInitSegment(
	{
		tracks: [
			{
				handlerType: "vide",
				trackId: 1,
				timescale: 90000,
				sampleEntryType: "avc1",
				width: 1280,
				height: 720,
				boxes: [avcC],
			},
		],
	},
	{ writers: { avcC: writeAvcC } },
);

sourceBuffer.appendBuffer(init);
```

This example writes an audio track:

```typescript
import { writeEsds, writeInitSegment, type EsdBox } from "@svta/cml-iso-bmff";

const esds: EsdBox = {
	type: "esds",
	version: 0,
	flags: 0,
	objectTypeIndication: 0x40,
	streamType: 5,
	bufferSizeDb: 0,
	maxBitrate: 128000,
	avgBitrate: 128000,
	decSpecificInfo: audioSpecificConfig,
};

const init = writeInitSegment(
	{
		tracks: [
			{
				handlerType: "soun",
				trackId: 1,
				timescale: 48000,
				language: "eng",
				sampleEntryType: "mp4a",
				channelCount: 2,
				sampleRate: 48000,
				boxes: [esds],
			},
		],
	},
	{ writers: { esds: writeEsds } },
);
```

An item of `boxes` is a byte array, a raw box, or a box object. A box object needs its writer in the second argument. A container box, such as `sinf`, needs only the writers of its child boxes. A byte array and a raw box need no writer.

The sample entry types `avc1` and `avc3` need an `avcC` box, and the type `mp4a` needs an `esds` box. The function throws a `RangeError` if `boxes` does not have that box. For any other type, your code adds the configuration box of the codec. The function does not test for that box.

A byte array in `boxes` of a track is a list of complete boxes. The `bytes` field of a raw box follows the same rule. The function throws a `RangeError` for other bytes, for a box with a `size` of 0, and for a `uuid` box with no complete user type.

For a video track, `width` and `height` are the visual size in pixels after cropping. For 1080p AVC, the height is 1080 and not the coded height 1088.

For a segment with more than one track, add each track to `tracks`. Each track needs its own `trackId`.

### Pixels that are not square

A video track with pixels that are not square has `pixelAspectRatio`. The function then writes a `pasp` box, and it scales the width of the `tkhd` box:

```typescript
import { writeInitSegment } from "@svta/cml-iso-bmff";

const init = writeInitSegment({
	tracks: [
		{
			handlerType: "vide",
			trackId: 1,
			timescale: 90000,
			sampleEntryType: "avc1",
			width: 720,
			height: 480,
			pixelAspectRatio: { hSpacing: 32, vSpacing: 27 },
			boxes: [avcCBytes],
		},
	],
});
```

If a track has `pixelAspectRatio`, do not add a `pasp` box to `boxes`. The function throws a `RangeError` for a track with both.

### The boxes of an initialization segment

The table shows the values that the function selects:

| Box | Values |
|---|---|
| `ftyp` | The major brand and the only compatible brand are `iso6`. `minor_version` is 0. |
| `mvhd` | The timescale of the first track. `next_track_ID` is the highest track ID plus 1. |
| `tkhd` | The flags are 7. `volume` is 1 for audio and 0 for video. |
| `mdhd` | The timescale and the language of the track. The default language is `und`. |
| `hdlr` | `handler_type` is `handlerType`. `name` is an empty string. |
| `vmhd` or `smhd` | The default values of ISO/IEC 14496-12. `handlerType` selects the box. |
| `dref` | One `url ` box with the flags 1 |
| `stsd` | One sample entry. A visual entry has 72 dpi and an empty `compressorname`. An audio entry has a `samplesize` of 16. |
| `stts`, `stsc`, `stsz`, `stco` | No entry |
| `stss` | No entry. Only a video track has the box. |
| `trex` | The values of `defaults`. The default of each value is 0. |

The three header boxes have version 0. Their duration, creation time, and modification time are 0. The segment has no `mehd` box, so the duration of the presentation is indefinite.

The function writes the items of the segment field `boxes` after the `mvex` box.

## Writing a media segment

A sample has its bytes, its duration, and optional values. This example writes the frames of an AVC track:

```typescript
import { writeMediaSegment } from "@svta/cml-iso-bmff";

const media = writeMediaSegment({
	sequenceNumber: 1,
	tracks: [
		{
			trackId: 1,
			baseMediaDecodeTime: 900000,
			samples: videoFrames.map((frame) => ({
				nalUnits: frame.nalUnits,
				duration: frame.duration,
				compositionTimeOffset: frame.compositionTimeOffset,
				sync: frame.isKeyFrame,
			})),
		},
	],
});

sourceBuffer.appendBuffer(media);
```

A sample has its bytes in one of two fields:

- `nalUnits` has one NAL unit in each item, with no start code and no length field. The function writes a length of 4 bytes before each NAL unit. The `avcC` box of the track then needs a `lengthSizeMinusOne` of 3.
- `data` has all bytes of the sample. The function copies the bytes as they are.

For audio, pass each frame in `data`:

```typescript
import { writeMediaSegment } from "@svta/cml-iso-bmff";

const media = writeMediaSegment({
	sequenceNumber: 1,
	tracks: [
		{
			trackId: 1,
			baseMediaDecodeTime: 480000,
			samples: audioFrames.map((data) => ({ data, duration: 1024 })),
		},
	],
});
```

The function keeps no state. Pass `sequenceNumber` and `baseMediaDecodeTime` for each media segment. `baseMediaDecodeTime` is a `number` or a `bigint`. A time above 2^53 - 1 needs a `bigint`.

`compositionTimeOffset` is the composition time minus the decode time. The value can be negative, and the default is 0. Two samples of a segment cannot have one composition time.

A media segment has one track. For a segment in a variable, declare the type: `const segment: MediaSegment`. If not, the compiler infers a list of tracks of any length and reports an error.

For a presentation with two tracks, write one media segment for each track.

### Sample flags

A sample is a sync sample unless `sync` is `false`. So a video track must pass `sync: false` for each frame that is not a sync sample.

With `sync`, the function writes one of two values. A sync sample has a `sample_depends_on` of 2. Any other sample has a `sample_is_non_sync_sample` of 1, and its other flags are 0.

To write other flags, pass `flags` in place of `sync`. `encodeSampleFlags` returns the number:

```typescript
import { encodeSampleFlags, writeMediaSegment } from "@svta/cml-iso-bmff";

const syncFlags = encodeSampleFlags({ sampleDependsOn: 2 });
const otherFlags = encodeSampleFlags({ sampleDependsOn: 1, sampleIsNonSyncSample: 1 });

const media = writeMediaSegment({
	sequenceNumber: 1,
	tracks: [
		{
			trackId: 1,
			baseMediaDecodeTime: 900000,
			samples: videoFrames.map((frame) => ({
				nalUnits: frame.nalUnits,
				duration: frame.duration,
				flags: frame.isKeyFrame ? syncFlags : otherFlags,
			})),
		},
	],
});
```

### Boxes before the `moof` box

`before` has the bytes of complete boxes, such as `styp`, `prft`, or `emsg`. The function writes the bytes before the `moof` box:

```typescript
import { writeIsoBox, writeMediaSegment, writeStyp } from "@svta/cml-iso-bmff";

const styp = writeIsoBox(
	{ type: "styp", majorBrand: "msdh", minorVersion: 0, compatibleBrands: ["msdh", "msix"] },
	{ writers: { styp: writeStyp } },
);

const media = writeMediaSegment({
	sequenceNumber: 1,
	before: [styp],
	tracks: [
		{
			trackId: 1,
			baseMediaDecodeTime: 480000,
			samples: audioFrames.map((data) => ({ data, duration: 1024 })),
		},
	],
});
```

The function reads the size of each box, and it throws a `RangeError` for an incomplete box and for a box with a `size` of 0. It does not test the type or the order of the boxes.

### The boxes of a media segment

The `moof` box has an `mfhd` box and one `traf` box. The `traf` box has a `tfhd` box, a `tfdt` box of version 1, and one `trun` box. The `tfhd` box has the flag `default-base-is-moof`.

The table shows the box that has each value of a sample:

| Value | `tfhd` box | `trun` box |
|---|---|---|
| Duration | `default_sample_duration`, if every sample has the same duration | `sample_duration` of each sample, in every other case |
| Size | `default_sample_size`, if every sample has the same size | `sample_size` of each sample, in every other case |
| Flags | `default_sample_flags`, if every sample has the same flags, or only the first sample differs | `first_sample_flags`, if only the first sample differs. `sample_flags` of each sample, in every other case. |
| Composition time offset | Never | `sample_composition_time_offset` of each sample, if one sample has an offset other than 0 |

The function writes no value in the `tfhd` box that is equal to the default of the `trex` box. That default is 0. If the `trex` box has other values, pass the same `defaults` to `writeInitSegment` and to `writeMediaSegment`. The type is `TrackRunSampleDefaults`, so the result of `readTrex` is a valid value.

The `trun` box has version 1, which holds a negative composition time offset. To write version 0, pass a `trunVersion` of 0. The function then throws a `RangeError` for a negative offset.

An empty `samples` list is valid. The `trun` box then has a `sample_count` of 0, and the `mdat` box has no payload. Safari 27 gives an append error for such a segment.

## Writing a protected track

The functions write the boxes of ISO/IEC 23001-7 (Common Encryption). They do not encrypt. Pass sample bytes that are already encrypted.

The sample entry of a protected track has the type `encv` or `enca`, and a `sinf` box in `boxes` of the track. `boxes` of the segment has the `pssh` boxes:

```typescript
import { writeInitSegment } from "@svta/cml-iso-bmff";

const init = writeInitSegment({
	tracks: [
		{
			handlerType: "vide",
			trackId: 1,
			timescale: 90000,
			sampleEntryType: "encv",
			width: 1280,
			height: 720,
			boxes: [avcCBytes, sinfBytes],
		},
	],
	boxes: [psshBytes],
});
```

The function does not test that an `encv` or `enca` entry has a `sinf` box or a configuration box.

A protected sample has an initialization vector, a list of subsamples, or both:

```typescript
import { writeMediaSegment } from "@svta/cml-iso-bmff";

const media = writeMediaSegment({
	sequenceNumber: 1,
	tracks: [
		{
			trackId: 1,
			baseMediaDecodeTime: 0,
			samples: encryptedFrames.map((frame) => ({
				data: frame.data,
				duration: frame.duration,
				sync: frame.isKeyFrame,
				initializationVector: frame.iv,
				subsamples: [
					{ bytesOfClearData: frame.clearBytes, bytesOfProtectedData: frame.protectedBytes },
				],
			})),
		},
	],
});
```

The `traf` box then has the boxes `saiz`, `saio`, and `senc` after the `trun` box. The function calculates the offset in the `saio` box.

The samples of a segment follow these rules:

- An initialization vector has 8 or 16 bytes. Every vector of a segment has the same size. Use the `defaultPerSampleIvSize` of the `tenc` box.
- Each sample has an initialization vector, or no sample has one.
- Each sample has subsamples, or no sample has them. If the protection scheme permits it, pass one subsample with 0 clear bytes for a sample that is protected in full.
- A list has one subsample or more, and a subsample has more than 0 bytes in total. A sample with 0 bytes therefore cannot have subsamples.
- The sum of the byte counts of the subsamples is the size of the sample. With `nalUnits`, that size includes the length fields.
- A sample has at most 42 subsamples. The limit is 40 with an initialization vector of 8 bytes, and 39 with one of 16 bytes.

With a constant initialization vector and no subsamples, omit both fields. The segment then has none of the three boxes.

`writeMediaSegment` cannot write a segment with both clear and protected samples. Such a segment needs sample groups, which the function does not write.

## Errors

Each function throws a `RangeError` for a value that its field cannot hold. The message has the field, the values that the field takes, and the received value. An example is `trackId must be an integer from 1 to 4294967295, received 0`.

`writeInitSegment` also throws a `RangeError` in these cases:

- `tracks` is empty, or two tracks have the same `trackId`.
- `language` is not three letters from `a` to `z`.
- `boxes` has no `avcC` box for `avc1` or `avc3`, or no `esds` box for `mp4a`.
- A track has both `pixelAspectRatio` and a `pasp` box in `boxes`.
- A byte array or the `bytes` field of a raw box in `boxes` of a track is not a list of complete boxes.
- `sampleRate` is above 65535.
- `pixelAspectRatio` gives a width of the `tkhd` box above 65535.
- `handlerType` is not `vide` or `soun`. The compiler also reports this value.

The function throws an `Error` for a box object with no writer.

`writeMediaSegment` also throws a `RangeError` in these cases:

- `tracks` does not have one track.
- A sample has both `data` and `nalUnits`, or neither field.
- `data`, `initializationVector`, or an item of `nalUnits` or `before` is not a `Uint8Array`.
- A sample has both `sync` and `flags`.
- A sample before the last sample has a `duration` of 0.
- Two samples have the same composition time. The function tests a segment with a composition time offset only.
- An item of `before` is not a list of complete boxes.
- A sample does not follow the rules of [a protected track](#writing-a-protected-track).
- The `moof` box is larger than 2^31 - 9 bytes. The `data_offset` field of the `trun` box cannot hold a larger offset.
- The `mdat` box is larger than 2^32 - 1 bytes. The function does not write `largesize`.

## Runtime requirements

Neither function needs `TextEncoder`. `writeMediaSegment` uses `BigInt` only for a `baseMediaDecodeTime` that is a `bigint`. The `DataView` method `setBigUint64` is then also required.

<!-- libs/iso-bmff/config/cml-iso-bmff.api.md -->
## API Report File for "@svta/cml-iso-bmff"

> Do not edit this file. It is a report generated by [API Extractor](https://api-extractor.com/).

```ts

// @public
export type AudioRenderingIndicationBox = FullBox & {
    type: "ardi";
    audioRenderingIndication: number;
};

// @public
export type AudioSampleEntry<T extends IsoBoxType = AudioSampleEntryType, V extends IsoInt64 = number> = SampleEntry<T, V> & {
    entryVersion?: number;
    channelCount: number;
    sampleSize: number;
    preDefined?: number;
    sampleRate: number;
};

// @public
export type AudioSampleEntryType = "mp4a" | "enca" | "ac-3" | "ac-4" | "ec-3" | "fLaC" | "Opus";

// @public
export type AvcConfigurationBox = {
    type: "avcC";
    configurationVersion: number;
    avcProfileIndication: number;
    profileCompatibility: number;
    avcLevelIndication: number;
    lengthSizeMinusOne: number;
    sequenceParameterSetNalUnit: Uint8Array[];
    pictureParameterSetNalUnit: Uint8Array[];
    chromaFormat?: number;
    bitDepthLumaMinus8?: number;
    bitDepthChromaMinus8?: number;
    sequenceParameterSetExtNalUnit?: Uint8Array[];
};

// @public
export function beginIsoBox(cursor: IsoBoxWriteCursor, type: string): number;

// @public
export function beginIsoFullBox(cursor: IsoBoxWriteCursor, type: string, version: number, flags: number): number;

// @public
export type Box<T extends IsoBoxType> = {
    type: T;
};

// @public
export type ChunkLargeOffsetBox<V extends IsoInt64 = number> = FullBox & {
    type: "co64";
    chunkOffset: V[];
};

// @public
export type ChunkOffsetBox = FullBox & {
    type: "stco";
    chunkOffset: number[];
};

// @public
export type CompactSampleSizeBox = FullBox & {
    type: "stz2";
    fieldSize: number;
    entrySize: number[];
};

// @public
export type CompositionOffsetBox = FullBox & {
    type: "ctts";
    entryCount?: number;
    entries: CompositionOffsetEntry[];
};

// @public
export type CompositionOffsetEntry = {
    sampleCount: number;
    sampleOffset: number;
};

// @public
export const CONTAINERS: readonly string[];

// @public
export function createDefaultReaderConfig<V extends IsoInt64 = number>(options?: {
    int64?: IsoInt64Reader<V>;
}): IsoBoxReadConfig<V>;

// @public
export function createDefaultWriterConfig(): Required<IsoBoxWriteConfig>;

// @public
export function createInt64OverflowReader(onOverflow: (error: RangeError) => void): IsoInt64Reader;

// @public
export function createIsoBoxReadableStream(boxes: Iterable<IsoBoxStreamable>, config?: IsoBoxWriteConfig): ReadableStream<Uint8Array<ArrayBuffer>>;

// @public
export function createIsoBoxReadCursor<V extends IsoInt64 = number>(data: IsoBoxData, config?: IsoBoxReadConfig<V>): IsoBoxReadCursor<V>;

// @public
export function createIsoBoxWriteCursor(config?: {
    capacity?: number;
    writers?: IsoBoxWriterMap;
}): IsoBoxWriteCursor;

// @public
export function createUuidReader<V extends IsoInt64 = number>(readers: IsoUuidBoxReaderMap<V>): (cursor: IsoBoxReadCursor<V>) => IsoUuidBox | undefined;

// @public
export function createUuidWriter(writers: IsoUuidBoxWriterMap): IsoBoxWriter<IsoUuidBox>;

// @public
export type DataEntryUrlBox = FullBox & {
    type: "url ";
    location?: string;
};

// @public
export type DataEntryUrnBox = FullBox & {
    type: "urn ";
    name: string;
    location?: string;
};

// @public
export type DataInformationBox<V extends IsoInt64 = number> = {
    type: "dinf";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type DataReferenceBox<V extends IsoInt64 = number> = FullBox & {
    type: "dref";
    boxes: ParsedIsoBox<V>[];
};

// @public
export function decodeSampleFlags(flags: number): SampleFlags;

// @public
export function decodeSencSamples(box: SampleEncryptionBox, perSampleIvSize: number): SampleEncryptionSample[];

// @public
export type EditBox<V extends IsoInt64 = number> = {
    type: "edts";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type EditListBox<V extends IsoInt64 = number> = FullBox & {
    type: "elst";
    entries: EditListEntry<V>[];
};

// @public
export type EditListEntry<V extends IsoInt64 = number> = {
    editDuration: V;
    mediaTime: V;
    mediaRateInteger: number;
    mediaRateFraction: number;
};

// @public
export function encodeSampleFlags(flags: Partial<SampleFlags>): number;

// @public
export function encodeSencSamples(samples: readonly SampleEncryptionSample[]): SampleEncryptionBox;

// @public
export function endIsoBox(cursor: IsoBoxWriteCursor, start: number): void;

// @public
export type EsdBox = FullBox & {
    type: "esds";
    esId?: number;
    streamPriority?: number;
    objectTypeIndication: number;
    streamType: number;
    upStream?: number;
    bufferSizeDb: number;
    maxBitrate: number;
    avgBitrate: number;
    decSpecificInfo?: Uint8Array;
    sizeLength?: 2 | 3 | 4;
};

// @public
export type EventMessageBox<V extends IsoInt64 = number> = {
    type: "emsg";
    schemeIdUri: string;
    value: string;
    timescale: number;
    eventDuration: number;
    id: number;
    messageData: Uint8Array;
} & ((FullBox<0> & {
    presentationTimeDelta: number;
    presentationTime?: undefined;
}) | (FullBox<1> & {
    presentationTimeDelta?: undefined;
    presentationTime: V;
}));

// @public
export type ExtendedLanguageBox = FullBox & {
    type: "elng";
    extendedLanguage: string;
};

// @public
export type FileTypeBox = TypeBox<"ftyp">;

// @public
export function filterIsoBoxes<T, S extends T>(boxes: Iterable<T>, callback: (box: T) => box is S, config?: TraverseIsoBoxesConfig): S[];

// @public
export function filterIsoBoxes<T>(boxes: Iterable<T>, callback: (box: T) => boolean, config?: TraverseIsoBoxesConfig): T[];

// @public
export function findIsoBox<T, S extends T>(boxes: Iterable<T>, callback: (box: T) => box is S, config?: TraverseIsoBoxesConfig): S | null;

// @public
export function findIsoBox<T>(boxes: Iterable<T>, callback: (box: T) => boolean, config?: TraverseIsoBoxesConfig): T | null;

// @public
export type FreeSpaceBox<T extends "free" | "skip" = "free"> = {
    type: T;
    data: Uint8Array;
};

// @public
export type FullBox<Ver extends number = number> = {
    version: Ver;
    flags: number;
};

// @public
export type GroupsListBox<V extends IsoInt64 = number> = {
    type: "grpl";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type HandlerBox = FullBox & {
    type: "hdlr";
    preDefined?: number;
    handlerType: string;
    reserved?: number[];
    name: string;
};

// @public
export type IdentifiedMediaDataBox = {
    type: "imda";
    imdaIdentifier: number;
    data: Uint8Array;
};

// @public
export type InitSegment = {
    tracks: readonly InitSegmentTrack[];
    boxes?: readonly IsoBoxStreamable[];
};

// @public
export type InitSegmentTrack = {
    trackId: number;
    timescale: number;
    boxes: readonly IsoBoxStreamable[];
    language?: string;
    defaults?: TrackRunSampleDefaults;
} & ({
    handlerType: "vide";
    sampleEntryType: VisualSampleEntryType;
    width: number;
    height: number;
    pixelAspectRatio?: {
        hSpacing: number;
        vSpacing: number;
    };
} | {
    handlerType: "soun";
    sampleEntryType: AudioSampleEntryType;
    channelCount: number;
    sampleRate: number;
});

// @public
export function isContainer<T extends {
    type?: IsoBoxType;
}>(box: T): box is [Extract<T, {
    boxes: unknown;
} | {
    type: keyof IsoBoxContainerMap;
}>] extends [never] ? T & Extract<IsoBox<IsoInt64>, {
    boxes: unknown;
}> : Extract<T, {
    boxes: unknown;
} | {
    type: keyof IsoBoxContainerMap;
}>;

// @public
export function isIsoBoxType<T extends keyof IsoBoxMap, V extends IsoInt64 = number>(type: T, box: IsoBox<V> | {
    type: string;
} | null | undefined): box is IsoBoxMap<V>[T];

// @public
export function isIsoBoxType<T extends keyof IsoBoxMap>(type: T, box: unknown): box is IsoBoxMap[T];

// @public
export type IsoBox<V extends IsoInt64 = number> = IsoBoxMap<V>[keyof IsoBoxMap<V>];

// @public
export type IsoBoxContainer<V extends IsoInt64 = number> = IsoBoxContainerMap<V>[keyof IsoBoxContainerMap<V>];

// @public
export type IsoBoxContainerMap<V extends IsoInt64 = number> = {
    dinf: DataInformationBox<V>;
    edts: EditBox<V>;
    grpl: GroupsListBox<V>;
    ludt: LoudnessBox<V>;
    mdia: MediaBox<V>;
    mfra: MovieFragmentRandomAccessBox<V>;
    minf: MediaInformationBox<V>;
    moof: MovieFragmentBox<V>;
    moov: MovieBox<V>;
    mvex: MovieExtendsBox<V>;
    rinf: RestrictedSchemeInfoBox<V>;
    schi: SchemeInformationBox<V>;
    sinf: ProtectionSchemeInfoBox<V>;
    stbl: SampleTableBox<V>;
    strd: SubTrackDefinitionBox<V>;
    strk: SubTrackBox<V>;
    traf: TrackFragmentBox<V>;
    trak: TrackBox<V>;
    tref: TrackReferenceBox<V>;
    trgr: TrackGroupBox<V>;
    udta: UserDataBox<V>;
    vttc: WebVttCueBox<V>;
};

// @public
export type IsoBoxData = ArrayBufferLike | ArrayBufferView;

// @public
export type IsoBoxMap<V extends IsoInt64 = number> = IsoBuiltInBoxMap<V> & IsoCustomBoxMap;

// @public
export type IsoBoxReadConfig<V extends IsoInt64 = number> = {
    readers?: NoInfer<IsoBoxReaderMap<V>>;
    truncated?: "stop" | "throw";
} & ([V] extends [bigint] ? {
    int64: IsoInt64Reader<V>;
} : {
    int64?: IsoInt64Reader<V>;
});

// @public
export type IsoBoxReadCursor<V extends IsoInt64 = number> = {
    readonly view: DataView;
    readonly start: number;
    pos: number;
    readonly end: number;
    readonly parent?: number;
    readonly readers?: Record<IsoBoxType, {
        r(cursor: IsoBoxReadCursor<V>, type: IsoBoxType): {
            type: IsoBoxType;
        } | undefined;
    }["r"]>;
    readonly truncated?: "stop" | "throw";
} & ([V] extends [bigint] ? {
    readonly int64: IsoInt64Reader<V>;
} : {
    readonly int64?: IsoInt64Reader<V>;
});

// @public
export type IsoBoxReader<B extends {
    type: IsoBoxType;
} = {
    type: IsoBoxType;
}, V extends IsoInt64 = number> = (cursor: IsoBoxReadCursor<V>, type: B["type"]) => B | undefined;

// @public
export type IsoBoxReaderMap<V extends IsoInt64 = number> = { [K in keyof IsoBoxMap]?: IsoBoxReader<IsoBoxMap<V>[K], V>; } & {
    url?: IsoBoxReader<IsoBoxMap<V>["url "], V>;
    urn?: IsoBoxReader<IsoBoxMap<V>["urn "], V>;
};

// @public
export type IsoBoxStreamable = IsoBox<IsoInt64> | AudioSampleEntry<AudioSampleEntryType, IsoInt64> | VisualSampleEntry<VisualSampleEntryType, IsoInt64> | IsoRawBox | ArrayBufferView;

// @public
export type IsoBoxType = string;

// @public
export type IsoBoxWriteConfig = {
    writers?: IsoBoxWriterMap;
};

// @public
export type IsoBoxWriteCursor = {
    readonly view: DataView;
    readonly bytes: Uint8Array<ArrayBuffer>;
    pos: number;
    readonly writers?: IsoBoxWriterMap;
};

// @public
export type IsoBoxWriter<B> = (cursor: IsoBoxWriteCursor, box: B) => void;

// @public
export type IsoBoxWriterMap = { [K in keyof IsoBoxMap]?: IsoBoxWriter<IsoBoxMap<IsoInt64>[K]>; } & {
    url?: IsoBoxWriter<IsoBoxMap<IsoInt64>["url "]>;
    urn?: IsoBoxWriter<IsoBoxMap<IsoInt64>["urn "]>;
};

// @public
export type IsoBuiltInBoxMap<V extends IsoInt64 = number> = {
    "ac-3": AudioSampleEntry<"ac-3", V>;
    "ac-4": AudioSampleEntry<"ac-4", V>;
    ardi: AudioRenderingIndicationBox;
    av01: VisualSampleEntry<"av01", V>;
    avc1: VisualSampleEntry<"avc1", V>;
    avc2: VisualSampleEntry<"avc2", V>;
    avc3: VisualSampleEntry<"avc3", V>;
    avc4: VisualSampleEntry<"avc4", V>;
    avcC: AvcConfigurationBox;
    co64: ChunkLargeOffsetBox<V>;
    ctts: CompositionOffsetBox;
    dinf: DataInformationBox<V>;
    dref: DataReferenceBox<V>;
    edts: EditBox<V>;
    dav1: VisualSampleEntry<"dav1", V>;
    dva1: VisualSampleEntry<"dva1", V>;
    dvav: VisualSampleEntry<"dvav", V>;
    dvh1: VisualSampleEntry<"dvh1", V>;
    dvhe: VisualSampleEntry<"dvhe", V>;
    "ec-3": AudioSampleEntry<"ec-3", V>;
    elng: ExtendedLanguageBox;
    elst: EditListBox<V>;
    emsg: EventMessageBox<V>;
    enca: AudioSampleEntry<"enca", V>;
    encv: VisualSampleEntry<"encv", V>;
    esds: EsdBox;
    fLaC: AudioSampleEntry<"fLaC", V>;
    free: FreeSpaceBox<"free">;
    frma: OriginalFormatBox;
    ftyp: FileTypeBox;
    grpl: GroupsListBox<V>;
    hdlr: HandlerBox;
    hev1: VisualSampleEntry<"hev1", V>;
    hvc1: VisualSampleEntry<"hvc1", V>;
    iden: WebVttCueIdBox;
    imda: IdentifiedMediaDataBox;
    kind: KindBox;
    labl: LabelBox;
    ludt: LoudnessBox<V>;
    mdat: MediaDataBox;
    mdhd: MediaHeaderBox<V>;
    mdia: MediaBox<V>;
    mehd: MovieExtendsHeaderBox<V>;
    meta: MetaBox<V>;
    mfhd: MovieFragmentHeaderBox;
    mfra: MovieFragmentRandomAccessBox<V>;
    mfro: MovieFragmentRandomAccessOffsetBox;
    minf: MediaInformationBox<V>;
    moof: MovieFragmentBox<V>;
    moov: MovieBox<V>;
    mp4a: AudioSampleEntry<"mp4a", V>;
    mvex: MovieExtendsBox<V>;
    mvhd: MovieHeaderBox<V>;
    Opus: AudioSampleEntry<"Opus", V>;
    pasp: PixelAspectRatioBox;
    payl: WebVttCuePayloadBox;
    prft: ProducerReferenceTimeBox<V>;
    prsl: PreselectionGroupBox<V>;
    pssh: ProtectionSystemSpecificHeaderBox;
    rinf: RestrictedSchemeInfoBox<V>;
    saio: SampleAuxiliaryInformationOffsetsBox<V>;
    saiz: SampleAuxiliaryInformationSizesBox;
    schi: SchemeInformationBox<V>;
    schm: SchemeTypeBox;
    sdtp: SampleDependencyTypeBox;
    senc: SampleEncryptionBox;
    sidx: SegmentIndexBox<V>;
    sinf: ProtectionSchemeInfoBox<V>;
    skip: FreeSpaceBox<"skip">;
    smhd: SoundMediaHeaderBox;
    ssix: SubsegmentIndexBox;
    ssrt: SubSampleReferenceTableBox;
    stbl: SampleTableBox<V>;
    stco: ChunkOffsetBox;
    sthd: SubtitleMediaHeaderBox;
    strd: SubTrackDefinitionBox<V>;
    strk: SubTrackBox<V>;
    stsc: SampleToChunkBox;
    stsd: SampleDescriptionBox<V>;
    stss: SyncSampleBox;
    stsz: SampleSizeBox;
    sttg: WebVttSettingsBox;
    stts: TimeToSampleBox;
    styp: SegmentTypeBox;
    subs: SubSampleInformationBox;
    stz2: CompactSampleSizeBox;
    tenc: TrackEncryptionBox;
    tfdt: TrackFragmentBaseMediaDecodeTimeBox<V>;
    tfhd: TrackFragmentHeaderBox<V>;
    tfra: TrackFragmentRandomAccessBox<V>;
    tkhd: TrackHeaderBox<V>;
    traf: TrackFragmentBox<V>;
    trak: TrackBox<V>;
    tref: TrackReferenceBox<V>;
    trex: TrackExtendsBox;
    trgr: TrackGroupBox<V>;
    trun: TrackRunBox;
    udta: UserDataBox<V>;
    "url ": DataEntryUrlBox;
    "urn ": DataEntryUrnBox;
    uuid: IsoUuidBox;
    vlab: WebVttSourceLabelBox;
    vmhd: VideoMediaHeaderBox;
    vp09: VisualSampleEntry<"vp09", V>;
    vttc: WebVttCueBox<V>;
    vttC: WebVttConfigurationBox;
    vtte: WebVttEmptySampleBox;
};

// @public
export interface IsoCustomBoxMap {}

// @public
export interface IsoCustomUuidBoxMap {}

// @public
export type IsoInt64 = number | bigint;

// @public
export type IsoInt64Reader<V extends IsoInt64 = number> = (cursor: IsoBoxReadCursor<IsoInt64>, size: 4 | 8, signed: boolean) => V;

// @public
export type IsoRawBox = {
    type: IsoBoxType;
    bytes: Uint8Array;
    headerSize?: number;
    userType?: Uint8Array;
};

// @public
export type IsoUuidBox = IsoCustomUuidBoxMap[keyof IsoCustomUuidBoxMap];

// @public
export type IsoUuidBoxReader<U extends keyof IsoCustomUuidBoxMap, V extends IsoInt64 = number> = (cursor: IsoBoxReadCursor<V>, userType: U) => IsoCustomUuidBoxMap[U] | undefined;

// @public
export type IsoUuidBoxReaderMap<V extends IsoInt64 = number> = [keyof IsoCustomUuidBoxMap] extends [never] ? Record<string, {
    r(cursor: IsoBoxReadCursor<V>, userType: string): {
        type: "uuid";
        userType: string;
    } | undefined;
}["r"] | undefined> : { [U in keyof IsoCustomUuidBoxMap]?: IsoUuidBoxReader<U, V>; };

// @public
export type IsoUuidBoxWriter<U extends keyof IsoCustomUuidBoxMap> = (cursor: IsoBoxWriteCursor, box: IsoCustomUuidBoxMap[U]) => void;

// @public
export type IsoUuidBoxWriterMap = [keyof IsoCustomUuidBoxMap] extends [never] ? Record<string, {
    w(cursor: IsoBoxWriteCursor, box: {
        type: "uuid";
        userType: string;
    }): void;
}["w"] | undefined> : { [U in keyof IsoCustomUuidBoxMap]?: IsoUuidBoxWriter<U>; };

// @public
export function iterateChildBoxes<V extends IsoInt64 = number>(cursor: IsoBoxReadCursor<V>): Generator<readonly [type: IsoBoxType, cursor: IsoBoxReadCursor<V>], void, undefined>;

// @public
export type KindBox = FullBox & {
    type: "kind";
    schemeUri: string;
    value?: string;
};

// @public
export type LabelBox = FullBox & {
    type: "labl";
    flags: number;
    labelId: number;
    language: string;
    label: string;
};

// @public
export type LoudnessBox<V extends IsoInt64 = number> = {
    type: "ludt";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type MediaBox<V extends IsoInt64 = number> = {
    type: "mdia";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type MediaDataBox = {
    type: "mdat";
    data: Uint8Array;
};

// @public
export type MediaHeaderBox<V extends IsoInt64 = number> = FullBox & {
    type: "mdhd";
    creationTime: V;
    modificationTime: V;
    timescale: number;
    duration: V;
    language: string;
    preDefined?: number;
};

// @public
export type MediaInformationBox<V extends IsoInt64 = number> = {
    type: "minf";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type MediaSegment = {
    sequenceNumber: number;
    tracks: readonly [MediaSegmentTrack];
    before?: readonly Uint8Array[];
};

// @public
export type MediaSegmentSample = {
    duration: number;
    compositionTimeOffset?: number;
    initializationVector?: Uint8Array;
    subsamples?: readonly SampleEncryptionSubsample[];
} & ({
    data: Uint8Array;
    nalUnits?: undefined;
} | {
    nalUnits: readonly Uint8Array[];
    data?: undefined;
}) & ({
    sync?: boolean;
    flags?: undefined;
} | {
    flags: number;
    sync?: undefined;
});

// @public
export type MediaSegmentTrack = {
    trackId: number;
    baseMediaDecodeTime: number | bigint;
    samples: readonly MediaSegmentSample[];
    defaults?: TrackRunSampleDefaults;
    trunVersion?: 0 | 1;
};

// @public
export type MetaBox<V extends IsoInt64 = number> = FullBox & {
    type: "meta";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type MovieBox<V extends IsoInt64 = number> = {
    type: "moov";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type MovieExtendsBox<V extends IsoInt64 = number> = {
    type: "mvex";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type MovieExtendsHeaderBox<V extends IsoInt64 = number> = FullBox & {
    type: "mehd";
    fragmentDuration: V;
};

// @public
export type MovieFragmentBox<V extends IsoInt64 = number> = {
    type: "moof";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type MovieFragmentHeaderBox = FullBox & {
    type: "mfhd";
    sequenceNumber: number;
};

// @public
export type MovieFragmentRandomAccessBox<V extends IsoInt64 = number> = {
    type: "mfra";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type MovieFragmentRandomAccessOffsetBox = FullBox & {
    type: "mfro";
    parentSize: number;
};

// @public
export type MovieHeaderBox<V extends IsoInt64 = number> = FullBox & {
    type: "mvhd";
    creationTime: V;
    modificationTime: V;
    timescale: number;
    duration: V;
    rate: number;
    volume: number;
    matrix: [a: number, b: number, u: number, c: number, d: number, v: number, x: number, y: number, w: number];
    preDefined?: number[];
    nextTrackId: number;
};

// @public
export function nextIsoBox(cursor: IsoBoxReadCursor<IsoInt64>): IsoBoxType | null;

// @public
export type OriginalFormatBox = {
    type: "frma";
    dataFormat: string;
};

// @public
export type ParsedIsoBox<V extends IsoInt64 = number> = IsoBox<V> | IsoRawBox;

// @public
export type PixelAspectRatioBox = {
    type: "pasp";
    hSpacing: number;
    vSpacing: number;
};

// @public
export type PreselectionGroupBox<V extends IsoInt64 = number> = FullBox & {
    type: "prsl";
    groupId: number;
    entityId: number[];
    preselectionTag?: string;
    selectionPriority?: number;
    interleavingTag?: string;
    boxes: ParsedIsoBox<V>[];
};

// @public
export type ProducerReferenceTimeBox<V extends IsoInt64 = number> = FullBox & {
    type: "prft";
    referenceTrackId: number;
    ntpTimestampSec: number;
    ntpTimestampFrac: number;
    mediaTime: V;
};

// @public
export type ProtectionSchemeInfoBox<V extends IsoInt64 = number> = {
    type: "sinf";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type ProtectionSystemSpecificHeaderBox = FullBox & {
    type: "pssh";
    systemId: Uint8Array;
    kid: Uint8Array[];
    data: Uint8Array;
};

// @public
export function readArdi(cursor: IsoBoxReadCursor<IsoInt64>): AudioRenderingIndicationBox | undefined;

// @public
export function readAudioSampleEntry<T extends IsoBoxType, V extends IsoInt64>(cursor: IsoBoxReadCursor<V>, type: T): AudioSampleEntry<T, V> | undefined;

// @public
export function readAvc1<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): VisualSampleEntry<"avc1", V>;

// @public
export function readAvc2<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): VisualSampleEntry<"avc2", V>;

// @public
export function readAvc3<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): VisualSampleEntry<"avc3", V>;

// @public
export function readAvc4<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): VisualSampleEntry<"avc4", V>;

// @public
export function readAvcC(cursor: IsoBoxReadCursor<IsoInt64>): AvcConfigurationBox | undefined;

// @public
export function readBytes(cursor: IsoBoxReadCursor<IsoInt64>, length: number): Uint8Array;

// @public
export function readChildBoxes<V extends IsoInt64 = number>(cursor: IsoBoxReadCursor<V>, count?: number): ParsedIsoBox<V>[];

// @public
export function readCo64<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): ChunkLargeOffsetBox<V> | undefined;

// @public
export function readCtts(cursor: IsoBoxReadCursor<IsoInt64>): CompositionOffsetBox | undefined;

// @public
export function readDinf<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): DataInformationBox<V>;

// @public
export function readDref<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): DataReferenceBox<V> | undefined;

// @public
export function readEdts<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): EditBox<V>;

// @public
export function readElng(cursor: IsoBoxReadCursor<IsoInt64>): ExtendedLanguageBox | undefined;

// @public
export function readElst<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): EditListBox<V> | undefined;

// @public
export function readEmsg<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): EventMessageBox<V> | undefined;

// @public
export function readEnca<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): AudioSampleEntry<"enca", V> | undefined;

// @public
export function readEncv<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): VisualSampleEntry<"encv", V>;

// @public
export function readEsds(cursor: IsoBoxReadCursor<IsoInt64>): EsdBox | undefined;

// @public
export function readFourCc(cursor: IsoBoxReadCursor<IsoInt64>): string;

// @public
export function readFree(cursor: IsoBoxReadCursor<IsoInt64>): FreeSpaceBox;

// @public
export function readFrma(cursor: IsoBoxReadCursor<IsoInt64>): OriginalFormatBox;

// @public
export function readFtyp(cursor: IsoBoxReadCursor<IsoInt64>): FileTypeBox;

// @public
export function readGrpl<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): GroupsListBox<V>;

// @public
export function readHdlr(cursor: IsoBoxReadCursor<IsoInt64>): HandlerBox | undefined;

// @public
export function readHev1<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): VisualSampleEntry<"hev1", V>;

// @public
export function readHvc1<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): VisualSampleEntry<"hvc1", V>;

// @public
export function readIden(cursor: IsoBoxReadCursor<IsoInt64>): WebVttCueIdBox;

// @public
export function readImda(cursor: IsoBoxReadCursor<IsoInt64>): IdentifiedMediaDataBox;

// @public
export function readInt16(cursor: IsoBoxReadCursor<IsoInt64>): number;

// @public
export function readInt32(cursor: IsoBoxReadCursor<IsoInt64>): number;

// @public
export function readInt64AsBigInt(cursor: IsoBoxReadCursor<IsoInt64>, size: 4 | 8, signed: boolean): bigint;

// @public
export function readInt8(cursor: IsoBoxReadCursor<IsoInt64>): number;

// @public
export function readIsoBoxes<V extends IsoInt64 = number>(raw: IsoBoxData, config?: IsoBoxReadConfig<V>): ParsedIsoBox<V>[];

// @public
export function readIsoBoxSize(view: DataView, at: number, end: number, ignoreUserType?: boolean): number;

// @public
export function readKind(cursor: IsoBoxReadCursor<IsoInt64>): KindBox | undefined;

// @public
export function readLabl(cursor: IsoBoxReadCursor<IsoInt64>): LabelBox | undefined;

// @public
export function readLudt<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): LoudnessBox<V>;

// @public
export function readMdat(cursor: IsoBoxReadCursor<IsoInt64>): MediaDataBox;

// @public
export function readMdhd<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): MediaHeaderBox<V> | undefined;

// @public
export function readMdia<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): MediaBox<V>;

// @public
export function readMehd<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): MovieExtendsHeaderBox<V> | undefined;

// @public
export function readMeta<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): MetaBox<V> | undefined;

// @public
export function readMfhd(cursor: IsoBoxReadCursor<IsoInt64>): MovieFragmentHeaderBox | undefined;

// @public
export function readMfra<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): MovieFragmentRandomAccessBox<V>;

// @public
export function readMfro(cursor: IsoBoxReadCursor<IsoInt64>): MovieFragmentRandomAccessOffsetBox | undefined;

// @public
export function readMinf<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): MediaInformationBox<V>;

// @public
export function readMoof<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): MovieFragmentBox<V>;

// @public
export function readMoov<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): MovieBox<V>;

// @public
export function readMp4a<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): AudioSampleEntry<"mp4a", V> | undefined;

// @public
export function readMvex<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): MovieExtendsBox<V>;

// @public
export function readMvhd<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): MovieHeaderBox<V> | undefined;

// @public
export function readPasp(cursor: IsoBoxReadCursor<IsoInt64>): PixelAspectRatioBox;

// @public
export function readPayl(cursor: IsoBoxReadCursor<IsoInt64>): WebVttCuePayloadBox;

// @public
export function readPrft<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): ProducerReferenceTimeBox<V> | undefined;

// @public
export function readPrsl<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): PreselectionGroupBox<V> | undefined;

// @public
export function readPssh(cursor: IsoBoxReadCursor<IsoInt64>): ProtectionSystemSpecificHeaderBox;

// @public
export function readRinf<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): RestrictedSchemeInfoBox<V>;

// @public
export function readSaio<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): SampleAuxiliaryInformationOffsetsBox<V> | undefined;

// @public
export function readSaiz(cursor: IsoBoxReadCursor<IsoInt64>): SampleAuxiliaryInformationSizesBox | undefined;

// @public
export function readSchi<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): SchemeInformationBox<V>;

// @public
export function readSchm(cursor: IsoBoxReadCursor<IsoInt64>): SchemeTypeBox | undefined;

// @public
export function readSdtp(cursor: IsoBoxReadCursor<IsoInt64>): SampleDependencyTypeBox | undefined;

// @public
export function readSenc(cursor: IsoBoxReadCursor<IsoInt64>): SampleEncryptionBox | undefined;

// @public
export function readSidx<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): SegmentIndexBox<V> | undefined;

// @public
export function readSinf<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): ProtectionSchemeInfoBox<V>;

// @public
export function readSkip(cursor: IsoBoxReadCursor<IsoInt64>): FreeSpaceBox<"skip">;

// @public
export function readSmhd(cursor: IsoBoxReadCursor<IsoInt64>): SoundMediaHeaderBox | undefined;

// @public
export function readSsix(cursor: IsoBoxReadCursor<IsoInt64>): SubsegmentIndexBox | undefined;

// @public
export function readSsrt(cursor: IsoBoxReadCursor<IsoInt64>): SubSampleReferenceTableBox | undefined;

// @public
export function readStbl<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): SampleTableBox<V>;

// @public
export function readStco(cursor: IsoBoxReadCursor<IsoInt64>): ChunkOffsetBox | undefined;

// @public
export function readSthd(cursor: IsoBoxReadCursor<IsoInt64>): SubtitleMediaHeaderBox | undefined;

// @public
export function readStrd<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): SubTrackDefinitionBox<V>;

// @public
export function readStrk<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): SubTrackBox<V>;

// @public
export function readStsc(cursor: IsoBoxReadCursor<IsoInt64>): SampleToChunkBox | undefined;

// @public
export function readStsd<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): SampleDescriptionBox<V> | undefined;

// @public
export function readStss(cursor: IsoBoxReadCursor<IsoInt64>): SyncSampleBox | undefined;

// @public
export function readStsz(cursor: IsoBoxReadCursor<IsoInt64>): SampleSizeBox | undefined;

// @public
export function readSttg(cursor: IsoBoxReadCursor<IsoInt64>): WebVttSettingsBox;

// @public
export function readStts(cursor: IsoBoxReadCursor<IsoInt64>): TimeToSampleBox | undefined;

// @public
export function readStyp(cursor: IsoBoxReadCursor<IsoInt64>): SegmentTypeBox;

// @public
export function readStz2(cursor: IsoBoxReadCursor<IsoInt64>): CompactSampleSizeBox | undefined;

// @public
export function readSubs(cursor: IsoBoxReadCursor<IsoInt64>): SubSampleInformationBox | undefined;

// @public
export function readTemplate16(cursor: IsoBoxReadCursor<IsoInt64>): number;

// @public
export function readTemplate32(cursor: IsoBoxReadCursor<IsoInt64>): number;

// @public
export function readTenc(cursor: IsoBoxReadCursor<IsoInt64>): TrackEncryptionBox;

// @public
export function readTerminatedUtf8(cursor: IsoBoxReadCursor<IsoInt64>): string;

// @public
export function readTfdt<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): TrackFragmentBaseMediaDecodeTimeBox<V> | undefined;

// @public
export function readTfhd<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): TrackFragmentHeaderBox<V> | undefined;

// @public
export function readTfra<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): TrackFragmentRandomAccessBox<V> | undefined;

// @public
export function readTkhd<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): TrackHeaderBox<V> | undefined;

// @public
export function readTraf<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): TrackFragmentBox<V>;

// @public
export function readTrak<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): TrackBox<V>;

// @public
export function readTref<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): TrackReferenceBox<V>;

// @public
export function readTrex(cursor: IsoBoxReadCursor<IsoInt64>): TrackExtendsBox | undefined;

// @public
export function readTrgr<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): TrackGroupBox<V>;

// @public
export function readTrun(cursor: IsoBoxReadCursor<IsoInt64>): TrackRunBox | undefined;

// @public
export function readTrunTotals(cursor: IsoBoxReadCursor<IsoInt64>): TrackRunTotals;

// @public
export function readUdta<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): UserDataBox<V>;

// @public
export function readUint16(cursor: IsoBoxReadCursor<IsoInt64>): number;

// @public
export function readUint24(cursor: IsoBoxReadCursor<IsoInt64>): number;

// @public
export function readUint32(cursor: IsoBoxReadCursor<IsoInt64>): number;

// @public
export function readUint64(cursor: IsoBoxReadCursor<IsoInt64>): bigint;

// @public
export function readUint8(cursor: IsoBoxReadCursor<IsoInt64>): number;

// @public
export function readUrl(cursor: IsoBoxReadCursor<IsoInt64>): DataEntryUrlBox | undefined;

// @public
export function readUrn(cursor: IsoBoxReadCursor<IsoInt64>): DataEntryUrnBox | undefined;

// @public
export function readUtf8(cursor: IsoBoxReadCursor<IsoInt64>, length: number): string;

// @public
export function readVisualSampleEntry<T extends IsoBoxType, V extends IsoInt64>(cursor: IsoBoxReadCursor<V>, type: T): VisualSampleEntry<T, V>;

// @public
export function readVlab(cursor: IsoBoxReadCursor<IsoInt64>): WebVttSourceLabelBox;

// @public
export function readVmhd(cursor: IsoBoxReadCursor<IsoInt64>): VideoMediaHeaderBox | undefined;

// @public
export function readVttC(cursor: IsoBoxReadCursor<IsoInt64>): WebVttConfigurationBox;

// @public
export function readVttc<V extends IsoInt64>(cursor: IsoBoxReadCursor<V>): WebVttCueBox<V>;

// @public
export function readVtte(_cursor: IsoBoxReadCursor<IsoInt64>): WebVttEmptySampleBox;

// @public
export function readWideInt<V extends IsoInt64 = number>(cursor: IsoBoxReadCursor<V>, size: 4 | 8): V;

// @public
export function readWideUint<V extends IsoInt64 = number>(cursor: IsoBoxReadCursor<V>, size: 4 | 8): V;

// @public
export type ResolvedTrackRunSample = {
    sampleDuration?: number;
    sampleSize?: number;
    sampleFlags?: number;
    sampleCompositionTimeOffset: number;
};

// @public
export function resolveTrunSamples(trun: TrackRunBox, tfhd: (TrackRunSampleDefaults & {
    readonly type?: "tfhd";
}) | null | undefined, trex: Required<TrackRunSampleDefaults> & {
    readonly type?: "trex";
}): Required<ResolvedTrackRunSample>[];

// @public
export function resolveTrunSamples(trun: TrackRunBox, tfhd?: (TrackRunSampleDefaults & {
    readonly type?: "tfhd";
}) | null, trex?: (TrackRunSampleDefaults & {
    readonly type?: "trex";
}) | null): ResolvedTrackRunSample[];

// @public
export type RestrictedSchemeInfoBox<V extends IsoInt64 = number> = {
    type: "rinf";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type SampleAuxiliaryInformationOffsetsBox<V extends IsoInt64 = number> = FullBox & {
    type: "saio";
    auxInfoType?: string;
    auxInfoTypeParameter?: number;
    offset: V[];
};

// @public
export type SampleAuxiliaryInformationSizesBox = FullBox & {
    type: "saiz";
    auxInfoType?: string;
    auxInfoTypeParameter?: number;
    defaultSampleInfoSize: number;
} & ({
    sampleCount?: undefined;
    sampleInfoSize: number[];
} | {
    sampleCount: number;
    sampleInfoSize?: undefined;
});

// @public
export type SampleDependencyTypeBox = FullBox & {
    type: "sdtp";
    sampleDependencyTable: Uint8Array;
};

// @public
export type SampleDescriptionBox<V extends IsoInt64 = number, E extends SampleEntry<IsoBoxType, V> | IsoRawBox = AudioSampleEntry<AudioSampleEntryType, V> | VisualSampleEntry<VisualSampleEntryType, V> | IsoRawBox> = FullBox & {
    type: "stsd";
    boxes: E[];
};

// @public
export type SampleEncryptionBox = FullBox & {
    type: "senc";
    sampleCount: number;
    data: Uint8Array;
};

// @public
export type SampleEncryptionSample = {
    initializationVector?: Uint8Array;
    subsamples?: SampleEncryptionSubsample[];
};

// @public
export type SampleEncryptionSubsample = {
    bytesOfClearData: number;
    bytesOfProtectedData: number;
};

// @public
export type SampleEntry<T extends IsoBoxType = IsoBoxType, V extends IsoInt64 = number> = {
    type: T;
    dataReferenceIndex: number;
    boxes: ParsedIsoBox<V>[];
};

// @public
export type SampleFlags = {
    isLeading: number;
    sampleDependsOn: number;
    sampleIsDependedOn: number;
    sampleHasRedundancy: number;
    samplePaddingValue: number;
    sampleIsNonSyncSample: number;
    sampleDegradationPriority: number;
};

// @public
export type SampleSizeBox = FullBox & {
    type: "stsz";
    sampleSize: number;
} & ({
    sampleCount?: undefined;
    entrySize: number[];
} | {
    sampleCount: number;
    entrySize?: undefined;
});

// @public
export type SampleTableBox<V extends IsoInt64 = number> = {
    type: "stbl";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type SampleToChunkBox = FullBox & {
    type: "stsc";
    entries: SampleToChunkEntry[];
};

// @public
export type SampleToChunkEntry = {
    firstChunk: number;
    samplesPerChunk: number;
    sampleDescriptionIndex: number;
};

// @public
export type SchemeInformationBox<V extends IsoInt64 = number> = {
    type: "schi";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type SchemeTypeBox = FullBox & {
    type: "schm";
    schemeType: string;
    schemeVersion: number;
    schemeUri?: string;
};

// @public
export function seekIsoBox<V extends IsoInt64 = number>(data: IsoBoxReadCursor<V>, path: readonly IsoBoxType[]): IsoBoxReadCursor<V> | null;

// @public
export function seekIsoBox<V extends IsoInt64 = number>(data: IsoBoxData, path: readonly IsoBoxType[], config?: IsoBoxReadConfig<V>): IsoBoxReadCursor<V> | null;

// @public
export function seekIsoBoxes<V extends IsoInt64 = number>(data: IsoBoxReadCursor<V>, path: readonly IsoBoxType[]): IsoBoxReadCursor<V>[];

// @public
export function seekIsoBoxes<V extends IsoInt64 = number>(data: IsoBoxData, path: readonly IsoBoxType[], config?: IsoBoxReadConfig<V>): IsoBoxReadCursor<V>[];

// @public
export type SegmentIndexBox<V extends IsoInt64 = number> = FullBox & {
    type: "sidx";
    referenceId: number;
    timescale: number;
    earliestPresentationTime: V;
    firstOffset: V;
    references: SegmentIndexReference[];
};

// @public
export type SegmentIndexReference = {
    subsegmentDuration: number;
    referenceType: number;
    referencedSize: number;
    startsWithSap: number;
    sapType: number;
    sapDeltaTime: number;
};

// @public
export type SegmentTypeBox = TypeBox<"styp">;

// @public
export type SoundMediaHeaderBox = FullBox & {
    type: "smhd";
    balance: number;
};

// @public
export type SubSampleInformationBox = (FullBox<0 | 1> & {
    type: "subs";
    entries: SubSampleInformationEntry[];
}) | (FullBox<2> & {
    type: "subs";
    isSize16Bits: number;
    isShortRef: number;
    entries: SubSampleInformationEntry<SubSampleInformationSubsampleV2>[];
});

// @public
export type SubSampleInformationEntry<S = SubSampleInformationSubsample> = {
    sampleDelta: number;
    subsamples: S[];
};

// @public
export type SubSampleInformationSubsample = {
    subsampleSize: number;
    subsamplePriority: number;
    discardable: number;
    codecSpecificParameters: number;
};

// @public
export type SubSampleInformationSubsampleV2 = {
    subsampleSize: number;
    referenceIdx: number;
    discardable?: undefined;
    cspLengthMinus1?: undefined;
    subsamplePriority?: undefined;
    codecSpecificParameters?: undefined;
} | ({
    subsampleSize: number;
    referenceIdx?: undefined;
} & SubSampleReferenceTableEntry);

// @public
export type SubSampleReferenceTableBox = FullBox & {
    type: "ssrt";
    isShortRef: number;
    entries: SubSampleReferenceTableEntry[];
};

// @public
export type SubSampleReferenceTableEntry = {
    discardable: number;
    cspLengthMinus1: number;
    subsamplePriority?: number;
    codecSpecificParameters?: number;
};

// @public
export type SubsegmentIndexBox = FullBox & {
    type: "ssix";
    subsegments: SubsegmentIndexSubsegment[];
};

// @public
export type SubsegmentIndexRange = {
    level: number;
    rangeSize: number;
};

// @public
export type SubsegmentIndexSubsegment = {
    ranges: SubsegmentIndexRange[];
};

// @public
export type SubtitleMediaHeaderBox = FullBox & {
    type: "sthd";
};

// @public
export type SubTrackBox<V extends IsoInt64 = number> = {
    type: "strk";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type SubTrackDefinitionBox<V extends IsoInt64 = number> = {
    type: "strd";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type SyncSampleBox = FullBox & {
    type: "stss";
    sampleNumber: number[];
};

// @public
export const TFHD_BASE_DATA_OFFSET_PRESENT = 1;

// @public
export const TFHD_DEFAULT_BASE_IS_MOOF = 131072;

// @public
export const TFHD_DEFAULT_SAMPLE_DURATION_PRESENT = 8;

// @public
export const TFHD_DEFAULT_SAMPLE_FLAGS_PRESENT = 32;

// @public
export const TFHD_DEFAULT_SAMPLE_SIZE_PRESENT = 16;

// @public
export const TFHD_DURATION_IS_EMPTY = 65536;

// @public
export const TFHD_SAMPLE_DESCRIPTION_INDEX_PRESENT = 2;

// @public
export type TimeToSampleBox = FullBox & {
    type: "stts";
    entries: TimeToSampleEntry[];
};

// @public
export type TimeToSampleEntry = {
    sampleCount: number;
    sampleDelta: number;
};

// @public
export const TKHD_TRACK_ENABLED = 1;

// @public
export const TKHD_TRACK_IN_MOVIE = 2;

// @public
export const TKHD_TRACK_IN_PREVIEW = 4;

// @public
export const TKHD_TRACK_SIZE_IS_ASPECT_RATIO = 8;

// @public
export type TrackBox<V extends IsoInt64 = number> = {
    type: "trak";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type TrackEncryptionBox = FullBox & {
    type: "tenc";
    defaultPerSampleIvSize: number;
    defaultKid: Uint8Array;
    defaultIsProtected: number;
    defaultCryptByteBlock?: number;
    defaultSkipByteBlock?: number;
    defaultConstantIv?: Uint8Array;
};

// @public
export type TrackExtendsBox = FullBox & {
    type: "trex";
    trackId: number;
    defaultSampleDescriptionIndex: number;
    defaultSampleDuration: number;
    defaultSampleSize: number;
    defaultSampleFlags: number;
};

// @public
export type TrackFragmentBaseMediaDecodeTimeBox<V extends IsoInt64 = number> = FullBox & {
    type: "tfdt";
    baseMediaDecodeTime: V;
};

// @public
export type TrackFragmentBox<V extends IsoInt64 = number> = {
    type: "traf";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type TrackFragmentHeaderBox<V extends IsoInt64 = number> = FullBox & {
    type: "tfhd";
    trackId: number;
    baseDataOffset?: V;
    sampleDescriptionIndex?: number;
    defaultSampleDuration?: number;
    defaultSampleSize?: number;
    defaultSampleFlags?: number;
};

// @public
export type TrackFragmentRandomAccessBox<V extends IsoInt64 = number> = FullBox & {
    type: "tfra";
    trackId: number;
    lengthSizeOfTrafNum: number;
    lengthSizeOfTrunNum: number;
    lengthSizeOfSampleNum: number;
    entries: TrackFragmentRandomAccessEntry<V>[];
};

// @public
export type TrackFragmentRandomAccessEntry<V extends IsoInt64 = number> = {
    time: V;
    moofOffset: V;
    trafNumber: number;
    trunNumber: number;
    sampleDelta: number;
};

// @public
export type TrackGroupBox<V extends IsoInt64 = number> = {
    type: "trgr";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type TrackHeaderBox<V extends IsoInt64 = number> = FullBox & {
    type: "tkhd";
    creationTime: V;
    modificationTime: V;
    trackId: number;
    duration: V;
    layer: number;
    alternateGroup: number;
    volume: number;
    matrix: [a: number, b: number, u: number, c: number, d: number, v: number, x: number, y: number, w: number];
    width: number;
    height: number;
};

// @public
export type TrackReferenceBox<V extends IsoInt64 = number> = {
    type: "tref";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type TrackRunBox = FullBox & {
    type: "trun";
    dataOffset?: number;
    firstSampleFlags?: number;
} & ({
    sampleCount?: undefined;
    samples: TrackRunSample[];
} | {
    sampleCount: number;
    samples?: undefined;
});

// @public
export type TrackRunSample = {
    sampleDuration?: number;
    sampleSize?: number;
    sampleFlags?: number;
    sampleCompositionTimeOffset?: number;
};

// @public
export type TrackRunSampleDefaults = {
    readonly defaultSampleDuration?: number;
    readonly defaultSampleSize?: number;
    readonly defaultSampleFlags?: number;
};

// @public
export type TrackRunTotals = {
    sampleCount: number;
    totalSampleDuration: number | undefined;
};

// @public
export function traverseIsoBoxes<T>(boxes: Iterable<T>, config?: TraverseIsoBoxesConfig): Generator<T>;

// @public
export type TraverseIsoBoxesConfig = {
    depthFirst?: boolean;
    maxDepth?: number;
};

// @public
export const TRUN_DATA_OFFSET_PRESENT = 1;

// @public
export const TRUN_FIRST_SAMPLE_FLAGS_PRESENT = 4;

// @public
export const TRUN_SAMPLE_COMPOSITION_TIME_OFFSETS_PRESENT = 2048;

// @public
export const TRUN_SAMPLE_DURATION_PRESENT = 256;

// @public
export const TRUN_SAMPLE_FLAGS_PRESENT = 1024;

// @public
export const TRUN_SAMPLE_SIZE_PRESENT = 512;

// @public
export type TypeBox<T extends "ftyp" | "styp"> = {
    type: T;
    majorBrand: string;
    minorVersion: number;
    compatibleBrands: string[];
};

// @public
export type UserDataBox<V extends IsoInt64 = number> = {
    type: "udta";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type VideoMediaHeaderBox = FullBox & {
    type: "vmhd";
    graphicsMode: number;
    opColor: [red: number, green: number, blue: number];
};

// @public
export type VisualSampleEntry<T extends IsoBoxType = VisualSampleEntryType, V extends IsoInt64 = number> = SampleEntry<T, V> & {
    preDefined1?: number;
    preDefined2?: number[];
    width: number;
    height: number;
    horizResolution: number;
    vertResolution: number;
    frameCount: number;
    compressorName: string;
    depth: number;
    preDefined3?: number;
};

// @public
export type VisualSampleEntryType = "avc1" | "avc2" | "avc3" | "avc4" | "hev1" | "hvc1" | "encv" | "av01" | "dav1" | "dva1" | "dvav" | "dvh1" | "dvhe" | "vp09";

// @public
export type WebVttConfigurationBox = {
    type: "vttC";
    config: string;
};

// @public
export type WebVttCueBox<V extends IsoInt64 = number> = {
    type: "vttc";
    boxes: ParsedIsoBox<V>[];
};

// @public
export type WebVttCueIdBox = {
    type: "iden";
    cueId: string;
};

// @public
export type WebVttCuePayloadBox = {
    type: "payl";
    cueText: string;
};

// @public
export type WebVttEmptySampleBox = {
    type: "vtte";
};

// @public
export type WebVttSettingsBox = {
    type: "sttg";
    settings: string;
};

// @public
export type WebVttSourceLabelBox = {
    type: "vlab";
    sourceLabel: string;
};

// @public
export function writeArdi(cursor: IsoBoxWriteCursor, box: AudioRenderingIndicationBox): void;

// @public
export function writeAudioSampleEntry<T extends IsoBoxType = AudioSampleEntryType>(cursor: IsoBoxWriteCursor, box: AudioSampleEntry<T, IsoInt64>): void;

// @public
export function writeAvc1(cursor: IsoBoxWriteCursor, box: VisualSampleEntry<"avc1", IsoInt64>): void;

// @public
export function writeAvc2(cursor: IsoBoxWriteCursor, box: VisualSampleEntry<"avc2", IsoInt64>): void;

// @public
export function writeAvc3(cursor: IsoBoxWriteCursor, box: VisualSampleEntry<"avc3", IsoInt64>): void;

// @public
export function writeAvc4(cursor: IsoBoxWriteCursor, box: VisualSampleEntry<"avc4", IsoInt64>): void;

// @public
export function writeAvcC(cursor: IsoBoxWriteCursor, box: AvcConfigurationBox): void;

// @public
export function writeBytes(cursor: IsoBoxWriteCursor, data: ArrayLike<number>): void;

// @public
export function writeChildBoxes(cursor: IsoBoxWriteCursor, boxes: Iterable<IsoBoxStreamable>): void;

// @public
export function writeCo64(cursor: IsoBoxWriteCursor, box: ChunkLargeOffsetBox<IsoInt64>): void;

// @public
export function writeCtts(cursor: IsoBoxWriteCursor, box: CompositionOffsetBox): void;

// @public
export function writeDinf(cursor: IsoBoxWriteCursor, box: DataInformationBox<IsoInt64>): void;

// @public
export function writeDref(cursor: IsoBoxWriteCursor, box: DataReferenceBox<IsoInt64>): void;

// @public
export function writeEdts(cursor: IsoBoxWriteCursor, box: EditBox<IsoInt64>): void;

// @public
export function writeElng(cursor: IsoBoxWriteCursor, box: ExtendedLanguageBox): void;

// @public
export function writeElst(cursor: IsoBoxWriteCursor, box: EditListBox<IsoInt64>): void;

// @public
export function writeEmsg(cursor: IsoBoxWriteCursor, box: EventMessageBox<IsoInt64>): void;

// @public
export function writeEnca(cursor: IsoBoxWriteCursor, box: AudioSampleEntry<"enca", IsoInt64>): void;

// @public
export function writeEncv(cursor: IsoBoxWriteCursor, box: VisualSampleEntry<"encv", IsoInt64>): void;

// @public
export function writeEsds(cursor: IsoBoxWriteCursor, box: EsdBox): void;

// @public
export function writeFourCc(cursor: IsoBoxWriteCursor, value: string): void;

// @public
export function writeFree(cursor: IsoBoxWriteCursor, box: FreeSpaceBox<"free">): void;

// @public
export function writeFrma(cursor: IsoBoxWriteCursor, box: OriginalFormatBox): void;

// @public
export function writeFtyp(cursor: IsoBoxWriteCursor, box: FileTypeBox): void;

// @public
export function writeGrpl(cursor: IsoBoxWriteCursor, box: GroupsListBox<IsoInt64>): void;

// @public
export function writeHdlr(cursor: IsoBoxWriteCursor, box: HandlerBox): void;

// @public
export function writeHev1(cursor: IsoBoxWriteCursor, box: VisualSampleEntry<"hev1", IsoInt64>): void;

// @public
export function writeHvc1(cursor: IsoBoxWriteCursor, box: VisualSampleEntry<"hvc1", IsoInt64>): void;

// @public
export function writeIden(cursor: IsoBoxWriteCursor, box: WebVttCueIdBox): void;

// @public
export function writeImda(cursor: IsoBoxWriteCursor, box: IdentifiedMediaDataBox): void;

// @public
export function writeInitSegment(init: InitSegment, config?: IsoBoxWriteConfig): Uint8Array<ArrayBuffer>;

// @public
export function writeInt16(cursor: IsoBoxWriteCursor, value: number): void;

// @public
export function writeInt32(cursor: IsoBoxWriteCursor, value: number): void;

// @public
export function writeInt8(cursor: IsoBoxWriteCursor, value: number): void;

// @public
export function writeIsoBox(box: IsoBoxStreamable, config?: IsoBoxWriteConfig): Uint8Array<ArrayBuffer>;

// @public
export function writeIsoBoxes(boxes: Iterable<IsoBoxStreamable>, config?: IsoBoxWriteConfig): Uint8Array<ArrayBuffer>;

// @public
export function writeKind(cursor: IsoBoxWriteCursor, box: KindBox): void;

// @public
export function writeLabl(cursor: IsoBoxWriteCursor, box: LabelBox): void;

// @public
export function writeLudt(cursor: IsoBoxWriteCursor, box: LoudnessBox<IsoInt64>): void;

// @public
export function writeMdat(cursor: IsoBoxWriteCursor, box: MediaDataBox): void;

// @public
export function writeMdhd(cursor: IsoBoxWriteCursor, box: MediaHeaderBox<IsoInt64>): void;

// @public
export function writeMdia(cursor: IsoBoxWriteCursor, box: MediaBox<IsoInt64>): void;

// @public
export function writeMediaSegment(segment: MediaSegment): Uint8Array<ArrayBuffer>;

// @public
export function writeMehd(cursor: IsoBoxWriteCursor, box: MovieExtendsHeaderBox<IsoInt64>): void;

// @public
export function writeMeta(cursor: IsoBoxWriteCursor, box: MetaBox<IsoInt64>): void;

// @public
export function writeMfhd(cursor: IsoBoxWriteCursor, box: MovieFragmentHeaderBox): void;

// @public
export function writeMfra(cursor: IsoBoxWriteCursor, box: MovieFragmentRandomAccessBox<IsoInt64>): void;

// @public
export function writeMfro(cursor: IsoBoxWriteCursor, box: MovieFragmentRandomAccessOffsetBox): void;

// @public
export function writeMinf(cursor: IsoBoxWriteCursor, box: MediaInformationBox<IsoInt64>): void;

// @public
export function writeMoof(cursor: IsoBoxWriteCursor, box: MovieFragmentBox<IsoInt64>): void;

// @public
export function writeMoov(cursor: IsoBoxWriteCursor, box: MovieBox<IsoInt64>): void;

// @public
export function writeMp4a(cursor: IsoBoxWriteCursor, box: AudioSampleEntry<"mp4a", IsoInt64>): void;

// @public
export function writeMvex(cursor: IsoBoxWriteCursor, box: MovieExtendsBox<IsoInt64>): void;

// @public
export function writeMvhd(cursor: IsoBoxWriteCursor, box: MovieHeaderBox<IsoInt64>): void;

// @public
export function writePasp(cursor: IsoBoxWriteCursor, box: PixelAspectRatioBox): void;

// @public
export function writePayl(cursor: IsoBoxWriteCursor, box: WebVttCuePayloadBox): void;

// @public
export function writePrft(cursor: IsoBoxWriteCursor, box: ProducerReferenceTimeBox<IsoInt64>): void;

// @public
export function writePrsl(cursor: IsoBoxWriteCursor, box: PreselectionGroupBox<IsoInt64>): void;

// @public
export function writePssh(cursor: IsoBoxWriteCursor, box: ProtectionSystemSpecificHeaderBox): void;

// @public
export function writeRinf(cursor: IsoBoxWriteCursor, box: RestrictedSchemeInfoBox<IsoInt64>): void;

// @public
export function writeSaio(cursor: IsoBoxWriteCursor, box: SampleAuxiliaryInformationOffsetsBox<IsoInt64>): void;

// @public
export function writeSaiz(cursor: IsoBoxWriteCursor, box: SampleAuxiliaryInformationSizesBox): void;

// @public
export function writeSchi(cursor: IsoBoxWriteCursor, box: SchemeInformationBox<IsoInt64>): void;

// @public
export function writeSchm(cursor: IsoBoxWriteCursor, box: SchemeTypeBox): void;

// @public
export function writeSdtp(cursor: IsoBoxWriteCursor, box: SampleDependencyTypeBox): void;

// @public
export function writeSenc(cursor: IsoBoxWriteCursor, box: SampleEncryptionBox): void;

// @public
export function writeSidx(cursor: IsoBoxWriteCursor, box: SegmentIndexBox<IsoInt64>): void;

// @public
export function writeSinf(cursor: IsoBoxWriteCursor, box: ProtectionSchemeInfoBox<IsoInt64>): void;

// @public
export function writeSkip(cursor: IsoBoxWriteCursor, box: FreeSpaceBox<"skip">): void;

// @public
export function writeSmhd(cursor: IsoBoxWriteCursor, box: SoundMediaHeaderBox): void;

// @public
export function writeSsix(cursor: IsoBoxWriteCursor, box: SubsegmentIndexBox): void;

// @public
export function writeSsrt(cursor: IsoBoxWriteCursor, box: SubSampleReferenceTableBox): void;

// @public
export function writeStbl(cursor: IsoBoxWriteCursor, box: SampleTableBox<IsoInt64>): void;

// @public
export function writeStco(cursor: IsoBoxWriteCursor, box: ChunkOffsetBox): void;

// @public
export function writeSthd(cursor: IsoBoxWriteCursor, box: SubtitleMediaHeaderBox): void;

// @public
export function writeStrd(cursor: IsoBoxWriteCursor, box: SubTrackDefinitionBox<IsoInt64>): void;

// @public
export function writeStrk(cursor: IsoBoxWriteCursor, box: SubTrackBox<IsoInt64>): void;

// @public
export function writeStsc(cursor: IsoBoxWriteCursor, box: SampleToChunkBox): void;

// @public
export function writeStsd(cursor: IsoBoxWriteCursor, box: SampleDescriptionBox<IsoInt64>): void;

// @public
export function writeStss(cursor: IsoBoxWriteCursor, box: SyncSampleBox): void;

// @public
export function writeStsz(cursor: IsoBoxWriteCursor, box: SampleSizeBox): void;

// @public
export function writeSttg(cursor: IsoBoxWriteCursor, box: WebVttSettingsBox): void;

// @public
export function writeStts(cursor: IsoBoxWriteCursor, box: TimeToSampleBox): void;

// @public
export function writeStyp(cursor: IsoBoxWriteCursor, box: SegmentTypeBox): void;

// @public
export function writeStz2(cursor: IsoBoxWriteCursor, box: CompactSampleSizeBox): void;

// @public
export function writeSubs(cursor: IsoBoxWriteCursor, box: SubSampleInformationBox): void;

// @public
export function writeTemplate16(cursor: IsoBoxWriteCursor, value: number): void;

// @public
export function writeTemplate32(cursor: IsoBoxWriteCursor, value: number): void;

// @public
export function writeTenc(cursor: IsoBoxWriteCursor, box: TrackEncryptionBox): void;

// @public
export function writeTerminatedUtf8(cursor: IsoBoxWriteCursor, value: string): void;

// @public
export function writeTfdt(cursor: IsoBoxWriteCursor, box: TrackFragmentBaseMediaDecodeTimeBox<IsoInt64>): void;

// @public
export function writeTfhd(cursor: IsoBoxWriteCursor, box: TrackFragmentHeaderBox<IsoInt64>): void;

// @public
export function writeTfra(cursor: IsoBoxWriteCursor, box: TrackFragmentRandomAccessBox<IsoInt64>): void;

// @public
export function writeTkhd(cursor: IsoBoxWriteCursor, box: TrackHeaderBox<IsoInt64>): void;

// @public
export function writeTraf(cursor: IsoBoxWriteCursor, box: TrackFragmentBox<IsoInt64>): void;

// @public
export function writeTrak(cursor: IsoBoxWriteCursor, box: TrackBox<IsoInt64>): void;

// @public
export function writeTref(cursor: IsoBoxWriteCursor, box: TrackReferenceBox<IsoInt64>): void;

// @public
export function writeTrex(cursor: IsoBoxWriteCursor, box: TrackExtendsBox): void;

// @public
export function writeTrgr(cursor: IsoBoxWriteCursor, box: TrackGroupBox<IsoInt64>): void;

// @public
export function writeTrun(cursor: IsoBoxWriteCursor, box: TrackRunBox): void;

// @public
export function writeUdta(cursor: IsoBoxWriteCursor, box: UserDataBox<IsoInt64>): void;

// @public
export function writeUint16(cursor: IsoBoxWriteCursor, value: number): void;

// @public
export function writeUint24(cursor: IsoBoxWriteCursor, value: number): void;

// @public
export function writeUint32(cursor: IsoBoxWriteCursor, value: number): void;

// @public
export function writeUint64(cursor: IsoBoxWriteCursor, value: bigint): void;

// @public
export function writeUint8(cursor: IsoBoxWriteCursor, value: number): void;

// @public
export function writeUrl(cursor: IsoBoxWriteCursor, box: DataEntryUrlBox): void;

// @public
export function writeUrn(cursor: IsoBoxWriteCursor, box: DataEntryUrnBox): void;

// @public
export function writeUtf8(cursor: IsoBoxWriteCursor, value: string): void;

// @public
export function writeVisualSampleEntry<T extends IsoBoxType = VisualSampleEntryType>(cursor: IsoBoxWriteCursor, box: VisualSampleEntry<T, IsoInt64>): void;

// @public
export function writeVlab(cursor: IsoBoxWriteCursor, box: WebVttSourceLabelBox): void;

// @public
export function writeVmhd(cursor: IsoBoxWriteCursor, box: VideoMediaHeaderBox): void;

// @public
export function writeVttC(cursor: IsoBoxWriteCursor, box: WebVttConfigurationBox): void;

// @public
export function writeVttc(cursor: IsoBoxWriteCursor, box: WebVttCueBox<IsoInt64>): void;

// @public
export function writeVtte(cursor: IsoBoxWriteCursor, _box: WebVttEmptySampleBox): void;

// @public
export function writeWideInt(cursor: IsoBoxWriteCursor, value: number | bigint, size: 4 | 8): void;

// @public
export function writeWideUint(cursor: IsoBoxWriteCursor, value: number | bigint, size: 4 | 8): void;

// (No @packageDocumentation comment for this package)

```
