// The blocky avatar: a big head, a short torso, two arms with hands, two legs with feet.
// Proportions (studs, feet at y = 0, facing +Z). The head is as wide as the shoulders and about a third of the
// body height, which is what makes the figure read as a stylised boy from a full-length camera instead of a
// head on a box:
//   shoes 0.4, legs 1.45 (hip at 1.85), torso 2.0 x 1.35 x 1.0 (top at 3.2), head 2.0 x 1.75 on the torso top.
//   arms hang from the torso top corners: 0.62 x 1.15 with a 0.42 hand below, so the hands end at hip height.
// Total height 4.95, head 35% of it. Box edges are hard (no bevel).
import * as THREE from "three";
import type { CharacterDef } from "../../schema/cast";
import type { Pose } from "../anim/clips";
import { faceKey, type FaceOpts } from "./faces";
import { buildHair } from "./hair";
import { armSide, headTexture, legSide, torsoFront, torsoSide } from "./outfits";

/** head box: 2.0 wide, 1.75 tall. The lathe profile is authored at radius 0.6 / height 1.2 and scaled here. */
export const HEAD_W = 2.0;
export const HEAD_H = 1.75;
const BASE_W = 1.2, BASE_H = 1.2;
const TORSO_W = 2.0, TORSO_H = 1.35, TORSO_D = 1.0;
const LEG_W = 0.86, LEG_H = 1.45, LEG_D = 1.0, SHOE_H = 0.4, SHOE_D = 1.35;
const LEG_GAP = 0.07; // the two legs stand apart, so they read as two legs
const ARM_W = 0.62, ARM_H = 1.2, ARM_D = 0.8, HAND_H = 0.5;
const HIP_Y = SHOE_H + LEG_H; // 1.85
const TORSO_Y = HIP_Y + TORSO_H / 2; // 2.525
const SHOULDER_Y = HIP_Y + TORSO_H; // 3.2
export const BODY_H = SHOULDER_Y + HEAD_H; // 4.95

const HEAD_PROFILE: [number, number][] = [[0, 0], [0.36, 0], [0.52, 0.06], [0.59, 0.18], [0.6, 0.3], [0.6, 0.92], [0.57, 1.06], [0.48, 1.16], [0.32, 1.2], [0, 1.2]];
let HEAD: THREE.BufferGeometry | null = null;
export const headGeometry = () => {
  if (HEAD) return HEAD;
  // phiStart = -PI puts u = 0.5 at the front (+Z); v is remapped to be linear in height, then the whole head is
  // scaled up to HEAD_W x HEAD_H so the face decal and every hair style keep working at the new size
  HEAD = new THREE.LatheGeometry(HEAD_PROFILE.map(([r, y]) => new THREE.Vector2(r, y)), 40, -Math.PI, Math.PI * 2);
  const pos = HEAD.getAttribute("position"), uv = HEAD.getAttribute("uv");
  for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getY(i) / BASE_H);
  HEAD.scale(HEAD_W / BASE_W, HEAD_H / BASE_H, HEAD_W / BASE_W);
  HEAD.computeVertexNormals();
  return HEAD;
};
/** hair and hats are authored for the 1.2 x 1.2 head: scale them with it */
export const hairScale: [number, number, number] = [HEAD_W / BASE_W, HEAD_H / BASE_H, HEAD_W / BASE_W];
const LIMB = new THREE.BoxGeometry(ARM_W, ARM_H, ARM_D);
const HAND = new THREE.BoxGeometry(ARM_W * 1.02, HAND_H, ARM_D * 1.02);
const LEG = new THREE.BoxGeometry(LEG_W, LEG_H, LEG_D);
const FOOT = new THREE.BoxGeometry(LEG_W * 1.02, SHOE_H, SHOE_D);
const TORSO = new THREE.BoxGeometry(TORSO_W, TORSO_H, TORSO_D);
const ROUGH = 0.85; // avatars are matte: no visible specular in the reference
const mat = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: ROUGH, metalness: 0, ...o });
const d2r = Math.PI / 180;

export class Avatar {
  readonly root = new THREE.Group(); // place and yaw this
  private lean = new THREE.Group(); // torsoPitch + rootY
  private head = new THREE.Group();
  private shoulder: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private hip: Record<"L" | "R", THREE.Group> = { L: new THREE.Group(), R: new THREE.Group() };
  private headMat: THREE.MeshStandardMaterial;
  private expression = "";

