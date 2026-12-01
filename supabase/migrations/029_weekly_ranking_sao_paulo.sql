-- Migration: 029_weekly_ranking_sao_paulo
-- Descrição: O ranking semanal passa a começar na segunda-feira 00:00 no fuso
--            America/Sao_Paulo, e não mais na segunda 00:00 UTC.
--
-- Por quê: com date_trunc('week', now() AT TIME ZONE 'UTC') a semana virava no
-- domingo às 21h de Brasília. API, web e mobile já calculam o início da semana
-- em Brasília (appWeekStart, em @prodscore/shared); esta migration deixa a
-- função SQL igual.
--
-- Como calcula:
--   now() AT TIME ZONE 'America/Sao_Paulo'  → data/hora de parede em Brasília
--   date_trunc('week', ...)                 → segunda-feira 00:00 (de parede)
--   ... AT TIME ZONE 'America/Sao_Paulo'    → volta a ser timestamptz (instante
--                                             absoluto), comparável com created_at
--   Usar o fuso nomeado (e não '-03') mantém o cálculo certo se o horário de
--   verão voltar.
--
-- Dados existentes: nada é alterado. A função só lê point_transactions, e o
-- ranking semanal é calculado na hora. Efeito: pontos ganhos no domingo entre
-- 21h e 24h (Brasília) passam a contar na semana que está terminando.
--
-- A assinatura e o RETURNS TABLE são os mesmos da migration 012, então
-- CREATE OR REPLACE basta (não precisa de DROP) e as permissões são mantidas.
-- A migration 012 não foi editada. Pode rodar mais de uma vez sem problema.

CREATE OR REPLACE FUNCTION public.get_weekly_ranking(p_limit integer DEFAULT 50)
RETURNS TABLE (
  "position"     bigint,
  user_id        uuid,
  username       text,
  avatar_url     text,
  level          integer,
  current_streak integer,
  weekly_points  bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH week_start AS (
    -- Segunda-feira 00:00 em Brasília, como instante absoluto (timestamptz)
    SELECT date_trunc('week', now() AT TIME ZONE 'America/Sao_Paulo')
             AT TIME ZONE 'America/Sao_Paulo' AS wstart
  ),
  weekly_totals AS (
    SELECT
      pt.user_id,
      SUM(pt.amount) AS weekly_points
    FROM public.point_transactions pt
    CROSS JOIN week_start
    WHERE pt.created_at >= week_start.wstart
      AND pt.amount > 0
    GROUP BY pt.user_id
  )
  SELECT
    ROW_NUMBER() OVER (ORDER BY wt.weekly_points DESC) AS "position",
    p.id           AS user_id,
    p.username,
    p.avatar_url,
    p.level,
    p.current_streak,
    wt.weekly_points
  FROM weekly_totals wt
  JOIN public.profiles p ON p.id = wt.user_id
  ORDER BY wt.weekly_points DESC
  LIMIT p_limit;
$$;

COMMENT ON FUNCTION public.get_weekly_ranking(integer) IS
  'Ranking semanal: soma dos pontos positivos desde a segunda-feira 00:00 de Brasília (America/Sao_Paulo).';
