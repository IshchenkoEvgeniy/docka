package app.doska

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.util.Base64
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject

/**
 * Экспорт папкой (Markdown, ADR 0012): системный выбор папки и запись в неё новой подпапки
 * с файлами. Доступ даёт сам выбор (SAF), разрешение на общую память не нужно.
 */
class ExportFolder(private val activity: Activity, private val view: () -> WebView?) {
  private data class Pending(val id: String, val name: String, val files: JSONArray)
  private var pending: Pending? = null

  fun save(name: String, filesJson: String, id: String) {
    try {
      require(filesJson.length <= MAX_JSON) { "Папка экспорта слишком большая" }
      val files = JSONArray(filesJson)
      activity.runOnUiThread {
        if (pending != null) {
          reply(id, false, "Уже открыт выбор папки")
        } else {
          pending = Pending(id, name, files)
          try {
            activity.startActivityForResult(Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), REQUEST_FOLDER)
          } catch (error: Exception) {
            pending = null
            reply(id, false, error.message ?: "Не удалось выбрать папку")
          }
        }
      }
    } catch (error: Exception) {
      reply(id, false, error.message ?: "Не удалось подготовить экспорт")
    }
  }

  fun finish(requestCode: Int, resultCode: Int, intent: Intent?): Boolean {
    if (requestCode != REQUEST_FOLDER) return false
    val request = pending ?: return true
    pending = null
    val tree = intent?.data
    if (resultCode != Activity.RESULT_OK || tree == null) {
      reply(request.id, false, null)
      return true
    }
    Thread {
      try {
        write(tree, request)
        reply(request.id, true, null)
      } catch (error: Exception) {
        reply(request.id, false, error.message ?: "Не удалось записать папку")
      }
    }.start()
    return true
  }

  private fun create(parent: Uri, mime: String, name: String): Uri =
    DocumentsContract.createDocument(activity.contentResolver, parent, mime, name)
      ?: throw IllegalStateException("Не удалось создать «$name»")

  private fun write(tree: Uri, request: Pending) {
    val parent =
      DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
    // Если папка с таким именем уже есть, провайдер сам выбирает свободное («Имя (1)»).
    val root = create(parent, DocumentsContract.Document.MIME_TYPE_DIR, request.name)
    val folders = mutableMapOf("" to root)
    for (index in 0 until request.files.length()) {
      val file = request.files.getJSONObject(index)
      val path = file.getString("path")
      val parts = path.split('/')
      require(parts.none { it.isEmpty() || it == "." || it == ".." }) { "Недопустимый путь «$path»" }
      var key = ""
      for (segment in parts.dropLast(1)) {
        val parentKey = key
        key = if (key.isEmpty()) segment else "$key/$segment"
        if (key !in folders) {
          val container = folders.getValue(parentKey)
          folders[key] = create(container, DocumentsContract.Document.MIME_TYPE_DIR, segment)
        }
      }
      // Двоичный тип: провайдер не дописывает к имени своё расширение («.md.txt»).
      val target = create(folders.getValue(key), "application/octet-stream", parts.last())
      val stream = activity.contentResolver.openOutputStream(target, "w")
        ?: throw IllegalStateException("Не удалось открыть «$path»")
      stream.use { it.write(Base64.decode(file.getString("base64"), Base64.DEFAULT)) }
    }
  }

  private fun reply(id: String, saved: Boolean, error: String?) {
    val result = JSONObject().put("id", id).put("saved", saved)
    if (error != null) result.put("error", error)
    view()?.post {
      view()?.evaluateJavascript(
        "window.dispatchEvent(new CustomEvent('doska-export-result', {detail: $result}))", null,
      )
    }
  }

  companion object {
    private const val REQUEST_FOLDER = 4203
    private const val MAX_JSON = 100 * 1024 * 1024
  }
}
