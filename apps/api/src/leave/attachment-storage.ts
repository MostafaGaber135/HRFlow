// Private disk storage for leave attachments under UPLOAD_DIR/<company>/<random id>. Nothing here is served
// statically: the only way out is the download route, which checks who is asking first.
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { access, mkdir, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { Readable } from 'node:stream';
import { Inject, Injectable } from '@nestjs/common';
import { ENVIRONMENT, type Environment } from '../config/environment.js';
import { ApiException } from '../common/api-exception.js';

const OWNER_ONLY_FILE = 0o600;

@Injectable()
export class AttachmentStorage {
  private readonly root: string;

  constructor(@Inject(ENVIRONMENT) environment: Pick<Environment, 'UPLOAD_DIR'>) {
    this.root = resolve(environment.UPLOAD_DIR);
  }

  /** Writes the file under a generated key; the original name never reaches the disk. */
  async save(companyId: string, content: Buffer): Promise<string> {
    const key = `${companyId}/${randomUUID()}`;
    const path = this.pathOf(key);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content, { flag: 'wx', mode: OWNER_ONLY_FILE });
    return key;
  }

  async open(key: string): Promise<Readable> {
    const path = this.pathOf(key);
    try {
      await access(path);
    } catch {
      throw new ApiException('NOT_FOUND');
    }
    return createReadStream(path);
  }

  async remove(key: string): Promise<void> {
    await rm(this.pathOf(key), { force: true });
  }

  private pathOf(key: string): string {
    const path = resolve(this.root, key);
    if (!path.startsWith(this.root + sep))
      throw new Error('Attachment key leaves the upload folder');
    return path;
  }
}
