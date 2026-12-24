# @svta/cml-utils

Common utility functions for media processing.

Documentation: [cml.svta.org/packages/utils](https://cml.svta.org/packages/utils/)

## When to use

- Convert between hex, base64, UUID strings, and byte arrays: `hexToArrayBuffer`, `arrayBufferToHex`, `arrayBufferToUuid`, `uuidToArrayBuffer`, `decodeBase64`, `encodeBase64`
- Encode or decode UTF-8 and UTF-16 text: `encodeText`, `decodeUtf8`, `decodeText`, `Encoding`
- Resolve a base URL or make a URL relative to another URL: `getBaseUrl`, `urlToRelativePath`
- Compute the time to first byte, the transfer duration, and the bandwidth in bits per second of a `ResourceTiming` sample: `getTimeToFirstByte`, `getTransferDuration`, `getBandwidthBps`
- Unescape HTML entities in a manifest or a caption string: `unescapeHtml`
- Generate a UUID for a session or a content id: `uuid`
- Send an `HttpRequest` with `fetch` and receive an `HttpResponse`: `fetchRequester`, `HttpRequester`

Do not write your own hex, base64, or UUID conversion. Open an issue for a conversion that is missing.

## Installation

```bash
npm i @svta/cml-utils
```

## Usage

```typescript
import {
	stringToUint16,
	hexToArrayBuffer,
	decodeBase64,
	arrayBufferToUuid,
	arrayBufferToHex,
	unescapeHtml,
} from "@svta/cml-utils";

// Unescape HTML entities
console.log(unescapeHtml("&quot;&lt;Hello&amp;World&gt;&quot;"));
// "<Hello&World>"

// Convert string to Uint16Array
console.log(stringToUint16("hello world"));
// Uint16Array(11) [104, 101, 108, 108, 111, 32, 119, 111, 114, 108, 100]

// Convert hex string to ArrayBuffer
const hex = "a0564af760c2d94b9610c7ae70d5d970";
const arrayBuffer = hexToArrayBuffer(hex);
console.log(new Uint8Array(arrayBuffer));
// Uint8Array(16) [160, 86, 74, 247, 96, 194, 217, 75, 150, 16, 199, 174, 112, 213, 217, 112]

// Decode base64
console.log(decodeBase64("SGVsbG8gV29ybGQ="));
// Uint8Array(11) [72, 101, 108, 108, 111, 32, 87, 111, 114, 108, 100]

// Convert ArrayBuffer to UUID
const data = new Uint8Array([
	160, 86, 74, 247, 96, 194, 217, 75, 150, 16, 199, 174, 112, 213, 217, 112,
]);
console.log(arrayBufferToUuid(data.buffer));
// a0564af7-60c2-d94b-9610-c7ae70d5d970

// Convert ArrayBuffer to hex string
console.log(arrayBufferToHex(data.buffer));
// a0564af760c2d94b9610c7ae70d5d970
```

## Remove the text decoder fallback

`decodeText` and `decodeUtf8` contain a decoder for a runtime without `TextDecoder`. If every target runtime has `TextDecoder`, the bundler can remove that decoder. Replace the expression `typeof TextDecoder` with the string `"function"` at build time. The minifier then removes the fallback code.

The replacement also applies to the packages that call these functions, such as `@svta/cml-c2pa` and `@svta/cml-iso-bmff`.

webpack:

```js
new webpack.DefinePlugin({ "typeof TextDecoder": JSON.stringify("function") });
```

Rollup, with `@rollup/plugin-replace`:

```js
replace({
	preventAssignment: true,
	values: { "typeof TextDecoder": JSON.stringify("function") },
});
```

The `define` option of esbuild does not accept a `typeof` expression.
