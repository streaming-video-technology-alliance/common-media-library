/**
 * The state of `readTsPackets` between calls.
 *
 * @internal
 */
export type TsPacketReaderState = {
	/** The first bytes of a packet that the last call did not complete, as a view of that input. */
	partial: Uint8Array | undefined
}
