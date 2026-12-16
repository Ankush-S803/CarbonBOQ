import "@testing-library/jest-dom/vitest";

// jsdom has no matchMedia; report "no match" (desktop layout, motion allowed).
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}
Element.prototype.scrollIntoView ??= function () {};
// jsdom has no IntersectionObserver: report everything as in view at once.
if (!("IntersectionObserver" in window)) {
  class IO {
    constructor(private cb: IntersectionObserverCallback) {}
    observe(el: Element) {
      this.cb(
        [
          {
            isIntersecting: true,
            target: el,
            intersectionRatio: 1,
          } as IntersectionObserverEntry,
        ],
        this as never,
      );
    }
    unobserve() {}
    disconnect() {}
    takeRecords() {
      return [];
    }
  }
  (
    window as unknown as { IntersectionObserver: unknown }
  ).IntersectionObserver = IO;
}
