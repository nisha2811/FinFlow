import "@testing-library/jest-dom/vitest";

// jsdom lacks these browser APIs used by MUI, recharts and framer-motion.
window.matchMedia = window.matchMedia || ((query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent() { return false; } }));
class Observer { observe() {} unobserve() {} disconnect() {} takeRecords() { return []; } }
window.ResizeObserver = window.ResizeObserver || Observer;
window.IntersectionObserver = window.IntersectionObserver || Observer;
window.scrollTo = () => {};
URL.createObjectURL = URL.createObjectURL || (() => "blob:mock");
URL.revokeObjectURL = URL.revokeObjectURL || (() => {});
