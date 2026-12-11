# Draft of the GitHub issue

Title: New package: MPEG-2 TS to fragmented MP4 transmuxer

## Problem

A player that receives HLS segments in MPEG-2 TS format must convert them to fragmented MP4 for MSE. Firefox does not accept `video/mp2t`. No browser in our probe accepts TS with HEVC or AC-3.

The existing transmuxers have these limits:

- hls.js and Shaka Player each contain a transmuxer of about 7,000 lines. The signatures take player types, so another player cannot import the code.
- mux.js reads H.264 and AAC only. It has no types, and its caption and ID3 code is always in the bundle.
- Video.js 10 has no transmuxer and removes every TS rendition.

## Proposal

Add a package, `@svta/cml-transmux`, with these properties:

- One import for each codec. The first release has H.264, AAC, and MP3.
- TS segments and packed audio segments as input, in whole segments or in chunks.
- No player type in the API. The functions run on the main thread, in a Worker, and in Node.
- No API newer than Chrome 53, for smart TVs.
- No change to a timestamp by default. The result reports each defect of the stream.
- `@svta/cml-iso-bmff` writes the boxes. `@svta/cml-id3` and `@svta/cml-608` decode metadata and captions.

## Not in scope for the first release

HEVC, AC-3, E-AC-3, SAMPLE-AES, decryption of a whole segment, and a Worker wrapper.

## Questions

1. Is a first release with defect reports and no repair acceptable?
2. Which name is better: `@svta/cml-transmux` or `@svta/cml-mpeg-ts`?
3. Which other players need the package, and for which codecs?

The RFC with the API, the contract, and the survey of existing libraries follows in a pull request.
