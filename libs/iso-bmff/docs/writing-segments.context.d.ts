// Declarations that the example check prepends to the blocks of writing-segments.md.
declare const sourceBuffer: SourceBuffer
declare const sps: Uint8Array
declare const pps: Uint8Array
declare const audioSpecificConfig: Uint8Array
declare const videoFrames: {
	nalUnits: Uint8Array[]
	duration: number
	compositionTimeOffset: number
	isKeyFrame: boolean
}[]
declare const audioFrames: Uint8Array[]
declare const avcCBytes: Uint8Array
declare const sinfBytes: Uint8Array
declare const psshBytes: Uint8Array
declare const encryptedFrames: {
	data: Uint8Array
	duration: number
	isKeyFrame: boolean
	iv: Uint8Array
	clearBytes: number
	protectedBytes: number
}[]
