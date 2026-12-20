import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import {
  Compass,
  Pause,
  Play,
  Radio,
  RotateCcw,
  TrainFront,
  Video,
  ZoomIn,
  ZoomOut,
  Clock,
} from "lucide-react";
import type { DemoState } from "../types/demo";
import type { LanguageCode } from "../types/v2";
import { COMMAND_UI } from "../i18n/commandUi";

const TRACK_Y = 1.15;
const ROUTE_START_T = 0.08;
const ROUTE_SPAN_T = 0.84;
const INTERCHANGE_RATIO = 4 / 7;

function riskColor(level: DemoState["risk"]["risk_level"]): string {
  if (level === "CRITICAL") return "#D94452";
  if (level === "HIGH") return "#E05A47";
  if (level === "MODERATE") return "#C97D12";
  return "#169A6F";
}

function buildCurve() {
  return new THREE.CatmullRomCurve3(
    [
      new THREE.Vector3(-18.5, TRACK_Y, 2.6),
      new THREE.Vector3(-12.2, TRACK_Y, 0.8),
      new THREE.Vector3(-5.8, TRACK_Y, -1.0),
      new THREE.Vector3(0.5, TRACK_Y, -1.1),
      new THREE.Vector3(6.8, TRACK_Y, 0.3),
      new THREE.Vector3(12.8, TRACK_Y, 1.5),
      new THREE.Vector3(18.5, TRACK_Y, 2.4),
    ],
    false,
    "catmullrom",
    0.5
  );
}

