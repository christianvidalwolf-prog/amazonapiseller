-- AMC Playbook 03: New-to-Brand (NTB) & Repeat Purchase / Time-to-Conversion by ASIN
SELECT
  tracked_asin AS asin,
  COUNT(DISTINCT CASE WHEN new_to_brand = TRUE THEN user_id END) AS ntb_buyers,
  COUNT(DISTINCT user_id) AS total_buyers,
  SUM(total_product_sales) AS total_sales,
  ROUND(AVG(seconds_between_impression_and_purchase) / 3600.0, 2) AS avg_hours_to_purchase
FROM amazon_attributed_events_by_conversion_time
WHERE conversion_event_category = 'purchase'
GROUP BY tracked_asin
ORDER BY total_sales DESC;
