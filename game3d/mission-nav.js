/**
 * Draws the active mission navigation path on the minimap UI.
 * Automatically renders a blue route line from the player to any active mission objective.
 */
export class MissionNav {
  drawMinimap(ctx, worldToMap, player, objective) {
    if (!objective || !player) return;

    const [px, py] = worldToMap(player.x, player.z);
    const [gx, gy] = worldToMap(objective.x, objective.z);

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Subtle dark casing so the blue route stays legible over roads and water
    ctx.strokeStyle = "rgba(15, 23, 42, 0.75)";
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(gx, gy);
    ctx.stroke();

    // Blue mission path
    ctx.strokeStyle = "#3b82f6";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(gx, gy);
    ctx.stroke();

    ctx.restore();
  }
}