const SkyDome: React.FC = () => {
  const mat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        uniforms: {
          top: { value: new THREE.Color("#9FB4DF") },
          mid: { value: new THREE.Color("#E2E0F7") },
          bot: { value: new THREE.Color("#FAF8FD") },
          sunDir: { value: new THREE.Vector3(-0.4, 0.25, -0.88).normalize() },
        },
        vertexShader: `varying vec3 vP; void main(){ vP=(modelMatrix*vec4(position,1.0)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
        fragmentShader: `
          uniform vec3 top,mid,bot,sunDir;
          varying vec3 vP;
          void main(){
            vec3 d = normalize(vP);
            float h = clamp(d.y * 1.45 + 0.08, 0.0, 1.0);
            vec3 c = mix(bot, mid, smoothstep(0.0, 0.36, h));
            c = mix(c, top, smoothstep(0.32, 0.92, h));
            float halo = pow(max(dot(d, sunDir), 0.0), 16.0);
            c += vec3(1.0, 0.92, 0.80) * halo * 0.38;
            gl_FragColor = vec4(c, 1.0);
          }
        `,
      }),
    []
  );
  useEffect(() => () => mat.dispose(), [mat]);
  return (
    <mesh material={mat} scale={[110, 110, 110]}>
      <sphereGeometry args={[1, 28, 18]} />
    </mesh>
  );
};

const DistantHillsAndClouds: React.FC = () => {
  const cloudsRef = useRef<THREE.Group>(null);
  useFrame(({ clock }) => {
    if (!cloudsRef.current) return;
    const t = clock.getElapsedTime();
    cloudsRef.current.children.forEach((ch, idx) => {
      ch.position.x += Math.sin(t * 0.1 + idx) * 0.002;
    });
  });

  return (
    <group>
      {/* Layered soft hills */}
      {[
        { pos: [-24, -1.8, -22] as [number, number, number], s: [18, 6.2, 10] as [number, number, number], c: "#D4D2EC" },
        { pos: [0, -2.2, -26] as [number, number, number], s: [24, 7.6, 11] as [number, number, number], c: "#CBC8E7" },
        { pos: [26, -1.7, -21] as [number, number, number], s: [19, 6.0, 10] as [number, number, number], c: "#D7D4ED" },
      ].map((h, i) => (
        <mesh key={i} position={h.pos} scale={h.s}>
          <sphereGeometry args={[1, 20, 12]} />
          <meshStandardMaterial color={h.c} roughness={1} />
        </mesh>
      ))}

      {/* Soft drifting clouds */}
      <group ref={cloudsRef}>
        {[
          { pos: [-18, 8.8, -20] as [number, number, number], s: 1.8 },
          { pos: [5, 10.2, -24] as [number, number, number], s: 2.2 },
          { pos: [22, 8.4, -18] as [number, number, number], s: 1.6 },
        ].map((c, i) => (
          <group key={i} position={c.pos} scale={c.s}>
            <mesh>
              <sphereGeometry args={[1.05, 12, 10]} />
              <meshStandardMaterial color="#FFFFFF" transparent opacity={0.62} roughness={1} />
            </mesh>
            <mesh position={[0.95, -0.18, 0.1]}>
              <sphereGeometry args={[0.78, 10, 8]} />
              <meshStandardMaterial color="#F6F4FC" transparent opacity={0.52} roughness={1} />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
};

const SceneryProps: React.FC<{ curve: THREE.CatmullRomCurve3 }> = ({ curve }) => {
  const trees = useMemo(() => {
    const items: { pos: [number, number, number]; s: number; c1: string; c2: string }[] = [];
    const palettes = [
      ["#4B7970", "#65968B"],
      ["#5B8B7E", "#75A497"],
      ["#3E6A63", "#56837A"],
    ];
    for (let i = 0; i < 26; i++) {
      const t = 0.03 + (i / 25) * 0.94;
      const p = curve.getPointAt(t);
      const side = i % 2 === 0 ? -1 : 1;
      const dist = 3.2 + (i % 4) * 1.35;
      const pal = palettes[i % 3];
      items.push({
        pos: [p.x + (i % 2 === 0 ? -0.3 : 0.35), 0, p.z + side * dist],
        s: 0.78 + (i % 3) * 0.24,
        c1: pal[0],
        c2: pal[1],
      });
    }
    return items;
  }, [curve]);

  return (
    <group>
      {/* Calm river strip beneath the curved viaduct */}
      <mesh rotation={[-Math.PI / 2, 0, 0.18]} position={[2.2, 0.02, 0]}>
        <planeGeometry args={[6.2, 65]} />
        <meshStandardMaterial color="#BBD1EC" roughness={0.22} metalness={0.28} />
      </mesh>
      {trees.map((tr, i) => (
        <group key={i} position={tr.pos} scale={tr.s}>
          <mesh position={[0, 0.3, 0]}>
            <cylinderGeometry args={[0.055, 0.085, 0.6, 6]} />
            <meshStandardMaterial color="#6A5C52" roughness={0.95} />
          </mesh>
          <mesh position={[0, 0.85, 0]} castShadow>
            <coneGeometry args={[0.46, 1.05, 7]} />
            <meshStandardMaterial color={tr.c1} roughness={0.9} />
          </mesh>
          <mesh position={[0, 1.32, 0]} castShadow>
            <coneGeometry args={[0.32, 0.78, 7]} />
            <meshStandardMaterial color={tr.c2} roughness={0.88} />
          </mesh>
        </group>
      ))}
    </group>
  );
};

const ArticulatedTrain: React.FC<{
  curve: THREE.CatmullRomCurve3;
  progressRef: React.MutableRefObject<number>;
  stripe: string;
  dimmed?: boolean;
  carCount?: number;
}> = ({ curve, progressRef, stripe, dimmed = false, carCount = 4 }) => {
  const refs = useRef<(THREE.Group | null)[]>([]);

  useFrame(() => {
    const spacing = 0.036;
    const headT = THREE.MathUtils.clamp(ROUTE_START_T + progressRef.current * ROUTE_SPAN_T, 0.04, 0.96);

    refs.current.forEach((g, idx) => {
      if (!g) return;
      const t = THREE.MathUtils.clamp(headT - idx * spacing, 0.02, 0.97);
      const pos = curve.getPointAt(t);
      const tan = curve.getTangentAt(t).normalize();
      g.position.set(pos.x, pos.y + 0.1, pos.z);
      g.lookAt(pos.x + tan.x, pos.y + 0.1 + tan.y, pos.z + tan.z);
    });
  });

  return (
    <group>
      {Array.from({ length: carCount }).map((_, i) => (
        <group
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
        >
          {/* Bogies & underframe */}
          <mesh position={[0, 0.11, 0]} castShadow>
            <boxGeometry args={[0.42, 0.12, 1.06]} />
            <meshStandardMaterial color="#1F1D3D" roughness={0.52} />
          </mesh>
          {/* Coach body shell */}
          <mesh position={[0, 0.34, 0]} castShadow>
            <boxGeometry args={[0.46, 0.34, 1.02]} />
            <meshStandardMaterial
              color={dimmed ? "#EAE8FA" : "#FFFFFF"}
              roughness={0.26}
              metalness={0.14}
              transparent={dimmed}
              opacity={dimmed ? 0.72 : 1}
            />
          </mesh>
          {/* Livery stripe */}
          <mesh position={[0, 0.27, 0]}>
            <boxGeometry args={[0.478, 0.075, 1.03]} />
            <meshStandardMaterial color={stripe} roughness={0.28} />
          </mesh>
          {/* Panoramic illuminated windows */}
          <mesh position={[0, 0.39, 0]}>
            <boxGeometry args={[0.482, 0.1, 0.78]} />
            <meshStandardMaterial
              color="#25234A"
              emissive="#FFE4B5"
              emissiveIntensity={dimmed ? 0.1 : 0.48}
              roughness={0.14}
            />
          </mesh>
          {/* Roof HVAC pod */}
          <mesh position={[0, 0.53, 0]}>
            <boxGeometry args={[0.3, 0.05, 0.44]} />
            <meshStandardMaterial color="#DCD7EE" roughness={0.45} />
          </mesh>
          {/* Streamlined cab nose & headlights */}
          {i === 0 && (
            <>
              <mesh position={[0, 0.31, 0.56]} rotation={[0.28, 0, 0]} castShadow>
                <boxGeometry args={[0.44, 0.28, 0.24]} />
                <meshStandardMaterial color="#25234A" roughness={0.25} metalness={0.2} />
              </mesh>
              <mesh position={[-0.12, 0.25, 0.68]}>
                <sphereGeometry args={[0.036, 8, 8]} />
                <meshStandardMaterial color="#FFF8DE" emissive="#FFE394" emissiveIntensity={2.1} />
              </mesh>
              <mesh position={[0.12, 0.25, 0.68]}>
                <sphereGeometry args={[0.036, 8, 8]} />
                <meshStandardMaterial color="#FFF8DE" emissive="#FFE394" emissiveIntensity={2.1} />
              </mesh>
            </>
          )}
        </group>
      ))}
    </group>
  );
};

type CameraMode = "free" | "follow" | "source" | "connecting" | "station";

const CameraRig: React.FC<{
  resetKey: number;
  zoomCommand: { dir: number; seq: number };
  cameraMode: CameraMode;
  variant: "overview" | "command";
  selectedStationIdx: number | null;
  stationCount: number;
  curve: THREE.CatmullRomCurve3;
  activeProgressRef: React.MutableRefObject<number>;
  srcProgressRef: React.MutableRefObject<number>;
  dstProgressRef: React.MutableRefObject<number>;
}> = ({
  resetKey,
  zoomCommand,
  cameraMode,
  variant,
  selectedStationIdx,
  stationCount,
  curve,
  activeProgressRef,
  srcProgressRef,
  dstProgressRef,
}) => {
  const ref = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const targetVec = useMemo(() => new THREE.Vector3(), []);
  const desiredCam = useMemo(() => new THREE.Vector3(), []);
  const userInteractedRef = useRef(false);

  useEffect(() => {
    camera.position.set(variant === "overview" ? -1.5 : 0, variant === "overview" ? 8.6 : 9.8, variant === "overview" ? 23.8 : 25.5);
    userInteractedRef.current = false;
    if (ref.current) {
      ref.current.target.set(0, 1.1, 0.2);
      ref.current.update();
    }
  }, [resetKey, variant, camera]);

  useEffect(() => {
    if (!zoomCommand.seq || !ref.current) return;
    const dir = new THREE.Vector3().subVectors(camera.position, ref.current.target);
    const len = dir.length();
    const nextLen = THREE.MathUtils.clamp(len + zoomCommand.dir * 3.5, 7, 42);
    dir.setLength(nextLen);
    camera.position.copy(ref.current.target).add(dir);
    ref.current.update();
  }, [zoomCommand, camera]);

  useFrame(({ clock }, rawDelta) => {
    if (!ref.current) return;
    const dt = Math.min(rawDelta, 0.05);

    // Gentle cinematic sweep on Overview until user grabs camera
    if (variant === "overview" && cameraMode === "free" && !userInteractedRef.current) {
      const t = clock.getElapsedTime();
      desiredCam.set(Math.sin(t * 0.14) * 3.8, 8.4 + Math.sin(t * 0.18) * 0.6, 23.2 + Math.cos(t * 0.11) * 1.4);
      camera.position.lerp(desiredCam, dt * 1.4);
      ref.current.target.lerp(targetVec.set(0, 1.15, 0.15), dt * 1.4);
      ref.current.update();
      return;
    }

    if (cameraMode === "free") return;
    let focusT = activeProgressRef.current;
    if (cameraMode === "source") focusT = srcProgressRef.current;
    else if (cameraMode === "connecting") focusT = dstProgressRef.current;
    else if (cameraMode === "station" && selectedStationIdx !== null) {
      focusT = selectedStationIdx / Math.max(1, stationCount - 1);
    }

    const t = THREE.MathUtils.clamp(ROUTE_START_T + focusT * ROUTE_SPAN_T, 0.05, 0.95);
    const pos = curve.getPointAt(t);
    targetVec.set(pos.x, pos.y + 0.55, pos.z);
    desiredCam.set(pos.x + 1.8, pos.y + 4.8, pos.z + 9.2);
    ref.current.target.lerp(targetVec, dt * 2.8);
    camera.position.lerp(desiredCam, dt * 2.0);
    ref.current.update();
  });

  return (
    <OrbitControls
      ref={ref}
      enableDamping
      dampingFactor={0.07}
      minDistance={6.5}
      maxDistance={42}
      maxPolarAngle={Math.PI / 2.12}
      minPolarAngle={0.28}
      onStart={() => {
        userInteractedRef.current = true;
      }}
    />
  );
};

const TwinContents: React.FC<{
  demo: DemoState;
  resetKey: number;
  zoomCommand: { dir: number; seq: number };
  cameraMode: CameraMode;
  variant: "overview" | "command";
  viewPaused: boolean;
  selectedStationIdx: number | null;
}> = ({ demo, resetKey, zoomCommand, cameraMode, variant, viewPaused, selectedStationIdx }) => {
  const curve = useMemo(() => buildCurve(), []);
  const nodes = demo.station_progression;
  const rColor = riskColor(demo.risk.risk_level);
  const sim = demo.simulation;

  const backendProgress = sim ? sim.route_progress : 0.14;
  const simRunning = !viewPaused && demo.mode === "DEMO" && sim?.status === "running";
  const simSpeed = sim?.speed ?? 1;
  const delayMin = demo.source_train.delay_minutes ?? 0;
  const baseRate = sim?.base_rate_per_sec ?? 0.0085;

  const smoothProgressRef = useRef(backendProgress);
  const srcRef = useRef(Math.min(backendProgress, INTERCHANGE_RATIO));
  const dstRef = useRef(Math.max(backendProgress, INTERCHANGE_RATIO));
  const activeRef = useRef(backendProgress);
  const pulseRef = useRef<THREE.Mesh>(null);

  useEffect(() => {
    const diff = Math.abs(smoothProgressRef.current - backendProgress);
    if (diff > 0.08) {
      smoothProgressRef.current = backendProgress;
    } else {
      smoothProgressRef.current = THREE.MathUtils.lerp(smoothProgressRef.current, backendProgress, 0.35);
    }
  }, [backendProgress]);

  useFrame(({ clock }, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    if (simRunning) {
      const delayFactor = smoothProgressRef.current < INTERCHANGE_RATIO ? 1 / (1 + delayMin / 120) : 1;
      const cap = demo.connecting_train.is_cancelled ? INTERCHANGE_RATIO : 1.0;
      smoothProgressRef.current = Math.min(cap, smoothProgressRef.current + dt * baseRate * simSpeed * delayFactor);
    }
    const p = smoothProgressRef.current;
    srcRef.current = Math.min(p, INTERCHANGE_RATIO - 0.015);
    dstRef.current = demo.connecting_train.is_cancelled
      ? INTERCHANGE_RATIO + 0.04
      : Math.max(p, INTERCHANGE_RATIO + 0.035);
    activeRef.current = p;

    if (pulseRef.current) {
      const s = 1 + Math.sin(clock.getElapsedTime() * 4.2) * 0.25;
      pulseRef.current.scale.set(s, s, s);
    }
  });

  const { deckSegs, piers, sleepers, portals, railL, railR, leg1Glow, leg2Glow } = useMemo(() => {
    const offset = (c: THREE.CatmullRomCurve3, ox: number, oy: number) => {
      const pts: THREE.Vector3[] = [];
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i <= 80; i++) {
        const t = i / 80;
        const p = c.getPointAt(t);
        const tan = c.getTangentAt(t).normalize();
        const right = new THREE.Vector3().crossVectors(tan, up).normalize();
        pts.push(p.clone().addScaledVector(right, ox).add(new THREE.Vector3(0, oy, 0)));
      }
      return new THREE.CatmullRomCurve3(pts);
    };

    const segs: { pos: THREE.Vector3; rotY: number; len: number }[] = [];
    for (let i = 0; i < 68; i++) {
      const p0 = curve.getPointAt(i / 68);
      const p1 = curve.getPointAt((i + 1) / 68);
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const v = p1.clone().sub(p0);
      segs.push({ pos: new THREE.Vector3(mid.x, TRACK_Y - 0.16, mid.z), rotY: Math.atan2(v.x, v.z), len: v.length() + 0.08 });
    }

    const slps: { pos: THREE.Vector3; rotY: number }[] = [];
    for (let i = 0; i <= 84; i++) {
      const t = i / 84;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      slps.push({ pos: new THREE.Vector3(p.x, TRACK_Y + 0.03, p.z), rotY: Math.atan2(tan.x, tan.z) });
    }

    const prs: { pos: THREE.Vector3; rotY: number }[] = [];
    for (let i = 1; i <= 11; i++) {
      const t = i / 12;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      prs.push({ pos: new THREE.Vector3(p.x, (TRACK_Y - 0.28) / 2, p.z), rotY: Math.atan2(tan.x, tan.z) });
    }

    const prt: { pos: THREE.Vector3; rotY: number }[] = [];
    for (let i = 0; i <= 6; i++) {
      const t = 0.09 + (i / 6) * 0.82;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      prt.push({ pos: new THREE.Vector3(p.x, TRACK_Y, p.z), rotY: Math.atan2(tan.x, tan.z) });
    }

    const splitT = ROUTE_START_T + INTERCHANGE_RATIO * ROUTE_SPAN_T;
    const pts1: THREE.Vector3[] = [];
    const pts2: THREE.Vector3[] = [];
    for (let i = 0; i <= 40; i++) {
      const u = i / 40;
      pts1.push(curve.getPointAt(u * splitT));
      pts2.push(curve.getPointAt(splitT + u * (1 - splitT)));
    }

    return {
      deckSegs: segs,
      sleepers: slps,
      piers: prs,
      portals: prt,
      railL: new THREE.TubeGeometry(offset(curve, -0.22, 0.08), 84, 0.028, 6, false),
      railR: new THREE.TubeGeometry(offset(curve, 0.22, 0.08), 84, 0.028, 6, false),
      leg1Glow: new THREE.TubeGeometry(offset(new THREE.CatmullRomCurve3(pts1), 0.85, -0.02), 36, 0.068, 8, false),
      leg2Glow: new THREE.TubeGeometry(offset(new THREE.CatmullRomCurve3(pts2), 0.85, -0.02), 36, 0.068, 8, false),
    };
  }, [curve]);

  useEffect(() => {
    return () => {
      railL.dispose();
      railR.dispose();
      leg1Glow.dispose();
      leg2Glow.dispose();
    };
  }, [railL, railR, leg1Glow, leg2Glow]);

  return (
    <>
      <color attach="background" args={["#ECEAF9"]} />
      <fog attach="fog" args={["#EFEBF8", 30, 82]} />
      <SkyDome />
      <DistantHillsAndClouds />

      <hemisphereLight args={["#FFFFFF", "#CFC9E8", 1.15]} />
      <directionalLight position={[-14, 18, 12]} intensity={1.45} color="#FFF6E8" castShadow shadow-mapSize={[1024, 1024]} />
      <directionalLight position={[14, 9, -10]} intensity={0.5} color="#C7C0EE" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[170, 170]} />
        <meshStandardMaterial color="#EAE9F2" roughness={1} />
      </mesh>

      {/* Viaduct deck + parapet curbs */}
      {deckSegs.map((s, i) => (
        <group key={i} position={s.pos} rotation={[0, s.rotY, 0]}>
          <mesh receiveShadow castShadow>
            <boxGeometry args={[1.65, 0.32, s.len]} />
            <meshStandardMaterial color="#E0DBEFA0" roughness={0.84} />
          </mesh>
          <mesh position={[-0.78, 0.2, 0]}>
            <boxGeometry args={[0.1, 0.14, s.len]} />
            <meshStandardMaterial color="#F2EFFA" roughness={0.8} />
          </mesh>
          <mesh position={[0.78, 0.2, 0]}>
            <boxGeometry args={[0.1, 0.14, s.len]} />
            <meshStandardMaterial color="#F2EFFA" roughness={0.8} />
          </mesh>
        </group>
      ))}
      {sleepers.map((s, i) => (
        <mesh key={i} position={s.pos} rotation={[0, s.rotY, 0]}>
          <boxGeometry args={[0.74, 0.04, 0.11]} />
          <meshStandardMaterial color="#6D6888" roughness={0.92} />
        </mesh>
      ))}
      <mesh geometry={railL}>
        <meshStandardMaterial color="#43405E" metalness={0.8} roughness={0.28} />
      </mesh>
      <mesh geometry={railR}>
        <meshStandardMaterial color="#43405E" metalness={0.8} roughness={0.28} />
      </mesh>

      {/* Highlighted source & connecting route ribbons */}
      <mesh geometry={leg1Glow}>
        <meshStandardMaterial color="#7053D6" emissive="#7053D6" emissiveIntensity={0.55} />
      </mesh>
      <mesh geometry={leg2Glow}>
        <meshStandardMaterial color={rColor} emissive={rColor} emissiveIntensity={0.68} />
      </mesh>

      {/* Concrete piers */}
      {piers.map((p, i) => (
        <mesh key={i} position={p.pos} rotation={[0, p.rotY, 0]} castShadow>
          <boxGeometry args={[0.78, TRACK_Y - 0.3, 0.42]} />
          <meshStandardMaterial color="#D6D0EC" roughness={0.88} />
        </mesh>
      ))}

      {/* Overhead catenary portals */}
      {portals.map((p, i) => (
        <group key={i} position={p.pos} rotation={[0, p.rotY, 0]}>
          <mesh position={[-0.9, 0.85, 0]}>
            <cylinderGeometry args={[0.025, 0.032, 1.7, 6]} />
            <meshStandardMaterial color="#6E698C" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0.9, 0.85, 0]}>
            <cylinderGeometry args={[0.025, 0.032, 1.7, 6]} />
            <meshStandardMaterial color="#6E698C" metalness={0.6} roughness={0.35} />
          </mesh>
          <mesh position={[0, 1.68, 0]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.02, 0.02, 1.85, 6]} />
            <meshStandardMaterial color="#6E698C" metalness={0.6} roughness={0.35} />
          </mesh>
        </group>
      ))}

      <SceneryProps curve={curve} />

      {/* Station Platforms, Signal Masts & Interactive Markers */}
      {nodes.map((st, idx) => {
        const t = ROUTE_START_T + (idx / Math.max(1, nodes.length - 1)) * ROUTE_SPAN_T;
        const p = curve.getPointAt(t);
        const isMajor = st.role === "start" || st.role === "interchange" || st.role === "end";
        const isCurrent = st.status === "current";
        const isSelected = selectedStationIdx === idx;
        const nodeColor =
          isSelected
            ? "#0EA5E9"
            : st.role === "interchange"
              ? rColor
              : st.status === "completed"
                ? "#169A6F"
                : isCurrent
                  ? "#7053D6"
                  : st.status === "next"
                    ? "#3B82F6"
                    : "#9C99B3";
        const labelY = isMajor ? TRACK_Y + 2.3 : idx % 2 === 0 ? TRACK_Y + 1.45 : TRACK_Y + 2.75;

        return (
          <group key={st.name} position={[p.x, 0, p.z]}>
            {/* Platform base + canopy on major stations */}
            <mesh position={[0, TRACK_Y + 0.04, -0.92]} receiveShadow>
              <boxGeometry args={[isMajor ? 2.4 : 1.05, 0.2, isMajor ? 0.92 : 0.48]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.6} />
            </mesh>
            {isMajor && (
              <mesh position={[0, TRACK_Y + 0.65, -0.95]} castShadow>
                <boxGeometry args={[2.1, 0.08, 0.72]} />
                <meshStandardMaterial color={st.role === "interchange" ? rColor : "#25234A"} roughness={0.45} />
              </mesh>
            )}

            {/* Railway Signal Post near Interchange */}
            {st.role === "interchange" && (
              <group position={[1.35, TRACK_Y, 0.9]}>
                <mesh position={[0, 0.55, 0]}>
                  <cylinderGeometry args={[0.025, 0.03, 1.1, 6]} />
                  <meshStandardMaterial color="#3A3754" />
                </mesh>
                <mesh position={[0, 1.08, 0]}>
                  <sphereGeometry args={[0.09, 10, 10]} />
                  <meshStandardMaterial color={rColor} emissive={rColor} emissiveIntensity={1.6} />
                </mesh>
              </group>
            )}

            {/* Beacon Node */}
            <mesh
              ref={isCurrent || isSelected ? pulseRef : undefined}
              position={[0, TRACK_Y + (isMajor ? 0.98 : 0.52), -0.92]}
            >
              <sphereGeometry args={[isSelected ? 0.28 : isMajor ? 0.24 : isCurrent ? 0.19 : 0.13, 14, 14]} />
              <meshStandardMaterial
                color={nodeColor}
                emissive={nodeColor}
                emissiveIntensity={isSelected || isCurrent || st.role === "interchange" ? 1.2 : 0.45}
              />
            </mesh>

            {(isMajor || isCurrent || isSelected || st.status === "next") && (
              <Html position={[0, labelY, -0.92]} center distanceFactor={25}>
                <div
                  className={`whitespace-nowrap rounded-lg border px-2 py-1 text-center shadow-sm backdrop-blur-md ${
                    isSelected
                      ? "border-[#0EA5E9] bg-white ring-2 ring-[#0EA5E9]/30"
                      : isCurrent
                        ? "border-[#7053D6] bg-white ring-2 ring-[#7053D6]/20"
                        : st.role === "interchange"
                          ? "border-[#DDD6F3] bg-white/95"
                          : "border-[#E8E4F3] bg-white/90"
                  }`}
                >
                  <div className="flex items-center justify-center gap-1">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: nodeColor }} />
                    <span className="text-[10px] font-extrabold text-[#25234A]">{st.name}</span>
                  </div>
                  <div className="text-[9px] font-semibold uppercase tracking-wide text-[#77758A]">
                    {st.role === "interchange" ? "Interchange" : st.status}
                  </div>
                </div>
              </Html>
            )}
          </group>
        );
      })}

      {/* Source & Connecting Trains */}
      <ArticulatedTrain curve={curve} progressRef={srcRef} stripe="#7053D6" carCount={4} />
      <ArticulatedTrain
        curve={curve}
        progressRef={dstRef}
        stripe={rColor}
        dimmed={Boolean(demo.connecting_train.is_cancelled)}
        carCount={3}
      />

      <CameraRig
        resetKey={resetKey}
        zoomCommand={zoomCommand}
        cameraMode={cameraMode}
        variant={variant}
        selectedStationIdx={selectedStationIdx}
        stationCount={nodes.length}
        curve={curve}
        activeProgressRef={activeRef}
        srcProgressRef={srcRef}
        dstProgressRef={dstRef}
      />
    </>
  );
};

class Boundary extends React.Component<{ children: React.ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  render() {
    if (this.state.err) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#F4F1FC] text-sm font-semibold text-[#5740B5]">
          3D view unavailable on this device — use the interactive timeline on the right.
        </div>
      );
    }
    return this.props.children;
  }
}

interface DemoRailwayTwinProps {
  demo: DemoState;
  language?: LanguageCode;
  variant?: "overview" | "command";
  fullHeight?: boolean;
  selectedStationIdx?: number | null;
  onSimControl?: (action: "start" | "pause" | "resume" | "restart" | "speed", speed?: 1 | 2 | 5) => void;
}

export const DemoRailwayTwin: React.FC<DemoRailwayTwinProps> = ({
  demo,
  language = "en",
  variant = "command",
  fullHeight = false,
  selectedStationIdx = null,
  onSimControl,
}) => {
  const c = COMMAND_UI[language].cmd;
  const isOverview = variant === "overview";
  const [resetKey, setResetKey] = useState(0);
  const [cameraMode, setCameraMode] = useState<CameraMode>("free");
  const [viewPaused, setViewPaused] = useState(false);
  const [zoomCommand, setZoomCommand] = useState({ dir: 0, seq: 0 });

  // Focus selected station automatically when clicked in timeline
  useEffect(() => {
    if (!isOverview && selectedStationIdx !== null) {
      setCameraMode("station");
    }
  }, [isOverview, selectedStationIdx]);

  const sim = demo.simulation;
  const isRunning = demo.mode === "DEMO" && sim?.status === "running";
  const pct = sim?.progress_percent ?? 0;

  return (
    <div
      className={`overflow-hidden flex flex-col h-full ${
        isOverview
          ? "rounded-3xl border border-[#E8E4F3] bg-[#EFEDFB] shadow-sm"
          : "rounded-2xl border border-[#E8E4F3] bg-white shadow-sm"
      }`}
    >
      <div
        className={`relative w-full bg-[#EFEDFB] ${
          fullHeight || isOverview ? "flex-1 min-h-[380px]" : "h-[380px] sm:h-[460px] xl:h-[520px]"
        }`}
      >
        <Boundary>
          <Canvas shadows dpr={[1, 1.75]} camera={{ position: [0, 9.8, 25.5], fov: 38 }}>
            <TwinContents
              demo={demo}
              resetKey={resetKey}
              zoomCommand={zoomCommand}
              cameraMode={cameraMode}
              variant={variant}
              viewPaused={viewPaused}
              selectedStationIdx={selectedStationIdx}
            />
          </Canvas>
        </Boundary>

        {/* Top Badges (kept minimal on Overview, full on Command) */}
        {!isOverview && (
          <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold backdrop-blur-md ${
                isRunning && !viewPaused
                  ? "border-[#BFE8DE] bg-white/95 text-[#0C7A6F]"
                  : "border-[#E8E4F3] bg-white/90 text-[#25234A]"
              }`}
            >
              <Radio className={`h-3 w-3 ${isRunning && !viewPaused ? "animate-pulse text-[#169A6F]" : "text-[#7053D6]"}`} />
              {isRunning && !viewPaused ? c.liveSim : sim?.status === "completed" ? c.arrived : c.paused}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E4F3] bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[#5740B5] backdrop-blur-md">
              <span className="h-2 w-2 rounded-full bg-[#7053D6]" />
              {demo.source_train.train_number}
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#E8E4F3] bg-white/90 px-2.5 py-1 text-[11px] font-semibold text-[#25234A] backdrop-blur-md">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: riskColor(demo.risk.risk_level) }} />
              {demo.connecting_train.train_number}
            </span>
          </div>
        )}

        {/* Operational Camera Controls (Train Status only!) */}
        {!isOverview && (
          <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => setCameraMode("follow")}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-bold shadow-sm transition-colors ${
                cameraMode === "follow"
                  ? "border-[#7053D6] bg-[#7053D6] text-white"
                  : "border-[#E8E4F3] bg-white text-[#25234A] hover:bg-[#F4F1FC]"
              }`}
            >
              <Video className="h-3.5 w-3.5" />
              {c.followTrain}
            </button>
            <button
              type="button"
              onClick={() => setCameraMode("source")}
              title={c.focusSource}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-bold shadow-sm transition-colors ${
                cameraMode === "source"
                  ? "border-[#7053D6] bg-[#7053D6] text-white"
                  : "border-[#E8E4F3] bg-white text-[#5740B5] hover:bg-[#F4F1FC]"
              }`}
            >
              <TrainFront className="h-3 w-3" />
              {demo.source_train.train_number}
            </button>
            <button
              type="button"
              onClick={() => setCameraMode("connecting")}
              title={c.focusConnecting}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-bold shadow-sm transition-colors ${
                cameraMode === "connecting"
                  ? "border-[#25234A] bg-[#25234A] text-white"
                  : "border-[#E8E4F3] bg-white text-[#25234A] hover:bg-[#F4F1FC]"
              }`}
            >
              <TrainFront className="h-3 w-3" />
              {demo.connecting_train.train_number}
            </button>
            <button
              type="button"
              onClick={() => {
                setCameraMode("free");
                setResetKey((k) => k + 1);
              }}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1.5 text-[11px] font-bold shadow-sm transition-colors ${
                cameraMode === "free"
                  ? "border-[#DDD6F3] bg-white text-[#5740B5]"
                  : "border-[#E8E4F3] bg-white text-[#25234A] hover:bg-[#F4F1FC]"
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              {c.freeCam}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              aria-label={c.zoomIn}
              title={c.zoomIn}
              onClick={() => setZoomCommand((z) => ({ dir: -1, seq: z.seq + 1 }))}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E4F3] bg-white text-[#25234A] shadow-sm hover:bg-[#F4F1FC]"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={c.zoomOut}
              title={c.zoomOut}
              onClick={() => setZoomCommand((z) => ({ dir: 1, seq: z.seq + 1 }))}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E4F3] bg-white text-[#25234A] shadow-sm hover:bg-[#F4F1FC]"
            >
              <ZoomOut className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              aria-label={c.resetView}
              title={c.resetView}
              onClick={() => {
                setCameraMode("free");
                setResetKey((k) => k + 1);
              }}
              className="flex h-8 w-8 items-center justify-center rounded-full border border-[#E8E4F3] bg-white text-[#25234A] shadow-sm hover:bg-[#F4F1FC]"
            >
              <RotateCcw className="h-3.5 w-3.5 text-[#7053D6]" />
            </button>
            <button
              type="button"
              onClick={() => setViewPaused((v) => !v)}
              className="inline-flex items-center gap-1 rounded-full border border-[#E8E4F3] bg-white px-2.5 py-1.5 text-[11px] font-bold text-[#25234A] shadow-sm hover:bg-[#F4F1FC]"
            >
              {viewPaused ? <Play className="h-3 w-3 text-[#7053D6]" /> : <Pause className="h-3 w-3 text-[#7053D6]" />}
              {viewPaused ? c.resumeView : c.pauseView}
            </button>
          </div>
          </div>
        )}
      </div>

      {/* Compact Playback & Progress Bar (Train Status only!) */}
      {!isOverview && sim && (
        <div className="border-t border-[#E8E4F3] bg-[#FAF9FD] px-4 py-2.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="font-extrabold text-[#25234A]">
                {sim.current_station} <span className="font-normal text-[#77758A]">→</span>{" "}
                <span className="text-[#5740B5]">{sim.next_station}</span>
              </span>
              <span className="inline-flex items-center gap-1 rounded-full border border-[#E8E4F3] bg-[#F4F1FC] px-2 py-0.5 text-[10px] font-bold text-[#5740B5]">
                <Clock className="h-3 w-3" />
                {sim.simulated_clock}
              </span>
              <span className="hidden sm:inline text-[11px] text-[#77758A]">{sim.movement_status}</span>
            </div>

            {onSimControl && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSimControl(isRunning ? "pause" : "resume")}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#7053D6] px-2.5 py-1 text-[11px] font-bold text-white hover:bg-[#5740B5]"
                >
                  {isRunning ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                  {isRunning ? "Pause" : sim.status === "completed" ? "Replay" : "Start"}
                </button>
                <button
                  type="button"
                  onClick={() => onSimControl("restart")}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E8E4F3] bg-white px-2 py-1 text-[11px] font-bold text-[#25234A] hover:bg-[#F4F1FC]"
                >
                  <RotateCcw className="h-3 w-3 text-[#7053D6]" />
                </button>
                <div className="inline-flex rounded-lg border border-[#E8E4F3] bg-white p-0.5">
                  {([1, 2, 5] as const).map((sp) => (
                    <button
                      key={sp}
                      type="button"
                      onClick={() => onSimControl("speed", sp)}
                      className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                        sim.speed === sp ? "bg-[#25234A] text-white" : "text-[#575570]"
                      }`}
                    >
                      {sp}x
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#EAE8FA]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#169A6F] via-[#7053D6] to-[#5740B5] transition-all duration-700"
                style={{ width: `${Math.min(100, Math.max(2, pct))}%` }}
              />
            </div>
            <span className="w-9 text-right text-[10px] font-extrabold text-[#25234A]">
              {Math.round(pct)}%
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
