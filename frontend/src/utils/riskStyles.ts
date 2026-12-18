import type { FeasibilityLevel, RiskLevel } from "../types/journey";

export interface RiskVisuals {
  hex: string;
  softBg: string;
  border: string;
  text: string;
  dot: string;
  badgeBg: string;
  trackHex: string;
  glowHex: string;
}

export const RISK_STYLES: Record<RiskLevel, RiskVisuals> = {
  LOW: {
    hex: "#22B879",
    softBg: "bg-[#22B879]/10",
    border: "border-[#22B879]/25",
    text: "text-[#147D50]",
    dot: "bg-[#22B879]",
    badgeBg: "bg-[#E7F9F1] text-[#147D50] border-[#22B879]/25",
    trackHex: "#22B879",
    glowHex: "#5AD8A3",
  },
  MEDIUM: {
    hex: "#F4A623",
    softBg: "bg-[#F4A623]/12",
    border: "border-[#F4A623]/30",
    text: "text-[#A66706]",
    dot: "bg-[#F4A623]",
    badgeBg: "bg-[#FEF5E6] text-[#9A5E04] border-[#F4A623]/30",
    trackHex: "#F4A623",
    glowHex: "#FAC25E",
  },
  HIGH: {
    hex: "#E84C5B",
    softBg: "bg-[#E84C5B]/10",
    border: "border-[#E84C5B]/25",
    text: "text-[#B52635]",
    dot: "bg-[#E84C5B]",
    badgeBg: "bg-[#FDECEF] text-[#B52635] border-[#E84C5B]/25",
    trackHex: "#E84C5B",
    glowHex: "#F27B87",
  },
};

export const FEASIBILITY_STYLES: Record<
  FeasibilityLevel,
  { label: string; badge: string }
> = {
  FEASIBLE: {
    label: "Feasible",
    badge: "bg-[#E7F9F1] text-[#147D50] border-[#22B879]/25",
  },
  TIGHT: {
    label: "Tight transfer",
    badge: "bg-[#FEF5E6] text-[#9A5E04] border-[#F4A623]/30",
  },
  MISSED: {
    label: "Not reachable",
    badge: "bg-[#FDECEF] text-[#B52635] border-[#E84C5B]/25",
  },
};
