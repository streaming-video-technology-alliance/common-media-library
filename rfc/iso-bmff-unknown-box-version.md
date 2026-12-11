---
status: accepted
---

# RFC: Readers return `undefined` for an unknown box version

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-07 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | Yes, for a direct call of 41 readers and for a box with an unknown version. The release is a major version, 3.0.0. See [Compatibility](#compatibility) and [Version](#version). |
| **Issue** | [#787](https://github.com/streaming-video-technology-alliance/common-media-library/issues/787) |

## Summary

A built-in reader returns `undefined` for a box with a version that the syntax of the box does not define. The rule applies to the 41 readers in [Known versions](#known-versions). The functions that read a list of boxes then keep the box as a raw box. A box type with no reader has the same result.

```ts
import { createIsoBoxReadCursor, readTfdt, seekIsoBox } from '@svta/cml-iso-bmff'

declare const segment: Uint8Array

const cursor = seekIsoBox(createIsoBoxReadCursor(segment), ['moof', 'traf', 'tfdt'])
const tfdt = cursor ? readTfdt(cursor) : undefined

if (tfdt) {
  // The version is 0 or 1.
  console.log(tfdt.baseMediaDecodeTime)
}
```

## Motivation

ISO/IEC 14496-12:2026, clause 4.2.2, has this rule: "FullBoxes with an unrecognized version shall be ignored and skipped." The 2015 edition has the same rule in clause 4.2. In 2.1.0, no reader follows the rule. Every reader returns a box object for every value of the version byte, with no error.

| Readers | Result in 2.1.0 for a version that the syntax does not define |
|---|---|
| `tfdt`, `mehd`, `mvhd`, `tkhd`, `mdhd`, `elst`, `tfra`, `subs` | The fields of the layout of version 0 |
| `sidx`, `prft`, `trun` | The fields of the layout of version 1 |
| `ctts` | `entryCount` and an empty `entries` list |
| `emsg` | Empty strings, zeros, and all bytes in `messageData` |
| The 28 readers of a box with one layout, such as `tfhd` | The fields of that layout |

The readers follow the syntax of each box literally. For example, the `tfdt` syntax has an `else` branch with 32 bits, so the reader uses 32 bits for version 2. [#674](https://github.com/streaming-video-technology-alliance/common-media-library/pull/674), [#676](https://github.com/streaming-video-technology-alliance/common-media-library/pull/676), and [#679](https://github.com/streaming-video-technology-alliance/common-media-library/pull/679) made that rule the same in every reader. The spec defines no layout for those versions, so the fields of the result have no defined meaning.

A caller that does not test `version` itself gets one of two results:

- A value from the wrong layout. A `tfdt` box of version 2 with the bytes `00 00 00 01 00 00 00 02` gives `baseMediaDecodeTime: 1`.
- A box that looks like a real box. An `emsg` box of version 2 differs from a real event only in its `version` field.

The 2026 edition has a real case. It defines version 2 of the `subs` box, with a layout that differs from versions 0 and 1 (clause 8.7.7). `readSubs` of 2.1.0 reads that box with the layout of version 0.

### The caller

moq-playa replaced its box code with this package in [littlespex/moq-playa#5](https://github.com/littlespex/moq-playa/pull/5). Its earlier code rejected a `tfdt` box and an `emsg` box with an unknown version. So moq-playa keeps two checks in addition to the package: a `readTfdtChecked` function, and its own `emsg` reader. With this RFC, both checks become a test for `undefined`.

## Guide-level explanation

### A list of boxes

Code that reads a list of boxes needs no change. A box with an unknown version is a raw box in the result. `isIsoBoxType` returns `false` for a raw box, so code that narrows with `isIsoBoxType` already skips the box.

```ts
import { isIsoBoxType, readIsoBoxes, readTfdt } from '@svta/cml-iso-bmff'

declare const traf: Uint8Array

for (const box of readIsoBoxes(traf, { readers: { tfdt: readTfdt } })) {
  if (isIsoBoxType('tfdt', box)) {
    // The version is 0 or 1.
    console.log(box.baseMediaDecodeTime)
  }
}
```

The raw box has the bytes of the complete box. A write of the result therefore returns the source bytes.

### A direct call

A direct call of one of the 41 readers now has the result type `Box | undefined`. Test the result before you use the result as a box.

```ts
import { readTfdt, type IsoBoxReadCursor } from '@svta/cml-iso-bmff'

declare const cursor: IsoBoxReadCursor

// 2.1.0: compiles, and can return a value from the wrong layout.
// const time = readTfdt(cursor).baseMediaDecodeTime

const time = readTfdt(cursor)?.baseMediaDecodeTime
```

JavaScript code with no type check needs the same test. For a box of version 2, the commented line returns a number in 2.1.0. With this RFC, that line throws a `TypeError`.

### A custom reader

A custom reader of any box type can also return `undefined`. `readIsoBoxes` then returns a raw box. In 2.1.0, only the reader of `uuid` has this result type. A reader of one user type for `createUuidReader` can also return `undefined`.

## Reference-level explanation

### Known versions

The tables show the versions that each reader knows. Clause numbers refer to ISO/IEC 14496-12:2026, except for `emsg`.

The first table has the 13 readers of a box with more than one layout.

| Reader | Clause | Known versions | Evidence |
|---|---|---|---|
| `readMvhd` | 8.2.2 | 0, 1 | The comment `// version==0` on the `else` branch. The semantics state "0 or 1". |
| `readTkhd` | 8.3.2 | 0, 1 | Same as `mvhd` |
| `readMdhd` | 8.4.2 | 0, 1 | Same as `mvhd` |
| `readElst` | 8.6.6 | 0, 1 | Same as `mvhd` |
| `readMehd` | 8.8.2 | 0, 1 | The comment `// version==0` on the `else` branch |
| `readTfdt` | 8.8.12 | 0, 1 | Same as `mvhd` |
| `readTfra` | 8.8.10 | 0, 1 | A test of `version==1` with an `else` branch |
| `readSubs` | 8.7.7 | 0, 1, 2 | The semantics state "0, 1 or 2". The [union on `version` RFC](iso-bmff-subs-version-2.md) has the layout of version 2. |
| `readTrun` | 8.8.8 | 0, 1 | A test of `version == 0` with an `else` branch |
| `readSidx` | 8.14.3 | 0, 1 | A test of `version==0` with an `else` branch |
| `readPrft` | 8.14.5 | 0, 1 | A test of `version==0` with an `else` branch |
| `readCtts` | 8.6.1.3 | 0, 1 | One branch for each version, and no other branch |
| `readEmsg` | ISO/IEC 23009-1:2026, 5.10.3.3.3 | 0, 1 | One branch for each version, and no other branch |

The second table has the 28 readers of a box with one layout.

| Readers | Known versions | Evidence |
|---|---|---|
| `readArdi`, `readCo64`, `readDref`, `readHdlr`, `readKind`, `readLabl`, `readMeta`, `readPrsl`, `readSdtp`, `readSmhd`, `readStco`, `readSthd`, `readStsc`, `readStss`, `readStsz`, `readStts`, `readStz2`, `readUrl`, `readUrn`, `readVmhd` | 0 | The syntax declares `version = 0` |
| `readElng`, `readMfhd`, `readSchm`, `readSsix`, `readTfhd`, `readTrex` | 0 | The syntax declares the version as the literal `0` |
| `readStsd` | 0, 1 | The syntax declares `version` with no value. Clause 8.5.2.3 states that a reader treats version 1 as version 0. |
| `readMfro` | 0 | The syntax declares `version` with no value and has one layout (8.8.11). Clause 4.2.2 states that a syntax with no `= 0` differs by version. So this RFC reads the declaration as `version = 0`. |

For a version outside its row, each of the 41 readers reads the version byte and returns `undefined`. The reader reads no other byte. After the call, `cursor.pos` is one byte after the start of the box body.

`readSubs` reads a `subs` box of version 2 with the layout of the [union on `version` RFC](iso-bmff-subs-version-2.md). Before the amendment of that RFC on 2026-12-09, a `subs` box of version 2 was a raw box.

`readSsrt` is a new reader of version 3.0.0, and it follows the same rule. The syntax of clause 8.7.10.2 declares `version = 0`, so the reader returns `undefined` for another version. The 41 readers of this RFC are readers of version 2 of the package, so the count does not include `readSsrt`.

### Readers with no change

- `readPssh` and `readTenc`. Their syntax defines a layout for every version. ISO/IEC 23001-7:2016 tests `version > 0` for `pssh` (8.1.2). The `else` branch of `tenc` has the comment "version is 1 or greater" (8.2.2).
- The readers of a box that is not a full box. Those boxes have no version.

### Types

```ts
export type IsoBoxReader<
  B extends { type: IsoBoxType } = { type: IsoBoxType },
  V extends IsoInt64 = number,
> = (cursor: IsoBoxReadCursor<V>, type: B['type']) => B | undefined

export type IsoBoxReaderMap<V extends IsoInt64 = number> = {
  [K in keyof IsoBoxMap]?: IsoBoxReader<IsoBoxMap<V>[K], V>
} & /* url and urn, with the same result type */

export type IsoUuidBoxReader<
  U extends keyof IsoCustomUuidBoxMap,
  V extends IsoInt64 = number,
> = (cursor: IsoBoxReadCursor<V>, userType: U) => IsoCustomUuidBoxMap[U] | undefined

export function readTfdt<V extends IsoInt64>(
  cursor: IsoBoxReadCursor<V>,
): TrackFragmentBaseMediaDecodeTimeBox<V> | undefined
```

- The return type of the 41 readers gets `| undefined`.
- The result type of `IsoBoxReader` gets `| undefined`. A call through that type must test the result.
- Each entry of `IsoBoxReaderMap` has the type `IsoBoxReader`, so each entry accepts a reader that returns `undefined`. The `uuid` entry has no separate type.
- The result type of `IsoUuidBoxReader` gets `| undefined`. For that result, `readIsoBoxes` returns a raw box with the `userType` field.
- The implementation must confirm these types with a type test.
- `ParsedIsoBox`, the result type of `readIsoBoxes` and `readChildBoxes`, does not change. The type is already `IsoBox<V> | IsoRawBox` for every box type.
- The box types of the 41 boxes do not change.

### Functions that read a list of boxes

`readChildBoxes` needs no change. In 2.1.0, the function already creates a raw box for every falsy result of a reader. `readIsoBoxes` and the container readers call `readChildBoxes`. The raw box is `{ type, bytes, headerSize }`, and its bytes share memory with the input.

### `emsg` and `ctts`

- `readEmsg` returns `undefined` for version 2 or above. The result with empty strings and zeros of #676 no longer occurs. `EventMessageBox` is one object type in 2.1.0, and the type does not change.
- `readCtts` returns `undefined` for version 2 or above. The result with `entryCount` and no entries of #674 no longer occurs.

### Writers

No writer changes. A writer still accepts a box object with any version and follows the syntax, as in 2.1.0. A raw box writes its bytes. So a read and then a write of a box with an unknown version return the source bytes.

`writeSubs` writes a box object of version 2 with the layout of the [union on `version` RFC](iso-bmff-subs-version-2.md). Before the amendment of 2026-12-09, that RFC defined a `RangeError` of `writeSubs` for version 2. The package does not have that error.

To write a box with a version that the package does not know, pass a raw box. The write functions copy its bytes.

### Compatibility

The change has two effects at run time and two effects at compile time.

- **Run time, a direct call.** For an unknown version, one of the 41 readers returns `undefined` where 2.1.0 returns a box object. Code that reads a field of the result with no test throws a `TypeError`.
- **Run time, a list of boxes.** For an unknown version, the result has a raw box where 2.1.0 has a box object. Code that tests `box.type` and then reads a field gets `undefined` for the field.
- **Compile time, a direct call.** Every use of the result of a direct call as a box is an error. A field read is one case. An assignment to a variable of the box type is another case. So is an argument of the box type, such as the value of `WeakMap.set`. A call through the `IsoBoxReader` type or the `IsoUuidBoxReader` type has the same error.
- **Compile time, the `uuid` key.** `IsoBoxReaderMap<IsoInt64>` no longer accepts a `uuid` reader that takes `IsoBoxReadCursor<number>`. Give that reader the cursor type `IsoBoxReadCursor<IsoInt64>`, as for every other key.

Both effects at run time apply only to a box with a version that the spec does not define.

Migration: test the result of a direct call for `undefined` before any use. For a list of boxes, narrow each box with `isIsoBoxType`, as the reading guide already states.

### Version

The release is a major version, 3.0.0. The maintainer decided this on 2026-12-07. The reasons:

- The return type of 41 readers, of `IsoBoxReader`, and of `IsoUuidBoxReader` gets `| undefined`. Semantic versioning requires a major version for that change.
- One release changes every reader of a full box. A release for the 13 readers and a later release for the 28 readers would break direct calls two times.
- Other breaking changes can go into the same release, such as a reader for version 2 of `subs`.

The changelog entry must state the three effects of [Compatibility](#compatibility) and the migration.

### Prototype

A prototype of the 13 readers exists outside the repository. It adds this test after the read of the version byte, and removes the special results of `readCtts` and `readEmsg`:

```ts
if (version > 1) {
  return
}
```

With the prototype, `readIsoBoxes` returns a raw box for a `tfdt`, an `emsg`, and a `ctts` box of version 2. A `tfdt` box of version 1 in the same data still returns its fields. A write of that result returns the source bytes.

No prototype of the 28 readers exists. `readStsd` needs the same test. Each of the other 27 readers needs a test of `version` against 0.

## Drawbacks

- **Compile error for a direct call.** The `reading-boxes.md` guide has five lines that read a field on the result of a direct call. Those lines, and the code of every adopter with the same pattern, need a test for `undefined`. [Compatibility](#compatibility) has the other cases.
- **A second major version in a short time.** Version 2.0.0 was published on 2026-11-29. Every adopter changes a version range again.
- **A wrong row hides a valid box.** If a table of [Known versions](#known-versions) omits a version that real files use, that box becomes a raw box. A scan found no such box. See [Unresolved questions](#unresolved-questions).
- **Less data for a future version.** Consider a later edition of the spec that defines version 2 of a box with the layout of the `else` branch. In 2.1.0, the reader returns correct fields for that box. With this RFC, the reader returns `undefined` until the package knows the version.
- **Earlier decisions change.** The results of #674, #676, and #679 for version 2 or above no longer occur. #676 rejected an error because an error stops `readIsoBoxes` for the whole segment. This RFC keeps that property: no reader throws for an unknown version.
- **Every entry of the map can return `undefined`.** A custom reader can then hide a box from typed code by mistake.
- **Size.** The table shows the gzipped bytes of a bundle with one reader, before and after the prototype.

  | Bundle | Before | After | Change |
  |---|---|---|---|
  | `readTfdt` | 368 B | 373 B | +5 B |
  | `readMehd` | 365 B | 371 B | +6 B |
  | `readTkhd` | 569 B | 576 B | +7 B |
  | `readPrft` | 399 B | 406 B | +7 B |
  | `readSidx` | 565 B | 573 B | +8 B |
  | `readMvhd` | 562 B | 571 B | +9 B |
  | `readMdhd` | 478 B | 487 B | +9 B |
  | `readSubs` | 412 B | 421 B | +9 B |
  | `readElst` | 464 B | 474 B | +10 B |
  | `readTfra` | 538 B | 548 B | +10 B |
  | `readTrun` | 552 B | 562 B | +10 B |
  | `readCtts` | 376 B | 367 B | -9 B |
  | `readEmsg` | 620 B | 599 B | -21 B |
  | `readIsoBoxes` with the 13 readers, `readPssh`, and `readTenc` | 2946 B | 2929 B | -17 B |

  The bundler is `vp pack` with `--minify`, ESM output, and the browser platform. Each bundle imports the `src` folder of the package at commit `c2439832f`. `@svta/cml-utils` is external. `gzip -9` counted the bytes from standard input, with no source map comment. The 28 readers of a box with one layout have no measurement. The implementation must measure them.

- **Time.** Each of the 41 readers has one more comparison for each call. No benchmark measured the time.

## Rationale and alternatives

### Throw a `RangeError`

The readers already throw a `RangeError` for a box that is too short for its fields. An error for an unknown version stops `readIsoBoxes` for the whole segment. One `emsg` box with a new version could then stop playback for every adopter. Clause 4.2.2 requires a reader to skip the box, not to reject the data. Rejected.

### A read option

An option like `truncated` could make an unknown version an error. Every reader then contains the test, also for an adopter who never sets the option. The default result stays the result of 2.1.0, which does not follow clause 4.2.2. Rejected.

### A dedicated error that the list functions catch

A reader could throw a dedicated error class, and `readChildBoxes` could catch that error and create the raw box. No return type changes with that design. The design needs an error class in every reader and a `catch` in the box loop. `readChildBoxes` already creates a raw box for an `undefined` result, so the `undefined` result needs no new code there. Rejected.

### `null` as the result

`createUuidReader` already returns `undefined` for a user type with no reader, and `readChildBoxes` tests for a falsy result. A `null` result would be a second form of the same signal. Rejected.

### A minor version for the 13 readers

The first form of this RFC proposed version 2.2.0, with the rule for the 13 readers only and no change of `IsoBoxReader`. Most code does not see that change. But the form widens a return type in a minor version. It also leaves the 28 readers for a later release, which would break direct calls a second time. Rejected. [Version](#version) has the reasons for a major version.

### No change

The package keeps the syntax rule, and each caller tests `version`. This is the state of 2.1.0. A caller that omits the test gets a wrong value with no signal. No type of the package shows the omission.

## Prior art

- hls.js reads `tfdt` with a test of `version === 1` and uses 32 bits for every other version (`src/utils/mp4-tools.ts`). Its `parseEmsg` function has a branch for version 0 and a branch for version 1. #676 states that the empty values of `readEmsg` follow that function.
- shaka-player reads `tfdt` with a test of `version == 1` and uses 32 bits for every other version (`lib/util/mp4_box_parsers.js`).
- The earlier box code of moq-playa rejected an unknown version of `tfdt` and `emsg`.

So the two larger players use the rule of 2.1.0. One caller of this package uses the rule of this RFC.

## Unresolved questions

The maintainer decided each question on 2026-12-07.

1. **The 28 readers of a box with one layout.** The second table of [Known versions](#known-versions) follows the syntax of the 2026 edition. Do real files have one of these boxes with another version? A row with a missing version turns a valid box into a raw box. **Decision:** accept the table. Clause 4.2.2 states that a syntax with `version = 0` defines only version 0. A scan found 170 media files with different content in the local copies of shaka-player, moq-playa, dash.js, video.js, and this repository. The package read 169 of them. Those files have 3,709 boxes of the 41 types, and no box has a version outside the tables.
2. **`readMfro`.** The syntax declares `version` with no value, and the semantics state no set of versions. Should the reader know only version 0? **Decision:** yes. The box has one layout, so the declaration is read as `version = 0`.
3. **`readPssh` and `readTenc`.** This RFC treats every version as known, because the syntax of each box states a layout for every version. Is that reading correct? **Decision:** yes, no change. The rule is the same as for the other readers: a reader returns `undefined` for a version with no layout in the spec. A `pssh` box of version 2 that became a raw box would hide the DRM data from a player.
4. **Writers.** Should a writer reject a box object with a version that the reader does not know? **Decision:** no change. A caller writes such a box as a raw box.

## Future possibilities

- A reader and a writer for version 2 of the `subs` box. The reader then returns a box where it returned `undefined`. The type of a subsample record changes with that layout, so the change needs its own proposal. The [union on `version` RFC](iso-bmff-subs-version-2.md) is that proposal, and version 3.0.0 has both functions.
- A new known version of a box, when a later edition of the spec defines one.

## Final Decision

Accepted on 2026-12-09. The maintainer decided the four [unresolved questions](#unresolved-questions) on 2026-12-07.

The rule follows clause 4.2.2 of ISO/IEC 14496-12:2026: a reader skips a box with an unrecognized version. An adopter then gets no box object with the fields of another version. The change is part of version 3.0.0.

Amended on 2026-12-09, with the implementation in [#807](https://github.com/streaming-video-technology-alliance/common-media-library/pull/807). The `uuid` key of `IsoBoxReaderMap` has the type `IsoBoxReader`, and the result type of `IsoUuidBoxReader` includes `undefined`. The maintainer accepted both type changes in that pull request.

Amended again on 2026-12-09, with the implementation in [#810](https://github.com/streaming-video-technology-alliance/common-media-library/pull/810). `readSubs` now knows version 2, and `writeSubs` has no error for version 2. [Known versions](#known-versions), [Writers](#writers), and [Future possibilities](#future-possibilities) now state that behavior. The rule and the decisions have no change.

Amended on 2026-12-10, with the implementation in [#816](https://github.com/streaming-video-technology-alliance/common-media-library/pull/816). [Known versions](#known-versions) now names `readSsrt`, a new reader that follows the rule. The rule and the decisions have no change.