  constructor(readonly def: CharacterDef, expression = "neutralTalk") {
    const { skin, outfit } = def;
    this.root.add(this.lean);
    const shadow = (m: THREE.Mesh) => { m.castShadow = true; m.receiveShadow = true; return m; };

    // torso material order: +x, -x, +y, -y, +z (front), -z
    const side = mat({ map: torsoSide(outfit.torso) }), top = mat({ color: outfit.torso.color });
    const torso = shadow(new THREE.Mesh(TORSO, [side, side, top, top, mat({ map: torsoFront(outfit.torso) }), side]));
    torso.position.y = TORSO_Y;
    this.lean.add(torso);

    // each limb is tinted a shade off the torso, so the arm and leg boxes read as separate volumes instead of
    // melting into one slab of the same colour
    const armM = mat({ map: armSide(outfit, skin) }), armTop = mat({ color: outfit.sleeves?.color ?? outfit.torso.color });
    armM.color.setScalar(0.84); armTop.color.setScalar(0.84);
    const hand = mat({ color: skin }); hand.color.multiplyScalar(1.06);
    const legM = mat({ map: legSide(outfit, skin) }), legTop = mat({ color: outfit.legs.color }), sole = mat({ color: outfit.legs.shoes ?? "#0c0a0e" });
    legM.color.setScalar(0.92); legTop.color.setScalar(0.92);
    for (const s of ["L", "R"] as const) {
      const sx = s === "L" ? 1 : -1;
      // shoulder pivot at the top corner of the torso; the arm box hangs outside it, the hand below the sleeve
      this.shoulder[s].position.set(sx * (TORSO_W / 2 + 0.045), SHOULDER_Y, 0); // a hair off the torso, so the seam shows
      this.shoulder[s].rotation.order = "ZXY";
      const arm = shadow(new THREE.Mesh(LIMB, [armM, armM, armTop, armM, armM, armM]));
      arm.position.set(sx * (ARM_W / 2), -ARM_H / 2, 0);
      this.shoulder[s].add(arm);
      const h = shadow(new THREE.Mesh(HAND, hand));
      h.position.set(sx * (ARM_W / 2), -ARM_H - HAND_H / 2, 0);
      this.shoulder[s].add(h);
      this.lean.add(this.shoulder[s]);
      // hip pivot at the top of the leg; the leg box hangs below it and the foot sticks out in front
      this.hip[s].position.set(sx * (LEG_W / 2 + LEG_GAP), HIP_Y, 0);
      const leg = shadow(new THREE.Mesh(LEG, [legM, legM, legTop, legM, legM, legM]));
      leg.position.y = -LEG_H / 2;
      this.hip[s].add(leg);
      const foot = shadow(new THREE.Mesh(FOOT, sole));
      foot.position.set(0, -LEG_H - SHOE_H / 2, (SHOE_D - LEG_D) / 2);
      this.hip[s].add(foot);
      this.lean.add(this.hip[s]);
    }

    this.head.position.set(0, SHOULDER_Y, 0);
    this.headMat = mat({ roughness: 0.7 });
    this.head.add(shadow(new THREE.Mesh(headGeometry(), this.headMat)));
    const hair = buildHair(def.hair.style, def.hair.color);
    hair.scale.set(...hairScale);
    this.head.add(hair);
    this.lean.add(this.head);
    this.setExpression(expression);
  }

  /** hide everything but the head (used by the expression sheet) */
  showOnlyHead() {
    for (const c of this.lean.children) c.visible = c === this.head;
  }

  /** swap the whole face decal (instant, as in the reference) */
  setExpression(name: string, opts?: FaceOpts) {
    const key = faceKey(name, opts);
    if (key === this.expression) return;
    this.expression = key;
    this.headMat.map = headTexture(this.def.skin, name, opts);
    this.headMat.needsUpdate = true;
  }

  /** apply a pose (degrees). Missing channels are 0 = rest. */
  setPose(p: Pose) {
    const v = (k: string) => p[k] ?? 0;
    for (const s of ["L", "R"] as const) {
      const sx = s === "L" ? 1 : -1;
      const pitch = v(`${s}.shoulderPitch`), roll = v(`${s}.shoulderRoll`);
      // roll always opens the arm outward, whether it hangs down or points up
      this.shoulder[s].rotation.set(-pitch * d2r, 0, sx * roll * d2r * (Math.cos(pitch * d2r) >= 0 ? 1 : -1));
      this.hip[s].rotation.set(-v(`${s}.hipPitch`) * d2r, 0, 0);
    }
    this.head.rotation.set(v("headPitch") * d2r, v("headYaw") * d2r, v("headRoll") * d2r, "YXZ");
    this.lean.rotation.x = v("torsoPitch") * d2r;
    this.lean.position.y = v("rootY");
  }

  /** attachment point at the end of an arm (for held props and hand VFX) */
  handAnchor(s: "L" | "R") {
    const a = new THREE.Object3D();
    a.position.set((s === "L" ? 1 : -1) * (ARM_W / 2), -(ARM_H + HAND_H), 0);
    this.shoulder[s].add(a);
    return a;
  }
}
