describe('config/env', () => {
  const original = { ...process.env };
  afterEach(() => {
    process.env = { ...original };
    jest.resetModules();
  });

  it('assume development quando EXPO_PUBLIC_APP_ENV não é reconhecido', () => {
    process.env.EXPO_PUBLIC_APP_ENV = 'qualquer';
    const env = require('@/config/env');
    expect(env.appEnv).toBe('development');
    expect(env.isProduction).toBe(false);
  });

  it('considera o Supabase não configurado sem URL e chave', () => {
    delete process.env.EXPO_PUBLIC_SUPABASE_URL;
    delete process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;
    expect(require('@/config/env').isSupabaseConfigured).toBe(false);
  });
});
