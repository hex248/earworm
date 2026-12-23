/** Poses are far apart, so a spring takes several small steps between them to stay steady. */
const STEP = 1 / 120;

/** A value that chases a target and overshoots a little. */
export class Spring {
  at = 0;
  private speed = 0;

  constructor(
    private readonly stiffness: number,
    private readonly damping: number,
  ) {}

  push(speed: number) {
    this.speed += speed;
  }

  to(target: number, dt: number) {
    for (let left = Math.min(dt, 0.25); left > 0; left -= STEP) {
      const step = Math.min(left, STEP);
      this.speed += ((target - this.at) * this.stiffness - this.speed * this.damping) * step;
      this.at += this.speed * step;
    }
  }
}
