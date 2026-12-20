import React, { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { Html, OrbitControls } from "@react-three/drei";
import type { OrbitControls as OrbitControlsImpl } from "three-stdlib";
import * as THREE from "three";
import { Info, Map, RotateCcw, TrainFront, X, Box } from "lucide-react";
import type { ConnectionEvaluation, JourneyLegV2, JourneyV2, LanguageCode } from "../types/v2";
import { UI_TEXT } from "../i18n/translations";

interface DynamicRailwaySceneProps {
  journey: JourneyV2;
  language: LanguageCode;
  heightClass?: string;
}

interface DynamicStationNode {
  index: number;
  name: string;
  role: "start" | "transfer" | "end";
  arrivalText?: string;
  departureText?: string;
  trainLabel?: string;
  delayMinutes: number;
  connection?: ConnectionEvaluation;
  color: string;
  t: number;
  position: THREE.Vector3;
}

const TRACK_Y = 1.05;

function statusColorForLeg(
  hasLive: boolean,
  connAfter: ConnectionEvaluation | undefined,
  delayMinutes: number,
  isCancelled: boolean
): string {
  if (isCancelled) return "#E05A47";
  if (connAfter) {
    if (connAfter.connection_missed || connAfter.risk_level === "HIGH") return "#E05A47";
    if (connAfter.risk_level === "MEDIUM") return "#D98A1A";
    if (hasLive) return "#17A57A";
    return "#7053D6"; // Confirmed schedule, live data unavailable — never claim green live safety
  }
  if (delayMinutes >= 30) return "#D98A1A";
  if (hasLive) return "#17A57A";
  return "#5740B5";
}

function buildDynamicCurve(stationCount: number) {
  const halfSpan = Math.min(16, Math.max(9.5, (stationCount - 1) * 5.6));
  const controlPts: THREE.Vector3[] = [];
  const steps = Math.max(5, stationCount * 2 + 1);
  for (let i = 0; i < steps; i++) {
    const u = i / (steps - 1);
    const x = -halfSpan + u * halfSpan * 2;
    const z = Math.sin(u * Math.PI * 1.35) * 1.25;
    controlPts.push(new THREE.Vector3(x, TRACK_Y, z));
  }
  return new THREE.CatmullRomCurve3(controlPts, false, "catmullrom", 0.5);
}

const SkyDome: React.FC = () => {
  const material = useMemo(() => {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        topColor: { value: new THREE.Color("#CBE4F5") },
        midColor: { value: new THREE.Color("#EBF5F8") },
        horizonColor: { value: new THREE.Color("#FBF6F0") },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 topColor;
        uniform vec3 midColor;
        uniform vec3 horizonColor;
        varying vec3 vPos;
        void main() {
          float h = clamp(normalize(vPos).y * 1.4 + 0.08, 0.0, 1.0);
          vec3 col = mix(horizonColor, midColor, smoothstep(0.0, 0.35, h));
          col = mix(col, topColor, smoothstep(0.32, 0.92, h));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
  }, []);
  useEffect(() => () => material.dispose(), [material]);
  return (
    <mesh material={material} scale={[85, 85, 85]}>
      <sphereGeometry args={[1, 24, 16]} />
    </mesh>
  );
};

const TreeProp: React.FC<{ pos: [number, number, number]; s?: number }> = ({ pos, s = 1 }) => (
  <group position={pos} scale={s}>
    <mesh position={[0, 0.3, 0]}>
      <cylinderGeometry args={[0.06, 0.09, 0.6, 6]} />
      <meshStandardMaterial color="#8A7B6D" roughness={0.95} />
    </mesh>
    <mesh position={[0, 0.78, 0]}>
      <coneGeometry args={[0.42, 0.9, 7]} />
      <meshStandardMaterial color="#7CB3A5" roughness={0.9} />
    </mesh>
    <mesh position={[0, 1.18, 0]}>
      <coneGeometry args={[0.28, 0.65, 7]} />
      <meshStandardMaterial color="#96C7BA" roughness={0.9} />
    </mesh>
  </group>
);

const TrainMesh: React.FC<{ curve: THREE.CatmullRomCurve3; t: number; color: string }> = ({ curve, t, color }) => {
  const cars = [0, 1, 2];
  return (
    <group>
      {cars.map((idx) => {
        const carT = THREE.MathUtils.clamp(t - idx * 0.048, 0.04, 0.96);
        const pos = curve.getPointAt(carT);
        const tan = curve.getTangentAt(carT).normalize();
        const rotY = Math.atan2(tan.x, tan.z);
        return (
          <group key={idx} position={[pos.x, pos.y + 0.11, pos.z]} rotation={[0, rotY, 0]}>
            <mesh position={[0, 0.1, 0]} castShadow>
              <boxGeometry args={[0.42, 0.12, 1.08]} />
              <meshStandardMaterial color="#25234A" roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.32, 0]} castShadow>
              <boxGeometry args={[0.46, 0.34, 1.05]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.35} />
            </mesh>
            <mesh position={[0, 0.25, 0]}>
              <boxGeometry args={[0.475, 0.07, 1.06]} />
              <meshStandardMaterial color={color} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.37, 0]}>
              <boxGeometry args={[0.478, 0.11, 0.8]} />
              <meshStandardMaterial color="#234869" roughness={0.2} />
            </mesh>
            {idx === 0 && (
              <mesh position={[0, 0.29, 0.56]} rotation={[0.25, 0, 0]}>
                <boxGeometry args={[0.44, 0.28, 0.2]} />
                <meshStandardMaterial color="#25234A" roughness={0.3} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
};

const CameraController: React.FC<{ resetKey: number; span: number }> = ({ resetKey, span }) => {
  const ref = useRef<OrbitControlsImpl>(null);
  const { camera } = useThree();
  const dist = Math.min(30, Math.max(19, span * 1.9));

  useEffect(() => {
    camera.position.set(0, 8.2, dist);
    if (ref.current) {
      ref.current.target.set(0, 0.9, 0);
      ref.current.update();
    }
  }, [resetKey, camera, dist]);

  return (
    <OrbitControls
      ref={ref}
      enableDamping
      dampingFactor={0.07}
      minDistance={9}
      maxDistance={38}
      maxPolarAngle={Math.PI / 2.15}
      minPolarAngle={0.28}
    />
  );
};

const DynamicSceneContent: React.FC<{
  curve: THREE.CatmullRomCurve3;
  stations: DynamicStationNode[];
  legs: JourneyLegV2[];
  hasLive: boolean;
  connections: ConnectionEvaluation[];
  selectedStation: number | null;
  onSelectStation: (idx: number) => void;
  resetKey: number;
}> = ({ curve, stations, legs, hasLive, connections, selectedStation, onSelectStation, resetKey }) => {
  const { deckSegments, sleepers, piers, segmentGeos, railLeftGeo, railRightGeo } = useMemo(() => {
    const offsetCurve = (c: THREE.CatmullRomCurve3, ox: number, oy: number) => {
      const pts: THREE.Vector3[] = [];
      const up = new THREE.Vector3(0, 1, 0);
      for (let i = 0; i <= 72; i++) {
        const t = i / 72;
        const p = c.getPointAt(t);
        const tan = c.getTangentAt(t).normalize();
        const right = new THREE.Vector3().crossVectors(tan, up).normalize();
        pts.push(p.clone().addScaledVector(right, ox).add(new THREE.Vector3(0, oy, 0)));
      }
      return new THREE.CatmullRomCurve3(pts);
    };

    const deckSegs: { pos: THREE.Vector3; rotY: number; len: number }[] = [];
    for (let i = 0; i < 56; i++) {
      const p0 = curve.getPointAt(i / 56);
      const p1 = curve.getPointAt((i + 1) / 56);
      const mid = p0.clone().add(p1).multiplyScalar(0.5);
      const v = p1.clone().sub(p0);
      deckSegs.push({ pos: new THREE.Vector3(mid.x, TRACK_Y - 0.14, mid.z), rotY: Math.atan2(v.x, v.z), len: v.length() + 0.08 });
    }

    const sleepArr: { pos: THREE.Vector3; rotY: number }[] = [];
    for (let i = 0; i <= 62; i++) {
      const t = i / 62;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      sleepArr.push({ pos: new THREE.Vector3(p.x, TRACK_Y + 0.03, p.z), rotY: Math.atan2(tan.x, tan.z) });
    }

    const pierArr: { pos: THREE.Vector3; rotY: number }[] = [];
    for (let i = 1; i <= 8; i++) {
      const t = i / 9;
      const p = curve.getPointAt(t);
      const tan = curve.getTangentAt(t);
      pierArr.push({ pos: new THREE.Vector3(p.x, (TRACK_Y - 0.28) / 2, p.z), rotY: Math.atan2(tan.x, tan.z) });
    }

    const legGeos = legs.map((leg, i) => {
      const tStart = stations[i]?.t ?? 0.1;
      const tEnd = stations[i + 1]?.t ?? 0.9;
      const pts: THREE.Vector3[] = [];
      for (let s = 0; s <= 24; s++) {
        pts.push(curve.getPointAt(tStart + (tEnd - tStart) * (s / 24)));
      }
      const sub = new THREE.CatmullRomCurve3(pts);
      return {
        geo: new THREE.TubeGeometry(offsetCurve(sub, 0.7, -0.02), 28, 0.065, 8, false),
        color: statusColorForLeg(hasLive, connections[i], leg.delay_minutes, leg.is_cancelled),
      };
    });

    return {
      deckSegments: deckSegs,
      sleepers: sleepArr,
      piers: pierArr,
      segmentGeos: legGeos,
      railLeftGeo: new THREE.TubeGeometry(offsetCurve(curve, -0.22, 0.085), 72, 0.028, 6, false),
      railRightGeo: new THREE.TubeGeometry(offsetCurve(curve, 0.22, 0.085), 72, 0.028, 6, false),
    };
  }, [curve, stations, legs, hasLive, connections]);

  useEffect(() => {
    return () => {
      railLeftGeo.dispose();
      railRightGeo.dispose();
      segmentGeos.forEach((sg) => sg.geo.dispose());
    };
  }, [railLeftGeo, railRightGeo, segmentGeos]);

  const span = stations.length > 1 ? Math.abs(stations[stations.length - 1].position.x - stations[0].position.x) / 2 : 10;

  return (
    <>
      <color attach="background" args={["#E6F2F6"]} />
      <fog attach="fog" args={["#EAF3F7", 24, 62]} />
      <SkyDome />

      <hemisphereLight args={["#FFFFFF", "#C8DFE6", 1.1]} />
      <directionalLight position={[-10, 14, 10]} intensity={1.25} color="#FFF8ED" castShadow />
      <directionalLight position={[10, 8, -10]} intensity={0.4} color="#BCE0F5" />

      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]} receiveShadow>
        <planeGeometry args={[120, 120]} />
        <meshStandardMaterial color="#EBF2F3" roughness={1} />
      </mesh>

      {/* Viaduct */}
      {deckSegments.map((seg, i) => (
        <mesh key={i} position={seg.pos} rotation={[0, seg.rotY, 0]} receiveShadow castShadow>
          <boxGeometry args={[1.38, 0.28, seg.len]} />
          <meshStandardMaterial color="#DDE8ED" roughness={0.85} />
        </mesh>
      ))}
      {sleepers.map((s, i) => (
        <mesh key={i} position={s.pos} rotation={[0, s.rotY, 0]}>
          <boxGeometry args={[0.72, 0.04, 0.09]} />
          <meshStandardMaterial color="#6D7E8A" roughness={0.9} />
        </mesh>
      ))}
      <mesh geometry={railLeftGeo}>
        <meshStandardMaterial color="#4A5D6B" metalness={0.7} roughness={0.35} />
      </mesh>
      <mesh geometry={railRightGeo}>
        <meshStandardMaterial color="#4A5D6B" metalness={0.7} roughness={0.35} />
      </mesh>
      {segmentGeos.map((sg, i) => (
        <mesh key={i} geometry={sg.geo}>
          <meshStandardMaterial color={sg.color} emissive={sg.color} emissiveIntensity={0.45} />
        </mesh>
      ))}
      {piers.map((p, i) => (
        <mesh key={i} position={p.pos} rotation={[0, p.rotY, 0]}>
          <boxGeometry args={[0.68, TRACK_Y - 0.28, 0.34]} />
          <meshStandardMaterial color="#D2DFE6" roughness={0.85} />
        </mesh>
      ))}

      {/* Subtle frosted background skyline near stations for depth */}
      {stations.map((st) => (
        <group key={`sky-${st.index}`} position={[st.position.x, 0, st.position.z - 4.6]}>
          <mesh position={[-1.4, st.role === "transfer" ? 1.45 : 0.95, 0]}>
            <boxGeometry args={[1.1, st.role === "transfer" ? 2.9 : 1.9, 0.9]} />
            <meshStandardMaterial color="#E0ECF2" roughness={0.75} />
          </mesh>
          <mesh position={[0.1, st.role === "transfer" ? 1.95 : 1.25, -0.4]}>
            <boxGeometry args={[1.3, st.role === "transfer" ? 3.9 : 2.5, 1.0]} />
            <meshStandardMaterial color="#D5E5EE" roughness={0.75} />
          </mesh>
          <mesh position={[1.5, st.role === "transfer" ? 1.15 : 0.85, 0.1]}>
            <boxGeometry args={[0.95, st.role === "transfer" ? 2.3 : 1.7, 0.85]} />
            <meshStandardMaterial color="#E7F0F5" roughness={0.75} />
          </mesh>
        </group>
      ))}

      {/* Subtle environment props */}
      {[-11, -6.5, -2.5, 3.5, 8, 12].map((tx, i) => (
        <TreeProp key={i} pos={[tx, 0, i % 2 === 0 ? -3.1 : 3.1]} s={0.9 + (i % 3) * 0.14} />
      ))}

      {/* Dynamic Confirmed Stations */}
      {stations.map((st) => {
        const isSelected = selectedStation === st.index;
        // Stagger label height slightly on alternating stations to prevent overlap
        const labelY = st.index % 2 === 0 ? TRACK_Y + 2.2 : TRACK_Y + 3.05;
        return (
          <group
            key={st.index}
            position={[st.position.x, 0, st.position.z]}
            onClick={(e) => {
              e.stopPropagation();
              onSelectStation(st.index);
            }}
          >
            <mesh position={[0, TRACK_Y - 0.08, -1.05]} castShadow receiveShadow>
              <boxGeometry args={[st.role === "transfer" ? 2.8 : 2.2, 0.28, 1.15]} />
              <meshStandardMaterial color="#FFFFFF" roughness={0.65} />
            </mesh>
            <mesh position={[0, TRACK_Y + 0.07, -0.5]}>
              <boxGeometry args={[st.role === "transfer" ? 2.8 : 2.2, 0.03, 0.09]} />
              <meshStandardMaterial color={st.color} emissive={st.color} emissiveIntensity={0.5} />
            </mesh>
            <mesh position={[0, TRACK_Y + 1.0, -1.05]} castShadow>
              <boxGeometry args={[st.role === "transfer" ? 2.5 : 1.95, 0.12, 1.2]} />
              <meshStandardMaterial color={isSelected ? "#7053D6" : "#25234A"} roughness={0.35} />
            </mesh>
            <mesh position={[0, TRACK_Y + 0.5, -1.05]}>
              <cylinderGeometry args={[0.04, 0.04, 0.9, 6]} />
              <meshStandardMaterial color="#6D7E8A" />
            </mesh>
            <mesh position={[0, TRACK_Y + 1.5, -1.05]}>
              <sphereGeometry args={[isSelected ? 0.2 : 0.14, 14, 14]} />
              <meshStandardMaterial color={st.color} emissive={st.color} emissiveIntensity={0.9} />
            </mesh>

            <Html position={[0, labelY, -1.0]} center distanceFactor={23}>
              <button
                type="button"
                onClick={() => onSelectStation(st.index)}
                className={`max-w-[148px] rounded-xl border px-2.5 py-1.5 text-center shadow-sm transition-transform hover:scale-105 ${
                  isSelected
                    ? "border-[#7053D6] bg-[#E6F7F1]"
                    : "border-[#E3DEF2] bg-white/95"
                }`}
              >
                <div className="flex items-center justify-center gap-1.5">
                  <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: st.color }} />
                  <span className="truncate text-[11px] font-extrabold text-[#25234A]">
                    {st.name}
                  </span>
                </div>
                <div className="mt-0.5 truncate text-[10px] font-medium text-[#77758A]">
                  {st.arrivalText ? `Arr ${st.arrivalText}` : st.departureText ? `Dep ${st.departureText}` : ""}
                  {st.delayMinutes > 0 && (
                    <span className="ml-1 font-bold text-[#D98A1A]">+{st.delayMinutes}m</span>
                  )}
                </div>
              </button>
            </Html>
          </group>
        );
      })}

      {/* Calm representative train on confirmed Leg 1 (stationary when live data unavailable) */}
      {legs.length > 0 && (
        <TrainMesh
          curve={curve}
          t={
            stations.length > 1
              ? stations[0].t + (stations[1].t - stations[0].t) * (hasLive ? 0.65 : 0.42)
              : 0.4
          }
          color={segmentGeos[0]?.color ?? "#5740B5"}
        />
      )}

      <CameraController resetKey={resetKey} span={span} />
    </>
  );
};

class SceneBoundary extends React.Component<{ children: React.ReactNode; fallback: React.ReactNode }, { err: boolean }> {
  state = { err: false };
  static getDerivedStateFromError() {
    return { err: true };
  }
  render() {
    return this.state.err ? this.props.fallback : this.props.children;
  }
}

export const DynamicRailwayScene: React.FC<DynamicRailwaySceneProps> = ({
  journey,
  language,
  heightClass = "h-[360px] sm:h-[440px] lg:h-[500px]",
}) => {
  const t = UI_TEXT[language];
  const [simpleView, setSimpleView] = useState(false);
  const [selectedIdx, setSelectedIdx] = useState<number | null>(null);
  const [resetKey, setResetKey] = useState(0);

  const hasLive = journey.data_source === "LIVE_PROVIDER";

  const { curve, stations } = useMemo(() => {
    const names: string[] = [];
    if (journey.legs.length > 0) {
      names.push(journey.legs[0].origin);
      journey.legs.forEach((l) => names.push(l.destination));
    }
    const c = buildDynamicCurve(Math.max(2, names.length));
    const nodes: DynamicStationNode[] = names.map((name, idx) => {
      const denom = Math.max(1, names.length - 1);
      const tPos = 0.12 + (idx / denom) * 0.76;
      const incomingLeg = idx > 0 ? journey.legs[idx - 1] : undefined;
      const outgoingLeg = idx < journey.legs.length ? journey.legs[idx] : undefined;
      const conn = idx > 0 && idx < names.length - 1 ? journey.connections[idx - 1] : undefined;

      const color = conn
        ? conn.risk_level === "HIGH" || conn.connection_missed
          ? "#E05A47"
          : conn.risk_level === "MEDIUM"
            ? "#D98A1A"
            : hasLive
              ? "#17A57A"
              : "#5740B5"
        : incomingLeg?.is_cancelled || outgoingLeg?.is_cancelled
          ? "#E05A47"
          : "#5740B5";

      return {
        index: idx,
        name,
        role: idx === 0 ? "start" : idx === names.length - 1 ? "end" : "transfer",
        arrivalText: incomingLeg?.estimated_arrival,
        departureText: outgoingLeg?.scheduled_departure,
        trainLabel: outgoingLeg
          ? `${outgoingLeg.train_number} · ${outgoingLeg.train_name}`
          : incomingLeg
            ? `${incomingLeg.train_number} · ${incomingLeg.train_name}`
            : undefined,
        delayMinutes: incomingLeg?.delay_minutes ?? 0,
        connection: conn,
        color,
        t: tPos,
        position: c.getPointAt(tPos),
      };
    });
    return { curve: c, stations: nodes };
  }, [journey, hasLive]);

  const selectedStation = selectedIdx !== null ? stations[selectedIdx] ?? null : null;

  const Accessible2DView = () => (
    <div className={`flex ${heightClass} w-full flex-col justify-center overflow-y-auto bg-[#F5FAFB] p-6`}>
      <div className="mx-auto w-full max-w-2xl space-y-4">
        <div className="text-xs font-bold uppercase tracking-wider text-[#77758A]">
          Simple Route Overview
        </div>
        {stations.map((st, idx) => (
          <div key={st.index}>
            <button
              type="button"
              onClick={() => setSelectedIdx(st.index)}
              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#E3DEF2] bg-white p-4 text-left hover:border-[#7053D6]"
            >
              <div className="flex items-center gap-3">
                <span className="h-3.5 w-3.5 rounded-full" style={{ backgroundColor: st.color }} />
                <div>
                  <div className="text-sm font-extrabold text-[#25234A]">{st.name}</div>
                  <div className="text-xs text-[#77758A]">
                    {st.arrivalText ? `Arrives ${st.arrivalText}` : ""}
                    {st.arrivalText && st.departureText ? " · " : ""}
                    {st.departureText ? `Departs ${st.departureText}` : ""}
                  </div>
                </div>
              </div>
              {st.connection && (
                <span
                  className="rounded-full px-2.5 py-0.5 text-[11px] font-bold text-white"
                  style={{ backgroundColor: st.color }}
                >
                  {st.connection.remaining_buffer_minutes} min
                </span>
              )}
            </button>
            {idx < journey.legs.length && (
              <div className="ml-6 flex items-center gap-2 border-l-2 border-[#D3CBEF] py-2 pl-4 text-xs text-[#575570]">
                <TrainFront className="h-3.5 w-3.5 text-[#5740B5]" />
                <span>
                  {journey.legs[idx].train_number} · {journey.legs[idx].train_name}
                </span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="relative overflow-hidden rounded-2xl border border-[#E3DEF2] bg-[#EAF3F7]">
      {simpleView ? (
        <Accessible2DView />
      ) : (
        <div className={`w-full ${heightClass}`}>
          <SceneBoundary fallback={<Accessible2DView />}>
            <Canvas shadows dpr={[1, 2]} camera={{ position: [0, 8.2, 22], fov: 38 }}>
              <DynamicSceneContent
                curve={curve}
                stations={stations}
                legs={journey.legs}
                hasLive={hasLive}
                connections={journey.connections}
                selectedStation={selectedIdx}
                onSelectStation={setSelectedIdx}
                resetKey={resetKey}
              />
            </Canvas>
          </SceneBoundary>
        </div>
      )}

      {/* Honest Data Source Pill */}
      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
        <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E3DEF2] bg-white/95 px-3 py-1 text-[11px] font-semibold text-[#25234A] shadow-sm">
          <Info className="h-3.5 w-3.5 text-[#5740B5]" />
          {hasLive ? "Live railway data" : t.dashboard.liveUnavailable}
        </div>
      </div>

      {/* Controls Bar */}
      <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2">
        <span className="hidden sm:inline-flex rounded-full bg-white/90 px-3 py-1 text-[11px] font-medium text-[#575570] border border-[#E3DEF2]">
          {simpleView ? "Tap any station for details" : "Drag to rotate · Scroll to zoom · Tap a station"}
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          {!simpleView && (
            <button
              type="button"
              onClick={() => setResetKey((k) => k + 1)}
              className="inline-flex items-center gap-1.5 rounded-full border border-[#E3DEF2] bg-white px-3 py-1.5 text-xs font-bold text-[#25234A] shadow-sm hover:bg-[#EAE8FA]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset View
            </button>
          )}
          <button
            type="button"
            onClick={() => setSimpleView((s) => !s)}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#E3DEF2] bg-white px-3 py-1.5 text-xs font-bold text-[#25234A] shadow-sm hover:bg-[#E6F7F1]"
          >
            {simpleView ? <Box className="h-3.5 w-3.5 text-[#7053D6]" /> : <Map className="h-3.5 w-3.5 text-[#7053D6]" />}
            {simpleView ? t.dashboard.route3D : t.dashboard.route2D}
          </button>
        </div>
      </div>

      {/* Selected Station Popover */}
      {selectedStation && (
        <div className="absolute right-3 top-12 z-20 w-72 rounded-2xl border border-[#E3DEF2] bg-white/98 p-4 shadow-lg">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#77758A]">
                {selectedStation.role === "start"
                  ? "Starting Station"
                  : selectedStation.role === "end"
                    ? "Final Destination"
                    : "Transfer Station"}
              </div>
              <h3 className="text-base font-extrabold text-[#25234A]">{selectedStation.name}</h3>
            </div>
            <button
              type="button"
              onClick={() => setSelectedIdx(null)}
              aria-label="Close station info"
              className="rounded-lg p-1 text-[#77758A] hover:bg-[#EAE8FA]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="mt-2.5 space-y-1.5 text-xs text-[#4D4B63]">
            {selectedStation.trainLabel && (
              <div className="font-semibold text-[#25234A]">{selectedStation.trainLabel}</div>
            )}
            {selectedStation.arrivalText && <div>Estimated arrival: <strong>{selectedStation.arrivalText}</strong></div>}
            {selectedStation.departureText && <div>Scheduled departure: <strong>{selectedStation.departureText}</strong></div>}
            {selectedStation.connection && (
              <div className="mt-2 rounded-xl bg-[#F4F1FC] p-2.5 border border-[#E8E4F3]">
                <div className="font-bold text-[#25234A]">{selectedStation.connection.headline}</div>
                <div className="mt-0.5">
                  Time left: <strong>{selectedStation.connection.remaining_buffer_minutes} min</strong> (approx. {selectedStation.connection.estimated_required_transfer_minutes} min may be needed)
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
