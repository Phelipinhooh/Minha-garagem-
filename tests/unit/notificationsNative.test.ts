/**
 * Serviço de notificações locais (Android) com o agendador FALSO: confere o
 * que seria agendado, cancelado e emitido, sem aparelho.
 */
import { plannedNotifications, type ReminderLike } from '@/domain/reminders';

const mockScheduled = new Map<string, { trigger: unknown }>();
const mockImmediate: string[] = [];
const mockStore = new Map<string, string>();

jest.mock('@react-native-async-storage/async-storage', () => ({
  __esModule: true,
  default: {
    getItem: async (k: string) => mockStore.get(k) ?? null,
    setItem: async (k: string, v: string) => void mockStore.set(k, v),
  },
}));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => null),
  getPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted', canAskAgain: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true, status: 'granted', canAskAgain: true })),
  getAllScheduledNotificationsAsync: jest.fn(async () => [...mockScheduled.keys()].map((identifier) => ({ identifier }))),
  cancelScheduledNotificationAsync: jest.fn(async (id: string) => void mockScheduled.delete(id)),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => mockScheduled.clear()),
  scheduleNotificationAsync: jest.fn(async (req: { identifier: string; trigger: { type?: string } | null }) => {
    if (req.trigger && 'date' in req.trigger) mockScheduled.set(req.identifier, { trigger: req.trigger });
    else mockImmediate.push(req.identifier);
    return req.identifier;
  }),
}));

// eslint-disable-next-line import/first
import { notificationService } from '@/services/notifications/index.native';

const r = (patch: Partial<ReminderLike>): ReminderLike => ({ id: 'r1', status: 'active', description: 'Óleo', targetDate: null, targetOdometer: null, notificationEnabled: true, ...patch });
const ctx = { today: '2026-03-10', currentOdometer: 10000 };

beforeEach(() => {
  mockScheduled.clear();
  mockImmediate.length = 0;
  mockStore.clear();
});

describe('notificationService (nativo, agendador falso)', () => {
  it('agenda por data uma vez, mesmo sincronizando várias vezes', async () => {
    const plan = plannedNotifications(r({ targetDate: '2026-04-20' }), ctx);
    for (let i = 0; i < 3; i++) await notificationService.sync(plan, new Set(['r1']));
    expect([...mockScheduled.keys()].sort()).toEqual(['reminder:r1:due', 'reminder:r1:soon']);
  });

  it('cancela o que saiu do plano (concluído/excluído) e só isso', async () => {
    await notificationService.sync(plannedNotifications(r({ targetDate: '2026-04-20' }), ctx), new Set(['r1']));
    mockScheduled.set('outra-coisa', { trigger: {} });
    await notificationService.sync(plannedNotifications(r({ status: 'completed', targetDate: '2026-04-20' }), ctx), new Set(['r1']));
    expect([...mockScheduled.keys()]).toEqual(['outra-coisa']);
  });

  it('data editada: o mesmo ID passa a valer para a nova data', async () => {
    await notificationService.sync(plannedNotifications(r({ targetDate: '2026-04-20' }), ctx), new Set(['r1']));
    await notificationService.sync(plannedNotifications(r({ targetDate: '2026-05-20' }), ctx), new Set(['r1']));
    const due = mockScheduled.get('reminder:r1:due')!.trigger as { date: Date };
    expect([due.date.getMonth(), due.date.getDate(), due.date.getHours()]).toEqual([4, 20, 9]);
    expect(mockScheduled.size).toBe(2);
  });

  it('aviso por km sai uma única vez e volta a valer se o lembrete for reaberto', async () => {
    const reminder = r({ targetOdometer: 10300 });
    const run = async () =>
      notificationService.sync(plannedNotifications(reminder, ctx, await notificationService.getNotified()), new Set(['r1']));
    await run();
    await run();
    await run();
    expect(mockImmediate).toEqual(['reminder:r1:soon:now']);
    // lembrete excluído: a marca some; recriado com o mesmo id (reaberto), avisa de novo
    await notificationService.sync([], new Set());
    await run();
    expect(mockImmediate).toHaveLength(2);
  });

  it('cancelAll limpa tudo e a permissão é lida do sistema', async () => {
    await notificationService.sync(plannedNotifications(r({ targetDate: '2026-04-20' }), ctx), new Set(['r1']));
    await notificationService.cancelAll();
    expect(mockScheduled.size).toBe(0);
    expect(await notificationService.getPermission()).toBe('granted');
  });
});
