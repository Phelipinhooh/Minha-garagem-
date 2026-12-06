import type { ReactNode } from 'react';

/** No nativo o Expo Router já mede as áreas seguras de verdade: nada a fazer. */
export function AppSafeAreaProvider({ children }: { children: ReactNode }) {
  return children;
}
