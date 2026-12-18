import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { Pause, Play, RotateCcw, Zap } from "lucide-react";
import type { JourneyResponse } from "../types/journey";
import { RISK_STYLES } from "../utils/riskStyles";

interface RailwaySceneProps {
  journey: JourneyResponse;
  onSimulateDelay?: () => void;
  compact?: boolean;
}

const TRACK_Y = 1.05;

// Build gentle curved railway spline from Madurai -> Chennai -> Bengaluru
function createTrackCurves() {
  const fullCurve = new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-13.5, TRACK_Y, 1.8),
      new THREE.Vector3(-10.2, TRACK_Y, 1.1),
      new THREE.Vector3(-5.2, TRACK_Y, -0.35),
      new THREE.Vector3(0, TRACK_Y, -0.5),
      new THREE.Vector3(5.2, TRACK_Y, -0.15),
      new THREE.Vector3(10.2, TRACK_Y, 1.0),
      new THREE.Vector3(13.5, TRACK_Y, 1.65),
    ],
    false,
    "catmullrom",
    0.5
  );

  // Split curve cleanly at t=0.5 (Chennai interchange)
  const leg1Points: THREE.Vector3[] = [];
  const leg2Points: THREE.Vector3[] = [];
  const samples = 48;
  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const p = fullCurve.getPointAt(t);
    if (i <= samples / 2) leg1Points.push(p.clone());
    if (i >= samples / 2) leg2Points.push(p.clone());
  }

  return {
    fullCurve,
    leg1Curve: new THREE.CatmullRomCurve3(leg1Points),
    leg2Curve: new THREE.CatmullRomCurve3(leg2Points),
    maduraiPos: fullCurve.getPointAt(0.11),
    chennaiPos: fullCurve.getPointAt(0.5),
    bengaluruPos: fullCurve.getPointAt(0.89),
  };
}

// Sunrise atmospheric sky dome (zero network HDR required)
const SunriseSkyDome: React.FC = () => {
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color("#A9C9F5") },
        midColor: { value: new THREE.Color("#DFECFF") },
        horizonColor: { value: new THREE.Color("#FCE9DC") },
        sunDir: { value: new THREE.Vector3(-0.35, 0.28, -0.89).normalize() },
      },
      vertexShader: `
        varying vec3 vWorldPosition;
        void main() {
          vec4 worldPosition = modelMatrix * vec4(position, 1.0);
          vWorldPosition = worldPosition.xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        uniform vec3 sunDir;
        varying vec3 vWorldPosition;
        void main() {
          vec3 dir = normalize(vWorldPosition);
          float h = clamp(dir.y * 1.45 + 0.08, 0.0, 1.0);
          vec3 sky = mix(horizonColor, midColor, smoothstep(0.0, 0.36, h));
          sky = mix(sky, topColor, smoothstep(0.32, 0.95, h));
          float sunGlow = pow(max(dot(dir, sunDir), 0.0), 18.0);
          float sunCore = pow(max(dot(dir, sunDir), 0.0), 220.0);
          sky += vec3(1.0, 0.92, 0.80) * sunGlow * 0.42;
          sky += vec3(1.0, 0.98, 0.94) * sunCore * 0.65;
          gl_FragColor = vec4(sky, 1.0);
        }
      `,
    });
  }, []);

  useEffect(() => {
    return () => material.dispose();
  }, [material]);

  return (
    <mesh material={material} scale={[80, 80, 80]}>
      <sphereGeometry args={[1, 32, 24]} />
    </mesh>
  );
};

