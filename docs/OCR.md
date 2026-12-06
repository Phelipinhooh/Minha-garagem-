# OCR no aparelho

Regra do adendo: **o OCR roda somente no aparelho.** Nenhuma API de OCR ou IA em nuvem é usada (Google Cloud Vision, por exemplo), nem como fallback, nem com contador de cota. Se a leitura falhar ou tiver baixa confiança, o usuário preenche manualmente e revisa.

## Contrato único

`src/services/ocr/types.ts` define `OcrProvider.recognize(imageUri) → { text, lines, durationMs }`. Sobre esse texto:

- o parser `src/domain/ocr/parseInvoice.ts` é o mesmo nas duas plataformas;
- a tela de revisão obrigatória também é a mesma (Etapa 5).

Trocar o provedor não altera o formulário nem o banco.

| Plataforma | Provedor | Onde roda |
|---|---|---|
| Android | Google ML Kit Text Recognition v2 (latino), via `modules/mlkit-ocr` | Nativo, modelo via Google Play Services |
| Web/PWA | Tesseract.js 7 (Apache-2.0), WebAssembly, idioma `por` | Web Worker no navegador do aparelho |
| iOS nativo | — (fora desta fase) | Cai no preenchimento manual |

### Web: tudo auto-hospedado

`scripts/copy-ocr-assets.mjs` copia worker, núcleos WASM e `por.traineddata.gz` (modelo LSTM *best_int*, ~1,4 MB) para `public/ocr`. O build web roda esse passo automaticamente.

- **Nada é baixado de CDN de terceiros** e a imagem nunca sai do aparelho. O teste web-smoke verifica que a leitura não faz requisições externas.
- No primeiro uso o navegador baixa cerca de 5,4 MB: worker de ~110 KB, um núcleo de ~3,9 MB escolhido conforme o suporte a SIMD do aparelho, e o idioma. Depois disso, tudo fica em cache.
- O Tesseract.js só é carregado quando o usuário toca em ler a nota (import dinâmico) e o worker é encerrado ao sair da tela.

### Android: módulo local

`modules/mlkit-ocr` (Kotlin, Expo Modules API) usa `com.google.android.gms:play-services-mlkit-text-recognition`. O modelo não é embutido, o que mantém o APK menor.

- O pacote `@react-native-ml-kit/text-recognition` foi descartado. Ele embute modelos de cinco alfabetos (o APK cresceria bastante no Android de entrada) e usa a ponte antiga do React Native.
- ⚠️ **Ainda não compilado.** Esta sessão não tem Android SDK nem acesso ao Maven do Google. A versão `19.0.1` da dependência deve ser confirmada no primeiro build EAS.

## Regras do parser

- Só sugere. O usuário revisa e corrige tudo; **o OCR nunca salva sozinho**.
- Campo sem padrão forte fica **vazio**, nunca é chutado. Exemplo: o emitente só é sugerido se houver linha de CNPJ.
- O total pago fica separado dos valores de cada item, sem soma duplicada.
- Datas inválidas ou futuras são ignoradas.
- O texto bruto **não é persistido**. Só os campos revisados vão para `maintenance_ocr_results`.
- Marca da peça: só com o rótulo explícito "Marca:" na nota. Nunca é deduzida do nome do produto.

## Fluxo no app (Etapa 5)

Tela **Registrar manutenção**, cartão **"Nota fiscal (opcional)"**:

1. **Escolher a foto.** No Android: "Fotografar nota fiscal" ou "Escolher da galeria". Na web/iPhone: "Fotografar ou escolher a nota", que no Safari oferece câmera ou fototeca.
2. **Comprimir e ler.** A foto é comprimida no aparelho (lado maior até 1600 px, até 300 KB, sem EXIF) e lida pelo provedor local. `src/domain/ocr/invoiceToForm.ts` transforma o resultado em sugestões:
   - oficina, data, total pago, marca e peça/serviço (o primeiro item, se o campo estiver vazio);
   - a lista de itens, todos marcados, com valor por item. O usuário desmarca os que não fazem parte.
