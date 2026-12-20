import React, { useEffect, useMemo, useRef } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";

const VIADUCT_Y = 2.6;

function buildParallelCurves() {
  const basePts = [
    new THREE.Vector3(-34, VIADUCT_Y, 6.2),
    new THREE.Vector3(-22, VIADUCT_Y, 3.4),
    new THREE.Vector3(-10, VIADUCT_Y, 0.2),
    new THREE.Vector3(2, VIADUCT_Y, -1.6),
    new THREE.Vector3(14, VIADUCT_Y, -0.8),
    new THREE.Vector3(26, VIADUCT_Y, 2.2),
    new THREE.Vector3(36, VIADUCT_Y, 5.2),
  ];
  const center = new THREE.CatmullRomCurve3(basePts, false, "catmullrom", 0.5);

  const offsetCurve = (lateral: number, lift = 0) => {
    const pts: THREE.Vector3[] = [];
    const up = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i <= 96; i++) {
      const t = i / 96;
      const p = center.getPointAt(t);
      const tan = center.getTangentAt(t).normalize();
      const right = new THREE.Vector3().crossVectors(tan, up).normalize();
      pts.push(p.clone().addScaledVector(right, lateral).add(new THREE.Vector3(0, lift, 0)));
    }
    return new THREE.CatmullRomCurve3(pts);
  };

  return {
    center,
    trackA: offsetCurve(-0.82, 0.08),
    trackB: offsetCurve(0.82, 0.08),
    railAL: offsetCurve(-1.05, 0.14),
    railAR: offsetCurve(-0.59, 0.14),
    railBL: offsetCurve(0.59, 0.14),
    railBR: offsetCurve(1.05, 0.14),
  };
}

const AtmosphericSky: React.FC = () => {
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color("#7C97C9") },
        midColor: { value: new THREE.Color("#CFD8F0") },
        horizonColor: { value: new THREE.Color("#EFE4F2") },
        sunDir: { value: new THREE.Vector3(-0.42, 0.24, -0.87).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vWorldPos = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPos;
        void main() {
          vec3 dir = normalize(vWorldPos);
          float h = clamp(dir.y * 1.45 + 0.06, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.34, h));
          col = mix(col, topColor, smoothstep(0.28, 0.92, h));
          float halo = pow(max(dot(dir, sunDir), 0.0), 16.0);
          float disc = pow(max(dot(dir, sunDir), 0.0), 260.0);
          col += vec3(1.0, 0.91, 0.76) * halo * 0.45;
          col += vec3(1.0, 0.98, 0.93) * disc * 0.75;
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, []);

  useEffect(() => () => material.dispose(), [material]);

  return (
    <mesh material={material} scale={[120, 120, 120]}>
      <sphereGeometry args={[1, 32, 24]} />
    </mesh>
  );
};

const SoftClouds: React.FC = () => {
  const ref = useRef<THREE.Group>(null);
  const clouds = useMemo(
    () => [
      { pos: [-26, 9.5, -24] as [number, number, number], s: 2.3 },
      { pos: [-6, 11.2, -30] as [number, number, number], s: 2.8 },
      { pos: [16, 10.1, -26] as [number, number, number], s: 2.4 },
      { pos: [32, 8.8, -20] as [number, number, number], s: 1.9 },
      { pos: [-16, 4.2, -16] as [number, number, number], s: 1.6 },
      { pos: [12, 3.6, -15] as [number, number, number], s: 1.75 },
    ],
    []
  );

  useFrame(({ clock }) => {
    if (!ref.current) return;
    const t = clock.getElapsedTime();
    ref.current.children.forEach((child, i) => {
      child.position.x = clouds[i].pos[0] + Math.sin(t * 0.08 + i * 1.3) * 1.8;
    });
  });

  return (
    <group ref={ref}>
      {clouds.map((c, i) => (
        <group key={i} position={c.pos} scale={c.s}>
          <mesh>
            <sphereGeometry args={[1.15, 14, 12]} />
            <meshStandardMaterial color="#FFFFFF" transparent opacity={0.62} roughness={1} />
          </mesh>
          <mesh position={[1.05, -0.2, 0.1]}>
            <sphereGeometry args={[0.85, 12, 10]} />
            <meshStandardMaterial color="#F2F7FC" transparent opacity={0.55} roughness={1} />
          </mesh>
          <mesh position={[-1.0, -0.22, -0.05]}>
            <sphereGeometry args={[0.82, 12, 10]} />
            <meshStandardMaterial color="#F7FAFD" transparent opacity={0.55} roughness={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const ConiferTree: React.FC<{ position: [number, number, number]; scale?: number; tint?: number }> = ({
  position,
  scale = 1,
  tint = 0,
}) => {
  const c1 = tint % 3 === 0 ? "#4D7C72" : tint % 3 === 1 ? "#5E8E81" : "#3E6B64";
  const c2 = tint % 3 === 0 ? "#66988B" : tint % 3 === 1 ? "#77A598" : "#558278";
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.35, 0]} castShadow>
        <cylinderGeometry args={[0.07, 0.11, 0.7, 6]} />
        <meshStandardMaterial color="#6D5E52" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.95, 0]} castShadow>
        <coneGeometry args={[0.52, 1.15, 7]} />
        <meshStandardMaterial color={c1} roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.48, 0]} castShadow>
        <coneGeometry args={[0.38, 0.9, 7]} />
        <meshStandardMaterial color={c2} roughness={0.9} />
      </mesh>
    </group>
  );
};

