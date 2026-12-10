---
status: accepted
---

# RFC: Names for flag bits and functions for sample flags

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-09 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | No |
| **Issues** | [#688](https://github.com/streaming-video-technology-alliance/common-media-library/issues/688), [#692](https://github.com/streaming-video-technology-alliance/common-media-library/issues/692) |

## Summary

The package gets two additions. Both give a name to bits that ISO/IEC 14496-12 defines.

- 17 constants name the flag bits of the `tfhd`, `trun`, and `tkhd` boxes.
- `decodeSampleFlags` and `encodeSampleFlags` convert the sample flags of a movie fragment between a number and its fields.

```ts
import {
	encodeSampleFlags,
	TRUN_DATA_OFFSET_PRESENT,
	TRUN_FIRST_SAMPLE_FLAGS_PRESENT,
	TRUN_SAMPLE_DURATION_PRESENT,
	TRUN_SAMPLE_SIZE_PRESENT,
	writeIsoBox,
	writeTrun,
	type TrackRunBox,
} from '@svta/cml-iso-bmff'

const box: TrackRunBox = {
	type: 'trun',
	version: 0,
	flags:
		TRUN_DATA_OFFSET_PRESENT |
		TRUN_FIRST_SAMPLE_FLAGS_PRESENT |
		TRUN_SAMPLE_DURATION_PRESENT |
		TRUN_SAMPLE_SIZE_PRESENT,
	dataOffset: 8,
	// The first sample is a sync sample.
	firstSampleFlags: encodeSampleFlags({ sampleDependsOn: 2 }),
	samples: [{ sampleDuration: 3000, sampleSize: 100 }],
}

const bytes = writeIsoBox(box, { writers: { trun: writeTrun } })
```

No box type changes. `flags` and every sample flags field keep the type `number`.

## Motivation

A writer of the package writes a field only when the flags of the box select that field. A field with no flag bit is not written, and the writer reports no error. So a caller must set the correct bits.

The package exports no name for a bit. A caller writes a value such as `0x000305` from the specification. A wrong value drops a field with no error.

The sample flags have the same problem. `defaultSampleFlags`, `firstSampleFlags`, and `sampleFlags` are numbers with seven fields. `resolveTrunSamples` returns the flags of each sample as a number. A player that needs the sync samples of a fragment must shift and mask that number by hand.

## Guide-level explanation

### Flag constants

Combine the constants of a box with `|`. Test a flag with `&`:

```ts
import { readTfhd, seekIsoBox, TFHD_DEFAULT_BASE_IS_MOOF } from '@svta/cml-iso-bmff'

declare const segment: Uint8Array

const cursor = seekIsoBox(segment, ['moof', 'traf', 'tfhd'])
const tfhd = cursor ? readTfhd(cursor) : undefined
const baseIsMoof = tfhd ? (tfhd.flags & TFHD_DEFAULT_BASE_IS_MOOF) !== 0 : false
```

### Sample flags

`decodeSampleFlags` returns the seven fields of a sample flags number:

```ts
import { decodeSampleFlags } from '@svta/cml-iso-bmff'

const flags = decodeSampleFlags(0x01010000)
// flags.sampleDependsOn is 1, and flags.sampleIsNonSyncSample is 1.
const isSync = flags.sampleIsNonSyncSample === 0
```

`encodeSampleFlags` takes the fields and returns the number. A missing field is 0.

## Reference-level explanation

### Constants

Each constant is a number. The name is the box type, then the flag name of the specification in upper case.

| Constant | Value | Clause of ISO/IEC 14496-12:2026 |
|---|---|---|
| `TFHD_BASE_DATA_OFFSET_PRESENT` | 0x000001 | 8.8.7.1 |
| `TFHD_SAMPLE_DESCRIPTION_INDEX_PRESENT` | 0x000002 | 8.8.7.1 |
| `TFHD_DEFAULT_SAMPLE_DURATION_PRESENT` | 0x000008 | 8.8.7.1 |
| `TFHD_DEFAULT_SAMPLE_SIZE_PRESENT` | 0x000010 | 8.8.7.1 |
| `TFHD_DEFAULT_SAMPLE_FLAGS_PRESENT` | 0x000020 | 8.8.7.1 |
| `TFHD_DURATION_IS_EMPTY` | 0x010000 | 8.8.7.1 |
| `TFHD_DEFAULT_BASE_IS_MOOF` | 0x020000 | 8.8.7.1 |
| `TRUN_DATA_OFFSET_PRESENT` | 0x000001 | 8.8.8.1 |
| `TRUN_FIRST_SAMPLE_FLAGS_PRESENT` | 0x000004 | 8.8.8.1 |
| `TRUN_SAMPLE_DURATION_PRESENT` | 0x000100 | 8.8.8.1 |
| `TRUN_SAMPLE_SIZE_PRESENT` | 0x000200 | 8.8.8.1 |
| `TRUN_SAMPLE_FLAGS_PRESENT` | 0x000400 | 8.8.8.1 |
| `TRUN_SAMPLE_COMPOSITION_TIME_OFFSETS_PRESENT` | 0x000800 | 8.8.8.1 |
| `TKHD_TRACK_ENABLED` | 0x000001 | 8.3.2.3 |
| `TKHD_TRACK_IN_MOVIE` | 0x000002 | 8.3.2.3 |
| `TKHD_TRACK_IN_PREVIEW` | 0x000004 | 8.3.2.3 |
| `TKHD_TRACK_SIZE_IS_ASPECT_RATIO` | 0x000008 | 8.3.2.3 |

The readers and the writers keep their number literals. They do not import the constants.

The TSDoc of `TrackFragmentHeaderBox`, `TrackRunBox`, and `TrackHeaderBox` names the constants. The TSDoc of each sample flags field names `decodeSampleFlags`.

The guide `docs/writing-boxes.md` gets one example for the constants and `encodeSampleFlags`. The guide `docs/reading-boxes.md` gets one example for `decodeSampleFlags`. The `When to use` section of the README names both functions.

### Sample flags

```ts
type SampleFlags = {
	isLeading: number // 0 to 3
	sampleDependsOn: number // 0 to 3
	sampleIsDependedOn: number // 0 to 3
	sampleHasRedundancy: number // 0 to 3
	samplePaddingValue: number // 0 to 7
	sampleIsNonSyncSample: number // 0 or 1
	sampleDegradationPriority: number // 0 to 65535
}

function decodeSampleFlags(flags: number): SampleFlags
function encodeSampleFlags(flags: Partial<SampleFlags>): number
```

The field names are the names of clause 8.8.3.1 in camel case. The rules:

- `decodeSampleFlags` returns every field. The function does not return the 4 reserved bits.
- `decodeSampleFlags` does not check its input. The function reads the low 32 bits of the number, as the `>>>` operator does.
- `encodeSampleFlags` writes 0 for a missing field and for the 4 reserved bits. A field with the value `undefined` is a missing field. The result is an unsigned 32-bit number.
- A decode and then an encode return the number with the 4 reserved bits at 0.
- `encodeSampleFlags` throws a `RangeError` for a field that is not an integer of its range. The message is the message of the writers, such as `isLeading must be an integer from 0 to 3, received 4`.
- Neither function reads or changes a box.

## Costs

Size of a Rollup bundle with one import, in bytes. The bundle has no comments and is not minified, and `@svta/cml-utils` is external. Each bundle keeps one import line for `@svta/cml-utils`.

| Import | Raw | gzip |
|---|---|---|
| `readTrun`, before and after | 2058 | 754 |
| `writeTrun`, before and after | 3665 | 1221 |
| `decodeSampleFlags` | 385 | 230 |
| `encodeSampleFlags` | 1022 | 441 |
| `writeTrun` and `encodeSampleFlags` | 4405 | 1413 |
| One flag constant | 101 | 93 |
| All 17 flag constants | 1256 | 355 |

- A bundle that imports none of the new exports does not change.
- `encodeSampleFlags` shares its range check with other writers, such as `writeSidx`. Next to `writeTrun`, the function adds 192 bytes of gzip.
- The rows for the constants show a bundle that exports the constants again. A minifier can replace a constant with its number at each use. This RFC has no measurement of a minified bundle.

Pull request [#820](https://github.com/streaming-video-technology-alliance/common-media-library/pull/820) has the implementation and 12 tests. The table comes from the build of the merged commit 15d44ace0. The API report gets 20 new exports:

- 17 constants
- 2 functions
- 1 type

## Drawbacks

- 20 new exports increase the API of the package. Each one needs a major version for a removal or a rename.
- A constant name is long. `TRUN_SAMPLE_COMPOSITION_TIME_OFFSETS_PRESENT` has 44 characters.
- The constants do not make a wrong flag value a compile error. `flags` stays a `number`. A constant of another box, such as a `tfhd` constant in a `trun` box, also compiles.

## Rationale and alternatives

### One object for each box

The const enum pattern of the other packages has three parts. The parts are individual constants, one object with the constants, and a `ValueOf` type. This RFC has the individual constants only.

The pattern has one object for each box, such as `TrackRunFlags.DATA_OFFSET_PRESENT`. An import of the object includes every flag of the box in the bundle, unless a minifier removes the object. A `ValueOf` type is for a field with one value from a list. The flags of a box are bits that a caller combines.

### Names from the readers and the writers

The readers and the writers can import the constants. The source then has one place for each value. An adopter who imports only `readTrun` then depends on the bundler to replace each constant with its number. Issue #692 asks for the literals to stay.

### `readIsoSampleFlags` and `writeIsoSampleFlags`

Issue #688 proposes these names as an example. In this package, a `read` function reads bytes and a `write` function writes bytes. The two new functions take a number and an object. `decode` and `encode` are the names of the other packages for that conversion.

### Short field names

hls.js and shaka-player build sample flags from the names `isLeading`, `dependsOn`, `isDependedOn`, `hasRedundancy`, and `isNonSync`. The box types use the field names of the specification. The [2026 names RFC](iso-bmff-2026-names.md) lists the exceptions. The `SampleFlags` type uses the names of the specification too.

### A boolean for `sampleIsNonSyncSample`

The field is 1 bit. The package returns a 1-bit field as a number, such as `startsWithSap` of `sidx`. A boolean `isSync` also has the opposite meaning of the field of the specification.

### Literal types for the fields

A field can have a literal type, such as `0 | 1 | 2 | 3` for `sampleDependsOn`. A wrong literal value is then a compile error. A computed value then needs a cast. An expression such as `(flags >>> 24) & 3` has the type `number`. The 1-bit field `startsWithSap` of `sidx` also has the type `number`. `encodeSampleFlags` checks the range at run time with both types.

### A mask in place of a `RangeError`

`encodeSampleFlags` can drop the bits of a value outside the range. The result is then a wrong number with no error. The writers of the package throw for that case.

## Prior art

- hls.js builds the sample flags in `src/remux/mp4-generator.ts` from named parts.
- shaka-player builds the sample flags in `lib/util/mp4_generator.js` from named parts.

## Unresolved questions

The maintainer decided each question on 2026-12-10.

1. **The flag of the `url ` box.** Issue #692 asks for a name for the flag 0x000001 of the `url ` box. Clause 8.7.2.3 defines that flag and gives no name for it. The issue also limits the names to the names of the specification. This RFC adds no constant for that flag. Should the package add a name of its own, such as `URL_SELF_CONTAINED`? **Decision:** no constant. The package names only the flags that the specification names.
2. **The release.** The additions break no code. Should the additions ship in 3.0.0 or in a later minor version? **Decision:** 3.0.0.
3. **One RFC for two issues.** Both additions name bits of the specification, so this RFC has both. Should the maintainer decide on each part separately? **Decision:** no. The acceptance covers both parts.

## Future possibilities

- The specification names the flags of other boxes. A later change can add those names with the same rule.
- Issue [#689](https://github.com/streaming-video-technology-alliance/common-media-library/issues/689) asks for the byte position and the decode time of each sample. That function can return the decoded sample flags.

## Final Decision

Accepted on 2026-12-10. The maintainer decided the three [unresolved questions](#unresolved-questions) on the same day.

The constants and the two functions name bits that ISO/IEC 14496-12:2026 defines. The additions break no code and are part of version 3.0.0.
