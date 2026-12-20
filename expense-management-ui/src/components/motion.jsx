import { Box, Card } from "@mui/material";
import { motion } from "framer-motion";
import { ease } from "../theme/tokens";

export const MotionBox = motion.create(Box);
export const MotionCard = motion.create(Card);

export const stagger = {
  hidden: {},
  show: { transition: { staggerChildren: 0.07, delayChildren: 0.04 } },
};

export const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  show: { opacity: 1, y: 0, transition: { duration: 0.5, ease } },
};

export const popIn = {
  hidden: { opacity: 0, scale: 0.94 },
  show: { opacity: 1, scale: 1, transition: { duration: 0.35, ease } },
};

/** Wrap a group of children so they animate in one after another. */
export function Stagger({ children, sx, ...rest }) {
  return (
    <MotionBox variants={stagger} initial="hidden" animate="show" sx={sx} {...rest}>
      {children}
    </MotionBox>
  );
}

export function Item({ children, sx, variants = fadeUp, ...rest }) {
  return (
    <MotionBox variants={variants} sx={sx} {...rest}>
      {children}
    </MotionBox>
  );
}
