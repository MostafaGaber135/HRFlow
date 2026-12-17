import '@testing-library/jest-dom/vitest';

// jsdom has no layout: what Radix's popovers and lists call while measuring or scrolling does nothing here.
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
// Some test files run in plain Node (no DOM); they need none of this.
if (typeof Element !== 'undefined') {
  Object.assign(globalThis, { ResizeObserver: ResizeObserverStub });
  Object.assign(Element.prototype, {
    scrollIntoView: () => undefined,
    hasPointerCapture: () => false,
    releasePointerCapture: () => undefined,
  });
}
