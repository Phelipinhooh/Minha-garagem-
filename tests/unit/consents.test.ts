import { isMarketingAccepted, missingRequiredConsents, needsConsentUpdate } from '@/domain/consents';

const required = { termsOfUse: 'v1', privacyPolicy: 'v1' };
const accepted = (consent_type: string, document_version = 'v1', ok = true) => ({ consent_type, document_version, accepted: ok });

describe('portão de consentimento', () => {
  it('libera quando Termos e Privacidade vigentes foram aceitos (marketing não importa)', () => {
    const current = [accepted('terms_of_use'), accepted('privacy_policy'), accepted('marketing', 'v1', false)];
    expect(needsConsentUpdate(current, required)).toBe(false);
  });

  it('bloqueia conta sem nenhum aceite (criada fora do app)', () => {
    expect(missingRequiredConsents([], required)).toEqual(['terms_of_use', 'privacy_policy']);
  });

  it('bloqueia quando há uma versão nova de um documento', () => {
    const current = [accepted('terms_of_use'), accepted('privacy_policy')];
    expect(missingRequiredConsents(current, { termsOfUse: 'v2', privacyPolicy: 'v1' })).toEqual(['terms_of_use']);
  });

  it('registro de recusa não conta como aceite', () => {
    expect(needsConsentUpdate([accepted('terms_of_use'), accepted('privacy_policy', 'v1', false)], required)).toBe(true);
  });

  it('marketing: aceito só com registro aceito', () => {
    expect(isMarketingAccepted([accepted('marketing')])).toBe(true);
    expect(isMarketingAccepted([accepted('marketing', 'v1', false)])).toBe(false);
    expect(isMarketingAccepted([])).toBe(false);
  });
});
