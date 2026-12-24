// argon2id hashing with OWASP's recommended cost (19 MiB, 2 passes, 1 lane). Hashes never leave this file's callers.
// verifyOrBurn() spends the same time for unknown accounts, so response timing does not reveal which emails exist.
import { Inject, Injectable } from '@nestjs/common';
import { hash, verify } from '@node-rs/argon2';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { PUBLISHED_PASSWORDS } from './published-passwords.js';

const ARGON2_OPTIONS = { memoryCost: 19_456, timeCost: 2, parallelism: 1 } as const;
/** Hash of a random value nobody knows; used only to spend verification time for unknown emails. */
const UNKNOWN_ACCOUNT_SECRET = crypto.randomUUID();

@Injectable()
export class PasswordHasher {
  private readonly decoyHash = hash(UNKNOWN_ACCOUNT_SECRET, ARGON2_OPTIONS);

  constructor(@Inject(ENVIRONMENT) private readonly environment: Environment) {}

  hash(password: string): Promise<string> {
    return hash(password, ARGON2_OPTIONS);
  }

  /** Returns false (after the same work) when there is no stored hash, or on a server for a password from this repository. */
  async verifyOrBurn(storedHash: string | undefined, password: string): Promise<boolean> {
    const isPublished =
      this.environment.NODE_ENV === 'production' && PUBLISHED_PASSWORDS.has(password);
    if (storedHash === undefined || isPublished) {
      await verify(await this.decoyHash, password);
      return false;
    }
    return verify(storedHash, password);
  }
}
