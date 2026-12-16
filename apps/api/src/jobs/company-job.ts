// A background job that runs for one company at a time. `run` is called inside that company's tenant context and
// may be called again at any moment (retries, several servers), so each job must notice work already done.
export interface CompanyJob {
  readonly name: string;
  /** How often the job looks for something to do. */
  readonly everyMilliseconds: number;
  run(): Promise<void>;
}

const MILLISECONDS_PER_MINUTE = 60_000;
export const minutes = (count: number): number => count * MILLISECONDS_PER_MINUTE;
