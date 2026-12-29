import { Checkbox } from "@hx/ui/ui/checkbox";
import { Label } from "@hx/ui/ui/label";
import { motion } from "framer-motion";
import React, { useId } from "react";

const PANEL_FULL = 560;
const PANEL_SHRUNK = 430;

function slideDuration(): number {
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;
  return reduce ? 0 : 0.25;
}

/** 毛玻璃表单卡: 激活时撑满, 未激活时缩小淡出并不可交互 */
export const AuthPanel: React.FC<{
  active: boolean;
  fullHeight?: number;
  children: React.ReactNode;
}> = ({ active, fullHeight = PANEL_FULL, children }) => (
  <motion.div
    initial={false}
    animate={{
      height: active ? fullHeight : PANEL_SHRUNK,
      opacity: active ? 1 : 0.58,
      scale: active ? 1 : 0.96,
    }}
    transition={{ duration: slideDuration(), ease: "easeInOut" }}
    className={`${active ? "z-30 shadow-2xl" : "pointer-events-none z-10"} mx-2 flex w-full max-w-[400px] flex-col justify-center rounded-xl border bg-card/80 px-10 py-10 text-card-foreground backdrop-blur-xl`}
    style={{ height: active ? fullHeight : PANEL_SHRUNK }}
    aria-hidden={!active}
    inert={!active}
  >
    {children}
  </motion.div>
);

export const AuthPanelSlider: React.FC<{ onRight: boolean; children: React.ReactNode }> = ({
  onRight,
  children,
}) => (
  <motion.div
    initial={false}
    animate={{
      left: onRight ? `calc(100% - ${PANEL_SHRUNK}px)` : 0,
      borderRadius: onRight ? "0 12px 12px 0" : "12px 0 0 12px",
    }}
    transition={{ duration: slideDuration(), ease: "easeInOut" }}
    className="absolute top-1/2 z-20 hidden size-[430px] -translate-y-1/2 overflow-hidden border shadow-2xl md:block"
  >
    {children}
  </motion.div>
);

export const CheckOption: React.FC<{
  label: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}> = ({ label, checked, onCheckedChange }) => {
  const id = useId();
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(value) => onCheckedChange(value === true)}
      />
      <Label htmlFor={id} className="cursor-pointer text-xs font-normal">
        {label}
      </Label>
    </div>
  );
};
