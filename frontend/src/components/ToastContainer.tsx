import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, CheckCircle2, Info, X, ShieldAlert } from "lucide-react";
import type { ToastMessage } from "../types/journey";

interface ToastContainerProps {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}

const TONE_MAP = {
  info: {
    icon: Info,
    ring: "border-[#3478F6]/25",
    iconColor: "text-[#3478F6] bg-[#EAF2FF]",
  },
  success: {
    icon: CheckCircle2,
    ring: "border-[#22B879]/25",
    iconColor: "text-[#147D50] bg-[#E7F9F1]",
  },
  warning: {
    icon: AlertTriangle,
    ring: "border-[#F4A623]/30",
    iconColor: "text-[#A66706] bg-[#FEF5E6]",
  },
  danger: {
    icon: ShieldAlert,
    ring: "border-[#E84C5B]/30",
    iconColor: "text-[#B52635] bg-[#FDECEF]",
  },
};

export const ToastContainer: React.FC<ToastContainerProps> = ({
  toasts,
  onDismiss,
}) => {
  return (
    <div className="pointer-events-none fixed right-4 top-20 z-50 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2.5 sm:right-6">
      <AnimatePresence mode="popLayout">
        {toasts.map((toast) => {
          const cfg = TONE_MAP[toast.tone];
          const Icon = cfg.icon;
          return (
            <motion.div
              key={toast.id}
              layout
              initial={{ opacity: 0, y: -12, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, x: 30, scale: 0.95 }}
              transition={{ duration: 0.22 }}
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl glass-card border ${cfg.ring} p-3.5 shadow-glass-hover`}
            >
              <div className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${cfg.iconColor}`}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-bold text-[#102B50]">{toast.title}</div>
                <div className="mt-0.5 text-xs leading-relaxed text-[#102B50]/70">
                  {toast.description}
                </div>
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => onDismiss(toast.id)}
                className="rounded-lg p-1 text-[#102B50]/45 hover:bg-[#102B50]/5 hover:text-[#102B50]"
              >
                <X className="h-4 w-4" />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
};
