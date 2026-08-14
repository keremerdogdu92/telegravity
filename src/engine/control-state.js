// src/engine/control-state.js
// Process-local emergency control state. Pause blocks new prompts but leaves interactions available.
let paused = false;
let pausedAt = null;

function pausePrompts() {
  paused = true;
  pausedAt = Date.now();
  return getControlState();
}

function resumePrompts() {
  paused = false;
  pausedAt = null;
  return getControlState();
}

function getControlState() {
  return { paused, pausedAt };
}

function resetControlState() {
  paused = false;
  pausedAt = null;
}

module.exports = { pausePrompts, resumePrompts, getControlState, resetControlState };
