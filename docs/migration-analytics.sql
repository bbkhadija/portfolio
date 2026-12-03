-- Additive migration for privacy-conscious portfolio analytics.
-- Requires public.is_admin(), defined by docs/supabase-setup.sql.

BEGIN;

DO $$
BEGIN
  IF to_regprocedure('public.is_admin()') IS NULL THEN
    RAISE EXCEPTION 'Analytics migration requires public.is_admin().';
  END IF;
  IF pg_get_function_result('public.is_admin()'::regprocedure) <> 'boolean' THEN
    RAISE EXCEPTION 'public.is_admin() must return boolean.';
  END IF;
END;
$$;

CREATE TABLE IF NOT EXISTS public.analytics_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  event_type TEXT NOT NULL
    CHECK (event_type IN ('page_view', 'click')),
  visitor_hash TEXT NOT NULL
    CHECK (visitor_hash ~ '^[0-9a-f]{64}$'),
  page_path TEXT NOT NULL
    CHECK (
      char_length(page_path) BETWEEN 1 AND 2048
      AND page_path LIKE '/%'
      AND page_path NOT LIKE '//%'
      AND position('?' IN page_path) = 0
      AND position('#' IN page_path) = 0
      AND page_path !~ '[[:space:]]'
      AND lower(page_path) !~ '^/admin'
      AND lower(page_path) <> '/reinitialiser-mot-de-passe'
    ),
  referrer_host TEXT
    CHECK (
      referrer_host IS NULL
      OR (
        referrer_host = lower(referrer_host)
        AND char_length(referrer_host) BETWEEN 1 AND 253
        AND referrer_host ~ '^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?([.][a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?)*$'
        AND referrer_host !~ '^[0-9.]+$'
      )
    ),
  device_type TEXT NOT NULL
    CHECK (device_type IN ('mobile', 'tablet', 'desktop', 'unknown')),
  click_target TEXT,
  click_target_id TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT analytics_events_click_shape_check CHECK (
    (
      event_type = 'page_view'
      AND click_target IS NULL
      AND click_target_id IS NULL
    )
    OR
    (
      event_type = 'click'
      AND click_target IS NOT NULL
      AND click_target IN ('cv', 'linkedin', 'email', 'project')
      AND (
        (
          click_target = 'project'
          AND click_target_id IS NOT NULL
          AND click_target_id ~ '^[a-z0-9]+(-[a-z0-9]+)*$'
        )
        OR
        (
          click_target <> 'project'
          AND click_target_id IS NULL
        )
      )
    )
  )
);

CREATE INDEX IF NOT EXISTS analytics_events_recorded_at_idx
  ON public.analytics_events (recorded_at DESC);

CREATE INDEX IF NOT EXISTS analytics_events_type_recorded_at_idx
  ON public.analytics_events (event_type, recorded_at DESC);

CREATE INDEX IF NOT EXISTS analytics_events_page_recorded_at_idx
  ON public.analytics_events (page_path, recorded_at DESC)
  WHERE event_type = 'page_view';

CREATE INDEX IF NOT EXISTS analytics_events_visitor_recorded_at_idx
  ON public.analytics_events (visitor_hash, recorded_at DESC)
  WHERE event_type = 'page_view';

ALTER TABLE public.analytics_events ENABLE ROW LEVEL SECURITY;

REVOKE ALL PRIVILEGES ON TABLE public.analytics_events
  FROM PUBLIC, anon, authenticated, service_role;
GRANT INSERT ON TABLE public.analytics_events TO service_role;
GRANT SELECT ON TABLE public.analytics_events TO CURRENT_USER;

