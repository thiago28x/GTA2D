import { createRateLimiter } from "../realtime/rate-limiter.js";
import { FEATURE_CATEGORIES, FEATURE_STATUSES } from "../db/feature-requests-store.js";
import { err, json, readJson, bearer, privateHeaders, authorizationVary } from "./util.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const MAX_PAGE_OFFSET = 10000;
function pageInteger(value, fallback, min, max) {
  if (value === null) return fallback;
  if (!/^(0|[1-9]\d{0,4})$/.test(value)) return null;
  const integer = Number(value);
  return integer >= min && integer <= max ? integer : null;
}
const canModerate = async (req, user, context, verifyModerator) =>
  Boolean(user && !user.banned && user.role === "admin" && await verifyModerator(req, user, context));

/**
 * Feature requests (Waifu Dungeon's /features, adapted to Turbo Vice auth):
 * - GET    /features?sort=newest|popular&category=&status=   public list
 * - POST   /features                                          create (login)
 * - POST   /features/:id/upvote                               toggle (login)
 * - POST   /features/:id/comments                             comment (login)
 * - POST   /features/:id/comments/:commentId/upvote           toggle (login)
 * - PATCH  /features/:id/status                               admin only
 * - DELETE /features/:id                                      admin only
 * Optional GET limit/offset returns {items,hasMore,canModerate}; unpaged GET retains the legacy array.
 * The page itself is /features.html.
 */
export function createFeatureRequestRoutes({ auth, store, verifyModerator = () => false }) {
  const createLimiter = createRateLimiter({ max: 10, windowMs: 60 * 60_000 });
  const commentLimiter = createRateLimiter({ max: 30, windowMs: 60 * 60_000 });
  const voteLimiter = createRateLimiter({ max: 120, windowMs: 60_000 });

  return async function handle(req, url, cors, moderationContext = {}) {
    if (url.pathname !== "/features" && !url.pathname.startsWith("/features/")) return null;
    // The public board varies by viewer votes/ownership when authenticated.
    // Anonymous cache behavior is retained, but never reuse it for a bearer.
    cors=bearer(req)?privateHeaders(cors):authorizationVary(cors);
    const parts = url.pathname.split("/").filter(Boolean); // features, :id?, action?, :commentId?, upvote?

    if (parts.length === 1 && req.method === "GET") {
      const sort = url.searchParams.get("sort") === "popular" ? "popular" : "newest";
      const category = FEATURE_CATEGORIES.includes(url.searchParams.get("category"))
        ? url.searchParams.get("category") : null;
      const status = FEATURE_STATUSES.includes(url.searchParams.get("status"))
        ? url.searchParams.get("status") : null;
      const paged = url.searchParams.has("limit") || url.searchParams.has("offset");
      const limit = paged ? pageInteger(url.searchParams.get("limit"), 30, 1, 60) : 200;
      const offset = paged ? pageInteger(url.searchParams.get("offset"), 0, 0, MAX_PAGE_OFFSET) : null;
      if (paged && (limit === null || offset === null)) {
        return err(400, "bad_request", "Invalid feature page.", cors);
      }
      const viewer = await auth.authenticate(bearer(req));
      if (!paged) {
        return json(await store.listFeatureRequests({ sort, category, status, viewerId: viewer?.id ?? null }), 200, cors);
      }
      const [rows, moderate] = await Promise.all([
        store.listFeatureRequests({ sort, category, status, viewerId: viewer?.id ?? null, limit: limit + 1, offset }),
        canModerate(req, viewer, moderationContext, verifyModerator),
      ]);
      return json({
        items: rows.slice(0, limit),
        hasMore: rows.length > limit && offset + limit <= MAX_PAGE_OFFSET,
        canModerate: moderate,
      }, 200, cors);
    }

    cors=privateHeaders(cors);
    const user = await auth.authenticate(bearer(req));
    if (!user) return err(401, "unauthorized", "Log in to do that.", cors);
    if (user.banned) return err(403, "banned", "This account is banned.", cors);

    if (parts.length === 1 && req.method === "POST") {
      if (!createLimiter.check(user.id)) {
        return err(429, "rate_limited", "Too many requests. Try again later.", cors);
      }
      const body = await readJson(req);
      if (body.bad) return err(400, "bad_request", "Invalid JSON body.", cors);
      const title = clean(body.value.title, 120);
      const textContent = clean(body.value.textContent, 4000);
      const category = body.value.category;
      if (title.length < 3) return err(400, "invalid_field", "Title needs at least 3 characters.", cors);
      if (!textContent) return err(400, "invalid_field", "Details are required.", cors);
      if (!FEATURE_CATEGORIES.includes(category)) {
        return err(400, "invalid_field", "Category must be bug, feature or QoL.", cors);
      }
      const feature = await store.createFeatureRequest({ title, textContent, category, createdBy: user.id });
      return json(feature, 201, cors);
    }

    const id = parts[1];
    if (!id || !UUID_RE.test(id)) return err(404, "not_found", "Feature request not found.", cors);

    if (parts.length === 2 && req.method === "DELETE") {
      if (!await canModerate(req, user, moderationContext, verifyModerator)) return err(403, "forbidden", "Admin access required.", cors);
      if (!(await store.deleteFeatureRequest(id))) {
        return err(404, "not_found", "Feature request not found.", cors);
      }
      return json({ success: true }, 200, cors);
    }

    if (parts.length === 3 && parts[2] === "status" && req.method === "PATCH") {
      if (!await canModerate(req, user, moderationContext, verifyModerator)) return err(403, "forbidden", "Admin access required.", cors);
      const body = await readJson(req);
      if (body.bad) return err(400, "bad_request", "Invalid JSON body.", cors);
      if (!FEATURE_STATUSES.includes(body.value.status)) {
        return err(400, "invalid_field", `Status must be one of: ${FEATURE_STATUSES.join(", ")}.`, cors);
      }
      const feature = await store.setFeatureStatus(id, body.value.status, user.id);
      if (!feature) return err(404, "not_found", "Feature request not found.", cors);
      return json(feature, 200, cors);
    }

    if (parts.length === 3 && parts[2] === "upvote" && req.method === "POST") {
      if (!voteLimiter.check(user.id)) return err(429, "rate_limited", "Slow down.", cors);
      const feature = await store.toggleFeatureUpvote(id, user.id);
      if (!feature) return err(404, "not_found", "Feature request not found.", cors);
      return json(feature, 200, cors);
    }

    if (parts.length === 3 && parts[2] === "comments" && req.method === "POST") {
      if (!commentLimiter.check(user.id)) {
        return err(429, "rate_limited", "Too many comments. Try again later.", cors);
      }
      const body = await readJson(req);
      if (body.bad) return err(400, "bad_request", "Invalid JSON body.", cors);
      const text = clean(body.value.text, 1000);
      if (!text) return err(400, "invalid_field", "Comment text required.", cors);
      const feature = await store.addFeatureComment(id, { text, createdBy: user.id });
      if (!feature) return err(404, "not_found", "Feature request not found.", cors);
      return json(feature, 200, cors);
    }

    if (parts.length === 5 && parts[2] === "comments" && parts[4] === "upvote" && req.method === "POST") {
      if (!UUID_RE.test(parts[3])) return err(404, "not_found", "Comment not found.", cors);
      if (!voteLimiter.check(user.id)) return err(429, "rate_limited", "Slow down.", cors);
      const feature = await store.toggleFeatureCommentUpvote(id, parts[3], user.id);
      if (!feature) return err(404, "not_found", "Comment not found.", cors);
      return json(feature, 200, cors);
    }

    return err(404, "not_found", "Not found.", cors);
  };
}
