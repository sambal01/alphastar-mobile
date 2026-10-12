type PromptCycleOptions = {
  firstDelay: number;
  repeatDelay: number;
  visibleDuration: number;
  onShow: () => void;
  onHide: (immediate: boolean) => void;
};

// One foreground-only timer. Reset after backgrounding rather than replaying
// overdue callbacks or leaving a half-finished prompt animation mounted.
export function createHelpPromptCycle(options: PromptCycleOptions) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let active = false;
  let disposed = false;
  let revision = 0;
  function clearTimer() {
    revision++;
    if (timer !== undefined) clearTimeout(timer);
    timer = undefined;
  }
  function after(delay: number, callback: () => void) {
    if (disposed || !active) return;
    clearTimer();
    const expected = revision;
    timer = setTimeout(() => {
      if (disposed || !active || expected !== revision) return;
      timer = undefined;
      callback();
    }, delay);
  }
  function show() {
    options.onShow();
    after(options.visibleDuration, () => {
      options.onHide(false);
      after(Math.max(0, options.repeatDelay - options.visibleDuration), show);
    });
  }
  return {
    setActive(next: boolean) {
      if (disposed) return;
      if (!next) {
        active = false;
        clearTimer();
        options.onHide(true);
        return;
      }
      if (active) return;
      active = true;
      options.onHide(true);
      after(options.firstDelay, show);
    },
    dispose() { disposed = true; active = false; clearTimer(); },
  };
}
