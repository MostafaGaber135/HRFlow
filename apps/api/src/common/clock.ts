// The server clock behind every attendance time. Injected so tests can pin "now"; the client's clock is
// never used for a check-in or check-out time.
import { Injectable } from '@nestjs/common';

@Injectable()
export class Clock {
  now(): Date {
    return new Date();
  }
}
