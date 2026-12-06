import type { SessionStorage } from './sessionStorage.types';

/**
 * Web/PWA (variação aprovada da D4): a sessão fica no localStorage do
 * navegador, padrão do supabase-js na web. Mitigações: CSP no +html.tsx e
 * nenhum HTML injetado. Durante a renderização estática (Node) não há
 * `window`; nesse caso o armazenamento é vazio.
 */
const hasLocalStorage = () => typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';

export const sessionStorage: SessionStorage = {
  async getItem(key) {
    return hasLocalStorage() ? window.localStorage.getItem(key) : null;
  },
  async setItem(key, value) {
    if (hasLocalStorage()) window.localStorage.setItem(key, value);
  },
  async removeItem(key) {
    if (hasLocalStorage()) window.localStorage.removeItem(key);
  },
};
