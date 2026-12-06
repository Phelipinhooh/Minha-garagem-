import { requireNativeModule } from 'expo';

export interface MlkitOcrResult {
  text: string;
  lines: string[];
}

interface MlkitOcrNativeModule {
  recognizeAsync(uri: string): Promise<MlkitOcrResult>;
}

/** Disponível apenas no Development Build Android (não existe no Expo Go nem na web). */
export default requireNativeModule<MlkitOcrNativeModule>('MlkitOcr');