CREATE OR REPLACE FUNCTION public.admin_analytics_aggregate(
  p_from TIMESTAMPTZ,
  p_to TIMESTAMPTZ,
  p_granularity TEXT DEFAULT 'day'
)
RETURNS TABLE (
  metric TEXT,
  bucket TIMESTAMPTZ,
  dimension TEXT,
  event_count BIGINT,
  unique_visitors BIGINT
)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT COALESCE(public.is_admin(), false) THEN
    RAISE EXCEPTION 'Administrator access required.'
      USING ERRCODE = '42501';
  END IF;

  IF p_from IS NULL OR p_to IS NULL OR p_from >= p_to THEN
    RAISE EXCEPTION 'A valid analytics date range is required.'
      USING ERRCODE = '22023';
  END IF;

  IF p_to - p_from > INTERVAL '366 days' THEN
    RAISE EXCEPTION 'Analytics date range cannot exceed 366 days.'
      USING ERRCODE = '22023';
  END IF;

  IF p_granularity IS NULL OR p_granularity NOT IN ('day', 'week', 'month') THEN
    RAISE EXCEPTION 'Granularity must be day, week, or month.'
      USING ERRCODE = '22023';
  END IF;

  RETURN QUERY
  WITH filtered_events AS (
    SELECT
      analytics_events.recorded_at,
      analytics_events.event_type,
      analytics_events.visitor_hash,
      analytics_events.page_path,
      analytics_events.referrer_host,
      analytics_events.device_type,
      analytics_events.click_target,
      analytics_events.click_target_id
    FROM public.analytics_events
    WHERE analytics_events.recorded_at >= p_from
      AND analytics_events.recorded_at < p_to
  )
  SELECT
    'total'::TEXT,
    NULL::TIMESTAMPTZ,
    NULL::TEXT,
    count(*)::BIGINT,
    count(DISTINCT visitor_hash)::BIGINT
  FROM filtered_events
  WHERE event_type = 'page_view'

  UNION ALL

  SELECT
    'click_total'::TEXT,
    NULL::TIMESTAMPTZ,
    NULL::TEXT,
    count(*)::BIGINT,
    count(DISTINCT visitor_hash)::BIGINT
  FROM filtered_events
  WHERE event_type = 'click'

  UNION ALL

  SELECT
    'time_series'::TEXT,
    date_trunc(p_granularity, recorded_at AT TIME ZONE 'UTC') AT TIME ZONE 'UTC',
    NULL::TEXT,
    count(*)::BIGINT,
    count(DISTINCT visitor_hash)::BIGINT
  FROM filtered_events
  WHERE event_type = 'page_view'
  GROUP BY 2

  UNION ALL

  SELECT
    'page'::TEXT,
    NULL::TIMESTAMPTZ,
    page_path,
    count(*)::BIGINT,
    count(DISTINCT visitor_hash)::BIGINT
  FROM filtered_events
  WHERE event_type = 'page_view'
  GROUP BY page_path

  UNION ALL

  SELECT
    'source'::TEXT,
    NULL::TIMESTAMPTZ,
    COALESCE(referrer_host, '(direct)'),
    count(*)::BIGINT,
    count(DISTINCT visitor_hash)::BIGINT
  FROM filtered_events
  WHERE event_type = 'page_view'
  GROUP BY COALESCE(referrer_host, '(direct)')

  UNION ALL

  SELECT
    'device'::TEXT,
    NULL::TIMESTAMPTZ,
    device_type,
    count(*)::BIGINT,
    count(DISTINCT visitor_hash)::BIGINT
  FROM filtered_events
  WHERE event_type = 'page_view'
  GROUP BY device_type

  UNION ALL

  SELECT
    'click'::TEXT,
    NULL::TIMESTAMPTZ,
    CASE
      WHEN click_target_id IS NULL THEN click_target
      ELSE click_target || ':' || click_target_id
    END,
    count(*)::BIGINT,
    count(DISTINCT visitor_hash)::BIGINT
  FROM filtered_events
  WHERE event_type = 'click'
  GROUP BY click_target, click_target_id;
END;
$function$;

REVOKE ALL PRIVILEGES ON FUNCTION public.admin_analytics_aggregate(
  TIMESTAMPTZ, TIMESTAMPTZ, TEXT
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_analytics_aggregate(
  TIMESTAMPTZ, TIMESTAMPTZ, TEXT
) TO authenticated;

COMMENT ON FUNCTION public.admin_analytics_aggregate(TIMESTAMPTZ, TIMESTAMPTZ, TEXT)
  IS 'Returns aggregate-only portfolio analytics to authenticated administrators.';

COMMIT;

NOTIFY pgrst, 'reload schema';
