---
status: draft
---

# RFC: Readers return `undefined` for an unknown box version

| | |
|---|---|
| **Author** | Casey Occhialini |
| **Date** | 2026-12-07 |
| **Package** | `@svta/cml-iso-bmff` |
| **Breaking change** | Yes, for a direct call of 13 readers and for a box with an unknown version. The release is a minor version. See [Compatibility](#compatibility) and [Version](#version). |
| **Issue** | [#787](https://github.com/streaming-video-technology-alliance/common-media-library/issues/787) |

## Summary

A built-in reader returns `undefined` for a box with a version that the syntax of the box does not define. The rule applies to the 13 readers in [Known versions](#known-versions). The functions that read a list of boxes then keep the box as a raw box. A box type with no reader has the same result.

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

ISO/IEC 14496-12:2015, clause 4.2, has this rule: "Boxes with an unrecognized version shall be ignored and skipped." In 2.1.0, no reader follows the rule. Every reader returns a box object for every value of the version byte, with no error.

| Readers | Result in 2.1.0 for version 2 or above |
|---|---|
| `tfdt`, `mehd`, `mvhd`, `tkhd`, `mdhd`, `elst`, `tfra`, `subs` | The fields of the layout of version 0 |
| `sidx`, `prft`, `trun` | The fields of the layout of version 1 |
| `ctts` | `entryCount` and an empty `entries` list |
| `emsg` | Empty strings, zeros, and all bytes in `messageData` |

The readers follow the syntax of each box literally. For example, the `tfdt` syntax has an `else` branch with 32 bits, so the reader uses 32 bits for version 2. [#674](https://github.com/streaming-video-technology-alliance/common-media-library/pull/674), [#676](https://github.com/streaming-video-technology-alliance/common-media-library/pull/676), and [#679](https://github.com/streaming-video-technology-alliance/common-media-library/pull/679) made that rule the same in every reader. The spec defines no layout for those versions, so the fields of the result have no defined meaning.

A caller that does not test `version` itself gets one of two results:

- A value from the wrong layout. A `tfdt` box of version 2 with the bytes `00 00 00 01 00 00 00 02` gives `baseMediaDecodeTime: 1`.
- A box that looks like a real box. An `emsg` box of version 2 differs from a real event only in its `version` field.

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

A direct call of one of the 13 readers now has the result type `Box | undefined`. Test the result before you use the result as a box.

```ts
import { readTfdt, type IsoBoxReadCursor } from '@svta/cml-iso-bmff'

declare const cursor: IsoBoxReadCursor

// 2.1.0: compiles, and can return a value from the wrong layout.
// const time = readTfdt(cursor).baseMediaDecodeTime

const time = readTfdt(cursor)?.baseMediaDecodeTime
```

JavaScript code with no type check needs the same test. For a box of version 2, the commented line returns a number in 2.1.0. With this RFC, that line throws a `TypeError`.

### A custom reader

A custom reader of any box type can also return `undefined`. `readIsoBoxes` then returns a raw box. In 2.1.0, only the reader of `uuid` has this result type.

## Reference-level explanation

### Known versions

The table shows the versions that each reader knows. Clause numbers refer to ISO/IEC 14496-12:2015, except for `emsg`.

| Reader | Clause | Known versions | Evidence in the syntax |
|---|---|---|---|
| `readMvhd` | 8.2.2 | 0, 1 | The comment `// version==0` on the `else` branch. The semantics state "0 or 1". |
| `readTkhd` | 8.3.2 | 0, 1 | Same as `mvhd` |
| `readMdhd` | 8.4.2 | 0, 1 | Same as `mvhd` |
| `readElst` | 8.6.6 | 0, 1 | Same as `mvhd` |
| `readMehd` | 8.8.2 | 0, 1 | The comment `// version==0` on the `else` branch |
| `readTfdt` | 8.8.12 | 0, 1 | The comment `// version==0` on the `else` branch |
| `readTfra` | 8.8.10 | 0, 1 | A test of `version==1` with an `else` branch |
| `readSubs` | 8.7.7 | 0, 1 | A test of `version == 1` with an `else` branch |
| `readTrun` | 8.8.8 | 0, 1 | A test of `version == 0` with an `else` branch |
| `readSidx` | 8.16.3 | 0, 1 | A test of `version==0` with an `else` branch |
| `readPrft` | 8.16.5 | 0, 1 | A test of `version==0` with an `else` branch |
| `readCtts` | 8.6.1.3 | 0, 1 | One branch for each version, and no other branch |
| `readEmsg` | ISO/IEC 23009-1:2022, 5.10.3.3.3 | 0, 1 | One branch for each version, and no other branch |

For a version above 1, each of these readers reads the version byte and returns `undefined`. The reader reads no other byte. After the call, `cursor.pos` is one byte after the start of the box body.

### Readers with no change

- `readPssh` and `readTenc`. Their syntax defines a layout for every version. ISO/IEC 23001-7:2016 tests `version > 0` for `pssh` (8.1.2). The `else` branch of `tenc` has the comment "version is 1 or greater" (8.2.2).
- The 28 readers of a box with one layout, such as `readTfhd` and `readStsd`. These readers read the version byte and do not test the version. [Unresolved questions](#unresolved-questions) has the question for these readers.

### Types

```ts
export type IsoBoxReader<
  B extends { type: IsoBoxType } = { type: IsoBoxType },
  V extends IsoInt64 = number,
> = (cursor: IsoBoxReadCursor<V>, type: B['type']) => B // No change

export type IsoBoxReaderMap<V extends IsoInt64 = number> = {
  [K in Exclude<keyof IsoBoxMap, 'uuid'>]?: (
    cursor: IsoBoxReadCursor<V>,
    type: K,
  ) => IsoBoxMap<V>[K] | undefined
} & /* url, urn, and uuid, with the same result type */

export function readTfdt<V extends IsoInt64>(
  cursor: IsoBoxReadCursor<V>,
): TrackFragmentBaseMediaDecodeTimeBox<V> | undefined
```

- The return type of the 13 readers gets `| undefined`.
- `IsoBoxReader` does not change. A call through that type keeps the result type `B`.
- Each entry of `IsoBoxReaderMap` accepts a reader that returns `undefined`. A reader of the type `IsoBoxReader` still fits the entry. The `uuid` entry already has this result type. The implementation must confirm the map type with a type test.
- `ParsedIsoBox`, the result type of `readIsoBoxes` and `readChildBoxes`, does not change. The type is already `IsoBox<V> | IsoRawBox` for every box type.
- The box types of the 13 boxes do not change.

### Functions that read a list of boxes

`readChildBoxes` needs no change. In 2.1.0, the function already creates a raw box for every falsy result of a reader. `readIsoBoxes` and the container readers call `readChildBoxes`. The raw box is `{ type, bytes, headerSize }`, and its bytes share memory with the input.

### `emsg` and `ctts`

- `readEmsg` returns `undefined` for version 2 or above. The result with empty strings and zeros of #676 no longer occurs. `EventMessageBox` is one object type in 2.1.0, and the type does not change.
- `readCtts` returns `undefined` for version 2 or above. The result with `entryCount` and no entries of #674 no longer occurs.

### Writers

No writer changes. A writer still accepts a box object with any version and follows the syntax, as in 2.1.0. A raw box writes its bytes. So a read and then a write of a box with an unknown version return the source bytes.

### Compatibility

The change has two effects at run time and one effect at compile time.

- **Run time, a direct call.** For version 2 or above, one of the 13 readers returns `undefined` where 2.1.0 returns a box object. Code that reads a field of the result with no test throws a `TypeError`.
- **Run time, a list of boxes.** For version 2 or above, the result has a raw box where 2.1.0 has a box object. Code that tests `box.type` and then reads a field gets `undefined` for the field.
- **Compile time.** Every use of the result of a direct call as a box is an error. A field read is one case. An assignment to a variable of the box type is another case. So is an argument of the box type, such as the value of `WeakMap.set`.

Both effects at run time apply only to a box with a version that the spec does not define.

Migration: test the result of a direct call for `undefined` before any use. For a list of boxes, narrow each box with `isIsoBoxType`, as the reading guide already states.

### Version

The release is a minor version, 2.2.0. The maintainer decided this on 2026-12-07. The reasons:

- The only compile error is a use of the result of a direct call as a box. The compiler reports each place, and the fix is one test.
- No result type of a function that reads a list of boxes changes.
- The runtime change applies only to a box with a version that the spec does not define. The fields of that result have no defined meaning in 2.1.0.

The changelog entry must state the three effects of [Compatibility](#compatibility) and the migration.

### Prototype

A prototype of the 13 readers exists outside the repository. It adds this test after the read of the version byte, and removes the special results of `readCtts` and `readEmsg`:

```ts
if (version > 1) {
  return
}
```

With the prototype, `readIsoBoxes` returns a raw box for a `tfdt`, an `emsg`, and a `ctts` box of version 2. A `tfdt` box of version 1 in the same data still returns its fields. A write of that result returns the source bytes.

## Drawbacks

- **Compile error for a direct call.** The `reading-boxes.md` guide has five lines that read a field on the result of a direct call. Those lines, and the code of every adopter with the same pattern, need a test for `undefined`. [Compatibility](#compatibility) has the other cases.
- **A widened return type in a minor version.** A strict reading of semantic versioning requires a major version for this change.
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

  The bundler is `vp pack` with `--minify`, ESM output, and the browser platform. Each bundle imports the `src` folder of the package at commit `c2439832f`. `@svta/cml-utils` is external. `gzip -9` counted the bytes from standard input, with no source map comment.

- **Time.** Each of the 13 readers has one more comparison for each call. No benchmark measured the time.

## Rationale and alternatives

### Throw a `RangeError`

The readers already throw a `RangeError` for a box that is too short for its fields. An error for an unknown version stops `readIsoBoxes` for the whole segment. One `emsg` box with a new version could then stop playback for every adopter. Clause 4.2 requires a reader to skip the box, not to reject the data. Rejected.

### A read option

An option like `truncated` could make an unknown version an error. Every reader then contains the test, also for an adopter who never sets the option. The default result stays the result of 2.1.0, which does not follow clause 4.2. Rejected.

### A dedicated error that the list functions catch

A reader could throw a dedicated error class, and `readChildBoxes` could catch that error and create the raw box. No return type changes with that design. The design needs an error class in every reader and a `catch` in the box loop. `readChildBoxes` already creates a raw box for an `undefined` result, so the `undefined` result needs no new code there. Rejected.

### `null` as the result

`createUuidReader` already returns `undefined` for a user type with no reader, and `readChildBoxes` tests for a falsy result. A `null` result would be a second form of the same signal. Rejected.

### A major version

Version 2.0.0 was published on 2026-11-29. A version 3.0.0 would require every adopter to change a version range. Most code does not see the change. [Version](#version) has the reasons for a minor version.

### No change

The package keeps the syntax rule, and each caller tests `version`. This is the state of 2.1.0. A caller that omits the test gets a wrong value with no signal. No type of the package shows the omission.

## Prior art

- hls.js reads `tfdt` with a test of `version === 1` and uses 32 bits for every other version (`src/utils/mp4-tools.ts`). Its `parseEmsg` function has a branch for version 0 and a branch for version 1. #676 states that the empty values of `readEmsg` follow that function.
- shaka-player reads `tfdt` with a test of `version == 1` and uses 32 bits for every other version (`lib/util/mp4_box_parsers.js`).
- The earlier box code of moq-playa rejected an unknown version of `tfdt` and `emsg`.

So the two larger players use the rule of 2.1.0. One caller of this package uses the rule of this RFC.

## Unresolved questions

1. **The 28 readers of a box with one layout.** Clause 4.2 also applies to these boxes. Should each of these readers return `undefined` for a version that the spec does not define? The set of known versions needs a check of the spec for each box. Some boxes have several versions with one layout in the package, such as `stsd`. A wrong set would turn a valid box into a raw box. This RFC proposes no change for these readers.
2. **`readPssh` and `readTenc`.** This RFC treats every version as known, because the syntax of each box states a layout for every version. Is that reading correct?
3. **Later editions of the spec.** The known versions come from ISO/IEC 14496-12:2015. No later edition was read. Does a later edition define version 2 of one of the 13 boxes?
4. **Writers.** Should a writer reject a box object with a version that the reader does not know? This RFC proposes no change.

## Future possibilities

- A decision for the 28 readers of question 1, with a table of the known versions of each box.
- A new known version of a box, when a later edition of the spec defines one. That change is a minor version: the reader returns a box where the reader returned `undefined`.

## Final Decision

Pending.