3. **Marcar o que foi lido.** Os campos preenchidos mostram "Lido da nota, confira" até o usuário alterá-los.
4. **Revisão obrigatória.** Quando o OCR preencheu algo, só é possível salvar depois de marcar "Conferi os dados lidos da nota e corrigi o que era preciso".
5. **Falha ou leitura vazia.** Aparece um aviso claro, a foto continua anexada e o formulário segue manual. Há "Ler de novo" (reprocessamento) e "Remover foto".
6. **Salvar.** Manutenção (RPC transacional) → upload da nota → registro do anexo → campos revisados do OCR. Se a nota falhar, a manutenção fica salva e o detalhe permite anexar de novo.

**Km pela foto do painel (seção 10.5, secundário).**
- "Sugerir km pela foto do painel" usa `parseOdometer`: só sugere o menor número acima do último km registrado e marca o campo com "Lido da foto do painel, confira".
- A foto do painel **não é guardada** (D7).
- O km continua sempre digitável e passa pela mesma validação.

## Spike da Etapa 1

Tela de desenvolvimento: **Perfil → "Testar leitura de nota (OCR)"**. Ela não existe em produção e não salva nem envia nada.

- Mostra o tempo total (preparo da imagem + OCR), os campos sugeridos e o texto lido.
- Imagem preparada antes do OCR: lado maior até 1600 px, JPEG.
- Notas **fictícias** de teste:
  - `assets/dev/nota-ficticia.jpg` (nítida, botão "Usar nota fictícia de exemplo");
  - `tests/fixtures/nota-ficticia-foto.jpg` (inclinada, desfocada, com sombra).
  - Ambas são geradas por `scripts/generate-synthetic-invoice.mjs`.
- Critério aprovado: **até ~15 s por foto no iPhone** e leitura aproveitável. Se não for atingido, a web passa a ser só manual, **somente com aprovação do proprietário**.

### Resultados até agora

| Ambiente | Nota | Tempo | Campos sugeridos |
|---|---|---|---|
| Chromium headless (servidor de CI, CPU de desktop) | Nítida | ~0,7–0,9 s | 4 de 4 (emitente, data, total, 4 itens) |
| Chromium headless | "Foto" inclinada e desfocada | ~0,6–0,7 s | 4 de 4 |
| **iPhone (PWA)** | — | **pendente: teste do proprietário** | — |
| **Android (Dev Build, ML Kit)** | — | **pendente: depende do build EAS** | — |

A CPU de desktop é muito mais rápida que a de um iPhone. Por isso o número que decide o critério é a medição no aparelho.

## Calibragem com notas reais (web, Tesseract.js)

Medida com 8 fotos reais de baixa resolução (cupons matriciais, NFC-e, 3 DANFEs, cupom de 2013), usadas só localmente e descartadas; nada disso está no repositório. `scripts/ocr-calibrate.mjs --dir <imagens> --truth <json>` repete a medição (sem dados embutidos).

- **Pré-processamento** (`src/domain/ocr/imageOps.ts`, `src/services/ocr/preprocess.web.ts`): ampliar para ~2000 px e tons de cinza foi o maior ganho (total 1/6 → 3/6 no texto lido). Normalização de fundo e binarização (Sauvola) não melhoraram sozinhas, mas entram na 3ª passada porque erram em lugares diferentes.
- **Passadas** (PSM 3 → 6 → 11): param quando data, total e emitente já foram lidos; o resultado é fundido por campo (`mergeDocuments`), com votação do total.
- **Parser por tipo** (`src/domain/ocr/parseDocument.ts`): CNPJ e chave de acesso só entram com dígito verificador válido; NFC-e usa o VALOR A PAGAR; itens de DANFE ficam para revisão manual; CPF nunca é extraído.
- **O que não dá no Tesseract.js**: texto de ~8 px (DANFEs de ~400 px de largura), matricial muito borrado e foto torta com sombra forte. Para esses, o formulário informa o que não foi lido e segue manual. Foto próxima, plana, de frente e bem iluminada é o que mais ajuda.

## Limitações conhecidas

- O Tesseract.js é menos preciso que o ML Kit em notas térmicas apagadas, amassadas ou com pouca luz.
- Fotos inclinadas demais ou com reflexo pioram a leitura. Orientar o usuário a enquadrar a nota inteira, com boa luz.
- O parser é heurístico (sem IA): leiautes muito diferentes podem não ter itens identificados. Nesse caso o preenchimento manual continua disponível.
