import { err, json } from "./util.js";

/**
 * Public leaderboard route:
 * - GET /leaderboard — top 10 crime players, no auth, cached in the service.
 */
export function createLeaderboardRoutes({ leaderboard }) {
  return async function handle(req, url, cors) {
    if (url.pathname !== "/leaderboard") return null;
    if (req.method !== "GET") return err(405, "method_not_allowed", "Method not allowed.", cors);
    const board = await leaderboard.getBoard();
    return json(board, 200, cors);
  };
}
