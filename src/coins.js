// Clip the movement segment to the pickup window rather than sampling only its
// end. A boost can carry the player across an entire window in one frame.
export function coinPickupFraction(previousZ, z, previousX, previousY, player, laneX, minAltitude) {
  const travel = previousZ - z;
  let start = travel > 0 ? Math.max(0, (previousZ - 1.25) / travel) : 0;
  let end = travel > 0 ? Math.min(1, (previousZ + 1.25) / travel) : 1;
  if (travel <= 0 && Math.abs(z) > 1.25) return null;

  const dx = player.x - previousX;
  if (dx === 0) {
    if (Math.abs(previousX - laneX) >= 1.08) return null;
  } else {
    const left = (laneX - 1.08 - previousX) / dx;
    const right = (laneX + 1.08 - previousX) / dx;
    start = Math.max(start, Math.min(left, right));
    end = Math.min(end, Math.max(left, right));
  }

  const dy = player.y - previousY;
  if (dy > 0) start = Math.max(start, (minAltitude - previousY) / dy);
  else if (dy < 0) end = Math.min(end, (minAltitude - previousY) / dy);
  else if (previousY < minAltitude) return null;
  return start <= end ? start : null;
}
