import * as THREE from 'three';
import type { Handoff } from '@/lib/run-state';
import { AGENT_IDS, type AgentId } from '@/lib/types';

const IVORY = 0xf2ebe0;
const ALERT = 0xff3b2e;
const ORB_COLOR: Record<AgentId, number> = {
  mastermind: 0xf2b54a,
  workhorse: 0x7fe0c0,
  devils_advocate: 0xff6a3d,
};
const ORBIT_RADIUS = 2.7;
const LOCK_RADIUS = 2.25;
const LOCK_ANGLE: Record<AgentId, number> = {
  mastermind: -Math.PI / 2,
  workhorse: Math.PI / 6,
  devils_advocate: (5 * Math.PI) / 6,
};
const START_ANGLE: Record<AgentId, number> = {
  mastermind: 0,
  workhorse: (2 * Math.PI) / 3,
  devils_advocate: (4 * Math.PI) / 3,
};
const ORB_GEOMETRY: Record<AgentId, () => THREE.BufferGeometry> = {
  mastermind: () => new THREE.TorusGeometry(0.42, 0.13, 24, 72),
  workhorse: () => new THREE.SphereGeometry(0.4, 40, 40),
  devils_advocate: () => new THREE.DodecahedronGeometry(0.46, 0),
};
const BURST_COUNT = 160;
const PACKET_SECONDS = 0.9;
const GLITCH_SECONDS = 0.5;

export interface SceneInput {
  activeAgent: AgentId | null;
  locked: boolean;
}

interface Orb {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  angle: number;
  position: THREE.Vector3;
  target: THREE.Vector3;
  glow: number;
  scale: number;
}

interface Travel {
  from: AgentId;
  to: AgentId;
  progress: number;
}

const approach = (deltaSeconds: number, rate: number): number => 1 - Math.exp(-deltaSeconds * rate);
const ease = (current: number, target: number, deltaSeconds: number, rate: number): number =>
  current + (target - current) * approach(deltaSeconds, rate);

function randomInSphere(radius: number): [number, number, number] {
  let x: number;
  let y: number;
  let z: number;
  do {
    x = Math.random() * 2 - 1;
    y = Math.random() * 2 - 1;
    z = Math.random() * 2 - 1;
  } while (x * x + y * y + z * z > 1);
  return [x * radius, y * radius, z * radius];
}

function createOrb(id: AgentId): Orb {
  const material = new THREE.MeshStandardMaterial({
    color: ORB_COLOR[id],
    emissive: ORB_COLOR[id],
    emissiveIntensity: 0.3,
    roughness: 0.3,
    metalness: 0.15,
    flatShading: id === 'devils_advocate',
  });
  return {
    mesh: new THREE.Mesh(ORB_GEOMETRY[id](), material),
    material,
    angle: START_ANGLE[id],
    position: new THREE.Vector3(),
    target: new THREE.Vector3(),
    glow: 0.3,
    scale: 1,
  };
}

/**
 * Plain three.js scene for the agent room. Kept free of React so the animation loop
 * is one object with no per-frame allocation beyond the beam attribute write.
 */
export class AgentSceneGraph {
  readonly root = new THREE.Group();
  readonly pointerTarget = { x: 0, y: 0 };

