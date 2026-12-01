/**
 * Testes das datas de calendário no fuso local (X2 da auditoria de UX).
 * Rodam com TZ fixo em America/Sao_Paulo (ver o script de teste do pacote),
 * para reproduzir o bug do prazo que vencia às 20h59.
 */

import { describe, it, expect } from 'vitest';
import {
  localDateKey, endOfLocalDayISO, isLocalToday,
  appDateKey, appDayStart, appHour, appWeekStart, appWeekStartKey, appMidnightLocalTime, addDaysToDateKey,
} from '../dates';

describe('endOfLocalDayISO', () => {
  it('prazo "20/10" vence às 23h59 de Brasília (02h59 UTC do dia seguinte)', () => {
    expect(endOfLocalDayISO('2026-10-20')).toBe('2026-10-21T02:59:00.000Z');
  });

  it('recusa data inexistente', () => {
    expect(endOfLocalDayISO('2026-02-31')).toBeNull();
    expect(endOfLocalDayISO('20/10/2026')).toBeNull();
  });
});

describe('localDateKey', () => {
  it('às 22h de Brasília ainda é o mesmo dia (em UTC já seria o dia seguinte)', () => {
    const vinteDuasHoras = new Date('2026-10-21T01:00:00.000Z'); // 20/10 22h em Brasília
    expect(localDateKey(vinteDuasHoras)).toBe('2026-10-20');
  });
});

describe('isLocalToday', () => {
  const agora = new Date('2026-10-21T01:00:00.000Z'); // 20/10 22h em Brasília

  it('prazo de hoje às 23h59 conta como hoje às 22h', () => {
    expect(isLocalToday(endOfLocalDayISO('2026-10-20')!, agora)).toBe(true);
  });

  it('prazo de amanhã não conta como hoje às 22h', () => {
    expect(isLocalToday(endOfLocalDayISO('2026-10-21')!, agora)).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// "Dia do sistema" no fuso de Brasília (streak, meta semanal, ranking semanal)
// ---------------------------------------------------------------------------

describe('appDateKey', () => {
  it('conclusão às 21h30 de Brasília conta no mesmo dia, e não no dia seguinte', () => {
    const vinteUmaETrinta = new Date('2026-10-20T21:30:00-03:00'); // 00h30 UTC do dia 21
    expect(appDateKey(vinteUmaETrinta)).toBe('2026-10-20');
  });

  it('23h59 de Brasília ainda é o mesmo dia; 00h00 já é o seguinte', () => {
    expect(appDateKey(new Date('2026-10-20T23:59:59-03:00'))).toBe('2026-10-20');
    expect(appDateKey(new Date('2026-10-21T00:00:00-03:00'))).toBe('2026-10-21');
  });

  it('vira o ano à meia-noite de Brasília', () => {
    expect(appDateKey(new Date('2026-12-31T23:30:00-03:00'))).toBe('2026-12-31');
  });
});

describe('appDayStart', () => {
  it('o dia começa às 00:00 de Brasília (03:00 UTC)', () => {
    expect(appDayStart('2026-10-20').toISOString()).toBe('2026-10-20T03:00:00.000Z');
  });

  it('respeita o horário de verão antigo (2018: UTC−2)', () => {
    // Em 2018 o horário de verão começou em 04/11; em 10/12 Brasília era UTC−2
    expect(appDayStart('2018-12-10').toISOString()).toBe('2018-12-10T02:00:00.000Z');
  });
});

describe('appHour', () => {
  it('devolve a hora de Brasília, não a de UTC', () => {
    expect(appHour(new Date('2026-10-21T00:30:00.000Z'))).toBe(21);
    expect(appHour(new Date('2026-10-21T03:00:00.000Z'))).toBe(0);
  });
});

describe('appWeekStart / appWeekStartKey', () => {
  it('a semana começa na segunda-feira 00:00 de Brasília', () => {
    const segunda = new Date('2026-11-30T00:00:00-03:00');
    expect(appWeekStartKey(segunda)).toBe('2026-11-30');
    expect(appWeekStart(segunda).toISOString()).toBe('2026-11-30T03:00:00.000Z');
    // Um segundo antes ainda é a semana anterior
    expect(appWeekStartKey(new Date(segunda.getTime() - 1000))).toBe('2026-11-23');
  });

  it('conclusão às 23h59 de domingo em Brasília ainda pertence à semana atual', () => {
    const domingo = new Date('2026-12-06T23:59:00-03:00'); // segunda 02h59 UTC
    expect(appWeekStartKey(domingo)).toBe('2026-11-30');
    expect(appWeekStart(domingo).toISOString()).toBe('2026-11-30T03:00:00.000Z');
  });

  it('a segunda-feira da chave é sempre uma segunda', () => {
    for (let d = 0; d < 14; d++) {
      const key = appWeekStartKey(new Date(Date.parse('2026-11-30T12:00:00-03:00') + d * 86_400_000));
      expect(new Date(`${key}T00:00:00.000Z`).getUTCDay()).toBe(1);
    }
  });
});

describe('addDaysToDateKey', () => {
  it('soma e subtrai dias de calendário, inclusive na virada de mês e ano', () => {
    expect(addDaysToDateKey('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysToDateKey('2026-03-01', -1)).toBe('2026-02-28');
  });
});
