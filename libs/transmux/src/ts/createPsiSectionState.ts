import type { PsiSectionState } from './PsiSectionState.ts'

/**
 * Creates the state of `readPsiSections` for one PID.
 *
 * @internal
 */
export function createPsiSectionState(): PsiSectionState {
	return { pieces: [], length: 0 }
}
