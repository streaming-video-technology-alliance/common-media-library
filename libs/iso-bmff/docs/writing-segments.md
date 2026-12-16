---
title: Writing Segments
description: Write an initialization segment and a media segment for one track
---

# Writing Segments

Two functions write the segments of one track:

- `writeInitSegment` writes an initialization segment: an `ftyp` box, then a `moov` box with one `trak` box.
- `writeMediaSegment` writes a media segment: a `moof` box, then an `mdat` box, from a list of samples.

Each function returns a `Uint8Array<ArrayBuffer>` that owns its buffer. `byteOffset` is 0, and `byteLength` is the length of the buffer. The result shares no memory with the input. A caller in a Worker can transfer the buffer. Neither function keeps state, and neither function changes its input.

Each function writes a fixed tree of boxes. To write another tree, call `writeIsoBoxes` with your own boxes. See [Writing boxes](writing-boxes.md).

## Writing an initialization segment

Pass one track and the writers of its sample entry. This example writes a video track:

```typescript
import { writeAvc1, writeAvcC, writeInitSegment, type AvcConfigurationBox } from "@svta/cml-iso-bmff";

const avcC: AvcConfigurationBox = {
	type: "avcC",
	configurationVersion: 1,
	avcProfileIndication: 77,
	profileCompatibility: 0,
	avcLevelIndication: 31,
	lengthSizeMinusOne: 3,
	sequenceParameterSets: [sps],
	pictureParameterSets: [pps],
};

const init = writeInitSegment(
	{
		trackId: 1,
		timescale: 90000,
		handlerType: "vide",
		sampleEntry: {
			type: "avc1",
			dataReferenceIndex: 1,
			width: 1280,
			height: 720,
			horizResolution: 72,
			vertResolution: 72,
			frameCount: 1,
			compressorName: "",
			depth: 24,
			boxes: [avcC],
		},
	},
	{ writers: { avc1: writeAvc1, avcC: writeAvcC } },
);

sourceBuffer.appendBuffer(init);
```

This example writes an audio track:

```typescript
import { writeEsds, writeInitSegment, writeMp4a, type EsdBox } from "@svta/cml-iso-bmff";

const esds: EsdBox = {
	type: "esds",
	version: 0,
	flags: 0,
	esId: 1,
	streamPriority: 0,
	objectTypeIndication: 0x40,
	streamType: 5,
	bufferSizeDb: 0,
	maxBitrate: 0,
	avgBitrate: 0,
	// The AudioSpecificConfig of AAC-LC with 48 kHz and 2 channels
	decoderSpecificInfo: new Uint8Array([0x11, 0x90]),
};

const init = writeInitSegment(
	{
		trackId: 1,
		timescale: 48000,
		handlerType: "soun",
		sampleEntry: {
			type: "mp4a",
			dataReferenceIndex: 1,
			channelCount: 2,
			sampleSize: 16,
			sampleRate: 48000,
			boxes: [esds],
		},
	},
	{ writers: { mp4a: writeMp4a, esds: writeEsds } },
);
```

`writeInitSegment` writes every other box of the tree. The `writers` map needs only the writer of the sample entry and the writers of its child boxes. If the map has no writer for one of these boxes, the function throws the `Error` of `writeChildBoxes`.

A sample entry or a child box can be a raw box. The function copies a raw box and needs no writer for that box. The function does not test that a raw sample entry matches `handlerType`.

The table shows the values of the boxes:

| Box | Values |
|---|---|
| `ftyp` | `majorBrand`, `minor_version` 0, and `compatibleBrands` |
| `mvhd` | Version 0. The `timescale` of the track. `duration` is 0. `next_track_ID` is `trackId` + 1. |
| `tkhd` | Version 0. The flags are 0x000007. `duration` is 0. `volume` is 1 for audio and 0 for video. |
| `mdhd` | Version 0. The `timescale` of the track. `duration` is 0. `language` is `und`. |
| `hdlr` | `handler_type` is `handlerType`. `name` is an empty string. |
| `vmhd` or `smhd` | The default values of ISO/IEC 14496-12. `handlerType` selects the box. |
| `dref` | One `url ` box with the flags 0x000001 |
| `stsd` | The sample entry |
| `stts`, `stsc`, `stsz`, `stco` | No entry |
| `trex` | `default_sample_description_index` is 1. The other default values are 0. |
| `pssh` | The boxes of `pssh`, after the `mvex` box |

The `moov` box has no sample, so the three `duration` fields are 0. CMAF gives the same value. The track has no input for a duration. `creation_time` and `modification_time` of the `mvhd`, `tkhd`, and `mdhd` boxes are also 0.

For a video track, the `width` and the `height` of the `tkhd` box come from the sample entry. Pass `width` and `height` on the track for other values. For a raw sample entry, the default is 0.

### Brands

The default brand of the `ftyp` box is `iso6`. The default of `compatibleBrands` is a list with the major brand. Pass `majorBrand` and `compatibleBrands` for other brands. The function writes your `compatibleBrands` list as it is, also if the list has no major brand. Clause 4.3 of ISO/IEC 14496-12 recommends the major brand in the list. To mark the output as a CMAF track, add `cmfc` or `cmf2` to `compatibleBrands`.

`writeInitSegment` throws a `RangeError` for the brands `isom`, `avc1`, `iso2`, `iso3`, and `iso4`. `writeMediaSegment` sets the `default-base-is-moof` flag, and clause 8.8.7.1 of ISO/IEC 14496-12 forbids that flag with these five brands.

