-- AMC Playbook 02: 14-day Cart Abandoners / Detail Page Viewers without Purchase
-- Use to build high-intent AMC Audiences for SP Bid Boosting or SD Retargeting.
WITH viewers AS (
  SELECT user_id
  FROM conversions_all
  WHERE event_category IN ('detailPageView', 'addToCart')
    AND event_dt >= CURRENT_DATE - INTERVAL '14' DAY
),
buyers AS (
  SELECT DISTINCT user_id
  FROM amazon_attributed_events_by_conversion_time
  WHERE conversion_event_category = 'purchase'
    AND conversion_dt >= CURRENT_DATE - INTERVAL '14' DAY
)
SELECT v.user_id
FROM viewers v
LEFT ANTI JOIN buyers b ON v.user_id = b.user_id;
