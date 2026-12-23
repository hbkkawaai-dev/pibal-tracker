// iOS expo-camera: off = continuousAutoFocus, on = one autoFocus operation.
// Cancelling a pending request must also invalidate an already queued callback.
function createFocusController(emit, schedule = setTimeout, cancel = clearTimeout) {
  let timer;
  let generation = 0;
  let disposed = false;
  function clear() {
    generation += 1;
    if (timer !== undefined) cancel(timer);
    timer = undefined;
  }
  return {
    continuous() {
      clear();
      if (!disposed) emit({ autofocus: 'off', busy: false });
    },
    once() {
      if (disposed) return;
      clear();
      const token = generation;
      emit({ autofocus: 'off', busy: true });
      // Returning to continuous first makes repeated on requests reach native code.
      timer = schedule(() => {
        if (disposed || generation !== token) return;
        timer = undefined;
        emit({ autofocus: 'on', busy: false });
      }, 300);
    },
    dispose() { clear(); disposed = true; },
  };
}

function normalizeLenses(lenses) {
  const unique = new Map();
  for (const lens of Array.isArray(lenses) ? lenses : []) {
    // SDK 58 uses deviceType; older SDKs returned localizedName strings.
    const id = typeof lens === 'string' ? lens : lens?.deviceType;
    if (typeof id === 'string' && id) {
      unique.set(id, { id, label: typeof lens === 'string' ? lens : (lens.localizedName || id) });
    }
  }
  return [...unique.values()];
}

module.exports = { createFocusController, normalizeLenses };
