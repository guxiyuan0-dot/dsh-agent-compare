import type { Candidate, StageError } from './types.ts';
export declare function noChangeMessage(error: StageError | undefined): boolean;
export declare function blindEvidence(candidate: Candidate): Pick<Candidate, 'install' | 'checks' | 'error' | 'verificationHistory' | 'progress' | 'generation' | 'verdict'>;
