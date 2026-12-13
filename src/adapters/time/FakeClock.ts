import type { Clock } from '../../application/ports/Clock.js';

export class FakeClock implements Clock {
  private currentMs: number;

  constructor(initialDate = new Date('2026-12-08T23:20:00.000Z')) {
    this.currentMs = initialDate.getTime();
  }

  now(): Date {
    return new Date(this.currentMs);
  }

  nowSeconds(): number {
    return Math.floor(this.currentMs / 1000);
  }

  advanceSeconds(seconds: number): void {
    this.currentMs += seconds * 1000;
  }
}