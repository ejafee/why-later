import "@testing-library/jest-dom/vitest";

// jsdom has no layout engine; the rescue flow scrolls to top between steps.
window.scrollTo = () => {};
