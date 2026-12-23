/**
 * One subsample of a sample of a `senc` box: clear bytes, then protected bytes.
 *
 * ISO/IEC 23001-7:2016 - 7.2
 *
 * @public
 */
export type SampleEncryptionSubsample = {
	/** The number of clear bytes, at most 65535. */
	bytesOfClearData: number

	/** The number of protected bytes after the clear bytes. */
	bytesOfProtectedData: number
}