### Protected tracks

For a protected track, pass the `pssh` boxes in `pssh`. The function writes the boxes at the end of the `moov` box, in order. A raw `pssh` box needs no writer. For a box object, add `writePssh` to the `writers` map:

```typescript
import { writeInitSegment, writeMp4a } from "@svta/cml-iso-bmff";

const init = writeInitSegment(
	{
		trackId: 1,
		timescale: 48000,
		handlerType: "soun",
		sampleEntry: {
			type: "mp4a",
			dataReferenceIndex: 1,
			channelCount: 2,
			sampleSize: 16,
			sampleRate: 48000,
			boxes: [],
		},
		pssh: [{ type: "pssh", bytes: psshBytes }],
	},
	{ writers: { mp4a: writeMp4a } },
);
```

The function does not test that a raw box of `pssh` is a `pssh` box.

## Writing a media segment

A sample has a duration, flags, and data. `sampleCompositionTimeOffset` is the composition time minus the decode time. The value can be negative, and the default is 0:

```typescript
import { encodeSampleFlags, writeMediaSegment } from "@svta/cml-iso-bmff";

const media = writeMediaSegment({
	trackId: 1,
	sequenceNumber: 1,
	baseMediaDecodeTime: 900000,
	nalUnitLengthSize: 4,
	samples: [
		{
			sampleDuration: 3000,
			sampleFlags: encodeSampleFlags({ sampleDependsOn: 2 }),
			data: keyFrame,
		},
		{
			sampleDuration: 3000,
			sampleFlags: encodeSampleFlags({ sampleDependsOn: 1, sampleIsNonSyncSample: 1 }),
			sampleCompositionTimeOffset: 3000,
			data: nextFrame,
		},
	],
});

sourceBuffer.appendBuffer(media);
```

`sampleFlags` is required. The value 0 marks a sync sample, so a video track must pass the flags of each frame. `encodeSampleFlags` returns the number.

`data` is one byte array or a list of byte arrays. The function copies each byte array one time, into the `mdat` box. With `nalUnitLengthSize`, the function writes the length of each byte array before that byte array. A demuxer can then pass each NAL unit as a view of its input. For audio, pass each frame as `data` and omit `nalUnitLengthSize`:

```typescript
import { writeMediaSegment } from "@svta/cml-iso-bmff";

const media = writeMediaSegment({
	trackId: 1,
	sequenceNumber: 1,
	baseMediaDecodeTime: 480000,
	samples: audioFrames.map((data) => ({ sampleDuration: 1024, sampleFlags: 0, data })),
});
```

The function keeps no state. Pass `sequenceNumber` and `baseMediaDecodeTime` for each media segment.

### The boxes of a media segment

The `moof` box has an `mfhd` box and one `traf` box. The `traf` box has a `tfhd` box, a `tfdt` box of version 1, and one `trun` box of version 1. The `tfhd` box has the flag `default-base-is-moof`. The function writes no `sdtp` box.

The table shows the box that has each value of a sample:

| Value | `tfhd` box | `trun` box |
|---|---|---|
| Duration | `default_sample_duration`, if every sample has the same duration | `sample_duration` of each sample, in every other case |
| Size | `default_sample_size`, if every sample has the same size | `sample_size` of each sample, in every other case |
| Flags | `default_sample_flags`, if every sample has the same flags, or only the first sample differs | `first_sample_flags`, if only the first sample differs. `sample_flags` of each sample, in every other case. |
| Composition time offset | Never | The signed `sample_composition_time_offset` of each sample, if one sample has an offset other than 0 |

The size of a sample is the total length of its byte arrays. With `nalUnitLengthSize`, the size also includes one length field for each byte array.

An empty `samples` list is valid. The `tfhd` box then has no default value, the `trun` box has `sample_count` 0, and the `mdat` box has no payload.

The function calculates the size of the result before the write. The result is one allocation. The `moof` box has `88 + 4 * d + 4 * f + 4 * n * samples.length` bytes:

- `d` is the number of default values in the `tfhd` box.
- `f` is 1 if the `trun` box has `first_sample_flags`, and 0 if it does not.
- `n` is the number of fields for each sample in the `trun` box.

### Errors

`writeMediaSegment` throws a `RangeError` in these cases:

- `trackId` is not an integer from 1 to 2^32 - 1. Clause 8.2.2.3 of ISO/IEC 14496-12 does not allow the `track_ID` 0.
- `sequenceNumber` is not an integer from 0 to 2^32 - 1.
- `baseMediaDecodeTime` is not an integer from 0 to 2^53 - 1.
- `nalUnitLengthSize` is not 1, 2, 4, or `undefined`.
- A value of a sample does not fit its field, such as a `sampleDuration` above 2^32 - 1.
- With `nalUnitLengthSize`, a byte array is too long for the length field.
- The `mdat` box has more than 2^32 - 1 bytes. The function does not write `largesize`.

The function checks `trackId`, `sequenceNumber`, `baseMediaDecodeTime`, and `nalUnitLengthSize` before it allocates the result. It checks the values of a sample during the write.

`writeInitSegment` throws a `RangeError` for a `trackId` outside 1 to 2^32 - 2, for a `timescale` outside 1 to 2^32 - 1, and for a `handlerType` other than `vide` and `soun`.

## Runtime requirements

`writeInitSegment` needs `TextEncoder`, as `writeHdlr` does. Neither function calls `BigInt`. Every 64-bit value is a `number`.
