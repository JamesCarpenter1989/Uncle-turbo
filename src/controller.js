// controller.js — STAGE 0 arcade controller (no physics).
// It owns the tuk-tuk's kinematic state and writes it to the model each frame.
// Stage 1 replaces this file with a Rapier-driven controller; the model
// (tuktuk.js) and the input (input.js) do not need to change.
//
// Interface to keep in stage 1:
//   controller.update(dt, input)   input = { steer: -1..1, throttle: -1..1 }
//   controller.apply(tukTukGroup)  writes position / yaw / body lean
//   controller.x, .z, .speed (m/s), .heading (rad, + = towards +X)
export class ArcadeController {
  constructor(o = {}) {
    this.cruise = o.cruise ?? 13.5;  // m/s ≈ 49 km/h
    this.limitX = o.limitX ?? 6.0;   // stay between the kerbs
    this.x = 0; this.z = 0;
    this.speed = 0; this.heading = 0;
    this.steer = 0;                  // smoothed steering input
    this.active = false;             // false = parked (start screen)
    this.time = 0;
    this.odo = 0;                    // metres travelled (drives wheel spin)
  }

  update(dt, input) {
    this.time += dt;
    // auto-accelerate to cruise; up/W = a little boost, down/S = slow down
    const t = input.throttle;
    const target = this.active ? this.cruise * (t > 0 ? 1 + 0.4 * t : 1 + 0.6 * t) : 0;
    this.speed += (target - this.speed) * (1 - Math.exp(-dt * 1.1));
    this.steer += (input.steer - this.steer) * (1 - Math.exp(-dt * 6));
    // heading follows steering; no sideways drift when nearly stopped
    this.heading = this.steer * 0.34 * Math.min(1, this.speed / 5);
    this.odo += this.speed * dt;
    this.x += Math.sin(this.heading) * this.speed * dt;
    this.z -= Math.cos(this.heading) * this.speed * dt;
    // clamp to the road and straighten up against the kerb
    if (Math.abs(this.x) > this.limitX) {
      this.x = Math.sign(this.x) * this.limitX;
      if (Math.sign(this.steer) === Math.sign(this.x)) this.steer *= 0.6;
    }
  }

  apply(group) {
    const { body, steer, wheels, wheelRadius } = group.userData;
    group.position.set(this.x, 0, this.z);
    group.rotation.y = -this.heading;
    // three-wheelers lean OUT of the corner; plus a little engine shake
    const k = Math.min(1, this.speed / this.cruise);
    body.rotation.z = this.steer * 0.07 * k;
    // (cosmetic only, kept very small and smooth: a hard 8 mm bounce moved the whole model by more
    // than a pixel five times a second, which read as the lamps and LED strips flickering)
    body.rotation.x = Math.sin(this.time * 23) * 0.0007 * k;
    body.position.y = (0.5 + 0.5 * Math.sin(this.time * 15)) * 0.0014 * k;
    steer.rotation.y = -this.steer * 0.3;
    if (wheels) { // separate wheel meshes: spin with distance travelled
      wheels.front.rotation.x = -this.odo / wheelRadius.front;
      wheels.rearL.rotation.x = wheels.rearR.rotation.x = -this.odo / wheelRadius.rear;
    }
  }
}
