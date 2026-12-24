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

A write omits the bytes of a source box that the reader stops before. See [Incomplete boxes](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#incomplete-boxes).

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

A minor release can add a writer to the default configuration. See [Changes in a minor release](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#changes-in-a-minor-release).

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

To write a complete init segment, use `writeInitSegment`. See [Writing segments](https://cml.svta.org/llms/iso-bmff/docs/writing-segments.md).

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

To write a complete media segment from encrypted samples, use `writeMediaSegment`. See [Writing a protected track](https://cml.svta.org/llms/iso-bmff/docs/writing-segments.md#writing-a-protected-track). This section adds the boxes to a fragment that your code changes.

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

The `writers` map takes a writer under a key of `IsoBoxMap`. For a box type that the package does not name, add the type to `IsoCustomBoxMap` first. The write functions then check a box of that type, and `readIsoBoxes` has that box type too. A minor release can add a box type to `IsoBoxMap`. See [Changes in a minor release](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#changes-in-a-minor-release).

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

A `uuid` box has one key in the `writers` map for all user types. `createUuidWriter` creates the writer of that key from a map of user types. The writer selects a writer by the `userType` field of the box. It writes the header and the 16 bytes of `usertype`, then calls the writer of the user type, then writes the size. The writer of a user type writes only the fields after `usertype`. Declare each user type in `IsoCustomUuidBoxMap`, as [Reading `uuid` boxes](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#reading-uuid-boxes) shows:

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

The built-in writers take each 64-bit field as a `number` or as a `bigint`. A `number` holds integers up to 2^53 - 1 exactly, and a `bigint` holds the exact value. The guide [Reading 64-bit fields](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#reading-64-bit-fields) lists the fields.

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

A writer also throws a `RangeError` for a `number` that is not an integer of the field range. One value is an exception: in an unsigned 64-bit field, the `number` 2^64 writes all bits set. The default reader returns 2^64 for a field with all bits set, so a read and then a write keep that field. ISO/IEC 14496-12 uses that value for a duration that cannot be determined. See [Reporting a rounded value](https://cml.svta.org/llms/iso-bmff/docs/reading-boxes.md#reporting-a-rounded-value) for the read of that value.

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