  private readonly pointer = { x: 0, y: 0 };
  private readonly rig = new THREE.Group();
  private readonly core = new THREE.Group();
  private readonly wireMaterial = new THREE.MeshBasicMaterial({
    color: IVORY,
    wireframe: true,
    transparent: true,
    opacity: 0.4,
  });
  private readonly solidMaterial = new THREE.MeshStandardMaterial({
    color: 0x2b2017,
    emissive: 0x4a2e12,
    emissiveIntensity: 0.7,
    roughness: 0.35,
    metalness: 0.1,
    transparent: true,
    opacity: 0,
  });
  private readonly wire = new THREE.Mesh(new THREE.IcosahedronGeometry(1.4, 1), this.wireMaterial);
  private readonly solid = new THREE.Mesh(new THREE.IcosahedronGeometry(1.25, 2), this.solidMaterial);
  private readonly orbs: Record<AgentId, Orb>;
  private readonly beamMaterial = new THREE.LineBasicMaterial({ color: ORB_COLOR.mastermind, transparent: true, opacity: 0 });
  private readonly beamAttribute = new THREE.BufferAttribute(new Float32Array(6), 3);
  private readonly beam: THREE.Line;
  private readonly sparkMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 });
  private readonly spark: THREE.Mesh;
  private readonly ambient: THREE.Points;
  private readonly burstPositions = new Float32Array(BURST_COUNT * 3);
  private readonly burstVelocities = new Float32Array(BURST_COUNT * 3);
  private readonly burstAttribute = new THREE.BufferAttribute(this.burstPositions, 3);
  private readonly burstMaterial = new THREE.PointsMaterial({
    size: 0.07,
    vertexColors: true,
    transparent: true,
    opacity: 0,
    depthWrite: false,
  });
  private travel: Travel | null = null;
  private travelColor = ORB_COLOR.mastermind;
  private glitchSecondsLeft = 0;
  private burstLife = 0;

  constructor(ambientCount: number) {
    const key = new THREE.PointLight(0xffc56b, 1.6, 40);
    key.position.set(4, 4, 6);
    const rim = new THREE.PointLight(0x7fe0c0, 0.9, 40);
    rim.position.set(-5, -3, 4);
    this.root.add(new THREE.AmbientLight(0xfff1dc, 0.55), key, rim, this.rig);

    const halo = new THREE.Mesh(
      new THREE.SphereGeometry(1.9, 32, 32),
      new THREE.MeshBasicMaterial({ color: 0xffc56b, transparent: true, opacity: 0.035, side: THREE.BackSide, depthWrite: false }),
    );
    this.core.add(halo, this.solid, this.wire);
    this.rig.add(this.core);

    this.orbs = Object.fromEntries(AGENT_IDS.map((id) => [id, createOrb(id)])) as Record<AgentId, Orb>;
    for (const id of AGENT_IDS) this.rig.add(this.orbs[id].mesh);

    const beamGeometry = new THREE.BufferGeometry();
    beamGeometry.setAttribute('position', this.beamAttribute);
    this.beam = new THREE.Line(beamGeometry, this.beamMaterial);
    this.spark = new THREE.Mesh(new THREE.SphereGeometry(0.08, 16, 16), this.sparkMaterial);
    this.rig.add(this.beam, this.spark);

    const ambientPositions = new Float32Array(ambientCount * 3);
    for (let index = 0; index < ambientCount; index++) {
      ambientPositions.set(randomInSphere(6), index * 3);
    }
    const ambientGeometry = new THREE.BufferGeometry();
    ambientGeometry.setAttribute('position', new THREE.BufferAttribute(ambientPositions, 3));
    this.ambient = new THREE.Points(
      ambientGeometry,
      new THREE.PointsMaterial({ color: IVORY, size: 0.03, transparent: true, opacity: 0.55, depthWrite: false }),
    );
    this.root.add(this.ambient);

    const palette = [0xf2b54a, 0x7fe0c0, IVORY].map((hex) => new THREE.Color(hex));
    const burstColors = new Float32Array(BURST_COUNT * 3);
    for (let index = 0; index < BURST_COUNT; index++) {
      const color = palette[index % palette.length];
      if (color) burstColors.set([color.r, color.g, color.b], index * 3);
    }
    const burstGeometry = new THREE.BufferGeometry();
    burstGeometry.setAttribute('position', this.burstAttribute);
    burstGeometry.setAttribute('color', new THREE.BufferAttribute(burstColors, 3));
    this.root.add(new THREE.Points(burstGeometry, this.burstMaterial));
  }

  sendPacket(handoff: Handoff): void {
    this.travelColor = handoff.tone === 'alert' ? ALERT : ORB_COLOR[handoff.from];
    this.beamMaterial.color.setHex(this.travelColor);
    this.sparkMaterial.color.setHex(this.travelColor);
    this.travel = { from: handoff.from, to: handoff.to, progress: 0 };
  }

  glitch(): void {
    this.glitchSecondsLeft = GLITCH_SECONDS;
  }

  burst(): void {
    for (let index = 0; index < BURST_COUNT; index++) {
      const [x, y, z] = randomInSphere(1);
      const speed = 1.5 + Math.random() * 2.5;
      this.burstPositions.set([0, 0, 0], index * 3);
      this.burstVelocities.set([x * speed, y * speed, z * speed * 0.4], index * 3);
    }
    this.burstLife = 1;
  }

  update(deltaSeconds: number, input: SceneInput): void {
    this.updateOrbs(deltaSeconds, input);
    this.updateCore(deltaSeconds, input.locked);
    this.updatePointer(deltaSeconds);
    this.updateTravel(deltaSeconds);
    this.updateBurst(deltaSeconds);
  }

  private updateOrbs(deltaSeconds: number, { activeAgent, locked }: SceneInput): void {
    for (const id of AGENT_IDS) {
      const orb = this.orbs[id];
      const isActive = activeAgent === id;
      if (!locked) orb.angle += (isActive ? 1.1 : 0.32) * deltaSeconds;

      if (locked) {
        const angle = LOCK_ANGLE[id];
        orb.target.set(Math.cos(angle) * LOCK_RADIUS, Math.sin(angle) * LOCK_RADIUS, 0);
      } else {
        orb.target.set(
          Math.cos(orb.angle) * ORBIT_RADIUS,
          Math.sin(orb.angle * 2) * 0.25,
          Math.sin(orb.angle) * ORBIT_RADIUS * 0.45,
        );
      }
      orb.position.lerp(orb.target, approach(deltaSeconds, 4));
      orb.mesh.position.copy(orb.position);
      orb.mesh.rotation.y += deltaSeconds * (isActive ? 1.4 : 0.5);
      orb.mesh.rotation.x += deltaSeconds * 0.2;

      orb.glow = ease(orb.glow, locked ? 0.7 : isActive ? 1.2 : 0.3, deltaSeconds, 5);
      orb.material.emissiveIntensity = orb.glow;
      orb.scale = ease(orb.scale, isActive ? 1.15 : 1, deltaSeconds, 6);
      orb.mesh.scale.setScalar(orb.scale);
    }
  }

  private updateCore(deltaSeconds: number, locked: boolean): void {
    this.solidMaterial.opacity = ease(this.solidMaterial.opacity, locked ? 0.92 : 0, deltaSeconds, 3);
    this.wireMaterial.opacity = ease(this.wireMaterial.opacity, locked ? 0.2 : 0.4, deltaSeconds, 3);
    this.core.rotation.y += deltaSeconds * 0.12;
    this.ambient.rotation.y += deltaSeconds * 0.02;

    if (this.glitchSecondsLeft > 0) {
      this.glitchSecondsLeft = Math.max(0, this.glitchSecondsLeft - deltaSeconds);
      this.wire.position.set((Math.random() - 0.5) * 0.14, (Math.random() - 0.5) * 0.05, 0);
      this.wireMaterial.color.setHex(Math.random() < 0.5 ? ORB_COLOR.devils_advocate : IVORY);
    } else {
      this.wire.position.set(0, 0, 0);
      this.wireMaterial.color.setHex(IVORY);
    }
  }

  private updatePointer(deltaSeconds: number): void {
    this.pointer.x = ease(this.pointer.x, this.pointerTarget.x, deltaSeconds, 3);
    this.pointer.y = ease(this.pointer.y, this.pointerTarget.y, deltaSeconds, 3);
    this.rig.rotation.y = this.pointer.x * 0.25;
    this.rig.rotation.x = this.pointer.y * 0.15;
  }

  private updateTravel(deltaSeconds: number): void {
    if (!this.travel) {
      this.beamMaterial.opacity = 0;
      this.sparkMaterial.opacity = 0;
      return;
    }

    this.travel.progress = Math.min(1, this.travel.progress + deltaSeconds / PACKET_SECONDS);
    const progress = this.travel.progress;
    const from = this.orbs[this.travel.from].position;
    const to = this.orbs[this.travel.to].position;
    const positions = this.beamAttribute.array as Float32Array;
    positions.set([from.x, from.y, from.z, to.x, to.y, to.z]);
    this.beamAttribute.needsUpdate = true;

    const pulse = Math.sin(Math.PI * progress);
    this.beamMaterial.opacity = pulse * 0.7;
    this.spark.position.lerpVectors(from, to, progress);
    this.sparkMaterial.opacity = pulse;

    if (progress >= 1) this.travel = null;
  }

  private updateBurst(deltaSeconds: number): void {
    if (this.burstLife <= 0) return;

    this.burstLife = Math.max(0, this.burstLife - deltaSeconds * 0.45);
    const drag = Math.max(0, 1 - deltaSeconds * 1.4);
    for (let component = 0; component < BURST_COUNT * 3; component++) {
      this.burstVelocities[component] = (this.burstVelocities[component] ?? 0) * drag;
      if (component % 3 === 1) this.burstVelocities[component] = (this.burstVelocities[component] ?? 0) - deltaSeconds * 1.2;
      this.burstPositions[component] = (this.burstPositions[component] ?? 0) + (this.burstVelocities[component] ?? 0) * deltaSeconds;
    }
    this.burstAttribute.needsUpdate = true;
    this.burstMaterial.opacity = Math.min(1, this.burstLife * 1.6);
  }
}
