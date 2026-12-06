import { compareReminders, notificationId, plannedNotifications, reminderDetails, reminderState, type ReminderLike } from '@/domain/reminders';
import { buildReminderSchema, toReminderInput } from '@/schemas/reminder';

const base: ReminderLike = { id: 'r1', status: 'active', description: 'Troca de óleo', targetDate: null, targetOdometer: null, notificationEnabled: true };
const ctx = { today: '2026-03-10', currentOdometer: 10000 };
const r = (patch: Partial<ReminderLike>): ReminderLike => ({ ...base, ...patch });

describe('status do lembrete', () => {
  it('por data: em dia, 7 dias exatos (próximo), hoje (próximo), vencido no dia seguinte', () => {
    expect(reminderState(r({ targetDate: '2026-03-18' }), ctx)).toBe('ok'); // 8 dias
    expect(reminderState(r({ targetDate: '2026-03-17' }), ctx)).toBe('soon'); // 7 dias
    expect(reminderState(r({ targetDate: '2026-03-10' }), ctx)).toBe('soon'); // hoje
    expect(reminderState(r({ targetDate: '2026-03-09' }), ctx)).toBe('overdue');
  });
  it('por km: 501 em dia, 500 próximo, igual ou acima do previsto vencido', () => {
    expect(reminderState(r({ targetOdometer: 10501 }), ctx)).toBe('ok');
    expect(reminderState(r({ targetOdometer: 10500 }), ctx)).toBe('soon');
    expect(reminderState(r({ targetOdometer: 10001 }), ctx)).toBe('soon');
    expect(reminderState(r({ targetOdometer: 10000 }), ctx)).toBe('overdue');
    expect(reminderState(r({ targetOdometer: 9000 }), ctx)).toBe('overdue');
  });
  it('data e km juntos: vale o pior dos dois', () => {
    expect(reminderState(r({ targetDate: '2026-06-01', targetOdometer: 10300 }), ctx)).toBe('soon');
    expect(reminderState(r({ targetDate: '2026-03-12', targetOdometer: 20000 }), ctx)).toBe('soon');
    expect(reminderState(r({ targetDate: '2026-03-01', targetOdometer: 20000 }), ctx)).toBe('overdue');
    expect(reminderState(r({ targetDate: '2026-06-01', targetOdometer: 9999 }), ctx)).toBe('overdue');
  });
  it('concluído não vence; virada de mês e de ano contam certo', () => {
    expect(reminderState(r({ status: 'completed', targetDate: '2020-01-01' }), ctx)).toBe('completed');
    expect(reminderState(r({ targetDate: '2027-01-03' }), { today: '2026-12-27', currentOdometer: 0 })).toBe('soon'); // 7 dias
    expect(reminderState(r({ targetDate: '2027-01-04' }), { today: '2026-12-27', currentOdometer: 0 })).toBe('ok');
  });
  it('frases da lista', () => {
    expect(reminderDetails(r({ targetDate: '2026-03-15', targetOdometer: 10320 }), ctx)).toEqual([
      'Previsto para 15/03/2026 · faltam 5 dias',
      'Previsto aos 10.320 km · faltam 320 km',
    ]);
    expect(reminderDetails(r({ targetDate: '2026-03-08' }), ctx)[0]).toMatch(/vencido há 2 dias/);
    expect(reminderDetails(r({ targetOdometer: 9800 }), ctx)[0]).toMatch(/ultrapassado em 200 km/);
  });
  it('ordena vencidos, próximos, em dia e concluídos; o mais urgente primeiro', () => {
    const list = [
      r({ id: 'c', status: 'completed', targetDate: '2020-01-01' }),
      r({ id: 'ok', targetDate: '2026-12-01' }),
      r({ id: 'soon2', targetDate: '2026-03-16' }),
      r({ id: 'soon1', targetDate: '2026-03-11' }),
      r({ id: 'late', targetDate: '2026-02-01' }),
    ];
    expect(list.sort((a, b) => compareReminders(a, b, ctx)).map((x) => x.id)).toEqual(['late', 'soon1', 'soon2', 'ok', 'c']);
  });
});

