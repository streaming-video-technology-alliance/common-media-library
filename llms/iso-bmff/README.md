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

- [Reading boxes](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md) - Read ISO BMFF boxes from a buffer
- [Writing boxes](https://cml.svta.org/llms/iso-bmff/docs/writing-boxes.md) - Write boxes to a byte array or a stream
- [Writing segments](https://cml.svta.org/llms/iso-bmff/docs/writing-segments.md) - Write the init segment and the media segments of fragmented MP4
- [Utilities](https://cml.svta.org/llms/iso-bmff/docs/utilities.md) - Traverse boxes and type guards
- [Migrating to version 2](https://cml.svta.org/llms/iso-bmff/docs/migrating-to-v2.md) - Update code from version 1 to version 2.0.0
- [Migrating to version 3](https://cml.svta.org/llms/iso-bmff/docs/migrating-to-v3.md) - Update code from version 2 to version 3.0.0
