package com.alphastar.pdfexport

import android.content.ContentValues
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.util.Base64
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class AlphastarPdfExportModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("AlphastarPdfExport")
    // I/O and decoding run off the UI/JS thread. No storage permission or share intent.
    AsyncFunction("saveToDownloads") { base64: String, filename: String ->
      require(filename.matches(Regex("Alphastar-(SMAPE|MAPE)-[0-9]{13,17}\\.pdf"))) { "Invalid PDF filename." }
      require(base64.length in 8..22369624) { "The PDF is empty or too large." }
      val bytes = Base64.decode(base64, Base64.DEFAULT)
      require(bytes.size in 8..16777216 && bytes.copyOfRange(0, 5).contentEquals("%PDF-".toByteArray())) { "Invalid PDF content." }
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return@AsyncFunction null
      val context = appContext.reactContext ?: throw Exceptions.ReactContextLost()
      val resolver = context.contentResolver
      val details = ContentValues().apply {
        put(MediaStore.MediaColumns.DISPLAY_NAME, filename)
        put(MediaStore.MediaColumns.MIME_TYPE, "application/pdf")
        put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/AlphaStar")
        put(MediaStore.MediaColumns.IS_PENDING, 1)
      }
      val uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, details)
        ?: throw IllegalStateException("Unable to create the PDF in Downloads.")
      try {
        val output = resolver.openOutputStream(uri, "w") ?: throw IllegalStateException("Unable to open the PDF destination.")
        output.use { it.write(bytes); it.flush() }
        val completed = ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }
        check(resolver.update(uri, completed, null, null) == 1) { "Unable to finish saving the PDF." }
        uri.toString()
      } catch (error: Exception) {
        // Only remove this new, incomplete export; never touch existing downloads.
        runCatching { resolver.delete(uri, null, null) }
        throw error
      }
    }
  }
}
