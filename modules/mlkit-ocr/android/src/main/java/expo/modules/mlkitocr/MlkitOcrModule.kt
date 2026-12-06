package expo.modules.mlkitocr

import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.tasks.await

class OcrFailedException(cause: Throwable?) :
  CodedException("ERR_OCR_FAILED", "Falha ao reconhecer o texto da imagem.", cause)

class MlkitOcrModule : Module() {
  private val recognizer by lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }

  override fun definition() = ModuleDefinition {
    Name("MlkitOcr")

    // Reconhece o texto de uma imagem local (file:// ou content://). Tudo roda no aparelho.
    AsyncFunction("recognizeAsync") Coroutine { uri: String ->
      val context = requireNotNull(appContext.reactContext) { "React Application Context is null" }
      try {
        val image = InputImage.fromFilePath(context, Uri.parse(uri))
        val result = recognizer.process(image).await()
        mapOf(
          "text" to result.text,
          "lines" to result.textBlocks.flatMap { block -> block.lines.map { it.text } }
        )
      } catch (e: Throwable) {
        throw OcrFailedException(e)
      }
    }

    OnDestroy {
      recognizer.close()
    }
  }
}
