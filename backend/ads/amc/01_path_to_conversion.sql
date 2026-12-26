-- AMC Playbook 01: Path-to-Conversion (Assisted SP Auto / SD / SB -> SP Exact / Marca)
-- Run via amazon-ads MCP (amc-execute_query) once an AMC instance is active.
SELECT
  conversion_event_subtype,
  campaign_name,
  COUNT(DISTINCT user_id) AS converting_users,
  SUM(total_product_sales) AS attributed_sales,
  SUM(total_units_sold) AS units_sold
FROM amazon_attributed_events_by_conversion_time
WHERE conversion_event_category = 'purchase'
  AND time_window_start >= BUILT_IN_PARAMETER('TIME_WINDOW_START')
  AND time_window_end <= BUILT_IN_PARAMETER('TIME_WINDOW_END')
GROUP BY conversion_event_subtype, campaign_name
ORDER BY attributed_sales DESC;
