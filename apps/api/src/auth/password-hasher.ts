// argon2id hashing with OWASP's recommended cost (19 MiB, 2 passes, 1 lane). Hashes never leave this file's callers.
// verifyOrBurn() spends the same time for unknown accounts, so response timing does not reveal which emails exist.
import { Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';

const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
/** Hash of a random value nobody knows; used only to spend verification time for unknown emails. */
const UNKNOWN_ACCOUNT_SECRET = crypto.randomUUID();

@Injectable()
export class PasswordHasher {
  private readonly decoyHash = hash(UNKNOWN_ACCOUNT_SECRET, ARGON2_OPTIONS);

  hash(password: string): Promise<string> {
    return hash(password, ARGON2_OPTIONS);
  }

  /** Returns false (after the same work) when there is no stored hash. */
  async verifyOrBurn(storedHash: string | undefined, password: string): Promise<boolean> {
    if (storedHash === undefined) {
      await verify(await this.decoyHash, password);
      return false;
    }
    return verify(storedHash, password);
  }
}
