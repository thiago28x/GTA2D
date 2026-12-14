/**
 * Draws the active mission navigation path on the minimap UI.
 * Automatically renders a pink route line from the player to any active mission objective.
 */
export class MissionNav {
  drawMinimap(ctx, worldToMap, player, objective) {
    if (!objective || !player) return;

    const [px, py] = worldToMap(player.x, player.z);
    const [gx, gy] = worldToMap(objective.x, objective.z);

    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Cream casing so the pink route stays legible over roads and water
    ctx.strokeStyle = "#fff6e5";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(gx, gy);
    ctx.stroke();

    // Pink mission path
    ctx.strokeStyle = "#f43f7f";
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(gx, gy);
    ctx.stroke();

    ctx.restore();
  }
}