describe('plano de notificações', () => {
  it('por data futura: aviso 7 dias antes e no dia, com IDs determinísticos', () => {
    const plan = plannedNotifications(r({ targetDate: '2026-04-20' }), ctx);
    expect(plan.map((n) => [n.id, n.fireDate])).toEqual([
      [notificationId('r1', 'soon'), '2026-04-13'],
      [notificationId('r1', 'due'), '2026-04-20'],
    ]);
    expect(plannedNotifications(r({ targetDate: '2026-04-20' }), ctx)).toEqual(plan); // recalcular não duplica
  });
  it('dentro da janela: agenda o vencimento e avisa agora uma única vez', () => {
    const plan = plannedNotifications(r({ targetDate: '2026-03-14' }), ctx);
    expect(plan.map((n) => [n.kind, n.fireDate])).toEqual([['due', '2026-03-14'], ['soon', null]]);
    expect(plannedNotifications(r({ targetDate: '2026-03-14' }), ctx, new Set([notificationId('r1', 'soon')])).map((n) => n.kind)).toEqual(['due']);
  });
  it('vencido por data avisa agora uma vez; depois de avisado, nada', () => {
    expect(plannedNotifications(r({ targetDate: '2026-03-01' }), ctx).map((n) => [n.kind, n.fireDate])).toEqual([['due', null]]);
    expect(plannedNotifications(r({ targetDate: '2026-03-01' }), ctx, new Set([notificationId('r1', 'due')]))).toEqual([]);
  });
  it('por km: nada agendado no futuro; avisa ao virar próximo e ao vencer', () => {
    expect(plannedNotifications(r({ targetOdometer: 20000 }), ctx)).toEqual([]);
    expect(plannedNotifications(r({ targetOdometer: 10400 }), ctx).map((n) => [n.kind, n.fireDate])).toEqual([['soon', null]]);
    expect(plannedNotifications(r({ targetOdometer: 10000 }), ctx).map((n) => [n.kind, n.fireDate])).toEqual([['due', null]]);
  });
  it('concluído, cancelado ou com aviso desligado não notifica', () => {
    expect(plannedNotifications(r({ status: 'completed', targetDate: '2026-04-20' }), ctx)).toEqual([]);
    expect(plannedNotifications(r({ status: 'cancelled', targetDate: '2026-04-20' }), ctx)).toEqual([]);
    expect(plannedNotifications(r({ notificationEnabled: false, targetDate: '2026-04-20' }), ctx)).toEqual([]);
  });
  it('data e km no mesmo nível não geram duas notificações iguais', () => {
    const ids = plannedNotifications(r({ targetDate: '2026-03-01', targetOdometer: 9000 }), ctx).map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('schema do lembrete', () => {
  const schema = buildReminderSchema({ today: '2026-03-10', currentOdometer: 10000 });
  const ok = { vehicleId: 'v', categoryId: 'c', description: 'Revisão', targetDate: '', targetOdometer: '', notes: '', notificationEnabled: true };
  const errors = (v: object) => schema.safeParse({ ...ok, ...v }).error?.issues.map((i) => i.message) ?? [];

  it('exige pelo menos um critério', () => {
    expect(errors({})).toContain('Informe a data prevista, a quilometragem prevista ou as duas.');
    expect(errors({ targetDate: '2026-04-01' })).toEqual([]);
    expect(errors({ targetOdometer: '12.000' })).toEqual([]);
    expect(errors({ targetDate: '2026-04-01', targetOdometer: '12000' })).toEqual([]);
  });
  it('valida data, km e textos', () => {
    expect(errors({ targetDate: '2026-03-09' })).toContain('A data prevista não pode ser anterior a hoje.');
    expect(errors({ targetDate: '2026-03-10' })).toEqual([]);
    expect(errors({ targetOdometer: '10000' })[0]).toMatch(/maior que a atual \(10\.000 km\)/);
    expect(errors({ targetOdometer: '-5' })).toContain('A quilometragem deve ser um número inteiro, sem negativos.');
    expect(errors({ targetDate: '2026-04-01', description: ' ' })).toContain('Descreva o lembrete.');
    expect(errors({ targetDate: '2026-04-01', description: 'x'.repeat(121) })).toContain('Use até 120 caracteres.');
  });
  it('converte para o formato do serviço', () => {
    expect(toReminderInput({ ...ok, targetDate: '2026-04-01', targetOdometer: '12.500', notes: ' ok ' })).toMatchObject({ targetDate: '2026-04-01', targetOdometer: 12500, notes: 'ok' });
    expect(toReminderInput({ ...ok, targetOdometer: '12000' })).toMatchObject({ targetDate: null, notes: null });
  });
});
