// Ember Ridge GP — deterministic screenshot presets. The screenshots in
// screenshots/ are real renders of this game's own code, taken by loading the
// page with one of these queries and waiting for the scene to settle:
//   ?shot=start  title screen, car select on the Ember Comet
//   ?shot=play   mid-race on lap 2, field bunched, player car drifting
//   ?shot=end    results table after a finished race
// Nothing here changes how the game plays; it only stages a scene.

export function readShot() {
  try {
    const q = new URLSearchParams(window.location.search);
    const shot = q.get('shot');
    if (shot === 'start' || shot === 'play' || shot === 'end') return shot;
  } catch {
    // No query string available: play normally.
  }
  return null;
}

// A finished race to show on the results screen, with plausible times.
export function stagedResults() {
  return [
    { driver: 'Vex', total: 156.42, best: 49.81 },
    { driver: 'You', total: 158.03, best: 50.24 },
    { driver: 'Mira', total: 161.87, best: 51.12 },
    { driver: 'Juno', total: 163.55, best: 51.90 },
  ];
}
