import { useEffect, useRef } from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";

/** Counts up to `value` the first time it scrolls into view. */
export default function AnimatedNumber({ value = 0, format = (n) => Math.round(n).toLocaleString("en-IN"), duration = 1.1 }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, margin: "-20px" });
  const reduced = useReducedMotion();
  const previous = useRef(0);

  useEffect(() => {
    const node = ref.current;
    if (!node) return undefined;
    const target = Number(value) || 0;
    if (reduced || !inView) {
      node.textContent = format(inView || reduced ? target : 0);
      previous.current = target;
      return undefined;
    }
    const controls = animate(previous.current, target, {
      duration,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => { node.textContent = format(latest); },
      onComplete: () => { previous.current = target; },
    });
    return () => controls.stop();
  }, [value, inView, reduced, duration]); // eslint-disable-line react-hooks/exhaustive-deps

  return <span ref={ref}>{format(0)}</span>;
}