// Soft low-poly drifting mist clouds
const MistClouds: React.FC = () => {
  const groupRef = useRef<THREE.Group>(null);
  const puffs = useMemo(
    () => [
      { pos: [-14, 4.8, -10] as [number, number, number], s: 1.5 },
      { pos: [-5, 5.6, -13] as [number, number, number], s: 1.9 },
      { pos: [6, 5.1, -11.5] as [number, number, number], s: 1.65 },
      { pos: [15, 4.5, -9.5] as [number, number, number], s: 1.35 },
      { pos: [-9, 1.8, -6.5] as [number, number, number], s: 1.15 },
      { pos: [8.5, 1.6, -6.2] as [number, number, number], s: 1.2 },
    ],
    []
  );

  useFrame(({ clock }) => {
    if (!groupRef.current) return;
    const t = clock.getElapsedTime();
    groupRef.current.children.forEach((child, i) => {
      child.position.x = puffs[i].pos[0] + Math.sin(t * 0.14 + i * 1.4) * 0.9;
      child.position.y = puffs[i].pos[1] + Math.cos(t * 0.2 + i) * 0.12;
    });
  });

  return (
    <group ref={groupRef}>
      {puffs.map((p, idx) => (
        <group key={idx} position={p.pos} scale={p.s}>
          <mesh>
            <sphereGeometry args={[1.1, 14, 12]} />
            <meshStandardMaterial color="#ffffff" transparent opacity={0.58} roughness={1} />
          </mesh>
          <mesh position={[0.9, -0.15, 0.1]}>
            <sphereGeometry args={[0.8, 12, 10]} />
            <meshStandardMaterial color="#f2f7ff" transparent opacity={0.52} roughness={1} />
          </mesh>
          <mesh position={[-0.85, -0.2, -0.05]}>
            <sphereGeometry args={[0.75, 12, 10]} />
            <meshStandardMaterial color="#f6f9ff" transparent opacity={0.5} roughness={1} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

// Stylized pine/canopy tree
const StylizedTree: React.FC<{ position: [number, number, number]; scale?: number; variant?: number }> = ({
  position,
  scale = 1,
  variant = 0,
}) => {
  const leafColor = variant % 2 === 0 ? "#7AA899" : "#89B3A5";
  const crownColor = variant % 2 === 0 ? "#95BEB0" : "#6E9A8C";
  return (
    <group position={position} scale={scale}>
      <mesh position={[0, 0.32, 0]} castShadow>
        <cylinderGeometry args={[0.06, 0.09, 0.64, 6]} />
        <meshStandardMaterial color="#8A7968" roughness={0.95} />
      </mesh>
      <mesh position={[0, 0.78, 0]} castShadow>
        <coneGeometry args={[0.42, 0.85, 7]} />
        <meshStandardMaterial color={leafColor} roughness={0.9} />
      </mesh>
      <mesh position={[0, 1.15, 0]} castShadow>
        <coneGeometry args={[0.3, 0.65, 7]} />
        <meshStandardMaterial color={crownColor} roughness={0.9} />
      </mesh>
    </group>
  );
};

// Minimal pale frosted city building
const CityBuilding: React.FC<{
  position: [number, number, number];
  size: [number, number, number];
  color?: string;
}> = ({ position, size, color = "#E6EFFA" }) => (
  <group position={[position[0], size[1] / 2, position[2]]}>
    <mesh castShadow receiveShadow>
      <boxGeometry args={size} />
      <meshStandardMaterial color={color} roughness={0.7} metalness={0.05} />
    </mesh>
    <mesh position={[0, size[1] / 2 + 0.03, 0]}>
      <boxGeometry args={[size[0] + 0.06, 0.06, size[2] + 0.06]} />
      <meshStandardMaterial color="#D5E3F5" roughness={0.6} />
    </mesh>
    {/* Subtle blue window band */}
    <mesh position={[0, size[1] * 0.14, size[2] / 2 + 0.008]}>
      <planeGeometry args={[size[0] * 0.72, size[1] * 0.52]} />
      <meshStandardMaterial color="#BDD4F2" transparent opacity={0.55} roughness={0.2} />
    </mesh>
  </group>
);

// Elevated Railway Viaduct with rails, sleepers, piers, and glowing route highlights
const ViaductAndTracks: React.FC<{
  fullCurve: THREE.CatmullRomCurve3;
  leg1Curve: THREE.CatmullRomCurve3;
  leg2Curve: THREE.CatmullRomCurve3;
  leg1Color: string;
  leg2Color: string;
}> = ({ fullCurve, leg1Curve, leg2Curve, leg1Color, leg2Color }) => {
  const { leftRailGeo, rightRailGeo, leg1GlowGeo, leg2GlowGeo, deckSegments, sleepers, piers, poles } =
    useMemo(() => {
      const buildOffsetCurve = (curve: THREE.CatmullRomCurve3, offsetX: number, offsetY: number) => {
        const pts: THREE.Vector3[] = [];
        const up = new THREE.Vector3(0, 1, 0);
        for (let i = 0; i <= 72; i++) {
          const t = i / 72;
          const p = curve.getPointAt(t);
          const tan = curve.getTangentAt(t).normalize();
          const right = new THREE.Vector3().crossVectors(tan, up).normalize();
          pts.push(p.clone().addScaledVector(right, offsetX).add(new THREE.Vector3(0, offsetY, 0)));
        }
        return new THREE.CatmullRomCurve3(pts);
      };

      // Rails sit at TRACK_Y + 0.085 (top at TRACK_Y + 0.115)
      const railLeft = buildOffsetCurve(fullCurve, -0.22, 0.085);
      const railRight = buildOffsetCurve(fullCurve, 0.22, 0.085);

      const deckSegsArr: { pos: THREE.Vector3; rotY: number; len: number }[] = [];
      const deckCount = 56;
      for (let i = 0; i < deckCount; i++) {
        const t0 = i / deckCount;
        const t1 = (i + 1) / deckCount;
        const p0 = fullCurve.getPointAt(t0);
        const p1 = fullCurve.getPointAt(t1);
        const mid = p0.clone().add(p1).multiplyScalar(0.5);
        const segVec = p1.clone().sub(p0);
        deckSegsArr.push({
          pos: new THREE.Vector3(mid.x, TRACK_Y - 0.14, mid.z),
          rotY: Math.atan2(segVec.x, segVec.z),
          len: segVec.length() + 0.09,
        });
      }

      const sleepersArr: { pos: THREE.Vector3; rotY: number }[] = [];
      for (let i = 0; i <= 64; i++) {
        const t = i / 64;
        const p = fullCurve.getPointAt(t);
        const tan = fullCurve.getTangentAt(t);
        sleepersArr.push({
          pos: new THREE.Vector3(p.x, TRACK_Y + 0.035, p.z),
          rotY: Math.atan2(tan.x, tan.z),
        });
      }

      const piersArr: { pos: THREE.Vector3; rotY: number }[] = [];
      for (let i = 1; i <= 9; i++) {
        const t = i / 10;
        const p = fullCurve.getPointAt(t);
        const tan = fullCurve.getTangentAt(t);
        piersArr.push({
          pos: new THREE.Vector3(p.x, (TRACK_Y - 0.28) / 2, p.z),
          rotY: Math.atan2(tan.x, tan.z),
        });
      }

      const polesArr: { pos: THREE.Vector3; rotY: number }[] = [];
      for (let i = 0; i <= 6; i++) {
        const t = 0.06 + (i / 6) * 0.88;
        const p = fullCurve.getPointAt(t);
        const tan = fullCurve.getTangentAt(t).normalize();
        const right = new THREE.Vector3().crossVectors(tan, new THREE.Vector3(0, 1, 0)).normalize();
        polesArr.push({
          pos: p.clone().addScaledVector(right, -0.72),
          rotY: Math.atan2(tan.x, tan.z),
        });
      }

      return {
        leftRailGeo: new THREE.TubeGeometry(railLeft, 80, 0.028, 6, false),
        rightRailGeo: new THREE.TubeGeometry(railRight, 80, 0.028, 6, false),
        leg1GlowGeo: new THREE.TubeGeometry(buildOffsetCurve(leg1Curve, 0.68, -0.02), 40, 0.055, 8, false),
        leg2GlowGeo: new THREE.TubeGeometry(buildOffsetCurve(leg2Curve, 0.68, -0.02), 40, 0.055, 8, false),
        deckSegments: deckSegsArr,
        sleepers: sleepersArr,
        piers: piersArr,
        poles: polesArr,
      };
    }, [fullCurve, leg1Curve, leg2Curve]);

  useEffect(() => {
    return () => {
      leftRailGeo.dispose();
      rightRailGeo.dispose();
      leg1GlowGeo.dispose();
      leg2GlowGeo.dispose();
    };
  }, [leftRailGeo, rightRailGeo, leg1GlowGeo, leg2GlowGeo]);

  return (
    <group>
      {/* Concrete viaduct girder deck & ballast surface */}
      {deckSegments.map((seg, i) => (
        <group key={i} position={seg.pos} rotation={[0, seg.rotY, 0]}>
          <mesh receiveShadow castShadow>
            <boxGeometry args={[1.38, 0.28, seg.len]} />
            <meshStandardMaterial color="#DCE6F5" roughness={0.85} />
          </mesh>
          <mesh position={[0, 0.145, 0]} receiveShadow>
            <boxGeometry args={[1.05, 0.03, seg.len]} />
            <meshStandardMaterial color="#C8D5E8" roughness={0.95} />
          </mesh>
        </group>
      ))}

      {/* Sleepers */}
      {sleepers.map((s, i) => (
        <mesh key={i} position={s.pos} rotation={[0, s.rotY, 0]} receiveShadow>
          <boxGeometry args={[0.72, 0.045, 0.095]} />
          <meshStandardMaterial color="#6F7D91" roughness={0.9} />
        </mesh>
      ))}

      {/* Twin steel rails */}
      <mesh geometry={leftRailGeo}>
        <meshStandardMaterial color="#4B5B73" metalness={0.75} roughness={0.3} />
      </mesh>
      <mesh geometry={rightRailGeo}>
        <meshStandardMaterial color="#4B5B73" metalness={0.75} roughness={0.3} />
      </mesh>

      {/* Route status highlight strips along viaduct edge */}
      <mesh geometry={leg1GlowGeo}>
        <meshStandardMaterial
          color={leg1Color}
          emissive={leg1Color}
          emissiveIntensity={0.65}
          roughness={0.25}
        />
      </mesh>
      <mesh geometry={leg2GlowGeo}>
        <meshStandardMaterial
          color={leg2Color}
          emissive={leg2Color}
          emissiveIntensity={0.85}
          roughness={0.25}
        />
      </mesh>

      {/* Bridge piers */}
      {piers.map((pier, i) => (
        <group key={i} position={pier.pos} rotation={[0, pier.rotY, 0]}>
          <mesh castShadow receiveShadow>
            <boxGeometry args={[0.74, TRACK_Y - 0.28, 0.34]} />
            <meshStandardMaterial color="#D4E0F0" roughness={0.85} />
          </mesh>
          <mesh position={[0, (TRACK_Y - 0.28) / 2 - 0.06, 0]}>
            <boxGeometry args={[1.18, 0.12, 0.44]} />
            <meshStandardMaterial color="#C8D7EC" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* Overhead catenary masts */}
      {poles.map((pole, i) => (
        <group key={i} position={pole.pos} rotation={[0, pole.rotY, 0]}>
          <mesh position={[0, 0.95, 0]}>
            <cylinderGeometry args={[0.025, 0.032, 1.9, 6]} />
            <meshStandardMaterial color="#8A9BB3" metalness={0.5} roughness={0.4} />
          </mesh>
          <mesh position={[0.42, 1.75, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.015, 0.015, 0.85, 6]} />
            <meshStandardMaterial color="#8A9BB3" metalness={0.5} roughness={0.4} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

// Station model with platform, canopy, building, and status beacon
const StationLandmark: React.FC<{
  position: THREE.Vector3;
  name: string;
  subtitle: string;
  badge?: string;
  accentColor: string;
  isInterchange?: boolean;
  onLabelClick?: () => void;
}> = ({ position, name, subtitle, badge, accentColor, isInterchange }) => {
  const beaconRef = useRef<THREE.Mesh>(null);
  const w = isInterchange ? 3.1 : 2.3;

  useFrame(({ clock }) => {
    if (!beaconRef.current) return;
    const pulse = 1 + Math.sin(clock.getElapsedTime() * 3.2) * 0.16;
    beaconRef.current.scale.setScalar(pulse);
  });

  return (
    <group position={[position.x, 0, position.z]}>
      {/* Platform deck */}
      <mesh position={[0, TRACK_Y - 0.08, -1.05]} receiveShadow castShadow>
        <boxGeometry args={[w, 0.3, 1.2]} />
        <meshStandardMaterial color="#EBF2FC" roughness={0.75} />
      </mesh>
      {/* Platform safety edge stripe */}
      <mesh position={[0, TRACK_Y + 0.075, -0.5]}>
        <boxGeometry args={[w, 0.02, 0.08]} />
        <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={0.45} />
      </mesh>
      {/* Canopy pillars */}
      {[-w * 0.35, w * 0.35].map((px, i) => (
        <mesh key={i} position={[px, TRACK_Y + 0.55, -1.1]} castShadow>
          <cylinderGeometry args={[0.04, 0.04, 1.0, 6]} />
          <meshStandardMaterial color="#5E7391" metalness={0.4} roughness={0.4} />
        </mesh>
      ))}
      {/* Curved canopy roof */}
      <mesh position={[0, TRACK_Y + 1.08, -1.1]} castShadow receiveShadow>
        <boxGeometry args={[w * 0.96, 0.12, 1.28]} />
        <meshStandardMaterial color={isInterchange ? "#102B50" : "#3478F6"} roughness={0.35} />
      </mesh>
      {/* Glass skylight strip */}
      <mesh position={[0, TRACK_Y + 1.15, -1.1]}>
        <boxGeometry args={[w * 0.72, 0.03, 0.52]} />
        <meshStandardMaterial color="#DCEBFF" roughness={0.15} metalness={0.2} />
      </mesh>
      {/* Station house behind platform */}
      <mesh position={[0, 0.85, -1.95]} castShadow receiveShadow>
        <boxGeometry args={[w * 0.8, 1.7, 0.85]} />
        <meshStandardMaterial color="#FFFFFF" roughness={0.6} />
      </mesh>
      <mesh position={[0, 1.72, -1.95]}>
        <boxGeometry args={[w * 0.86, 0.09, 0.92]} />
        <meshStandardMaterial color="#C8DAF2" roughness={0.5} />
      </mesh>

      {/* Glowing status beacon */}
      <mesh ref={beaconRef} position={[0, TRACK_Y + 1.65, -1.1]}>
        <sphereGeometry args={[isInterchange ? 0.17 : 0.13, 14, 14]} />
        <meshStandardMaterial color={accentColor} emissive={accentColor} emissiveIntensity={1.1} />
      </mesh>

      {/* Minimal HTML Marker Pill */}
      <Html
        position={[0, TRACK_Y + 2.38, -1.0]}
        center
        distanceFactor={20}
        style={{ pointerEvents: "none" }}
      >
        <div className="whitespace-nowrap rounded-xl border border-white/90 bg-white/88 px-2.5 py-1.5 text-center shadow-md backdrop-blur-md">
          <div className="flex items-center justify-center gap-1.5">
            <span
              className="h-2 w-2 rounded-full"
              style={{ backgroundColor: accentColor }}
            />
            <span className="text-[11px] font-extrabold tracking-wide text-[#102B50]">
              {name}
            </span>
          </div>
          <div className="mt-0.5 text-[10px] font-medium text-[#102B50]/70">
            {subtitle}
          </div>
          {badge && (
            <div
              className="mt-0.5 inline-block rounded-full px-1.5 py-[1px] text-[9px] font-bold text-white"
              style={{ backgroundColor: accentColor }}
            >
              {badge}
            </div>
          )}
        </div>
      </Html>
    </group>
  );
};

// Sleek passenger train carriage/locomotive mesh
const TrainCar: React.FC<{ isLead?: boolean; stripeColor?: string; dimmed?: boolean }> = ({
  isLead = false,
  stripeColor = "#3478F6",
  dimmed = false,
}) => (
  <group>
    {/* Chassis */}
    <mesh position={[0, 0.16, 0]} castShadow>
      <boxGeometry args={[0.42, 0.12, isLead ? 1.15 : 1.05]} />
      <meshStandardMaterial color="#1C314F" roughness={0.6} />
    </mesh>
    {/* Body */}
    <mesh position={[0, 0.38, 0]} castShadow>
      <boxGeometry args={[0.46, 0.34, isLead ? 1.12 : 1.02]} />
      <meshStandardMaterial
        color={dimmed ? "#EFF4FC" : "#FFFFFF"}
        transparent={dimmed}
        opacity={dimmed ? 0.8 : 1}
        roughness={0.35}
        metalness={0.1}
      />
    </mesh>
    {/* Accent stripe */}
    <mesh position={[0, 0.3, 0]}>
      <boxGeometry args={[0.475, 0.065, isLead ? 1.13 : 1.03]} />
      <meshStandardMaterial color={stripeColor} roughness={0.3} />
    </mesh>
    {/* Roof */}
    <mesh position={[0, 0.57, 0]}>
      <boxGeometry args={[0.38, 0.05, isLead ? 1.06 : 0.98]} />
      <meshStandardMaterial color="#DCE6F5" roughness={0.45} />
    </mesh>
    {/* Side Windows */}
    <mesh position={[0.236, 0.42, 0]}>
      <boxGeometry args={[0.01, 0.11, isLead ? 0.78 : 0.84]} />
      <meshStandardMaterial
        color={dimmed ? "#8FA8CC" : "#223F6B"}
        emissive={dimmed ? "#3478F6" : "#FFE2A6"}
        emissiveIntensity={dimmed ? 0.15 : 0.35}
        roughness={0.15}
      />
    </mesh>
    <mesh position={[-0.236, 0.42, 0]}>
      <boxGeometry args={[0.01, 0.11, isLead ? 0.78 : 0.84]} />
      <meshStandardMaterial
        color={dimmed ? "#8FA8CC" : "#223F6B"}
        emissive={dimmed ? "#3478F6" : "#FFE2A6"}
        emissiveIntensity={dimmed ? 0.15 : 0.35}
        roughness={0.15}
      />
    </mesh>
    {isLead && (
      <>
        {/* Aerodynamic nose cone */}
        <mesh position={[0, 0.34, 0.62]} rotation={[0.32, 0, 0]} castShadow>
          <boxGeometry args={[0.44, 0.3, 0.24]} />
          <meshStandardMaterial color="#102B50" roughness={0.3} />
        </mesh>
        {/* Warm headlight */}
        <mesh position={[0, 0.32, 0.75]}>
          <sphereGeometry args={[0.055, 10, 10]} />
          <meshStandardMaterial color="#FFF6D6" emissive="#FFE599" emissiveIntensity={1.6} />
        </mesh>
      </>
    )}
  </group>
);

// Animated passenger train following curve smoothly
const AnimatedTrain: React.FC<{
  curve: THREE.CatmullRomCurve3;
  baseT: number;
  isPlaying: boolean;
  delayRatio: number; // 0 = on time, 1 = max delay (120m)
  stripeColor: string;
}> = ({ curve, baseT, isPlaying, delayRatio, stripeColor }) => {
  const carRefs = useRef<(THREE.Group | null)[]>([]);
  const progressRef = useRef(0.24);
  const carSpacing = 0.046;

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    // Delay pulls the target arrival window further back from Chennai (t=0.5)
    // On time (0m): smoothly cruises between Madurai (0.14) and Chennai (0.49)
    // Delayed (40m+): holds / loops further back representing delayed arrival
    const maxReach = Math.max(0.22, 0.48 - delayRatio * 0.2);

    if (isPlaying) {
      const speed = 0.045 - delayRatio * 0.012;
      progressRef.current += delta * speed;
      if (progressRef.current > maxReach) {
        progressRef.current = 0.12;
      }
    } else {
      // Gently interpolate toward the representative delay position
      const target = Math.min(baseT, maxReach);
      progressRef.current = THREE.MathUtils.lerp(progressRef.current, target, delta * 3.5);
    }

    const leadT = THREE.MathUtils.clamp(progressRef.current, 0.12, 0.49);

    carRefs.current.forEach((group, idx) => {
      if (!group) return;
      const carT = THREE.MathUtils.clamp(leadT - idx * carSpacing, 0.02, 0.98);
      const pos = curve.getPointAt(carT);
      const tan = curve.getTangentAt(carT).normalize();
      group.position.set(pos.x, pos.y + 0.04, pos.z);
      group.lookAt(pos.x + tan.x, pos.y + 0.04 + tan.y, pos.z + tan.z);
    });
  });

  return (
    <group>
      {[0, 1, 2].map((idx) => (
        <group
          key={idx}
          ref={(el) => {
            carRefs.current[idx] = el;
          }}
        >
          <TrainCar isLead={idx === 0} stripeColor={stripeColor} />
        </group>
      ))}
    </group>
  );
};

// Connecting train on Chennai -> Bengaluru leg (visually departs if missed)
const ConnectingTrainMarker: React.FC<{
  curve: THREE.CatmullRomCurve3;
  isPlaying: boolean;
  isMissed: boolean;
  stripeColor: string;
}> = ({ curve, isPlaying, isMissed, stripeColor }) => {
  const leadRef = useRef<THREE.Group>(null);
  const trailRef = useRef<THREE.Group>(null);
  const tRef = useRef(0.57);

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.05);
    if (isMissed && isPlaying) {
      tRef.current += delta * 0.055;
      if (tRef.current > 0.89) tRef.current = 0.56;
    } else if (isMissed) {
      tRef.current = THREE.MathUtils.lerp(tRef.current, 0.72, delta * 3);
    } else {
      tRef.current = THREE.MathUtils.lerp(tRef.current, 0.56, delta * 3);
    }

    const posLead = curve.getPointAt(tRef.current);
    const tanLead = curve.getTangentAt(tRef.current).normalize();
    if (leadRef.current) {
      leadRef.current.position.set(posLead.x, posLead.y + 0.04, posLead.z);
      leadRef.current.lookAt(posLead.x + tanLead.x, posLead.y + 0.04, posLead.z + tanLead.z);
    }

    const trailT = Math.max(0.5, tRef.current - 0.046);
    const posTrail = curve.getPointAt(trailT);
    const tanTrail = curve.getTangentAt(trailT).normalize();
    if (trailRef.current) {
      trailRef.current.position.set(posTrail.x, posTrail.y + 0.04, posTrail.z);
      trailRef.current.lookAt(posTrail.x + tanTrail.x, posTrail.y + 0.04, posTrail.z + tanTrail.z);
    }
  });

  return (
    <group>
      <group ref={leadRef}>
        <TrainCar isLead stripeColor={stripeColor} dimmed={!isMissed} />
      </group>
      <group ref={trailRef}>
        <TrainCar stripeColor={stripeColor} dimmed={!isMissed} />
      </group>
    </group>
  );
};

// Camera reset controller
const CameraRig: React.FC<{ resetTick: number; compact?: boolean }> = ({ resetTick, compact }) => {
  const controlsRef = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const homePos = useMemo(
    () => (compact ? new THREE.Vector3(0, 7.2, 16.5) : new THREE.Vector3(0.4, 8.8, 22.8)),
    [compact]
  );

  useEffect(() => {
    camera.position.copy(homePos);
    if (controlsRef.current) {
      controlsRef.current.target.set(0, 0.8, -0.2);
      controlsRef.current.update();
    }
  }, [resetTick, camera, homePos]);

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.06}
      minDistance={9}
      maxDistance={32}
      maxPolarAngle={Math.PI / 2.15}
      minPolarAngle={0.28}
      target={[0, 0.8, -0.2]}
    />
  );
};

const SceneContents: React.FC<{
  journey: JourneyResponse;
  isPlaying: boolean;
  resetTick: number;
  compact?: boolean;
}> = ({ journey, isPlaying, resetTick, compact }) => {
  const curves = useMemo(() => createTrackCurves(), []);
  const riskStyle = RISK_STYLES[journey.risk.risk_level];
  const delayRatio = journey.risk.delay_minutes / 120;
  const leg1Color = journey.risk.delay_minutes <= 20 ? "#22B879" : "#3478F6";
  const leg2Color = riskStyle.trackHex;

  const trees = useMemo(
    () => [
      { pos: [-11.5, 0, -3.5] as [number, number, number], s: 1.05, v: 0 },
      { pos: [-9.8, 0, 3.6] as [number, number, number], s: 0.9, v: 1 },
      { pos: [-8.2, 0, -2.9] as [number, number, number], s: 1.2, v: 0 },
      { pos: [-6.5, 0, 2.7] as [number, number, number], s: 0.95, v: 1 },
      { pos: [-4.0, 0, 2.4] as [number, number, number], s: 1.1, v: 0 },
      { pos: [-3.1, 0, -3.8] as [number, number, number], s: 0.85, v: 1 },
      { pos: [3.4, 0, -3.9] as [number, number, number], s: 0.9, v: 0 },
      { pos: [4.8, 0, 2.6] as [number, number, number], s: 1.15, v: 1 },
      { pos: [7.6, 0, -3.2] as [number, number, number], s: 1.05, v: 0 },
      { pos: [9.3, 0, 3.4] as [number, number, number], s: 1.15, v: 1 },
      { pos: [11.9, 0, 3.1] as [number, number, number], s: 0.95, v: 0 },
      { pos: [12.4, 0, -3.2] as [number, number, number], s: 1.2, v: 1 },
    ],
    []
  );

  const buildings = useMemo(
    () => [
      // Madurai subtle skyline
      { pos: [-12.2, 0, -5.2] as [number, number, number], size: [1.4, 2.1, 1.1] as [number, number, number], color: "#EBF2FC" },
      { pos: [-10.4, 0, -5.8] as [number, number, number], size: [1.2, 1.6, 1.0] as [number, number, number], color: "#E1ECFA" },
      // Chennai interchange skyline
      { pos: [-2.4, 0, -5.6] as [number, number, number], size: [1.45, 3.2, 1.2] as [number, number, number], color: "#E5EFFB" },
      { pos: [-0.6, 0, -6.2] as [number, number, number], size: [1.7, 4.1, 1.3] as [number, number, number], color: "#DCE8F8" },
      { pos: [1.3, 0, -5.4] as [number, number, number], size: [1.5, 2.8, 1.1] as [number, number, number], color: "#ECF3FC" },
      { pos: [2.8, 0, -6.1] as [number, number, number], size: [1.25, 2.3, 1.1] as [number, number, number], color: "#E2ECF9" },
      // Bengaluru skyline
      { pos: [9.6, 0, -5.5] as [number, number, number], size: [1.5, 3.1, 1.2] as [number, number, number], color: "#E8F1FC" },
      { pos: [11.5, 0, -6.0] as [number, number, number], size: [1.4, 3.7, 1.2] as [number, number, number], color: "#DDE9F9" },
    ],
    []
  );

  return (
    <>
      <color attach="background" args={["#DFEBFD"]} />
      <fog attach="fog" args={["#E5EFFC", 21, 56]} />

      <SunriseSkyDome />

      {/* Soft sunrise lighting */}
      <hemisphereLight args={["#F5F9FF", "#C9D9EC", 1.05]} />
      <directionalLight
        position={[-10, 14, 12]}
        intensity={1.35}
        color="#FFF5E6"
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={10}
        shadow-camera-bottom={-10}
      />
      <directionalLight position={[12, 8, -10]} intensity={0.45} color="#B8D5FF" />

      {/* Ground plane */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial color="#E6EEF6" roughness={1} />
      </mesh>

      {/* Soft distant hills */}
      {[
        { pos: [-16, -0.9, -15] as [number, number, number], s: [12, 3.6, 6] as [number, number, number] },
        { pos: [0, -1.1, -18] as [number, number, number], s: [16, 4.4, 7] as [number, number, number] },
        { pos: [16, -0.8, -14] as [number, number, number], s: [11, 3.2, 6] as [number, number, number] },
      ].map((h, i) => (
        <mesh key={i} position={h.pos} scale={h.s}>
          <sphereGeometry args={[1, 20, 12]} />
          <meshStandardMaterial color="#D2E2F2" roughness={1} />
        </mesh>
      ))}

      <MistClouds />

      {/* Viaduct & tracks */}
      <ViaductAndTracks
        fullCurve={curves.fullCurve}
        leg1Curve={curves.leg1Curve}
        leg2Curve={curves.leg2Curve}
        leg1Color={leg1Color}
        leg2Color={leg2Color}
      />

      {/* Station landmarks */}
      <StationLandmark
        position={curves.maduraiPos}
        name="MADURAI"
        subtitle={`Dep: ${journey.first_train.scheduled_departure}`}
        accentColor="#3478F6"
      />
      <StationLandmark
        position={curves.chennaiPos}
        name="CHENNAI"
        subtitle={`Est: ${journey.first_train.estimated_arrival}`}
        badge={
          journey.risk.delay_minutes > 0
            ? `+${journey.risk.delay_minutes} min delay`
            : "On time"
        }
        accentColor={leg2Color}
        isInterchange
      />
      <StationLandmark
        position={curves.bengaluruPos}
        name="BENGALURU"
        subtitle={`Conn: ${journey.connecting_train.scheduled_departure}`}
        accentColor={leg2Color}
      />

      {/* Environment */}
      {buildings.map((b, i) => (
        <CityBuilding key={i} position={b.pos} size={b.size} color={b.color} />
      ))}
      {trees.map((t, i) => (
        <StylizedTree key={i} position={t.pos} scale={t.s} variant={t.v} />
      ))}

      {/* Moving Trains */}
      <AnimatedTrain
        curve={curves.fullCurve}
        baseT={0.44}
        isPlaying={isPlaying}
        delayRatio={delayRatio}
        stripeColor={leg1Color}
      />
      <ConnectingTrainMarker
        curve={curves.fullCurve}
        isPlaying={isPlaying}
        isMissed={journey.risk.connection_missed}
        stripeColor={leg2Color}
      />

      <CameraRig resetTick={resetTick} compact={compact} />
    </>
  );
};

// Lightweight 2D SVG fallback in case WebGL context fails
const SceneFallback2D: React.FC<{ journey: JourneyResponse }> = ({ journey }) => {
  const riskStyle = RISK_STYLES[journey.risk.risk_level];
  return (
    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-[#DCEBFF] via-[#EEF5FF] to-[#FCF3E9] p-6">
      <svg viewBox="0 0 800 220" className="w-full max-w-3xl">
        <path
          d="M 100 130 Q 250 75 400 110"
          fill="none"
          stroke={journey.risk.delay_minutes <= 20 ? "#22B879" : "#3478F6"}
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M 400 110 Q 550 145 700 120"
          fill="none"
          stroke={riskStyle.hex}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={journey.risk.connection_missed ? "12 10" : undefined}
        />
        {[
          { x: 100, y: 130, name: "MADURAI", sub: `Dep ${journey.first_train.scheduled_departure}`, c: "#3478F6" },
          { x: 400, y: 110, name: "CHENNAI", sub: `Est ${journey.first_train.estimated_arrival}`, c: riskStyle.hex },
          { x: 700, y: 120, name: "BENGALURU", sub: `Conn ${journey.connecting_train.scheduled_departure}`, c: riskStyle.hex },
        ].map((st) => (
          <g key={st.name}>
            <circle cx={st.x} cy={st.y} r="16" fill="#fff" stroke={st.c} strokeWidth="6" />
            <text x={st.x} y={st.y + 42} textAnchor="middle" fill="#102B50" fontSize="16" fontWeight="700">
              {st.name}
            </text>
            <text x={st.x} y={st.y + 62} textAnchor="middle" fill="#102B50" opacity="0.65" fontSize="13">
              {st.sub}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
};

class CanvasErrorBoundary extends React.Component<
  { children: React.ReactNode; fallback: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode; fallback: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

export const RailwayScene: React.FC<RailwaySceneProps> = ({
  journey,
  onSimulateDelay,
  compact = false,
}) => {
  const [isPlaying, setIsPlaying] = useState(true);
  const [resetTick, setResetTick] = useState(0);
  const riskStyle = RISK_STYLES[journey.risk.risk_level];

  return (
    <div
      className={`relative w-full overflow-hidden rounded-[28px] border border-white/85 bg-[#E3EEFD] shadow-glass ${
        compact ? "h-[280px] sm:h-[320px]" : "h-[360px] sm:h-[420px] lg:h-[460px]"
      }`}
    >
      <CanvasErrorBoundary fallback={<SceneFallback2D journey={journey} />}>
        <Canvas
          shadows
          dpr={[1, 2]}
          camera={{
            position: compact ? [0, 7.2, 16.5] : [0.4, 8.8, 22.8],
            fov: 38,
            near: 0.1,
            far: 120,
          }}
        >
          <SceneContents
            journey={journey}
            isPlaying={isPlaying}
            resetTick={resetTick}
            compact={compact}
          />
        </Canvas>
      </CanvasErrorBoundary>

      {/* Top-left subtle route legend */}
      <div className="pointer-events-none absolute left-4 top-4 flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-[#102B50] backdrop-blur-md border border-white/90 shadow-sm">
          <span
            className="h-2.5 w-2.5 rounded-full"
            style={{ backgroundColor: journey.risk.delay_minutes <= 20 ? "#22B879" : "#3478F6" }}
          />
          Madurai → Chennai
        </div>
        <div className="flex items-center gap-2 rounded-full bg-white/80 px-3 py-1.5 text-[11px] font-semibold text-[#102B50] backdrop-blur-md border border-white/90 shadow-sm">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: riskStyle.hex }} />
          Chennai → Bengaluru
        </div>
      </div>

      {/* Bottom control hint & interactive bar */}
      <div className="absolute bottom-3.5 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
        <span className="hidden sm:inline-flex items-center rounded-full bg-white/70 px-3 py-1 text-[11px] font-medium text-[#102B50]/65 backdrop-blur-md border border-white/80">
          Drag to rotate · Scroll to zoom · Right-click to pan
        </span>

        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            className="flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-xs font-semibold text-[#102B50] shadow-sm backdrop-blur-md border border-white hover:bg-white transition-colors"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            {isPlaying ? "Pause" : "Play"}
          </button>
          <button
            type="button"
            onClick={() => setResetTick((t) => t + 1)}
            className="flex items-center gap-1.5 rounded-full bg-white/85 px-3 py-1.5 text-xs font-semibold text-[#102B50] shadow-sm backdrop-blur-md border border-white hover:bg-white transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset View
          </button>
          {onSimulateDelay && (
            <button
              type="button"
              onClick={onSimulateDelay}
              className="flex items-center gap-1.5 rounded-full bg-[#102B50] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm hover:bg-[#193d6d] transition-colors"
            >
              <Zap className="h-3.5 w-3.5 text-[#F4A623]" />
              Simulate Delay (+15m)
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
