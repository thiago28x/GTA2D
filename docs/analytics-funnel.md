# Ads funnel analytics (lean)

One funnel, watched in Admin -> Funnel:

**Signup -> setup done -> first play -> first mission done (activated) -> D1 -> D7**

Grouped by signup day + `utm_source` / `utm_campaign` / `utm_content`.
Test users, admins and login-as impersonation sessions are excluded.
Judge ads by **cost per activated player**, never cost per signup.

## Running Facebook ads

Use this URL template on every ad (change campaign/content per ad):

```
https://turbovice.online/?utm_source=facebook&utm_medium=cpc&utm_campaign=launch_br&utm_content=creative_a
```

- `utm_campaign` = campaign name, `utm_content` = which ad creative.
- The landing page (`attribution.js`) saves utm_* + `fbclid` in localStorage
  (last ad click wins) and sends them once at signup. Zero server cost before
  signup; Meta Pixel covers clicks/landing views.
- Set `META_PIXEL_ID` in the server env to enable the Pixel. It fires
  `PageView`, `CompleteRegistration` (once per browser, at signup) and a
  custom `Activated` event (first mission completed). Optimize the campaign
  for Activated once volume allows; until then CompleteRegistration.
- Device type comes from the user agent, country from `cf-ipcountry`.

## What is stored

- `players`: attribution (`utm_*`, `fbclid`, `referrer_domain`, `device_type`,
  `country_code`, `signup_method`, `is_test`) + funnel timestamps
  (`setup_completed_at`, `first_play_at`, `activated_at`, `last_active_at`)
  + `session_count`, `total_play_seconds`.
- `play_sessions`: one row per world join, closed on disconnect
  (duration capped at 4h so crashed tabs do not inflate playtime).
- `analytics_events`: server-side only, allowlist of 8:
  `setup_completed`, `first_play`, `mission_completed`, `mission_failed`,
  `island_unlocked`, `vehicle_purchased`, `property_purchased`,
  `purchase_completed`. The last three are reserved: no vehicle/property/
  paid purchase system exists yet, emit via `store.recordAnalyticsEvent`
  when those land.
- `auth_sessions.is_impersonation`: login-as sessions never pollute metrics.

Definitions: D1 = played again the next calendar day (America/Sao_Paulo),
D7 = played again on day 6-8. Percentages use only cohorts old enough to
have had the chance (`d1Eligible` / `d7Eligible`).

## Reading it

- Cheap signups, low activated %: ad promises what the game does not deliver.
  Kill the ad.
- Signup -> first play drop: signup/setup/load friction.
- First play -> activated drop: first mission is confusing or boring.
- Activated but D1 low: no reason to return tomorrow. Fix the hook, not ads.
- Campaign with much better D7: move budget there.

Migration `007_analytics_funnel.sql` (006 reserved by the NPC registry
branch). Pre-analytics players are backfilled approximately, so cohorts
before this shipped are rough. Server cost: ~1 session row + a handful of
event rows per player per day. No heartbeat, no per-action tracking.
