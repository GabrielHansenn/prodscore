/**
 * Datas "de calendário" (dia escolhido pelo usuário) no fuso do aparelho.
 *
 * Por que existe: montar o prazo como `${dia}T23:59:00.000Z` grava 23h59 em
 * UTC — no Brasil (UTC-3) isso é 20h59, e a tarefa "para hoje" virava
 * atrasada às 21h. Do mesmo jeito, `new Date().toISOString().split('T')[0]`
 * devolve o dia em UTC, que depois das 21h já é amanhã.
 */

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Dia local no formato AAAA-MM-DD (o valor de um `<input type="date">`). */
export function localDateKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Último minuto (23h59) do dia AAAA-MM-DD no fuso do aparelho, em ISO (UTC)
 * para a API. Usado como prazo de tarefa e expiração de missão.
 *
 * @returns o ISO, ou `null` se a data não existe (ex: 2026-02-31)
 */
export function endOfLocalDayISO(dateKey: string): string | null {
  const match = DATE_KEY.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]), month = Number(match[2]), day = Number(match[3]);

  const date = new Date(year, month - 1, day, 23, 59, 0, 0);
  // new Date "rola" datas inválidas (31/02 vira 03/03) — se não bater, não existe
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  return date.toISOString();
}

/** A data/hora ISO cai no dia de hoje, no fuso do aparelho? */
export function isLocalToday(iso: string, now: Date = new Date()): boolean {
  return localDateKey(new Date(iso)) === localDateKey(now);
}

// ---------------------------------------------------------------------------
// "Dia do sistema" no fuso de Brasília
// ---------------------------------------------------------------------------
//
// Sequência (streak), meta semanal, ranking semanal, estatísticas, relatórios e
// hora de pico contam o dia no fuso America/Sao_Paulo, e não em UTC (que no
// Brasil fazia o dia virar às 21h). API, web e mobile usam estas funções para
// todos calcularem igual, seja qual for o fuso do servidor ou do aparelho.
//
// Usa o fuso nomeado (Intl) em vez de fixar −03:00: se o horário de verão
// voltar, as contas continuam certas sem mudar código.

/** Fuso oficial do ProdScore para o "dia" e a "semana" */
export const APP_TIME_ZONE = 'America/Sao_Paulo';

const DAY_MS = 86_400_000;

// Criar um Intl.DateTimeFormat é caro: um só, reaproveitado
let zoneFormatter: Intl.DateTimeFormat | null = null;
function getZoneFormatter(): Intl.DateTimeFormat {
  zoneFormatter ??= new Intl.DateTimeFormat('en-US', {
    timeZone: APP_TIME_ZONE,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23',
  });
  return zoneFormatter;
}

interface ZonedParts { year: number; month: number; day: number; hour: number; minute: number; second: number }

/** Data e hora "de parede" do instante no fuso de Brasília */
function zonedParts(date: Date): ZonedParts {
  const parts: Record<string, number> = {};
  for (const p of getZoneFormatter().formatToParts(date)) {
    if (p.type !== 'literal') parts[p.type] = Number(p.value);
  }
  return {
    year:   parts['year'] ?? 0,
    month:  parts['month'] ?? 0,
    day:    parts['day'] ?? 0,
    // Alguns motores ainda devolvem "24" para a meia-noite, mesmo com h23
    hour:   (parts['hour'] ?? 0) % 24,
    minute: parts['minute'] ?? 0,
    second: parts['second'] ?? 0,
  };
}

/** Diferença (ms) entre o horário de Brasília e UTC no instante (ex: −3h = −10.800.000) */
function zoneOffsetMs(instant: number): number {
  const p = zonedParts(new Date(instant));
  const wallAsUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  // O Intl não devolve milissegundos: compara com o instante truncado no segundo
  return wallAsUtc - Math.floor(instant / 1000) * 1000;
}

/** Dia AAAA-MM-DD do instante no fuso de Brasília (ex: 20/10 às 21h30 → "2026-10-20") */
export function appDateKey(date: Date = new Date()): string {
  const p = zonedParts(date);
  return `${p.year}-${String(p.month).padStart(2, '0')}-${String(p.day).padStart(2, '0')}`;
}

/** Hora (0–23) do instante no fuso de Brasília (hora de pico do perfil comportamental) */
export function appHour(date: Date = new Date()): number {
  return zonedParts(date).hour;
}

/** Soma dias a uma data AAAA-MM-DD (aritmética de calendário, sem fuso) */
export function addDaysToDateKey(dateKey: string, days: number): string {
  return new Date(Date.parse(`${dateKey}T00:00:00.000Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Instante em que o dia AAAA-MM-DD começa (00:00) no fuso de Brasília */
export function appDayStart(dateKey: string): Date {
  const wallMidnight = Date.parse(`${dateKey}T00:00:00.000Z`);
  // Duas passadas: o deslocamento pode mudar entre o palpite e o instante real
  // (dia de troca do horário de verão)
  let instant = wallMidnight - zoneOffsetMs(wallMidnight);
  instant = wallMidnight - zoneOffsetMs(instant);
  return new Date(instant);
}

/** Segunda-feira (AAAA-MM-DD) da semana do instante, no fuso de Brasília (coluna weekly_goals.week_start) */
export function appWeekStartKey(date: Date = new Date()): string {
  const today = appDateKey(date);
  // Dia da semana da data de calendário (0 = domingo)
  const weekday = new Date(`${today}T00:00:00.000Z`).getUTCDay();
  return addDaysToDateKey(today, -((weekday + 6) % 7));
}

/**
 * Instante da segunda-feira 00:00 (Brasília) da semana de `date`: o mesmo
 * recorte do ranking semanal (migration 029) e da meta semanal.
 */
export function appWeekStart(date: Date = new Date()): Date {
  return appDayStart(appWeekStartKey(date));
}

/**
 * Horário, no fuso do aparelho, em que o "dia do sistema" (meia-noite de
 * Brasília) vira. Para quem está em Brasília é 00:00 e a Ajuda não mostra
 * aviso; para quem está em outro fuso, a Ajuda avisa o horário certo.
 *
 * @returns hora e minuto locais, e `previousDay` = true quando a virada cai na
 *          véspera local (fusos a oeste de Brasília, como Manaus)
 */
export function appMidnightLocalTime(now: Date = new Date()): { hour: number; minute: number; previousDay: boolean } {
  const today    = appDateKey(now);
  const midnight = appDayStart(today);
  return {
    hour:        midnight.getHours(),
    minute:      midnight.getMinutes(),
    previousDay: localDateKey(midnight) < today,
  };
}