const TwinTrackViaduct: React.FC<{ curves: ReturnType<typeof buildParallelCurves> }> = ({ curves }) => {
  const { segments, sleepers, piers, portals, railGeos } = useMemo(() => {
    const segs: { pos: THREE.Vector3; rotY: number; len: number }[] = [];
    const count = 82;
    for (let i = 0; i < count; i++) {
      const p0 = curves.center.getPointAt(i / count);
      const p1 = curves.center.getPointAt((i + 1) / count);
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const v = p1.clone().sub(p0);
      segs.push({
        pos: new THREE.Vector3(mid.x, VIADUCT_Y - 0.24, mid.z),
        rotY: Math.atan2(v.x, v.z),
        len: v.length() + 0.1,
      });
    }

    const slps: { pos: THREE.Vector3; rotY: number }[] = [];
    for (let i = 0; i <= 92; i++) {
      const t = i / 92;
      const pA = curves.trackA.getPointAt(t);
      const tanA = curves.trackA.getTangentAt(t);
      const pB = curves.trackB.getPointAt(t);
      const tanB = curves.trackB.getTangentAt(t);
      slps.push({ pos: new THREE.Vector3(pA.x, VIADUCT_Y + 0.04, pA.z), rotY: Math.atan2(tanA.x, tanA.z) });
      slps.push({ pos: new THREE.Vector3(pB.x, VIADUCT_Y + 0.04, pB.z), rotY: Math.atan2(tanB.x, tanB.z) });
    }

    const prs: { pos: THREE.Vector3; rotY: number }[] = [];
    for (let i = 1; i <= 11; i++) {
      const t = i / 12;
      const p = curves.center.getPointAt(t);
      const tan = curves.center.getTangentAt(t);
      prs.push({ pos: new THREE.Vector3(p.x, (VIADUCT_Y - 0.45) / 2, p.z), rotY: Math.atan2(tan.x, tan.z) });
    }

    const prt: { pos: THREE.Vector3; rotY: number }[] = [];
    for (let i = 0; i <= 8; i++) {
      const t = 0.06 + (i / 8) * 0.88;
      const p = curves.center.getPointAt(t);
      const tan = curves.center.getTangentAt(t);
      prt.push({ pos: new THREE.Vector3(p.x, VIADUCT_Y, p.z), rotY: Math.atan2(tan.x, tan.z) });
    }

    return {
      segments: segs,
      sleepers: slps,
      piers: prs,
      portals: prt,
      railGeos: [
        new THREE.TubeGeometry(curves.railAL, 96, 0.03, 6, false),
        new THREE.TubeGeometry(curves.railAR, 96, 0.03, 6, false),
        new THREE.TubeGeometry(curves.railBL, 96, 0.03, 6, false),
        new THREE.TubeGeometry(curves.railBR, 96, 0.03, 6, false),
      ],
    };
  }, [curves]);

  useEffect(() => {
    return () => railGeos.forEach((g) => g.dispose());
  }, [railGeos]);

  return (
    <group>
      {/* Concrete viaduct girder deck */}
      {segments.map((s, i) => (
        <group key={i} position={s.pos} rotation={[0, s.rotY, 0]}>
          <mesh receiveShadow castShadow>
            <boxGeometry args={[3.2, 0.46, s.len]} />
            <meshStandardMaterial color="#D8E2EA" roughness={0.86} />
          </mesh>
          <mesh position={[0, 0.25, 0]} receiveShadow>
            <boxGeometry args={[2.72, 0.05, s.len]} />
            <meshStandardMaterial color="#BAC7D2" roughness={0.95} />
          </mesh>
          {/* Safety parapet curbs */}
          <mesh position={[-1.52, 0.34, 0]}>
            <boxGeometry args={[0.14, 0.24, s.len]} />
            <meshStandardMaterial color="#E6EEF3" roughness={0.8} />
          </mesh>
          <mesh position={[1.52, 0.34, 0]}>
            <boxGeometry args={[0.14, 0.24, s.len]} />
            <meshStandardMaterial color="#E6EEF3" roughness={0.8} />
          </mesh>
        </group>
      ))}

      {/* Sleepers */}
      {sleepers.map((s, i) => (
        <mesh key={i} position={s.pos} rotation={[0, s.rotY, 0]}>
          <boxGeometry args={[0.76, 0.05, 0.12]} />
          <meshStandardMaterial color="#5E6E7B" roughness={0.9} />
        </mesh>
      ))}

      {/* Gleaming steel rails */}
      {railGeos.map((g, i) => (
        <mesh key={i} geometry={g}>
          <meshStandardMaterial color="#445463" metalness={0.82} roughness={0.28} />
        </mesh>
      ))}

      {/* Tall tapered concrete piers */}
      {piers.map((p, i) => (
        <group key={i} position={p.pos} rotation={[0, p.rotY, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[1.6, VIADUCT_Y - 0.35, 0.56]} />
            <meshStandardMaterial color="#CFDADF" roughness={0.88} />
          </mesh>
          <mesh position={[0, (VIADUCT_Y - 0.35) / 2 - 0.1, 0]}>
            <boxGeometry args={[2.75, 0.24, 0.78]} />
            <meshStandardMaterial color="#C2D0D8" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* Overhead catenary gantry portals */}
      {portals.map((p, i) => (
        <group key={i} position={p.pos} rotation={[0, p.rotY, 0]}>
          <mesh position={[-1.62, 1.35, 0]}>
            <cylinderGeometry args={[0.04, 0.05, 2.7, 6]} />
            <meshStandardMaterial color="#6D7E8C" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[1.62, 1.35, 0]}>
            <cylinderGeometry args={[0.04, 0.05, 2.7, 6]} />
            <meshStandardMaterial color="#6D7E8C" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0, 2.55, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.03, 0.03, 3.3, 6]} />
            <meshStandardMaterial color="#6D7E8C" metalness={0.6} roughness={0.35} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const ExpressCar: React.FC<{ isLead?: boolean; isTail?: boolean; accentColor: string }> = ({
  isLead = false,
  isTail = false,
  accentColor,
}) => (
  <group>
    {/* Bogies / underframe */}
    <mesh position={[0, 0.16, 0]} castShadow>
      <boxGeometry args={[0.56, 0.16, isLead || isTail ? 2.25 : 2.15]} />
      <meshStandardMaterial color="#182C3E" roughness={0.55} />
    </mesh>
    {/* Main carriage shell */}
    <mesh position={[0, 0.52, 0]} castShadow>
      <boxGeometry args={[0.64, 0.56, isLead || isTail ? 2.2 : 2.12]} />
      <meshStandardMaterial color="#F8FAFC" roughness={0.28} metalness={0.14} />
    </mesh>
    {/* Livery accent stripe */}
    <mesh position={[0, 0.36, 0]}>
      <boxGeometry args={[0.655, 0.095, isLead || isTail ? 2.22 : 2.13]} />
      <meshStandardMaterial color={accentColor} roughness={0.28} metalness={0.15} />
    </mesh>
    {/* Subtle secondary slate stripe */}
    <mesh position={[0, 0.28, 0]}>
      <boxGeometry args={[0.652, 0.035, isLead || isTail ? 2.21 : 2.12]} />
      <meshStandardMaterial color="#1E2B44" roughness={0.35} />
    </mesh>
    {/* Roof fairing + HVAC pod */}
    <mesh position={[0, 0.82, 0]}>
      <boxGeometry args={[0.54, 0.08, isLead || isTail ? 2.12 : 2.04]} />
      <meshStandardMaterial color="#DCE6ED" roughness={0.4} />
    </mesh>
    <mesh position={[0, 0.88, 0]}>
      <boxGeometry args={[0.38, 0.06, 0.85]} />
      <meshStandardMaterial color="#C8D6DF" roughness={0.5} />
    </mesh>
    {/* Continuous panoramic tinted windows */}
    <mesh position={[0.324, 0.58, 0]}>
      <boxGeometry args={[0.012, 0.19, 1.72]} />
      <meshStandardMaterial
        color="#1D3852"
        emissive="#FFE4B5"
        emissiveIntensity={0.42}
        roughness={0.12}
        metalness={0.4}
      />
    </mesh>
    <mesh position={[-0.324, 0.58, 0]}>
      <boxGeometry args={[0.012, 0.19, 1.72]} />
      <meshStandardMaterial
        color="#1D3852"
        emissive="#FFE4B5"
        emissiveIntensity={0.42}
        roughness={0.12}
        metalness={0.4}
      />
    </mesh>
    {isLead && (
      <>
        <mesh position={[0, 0.45, 1.24]} rotation={[0.36, 0, 0]} castShadow>
          <boxGeometry args={[0.62, 0.48, 0.42]} />
          <meshStandardMaterial color="#1E2B44" roughness={0.25} metalness={0.2} />
        </mesh>
        <mesh position={[0, 0.62, 1.28]} rotation={[0.36, 0, 0]}>
          <boxGeometry args={[0.5, 0.22, 0.18]} />
          <meshStandardMaterial color="#234869" roughness={0.1} metalness={0.5} />
        </mesh>
        <mesh position={[-0.18, 0.36, 1.46]}>
          <sphereGeometry args={[0.055, 10, 10]} />
          <meshStandardMaterial color="#FFF6DC" emissive="#FFE8A6" emissiveIntensity={1.9} />
        </mesh>
        <mesh position={[0.18, 0.36, 1.46]}>
          <sphereGeometry args={[0.055, 10, 10]} />
          <meshStandardMaterial color="#FFF6DC" emissive="#FFE8A6" emissiveIntensity={1.9} />
        </mesh>
      </>
    )}
    {isTail && (
      <mesh position={[0, 0.45, -1.22]} rotation={[-0.32, 0, 0]} castShadow>
        <boxGeometry args={[0.62, 0.46, 0.38]} />
        <meshStandardMaterial color="#1E2B44" roughness={0.28} />
      </mesh>
    )}
  </group>
);

const MovingExpressTrain: React.FC<{
  curve: THREE.CatmullRomCurve3;
  direction: 1 | -1;
  speed: number;
  startOffset: number;
  accentColor: string;
}> = ({ curve, direction, speed, startOffset, accentColor }) => {
  const carCount = 5;
  const carRefs = useRef<(THREE.Group | null)[]>([]);
  const progressRef = useRef(startOffset);
  const spacing = 0.036;

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    progressRef.current += dt * speed * direction;
    if (direction === 1 && progressRef.current > 1.22) progressRef.current = -0.05;
    if (direction === -1 && progressRef.current < -0.22) progressRef.current = 1.05;

    carRefs.current.forEach((group, idx) => {
      if (!group) return;
      const t = progressRef.current - idx * spacing * direction;
      if (t < 0.01 || t > 0.99) {
        group.visible = false;
        return;
      }
      group.visible = true;
      const pos = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      if (direction === -1) tan.negate();
      group.position.set(pos.x, pos.y + 0.04, pos.z);
      group.lookAt(pos.x + tan.x, pos.y + 0.04 + tan.y, pos.z + tan.z);
    });
  });

  return (
    <group>
      {Array.from({ length: carCount }).map((_, idx) => (
        <group
          key={idx}
          ref={(el) => {
            carRefs.current[idx] = el;
          }}
        >
          <ExpressCar
            isLead={idx === 0}
            isTail={idx === carCount - 1}
            accentColor={accentColor}
          />
        </group>
      ))}
    </group>
  );
};

const CinematicCamera: React.FC = () => {
  useFrame(({ camera, clock }) => {
    const t = clock.getElapsedTime();
    const x = Math.sin(t * 0.1) * 4.5 + 1.2;
    const y = 7.4 + Math.sin(t * 0.14) * 0.65;
    const z = 19.2 + Math.cos(t * 0.09) * 1.4;
    camera.position.set(x, y, z);
    camera.lookAt(0, 2.3, -0.8);
  });
  return null;
};

const RailwayValleyScene: React.FC = () => {
  const curves = useMemo(() => buildParallelCurves(), []);
  const trees = useMemo(
    () => [
      { pos: [-22, 0, -5.5] as [number, number, number], s: 1.35, t: 0 },
      { pos: [-18, 0, 8.2] as [number, number, number], s: 1.2, t: 1 },
      { pos: [-14, 0, -7.8] as [number, number, number], s: 1.5, t: 2 },
      { pos: [-11, 0, 6.2] as [number, number, number], s: 1.15, t: 0 },
      { pos: [-7, 0, -8.5] as [number, number, number], s: 1.3, t: 1 },
      { pos: [-4, 0, 6.9] as [number, number, number], s: 1.05, t: 2 },
      { pos: [3, 0, -7.2] as [number, number, number], s: 1.4, t: 0 },
      { pos: [7, 0, 6.5] as [number, number, number], s: 1.25, t: 1 },
      { pos: [11, 0, -8.1] as [number, number, number], s: 1.45, t: 2 },
      { pos: [15, 0, 7.6] as [number, number, number], s: 1.2, t: 0 },
      { pos: [19, 0, -6.5] as [number, number, number], s: 1.35, t: 1 },
      { pos: [24, 0, 7.8] as [number, number, number], s: 1.3, t: 2 },
      { pos: [-25, 0, 7.5] as [number, number, number], s: 1.45, t: 1 },
      { pos: [27, 0, -5.2] as [number, number, number], s: 1.25, t: 0 },
    ],
    []
  );

  return (
    <>
      <color attach="background" args={["#DCEBF5"]} />
      <fog attach="fog" args={["#DFECF4", 26, 78]} />
      <AtmosphericSky />

      {/* Natural sunlit lighting */}
      <hemisphereLight args={["#F5FAFF", "#97B8A8", 1.1]} />
      <directionalLight
        position={[-16, 18, 12]}
        intensity={1.55}
        color="#FFF3DF"
        castShadow
        shadow-mapSize={[1024, 1024]}
      />
      <directionalLight position={[18, 10, -14]} intensity={0.45} color="#A9D2F5" />

      {/* Lush valley ground */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[180, 180]} />
        <meshStandardMaterial color="#B5CDBC" roughness={0.98} />
      </mesh>

      {/* Calm valley river strip under the viaduct */}
      <mesh rotation={[-Math.PI / 2, 0, 0.2]} position={[0, 0.02, 1.5]}>
        <planeGeometry args={[14, 90]} />
        <meshStandardMaterial color="#8FBBD4" roughness={0.18} metalness={0.28} />
      </mesh>

      {/* Layered misty distant mountain ridges */}
      {[
        { pos: [-28, -2.5, -34] as [number, number, number], s: [24, 9.5, 12] as [number, number, number], c: "#AFC4D4" },
        { pos: [0, -3.0, -40] as [number, number, number], s: [32, 12.0, 14] as [number, number, number], c: "#A4BDD1" },
        { pos: [28, -2.2, -32] as [number, number, number], s: [25, 9.0, 12] as [number, number, number], c: "#B4C9D8" },
        { pos: [-14, -2.0, -24] as [number, number, number], s: [18, 5.2, 9] as [number, number, number], c: "#9BB8B0" },
        { pos: [16, -2.0, -23] as [number, number, number], s: [19, 5.5, 9] as [number, number, number], c: "#9DB9B2" },
      ].map((m, i) => (
        <mesh key={i} position={m.pos} scale={m.s}>
          <sphereGeometry args={[1, 20, 12]} />
          <meshStandardMaterial color={m.c} roughness={1} />
        </mesh>
      ))}

      <SoftClouds />

      {/* Twin curved elevated tracks */}
      <TwinTrackViaduct curves={curves} />

      {/* Trees along both valley banks */}
      {trees.map((tr, i) => (
        <ConiferTree key={i} position={tr.pos} scale={tr.s} tint={tr.t} />
      ))}

      {/* Two continuously moving passenger express trains (opposite directions) */}
      <MovingExpressTrain
        curve={curves.trackA}
        direction={1}
        speed={0.072}
        startOffset={0.38}
        accentColor="#7053D6"
      />
      <MovingExpressTrain
        curve={curves.trackB}
        direction={-1}
        speed={0.06}
        startOffset={0.76}
        accentColor="#5740B5"
      />

      <CinematicCamera />
    </>
  );
};

class HeroBoundary extends React.Component<{ children: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) {
      return (
        <div className="h-full w-full bg-gradient-to-b from-[#9EC3E3] via-[#D8EBF5] to-[#F3E9DE]" />
      );
    }
    return this.props.children;
  }
}

export const LandingHero3D: React.FC = () => (
  <div className="absolute inset-0 h-full w-full">
    <HeroBoundary>
      <Canvas
        shadows
        dpr={[1, 1.75]}
        camera={{ position: [1.2, 7.4, 20], fov: 40, near: 0.2, far: 180 }}
        gl={{ antialias: true, powerPreference: "high-performance" }}
      >
        <RailwayValleyScene />
      </Canvas>
    </HeroBoundary>
  </div>
);

export default LandingHero3D;
