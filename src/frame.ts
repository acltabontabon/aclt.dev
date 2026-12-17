/**
 * Pace expensive canvas paints against the display clock. Carry fractional
 * time forward so a 33.3ms frame doesn't have to wait for a third 60Hz tick.
 * After a stall, paint once and start fresh. Simulation still uses real time.
 */
export class FramePacer {
  private last?: number;

  due(now: number, interval: number): boolean {
    if (this.last === undefined || now - this.last >= 2 * interval) {
      this.last = now;
      return true;
    }
    if (now - this.last + 0.5 < interval) return false;
    this.last += interval;
    return true;
  }
}
