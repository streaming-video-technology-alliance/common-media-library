---
title: Writing Segments
description: Write the initialization segment and the media segments of fragmented MP4
---

# Writing Segments

Two functions write fragmented MP4 from encoded samples, such as the output of a demuxer:

- `writeInitSegment` writes an initialization segment: an `ftyp` box, then a `moov` box with one `trak` box for each track.
- `writeMediaSegment` writes a media segment for one track: a `moof` box, then an `mdat` box.

Each function returns a `Uint8Array<ArrayBuffer>` that owns its buffer. The result shares no memory with the input, so a Worker can transfer the buffer. Neither function keeps state, and neither function changes its input.

Each function writes a fixed tree of boxes. To write another tree, call `writeIsoBoxes` with your own boxes. See [Writing boxes](https://cml.svta.org/llms/iso-bmff/docs/writing-boxes.md).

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
