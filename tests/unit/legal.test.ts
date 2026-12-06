/// <reference types="node" />
import { readFileSync } from 'node:fs';
import path from 'node:path';

import { legalVersions } from '@/config/legal';
import { DRAFT_NOTICE, legalDocuments } from '@/content/legal';
import { parseMarkdown } from '@/domain/markdown';

describe('textos jurídicos', () => {
  it.each(Object.values(legalDocuments))('$title: docs/legal sincronizado com o app', (doc) => {
    const file = readFileSync(path.join(__dirname, '..', '..', doc.exportFile), 'utf8');
    expect(file).toBe(doc.markdown);
  });

  it('versões exibidas são as vigentes', () => {
    expect(legalDocuments.terms.version).toBe(legalVersions.termsOfUse);
    expect(legalDocuments.privacy.version).toBe(legalVersions.privacyPolicy);
  });

  it('são rascunhos marcados para revisão jurídica', () => {
    expect(DRAFT_NOTICE).toMatch(/revisão jurídica/);
    for (const doc of Object.values(legalDocuments)) expect(doc.markdown).toMatch(/rascunho sujeito a revisão jurídica/);
  });

  it('a Política declara OCR no aparelho e a base legal do marketing', () => {
    const text = legalDocuments.privacy.markdown;
    expect(text).toMatch(/no seu próprio aparelho/);
    expect(text).toMatch(/art\. 7º, I\)/);
  });
});

describe('parseMarkdown', () => {
  it('reconhece títulos, parágrafos e listas', () => {
    const blocks = parseMarkdown('# Título\n\nLinha um\nlinha dois\n\n## Seção\n\n- item a\n- item b\n\nFim');
    expect(blocks).toEqual([
      { type: 'h1', text: 'Título' },
      { type: 'p', text: 'Linha um linha dois' },
      { type: 'h2', text: 'Seção' },
      { type: 'list', items: ['item a', 'item b'] },
      { type: 'p', text: 'Fim' },
    ]);
  });

  it('não interpreta HTML (texto fica literal)', () => {
    expect(parseMarkdown('<b>x</b>')).toEqual([{ type: 'p', text: '<b>x</b>' }]);
  });
});
