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

A writer builds a container or a sample entry from the child boxes of the box object. A write therefore omits those bytes. The written box is shorter than the source box by those bytes. If the `moov` box precedes the `mdat` box, the chunk offsets of the written file then address other bytes. The `parentSize` field of an `mfro` box has the same limit. See [Writing a changed `mfra` box](https://cml.svta.org/llms/iso-bmff/docs/writing-boxes.md#writing-a-changed-mfra-box). A write of a box object also omits the `largesize` field of the source box. See [Writing a source box with a `largesize` field](https://cml.svta.org/llms/iso-bmff/docs/writing-boxes.md#writing-a-source-box-with-a-largesize-field).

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

The built-in writers write a `bigint` field with the exact value. See [Writing 64-bit fields](https://cml.svta.org/llms/iso-bmff/docs/writing-boxes.md#writing-64-bit-fields).

## Changes in a minor release

A minor release of the package can make two changes that affect existing code:

- **A new default reader or writer.** `createDefaultReaderConfig` can get a reader for a box type that had none. A box of that type was a raw box before, and it is a parsed box after. `createDefaultWriterConfig` gets the writer in the same release. If your code needs a fixed set of readers, pass a `readers` map of your own. See [Using specific readers](#using-specific-readers).
- **A new box type in `IsoBoxMap`.** If your program declares that box type in `IsoCustomBoxMap`, your declaration still compiles. The key of `IsoBoxMap` then requires the fields of both types. For a type that differs from the box type of the package, the compiler reports two uses. The first use is your reader under the key. The second use is a box object of your type. With the reader of the package, a read of one of your fields after `isIsoBoxType` compiles and returns `undefined`. Delete your declaration. Your reader and your writer can remain under the key if they use the box type of the package.

The changelog of each release lists the new readers, writers, and box types.
