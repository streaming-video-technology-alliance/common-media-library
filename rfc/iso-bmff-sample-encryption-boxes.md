---
status: draft
---

# RFC: Readers and writers for the `saio`, `saiz`, and `senc` boxes

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-23 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | Yes, in release 3.0.0, for code that reads the raw boxes of a default configuration. See [Compatibility](#compatibility). |
| **Issue** | [#830](https://github.com/streaming-video-technology-alliance/common-media-library/issues/830) |

## Summary

The package gets a reader, a writer, and a type for each of three boxes of an encrypted fragment: `saio`, `saiz`, and `senc`.

The `senc` box does not contain the size of its initialization vectors. So `readSenc` returns the samples as bytes. Two more functions convert those bytes:

- `decodeSencSamples` returns the samples of a `senc` box. The caller passes the size.
- `encodeSencSamples` creates a `senc` box from a list of samples.

```ts
import { decodeSencSamples, readSenc, readTenc, seekIsoBox } from '@svta/cml-iso-bmff'

declare const tencBytes: Uint8Array
declare const segment: Uint8Array

const tencCursor = seekIsoBox(tencBytes, ['tenc'])
const sencCursor = seekIsoBox(segment, ['moof', 'traf', 'senc'])
const tenc = tencCursor && readTenc(tencCursor)
const senc = sencCursor && readSenc(sencCursor)

if (tenc && senc) {
	for (const sample of decodeSencSamples(senc, tenc.defaultPerSampleIvSize)) {
		const iv = sample.initializationVector ?? tenc.defaultConstantIv
		console.log(iv, sample.subsamples)
	}
}
```

## Motivation

The package reads and writes the other boxes of an encrypted track: `sinf`, `frma`, `schm`, `schi`, `tenc`, and `pssh`. A caller that reads or writes an encrypted fragment needs its own code for the three boxes of this RFC.

Four players have such code:

| Player | File | Use |
|---|---|---|
| dash.js | `src/mss/MssFragmentMoofProcessor.js`, in [PR 5326](https://github.com/Dash-Industry-Forum/dash.js/pull/5326) | Reads `saio`. Writes the three boxes. |
| moq-playa | `packages/locmaf/src/cmaf-chunk.ts` and `reconstruct.ts` | Reads `senc`. Writes the three boxes. |
| Shaka Player | `lib/util/mp4_box_parsers.js` | Reads `senc`. |
| hls.js | `src/utils/mp4-tools.ts` | Changes the bytes of the three boxes in place. |

dash.js and moq-playa are the planned callers. PR 5326 already uses this package. Shaka Player and hls.js are evidence of the need, not planned callers.

A caller can add the boxes with `IsoCustomBoxMap` today. Each caller then writes the same three layouts again.

## Guide-level explanation

### Read the samples

`tenc.defaultPerSampleIvSize` is the size for every sample of the track, unless a `seig` sample group gives another size. The example in the summary shows the call.

The two fields of a sample can be `undefined`:

- `initializationVector` is `undefined` if the size is 0. The track then has a constant initialization vector in the `tenc` box.
- `subsamples` is `undefined` if the box has no subsample lists. The full sample is then protected.

### Write the three boxes

The `saiz` box has the number of bytes of each sample in the `senc` box. The `saio` box has the position of the first sample. The position is known after the first write of the `moof` box:

```ts
import {
	createDefaultWriterConfig,
	encodeSencSamples,
	type MovieFragmentBox,
	type SampleAuxiliaryInformationOffsetsBox,
	type SampleAuxiliaryInformationSizesBox,
	type SampleEncryptionSample,
	seekIsoBox,
	type TrackFragmentBox,
	writeIsoBox,
} from '@svta/cml-iso-bmff'

declare const moof: MovieFragmentBox
declare const traf: TrackFragmentBox
declare const samples: SampleEncryptionSample[]

const saiz: SampleAuxiliaryInformationSizesBox = {
	type: 'saiz',
	version: 0,
	flags: 0,
	defaultSampleInfoSize: 0,
	sampleInfoSize: samples.map(
		({ initializationVector, subsamples }) =>
			(initializationVector?.length ?? 0) + (subsamples ? 2 + 6 * subsamples.length : 0),
	),
}
const saio: SampleAuxiliaryInformationOffsetsBox = {
	type: 'saio',
	version: 0,
	flags: 0,
	offset: [0],
}

traf.boxes.push(saiz, saio, encodeSencSamples(samples))

const config = createDefaultWriterConfig()
const senc = seekIsoBox(writeIsoBox(moof, config), ['moof', 'traf', 'senc'])

if (senc) {
	// 16 is the size of the box header, the version, the flags, and sample_count.
	saio.offset[0] = senc.start + 16
}

export const bytes = writeIsoBox(moof, config)
```

The offset is correct for a `tfhd` box with the `default-base-is-moof` flag. The example does not change `dataOffset` of the `trun` box. The caller must set that field too, because the `moof` box is now larger.

## Reference-level explanation

### Exports

| Export | Kind |
|---|---|
| `readSaio`, `readSaiz`, `readSenc` | Box reader |
| `writeSaio`, `writeSaiz`, `writeSenc` | Box writer |
| `decodeSencSamples`, `encodeSencSamples` | Function |
| `SampleAuxiliaryInformationOffsetsBox`, `SampleAuxiliaryInformationSizesBox`, `SampleEncryptionBox` | Box type |
| `SampleEncryptionSample`, `SampleEncryptionSubsample` | Type |

`IsoBuiltInBoxMap` gets the keys `saio`, `saiz`, and `senc`.

### Types

```ts
import type { FullBox, IsoInt64 } from '@svta/cml-iso-bmff'

type SampleAuxiliaryInformationOffsetsBox<V extends IsoInt64 = number> = FullBox & {
	type: 'saio'
	auxInfoType?: string
	auxInfoTypeParameter?: number
	offset: V[]
}

type SampleAuxiliaryInformationSizesBox = FullBox & {
	type: 'saiz'
	auxInfoType?: string
	auxInfoTypeParameter?: number
	defaultSampleInfoSize: number
} & (
		| { sampleCount?: undefined; sampleInfoSize: number[] }
		| { sampleCount: number; sampleInfoSize?: undefined }
	)

type SampleEncryptionBox = FullBox & {
	type: 'senc'
	sampleCount: number
	data: Uint8Array
}

type SampleEncryptionSample = {
	initializationVector?: Uint8Array
	subsamples?: SampleEncryptionSubsample[]
}

type SampleEncryptionSubsample = {
	bytesOfClearData: number
	bytesOfProtectedData: number
}
```

The field names are the names of the specifications. `auxInfoType` is a four-character code, as `schemeType` of the `schm` box is. A missing `aux_info_type` of protected content means the scheme type of the track.

The [cursor RFC](iso-bmff-cursor-api.md) lists the count fields of `saiz`, `saio`, and `senc`. This RFC follows the list for `saiz` and `saio`. For `senc`, it replaces the `samples` field of that list with `sampleCount` and `data`.

### `saio`

The source is clause 8.7.9 of ISO/IEC 14496-12:2026.

1. The fields `auxInfoType` and `auxInfoTypeParameter` exist only if `flags` has bit 0x000001. The writer throws a `RangeError` if the bit is set and a field is missing.
2. An offset has 32 bits in version 0 and 64 bits in version 1.
3. With the `int64` option, each offset has the type that the option returns. This rule is the rule of every other field that has 64 bits in one version.
4. `readSaio` returns `undefined` for a version above 1, as `readSidx` does. The box is then a raw box.

### `saiz`

The source is clause 8.7.8 of ISO/IEC 14496-12:2026.

1. Rule 1 of `saio` applies.
2. A size has 8 bits in version 0, 16 bits in version 1, and 32 bits in version 2. The writer does not select the version. It throws a `RangeError` for a size that does not fit.
3. If `defaultSampleInfoSize` is 0, the box has `sampleInfoSize`. In every other case, the box has `sampleCount`. The type is the same union as the type of `stsz`.
4. `readSaiz` returns `undefined` for a version above 2.

### `senc`

The source is clause 7.2 of ISO/IEC 23001-7:2016.

1. `data` contains every byte after `sample_count`. The reader returns a view of the input and copies no bytes.
2. `readSenc` returns `undefined` for a version other than 0. GPAC reads version 1 with a different layout, for samples with more than one key.
3. `readSenc` returns `undefined` for a box with flag 0x000001. PIFF 1.1 defines that flag for its `uuid` form of the box. The box then has three more fields before `sample_count`. ISO/IEC 23001-7:2016 does not define the flag.
4. `writeSenc` does not compare `sampleCount` with `data`.

### `decodeSencSamples(box, perSampleIvSize)`

1. The function throws a `RangeError` if `perSampleIvSize` is not 0, 8, or 16. The specification has no other value.
2. The function throws a `RangeError` if the samples do not end at the last byte of `data`. A wrong size then gives an error in most cases, not wrong samples.
3. Each `initializationVector` is a view of `data`.
4. If flag 0x000002 is set, every sample has a `subsamples` array. The array can be empty.
5. The size applies to every sample of the box. A box whose samples have two sizes is out of scope. Such a box needs a `seig` sample group, and the package does not read sample groups.
6. A sample can have 0 bytes: a size of 0, and no subsample lists. The size of the box then sets no limit on `sampleCount`. The TSDoc states this fact, as the TSDoc of `resolveTrunSamples` does. One test file of Shaka Player has such a box with 281 samples.

### `encodeSencSamples(samples)`

1. The function returns a complete box of version 0 with the correct `flags`, `sampleCount`, and `data`.
2. If a sample has `subsamples`, the box has flag 0x000002. A sample with no `subsamples` then gets an empty list.
3. The function throws a `RangeError` if two initialization vectors have different sizes, or a size is not 0, 8, or 16.
4. The function throws a `RangeError` for a value that does not fit its field.

### Default configurations

`createDefaultReaderConfig` and `createDefaultWriterConfig` get the three readers and the three writers. [Costs](#costs) has the sizes. `decodeSencSamples` and `encodeSencSamples` are not part of a configuration.

### Compatibility

- A default configuration returned a raw box for the three types. It now returns a box with fields. Code that reads `bytes` of such a box breaks. Release 3.0.0 has this change.
- A program that declares one of the three types in `IsoCustomBoxMap` can get a compile error. The guide [Changes in a minor release](../libs/iso-bmff/docs/reading-boxes.md#changes-in-a-minor-release) has the migration.

### Prototype

A prototype implements this RFC. The prototype is not part of the RFC. It read 17 encrypted files: 14 test files of Shaka Player and 3 of moq-playa. The files have 26 `senc` boxes, 25 `saiz` boxes, and 25 `saio` boxes.

- In each file, `encodeSencSamples` returned the `data` and the `flags` that `decodeSencSamples` read.
- For each `senc` box, exactly one of the sizes 0, 8, and 16 decoded with no error.
- Each `saiz` box has the sizes of the decoded samples. Each `saio` box has the position of the first sample.
- 16 of the 17 files have the same bytes after a read and a write with the default configurations. The other file also differs with the current release candidate.

### Costs

Sizes in bytes, in a bundle with `@svta/cml-utils`:

| Export | Minified before | Minified after | gzip before | gzip after |
|---|---|---|---|---|
| `createDefaultReaderConfig` | 15,692 | 16,443 | 5,351 | 5,544 |
| `createDefaultWriterConfig` | 15,907 | 16,512 | 5,175 | 5,318 |
| `readIsoBoxes` | 2,037 | 2,037 | 1,109 | 1,109 |
| `readSaio`, `readSaiz`, `readSenc`, `decodeSencSamples` | | 2,329 | | 1,124 |
| `writeSaio`, `writeSaiz`, `writeSenc`, `encodeSencSamples` | | 3,937 | | 1,656 |

Median time in microseconds, in Node.js 24 on an Apple computer, for two test files of Shaka Player:

| Operation | Video, 192 samples | Audio, 469 samples |
|---|---|---|
| `readIsoBoxes`, before | 2.3 | 3.2 |
| `readIsoBoxes`, after | 2.8 | 3.0 |
| `decodeSencSamples` | 9.6 | 15.4 |
| `encodeSencSamples` | 4.9 | 10.3 |

No measurement on a TV exists.

## Drawbacks

- **A read of the samples has two steps.** The reader alone does not return the initialization vectors.
- **The default configurations grow.** Every caller of a default configuration gets the code, also with no encrypted content.
- **`sampleCount` and `data` can disagree.** A caller that writes `data` with its own code must set the correct count.
- **The current edition is not read.** The current edition of ISO/IEC 23001-7 is the fourth, from 2023. The author has the 2016 edition only. Question 5 of [Unresolved questions](#unresolved-questions) has the open check.

## Rationale and alternatives

### Why `readSenc` does not split the samples

A box reader gets the cursor and the box type. Neither has the size of the initialization vector. The size is in the `moov` box, and a media segment usually has no `moov` box.

`resolveTrunSamples` has the same design. It takes a `trun` box and the defaults from other boxes. Shaka Packager also keeps the bytes of the `senc` box if the size is unknown, and parses them later.

The design has three more results:

- `readSenc` fits in the default configurations.
- A read and a write keep the bytes, also if the caller does not know the size.
- A caller that does not need the samples does not pay for them.

| Alternative | Reason against it |
|---|---|
| A factory, `createSencReader(perSampleIvSize)` | One size for the full read. A file with two tracks can have two sizes. The reader cannot be in the default configurations. |
| `readSenc` tries the sizes 8, 16, and 0 | A guess can be wrong. The specification gives the size. |
| `readSenc` finds the size from the `saiz` box | The `saiz` box can be after the `senc` box, and a file can have no `saiz` box. |
| A `samples` field that the caller fills after the read | A box then has two forms, and `writeSenc` must select one. |

### Other choices

| Alternative | Reason against it |
|---|---|
| No `encodeSencSamples` | moq-playa creates the box from samples. Each caller must then set the flag, the count, and the bytes. |
| `auxInfoType` as a number | A caller compares the value with a code such as `cenc`. The `schm` box has a string. |
| The writer of `saiz` selects the version | Every other writer writes the version of the box object. |
| Constants for the flag bits | `encodeSencSamples` sets the flag of `senc`. The specification gives no name to the bit of `saio` and `saiz`. |

## Prior art

| Project | `senc` with no known size |
|---|---|
| Shaka Packager | Keeps the bytes. `ParseFromSampleEncryptionData` takes the size later. |
| Shaka Player | `parseSENC` takes the size and the constant initialization vector as parameters. |
| GPAC | Keeps the position of the bytes, and parses them after it finds the track. With no `moov` box, it estimates the size from the box size. |
| moq-playa | Tries the size of the `tenc` box, then 8, 16, and 0. |

## Unresolved questions

The maintainer decided the five questions on 2026-12-23.

1. **Does `readSenc` return the bytes, with a separate function for the samples?** **Decision:** yes. `decodeSencSamples` returns the samples.
2. **Do the default configurations get the readers and writers?** The [segment writers RFC](https://github.com/streaming-video-technology-alliance/common-media-library/pull/827) has the same question for `avcC` and `esds`. **Decision:** yes.
3. **Which release has the exports?** **Decision:** 3.0.0, because the default configurations change.
4. **Is a box with flag 0x000001 a raw box?** The alternatives are a reader that ignores the flag, and a reader of the PIFF fields. The first returns a wrong `sampleCount` for a PIFF layout. The second adds a layout that the specification does not have. **Decision:** yes.
5. **Does the RFC wait for a reader of the 2023 edition of ISO/IEC 23001-7?** Issue 830 requires a check of the current edition. **Decision:** no. The check remains open. A person with the edition can confirm that version 0 of clause 7.2 did not change. `readSenc` keeps every other version as a raw box.

## Future possibilities

- Version 1 of the `senc` box, after a read of the 2023 edition.
- The `sgpd` and `sbgp` boxes, with the `seig` sample group. `decodeSencSamples` can then accept a size for each sample with no breaking change.
- A function that creates the `saiz` box from the samples.
- The three boxes in `writeMediaSegment` of the segment writers RFC.

The Smooth Streaming `uuid` boxes of dash.js stay in the player. `createUuidReader` and `createUuidWriter` cover them.
