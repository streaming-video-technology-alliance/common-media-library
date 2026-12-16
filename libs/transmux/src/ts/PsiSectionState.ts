/**
 * The state of `readPsiSections` for one PID between calls.
 *
 * @internal
 */
export type PsiSectionState = {
	/** The bytes of the section in progress, as views of the input. Empty when no section is in progress. */
	pieces: Uint8Array[]
	/** The number of bytes in `pieces`. */
	length: number
}
