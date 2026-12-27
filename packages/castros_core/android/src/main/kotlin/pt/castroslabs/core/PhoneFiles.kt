package pt.castroslabs.core

import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.media.ExifInterface
import android.os.Build
import android.os.Handler
import android.os.Looper
import androidx.core.content.FileProvider
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.roundToInt

/** Lets other apps read what is in the "shared" folder of the cache, and only what they are given. */
class SharedFileProvider : FileProvider()

/** Makes photos and pages smaller, cleans videos, and gives files to other apps. */
internal object PhoneFiles {
    /** 150 dots per inch in an A4 page. */
    private const val PAGE_WIDTH = 1240

    private val worker = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())

    fun handle(activity: Activity?, call: MethodCall, result: MethodChannel.Result) {
        when (call.method) {
            "shrink" -> {
                val from = File(call.argument<String>("from")!!)
                val to = File(call.argument<String>("to")!!)
                val maxSide = call.argument<Int>("maxSide")!!
                val quality = call.argument<Int>("quality")!!
                worker.execute {
                    val done = runCatching { shrink(from, to, maxSide, quality) }.getOrDefault(false)
                    main.post { result.success(done) }
                }
            }
            "view", "share" -> {
                val file = File(call.argument<String>("path")!!)
                val name = call.argument<String>("name")!!
                val type = call.argument<String>("mimeType")!!
                if (activity == null) return result.success(false)
                // A video takes a while to copy.
                worker.execute {
                    val copy = runCatching { shareable(activity, file, name) }.getOrNull()
                    main.post { result.success(copy != null && runCatching { give(activity, call.method, copy, type) }.isSuccess) }
                }
            }
            "video" -> {
                val from = File(call.argument<String>("from")!!)
                val to = File(call.argument<String>("to")!!)
                worker.execute {
                    val done = runCatching { VideoCopy.copy(from, to) }.isSuccess
                    if (!done) to.delete()
                    main.post { result.success(done) }
                }
            }
            "pages" -> {
                val paths = call.argument<List<String>>("paths")!!
                val maxBytes = call.argument<Int>("maxBytes")!!
                worker.execute {
                    val pages = runCatching { paths.map { page(it, maxBytes) } }.getOrNull()
                    main.post { result.success(pages) }
                }
            }
            else -> result.notImplemented()
        }
    }

    /**
     * A page of paper small enough to keep: at most [maxBytes], upright, and without the place where it was
     * taken (RF-HUB-15). The width is what makes it readable: a long till receipt keeps its whole length.
     */
    private fun page(path: String, maxBytes: Int): Map<String, Any> {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(path, bounds)
        val shortest = minOf(bounds.outWidth, bounds.outHeight)
        val options = BitmapFactory.Options().apply { inSampleSize = maxOf(1, Integer.highestOneBit(maxOf(1, shortest / PAGE_WIDTH))) }
        val stored = requireNotNull(BitmapFactory.decodeFile(path, options))
        val turned = Matrix().apply {
            val exif = androidx.exifinterface.media.ExifInterface(path)
            if (exif.isFlipped) postScale(-1f, 1f)
            postRotate(exif.rotationDegrees.toFloat())
            val scale = PAGE_WIDTH.toFloat() / minOf(stored.width, stored.height)
            if (scale < 1) postScale(scale, scale)
        }
        var bitmap = Bitmap.createBitmap(stored, 0, 0, stored.width, stored.height, turned, true)
        while (true) {
            for (quality in 80 downTo 50 step 10) {
                val jpeg = ByteArrayOutputStream().also { bitmap.compress(Bitmap.CompressFormat.JPEG, quality, it) }
                if (jpeg.size() <= maxBytes) {
                    return mapOf("jpeg" to jpeg.toByteArray(), "width" to bitmap.width, "height" to bitmap.height)
                }
            }
            bitmap = Bitmap.createScaledBitmap(bitmap, bitmap.width * 4 / 5, bitmap.height * 4 / 5, true)
        }
    }

    /** The JPEG has only pixels: no EXIF, so no place, date or phone. */
    private fun shrink(from: File, to: File, maxSide: Int, quality: Int): Boolean {
        val image = (if (Build.VERSION.SDK_INT >= 28) decode(from, maxSide) else decodeBefore28(from, maxSide)) ?: return false
        return try {
            to.outputStream().use { image.compress(Bitmap.CompressFormat.JPEG, quality, it) }
        } finally {
            image.recycle()
        }
    }

    /** It turns the image as its EXIF says. */
    @androidx.annotation.RequiresApi(28)
    private fun decode(from: File, maxSide: Int): Bitmap =
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(from)) { decoder, info, _ ->
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
            val scale = maxSide.toDouble() / max(info.size.width, info.size.height)
            if (scale < 1) {
                decoder.setTargetSize(
                    max(1, (info.size.width * scale).roundToInt()),
                    max(1, (info.size.height * scale).roundToInt()),
                )
            }
        }

    private fun decodeBefore28(from: File, maxSide: Int): Bitmap? {
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeFile(from.path, options)
        val side = max(options.outWidth, options.outHeight)
        if (side <= 0) return null
        options.inJustDecodeBounds = false
        options.inSampleSize = max(1, Integer.highestOneBit(side / maxSide))
        val image = BitmapFactory.decodeFile(from.path, options) ?: return null
        val turn = Matrix()
        val scale = maxSide.toFloat() / max(image.width, image.height)
        if (scale < 1) turn.postScale(scale, scale)
        when (ExifInterface(from.path).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
            ExifInterface.ORIENTATION_ROTATE_90 -> turn.postRotate(90f)
            ExifInterface.ORIENTATION_ROTATE_180 -> turn.postRotate(180f)
            ExifInterface.ORIENTATION_ROTATE_270 -> turn.postRotate(270f)
        }
        return Bitmap.createBitmap(image, 0, 0, image.width, image.height, turn, true)
    }

    private fun shared(context: Context) = File(context.cacheDir, "shared")

    /** A copy with the name that the other person sees. It has to stay for a while: apps read it later. */
    private fun shareable(context: Context, file: File, name: String): File {
        val folder = shared(context).apply { mkdirs() }
        val old = System.currentTimeMillis() - 60 * 60 * 1000
        folder.listFiles()?.filter { it.lastModified() < old }?.forEach { it.delete() }
        return file.copyTo(File(folder, name), overwrite = true)
    }

    private fun give(activity: Activity, how: String, copy: File, type: String) {
        val uri = FileProvider.getUriForFile(activity, "${activity.packageName}.castros_core.files", copy)
        val intent = if (how == "view") {
            Intent(Intent.ACTION_VIEW).setDataAndType(uri, type)
        } else {
            Intent(Intent.ACTION_SEND).setType(type).putExtra(Intent.EXTRA_STREAM, uri)
        }
        intent.clipData = ClipData.newRawUri(copy.name, uri)
        intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        activity.startActivity(if (how == "view") intent else Intent.createChooser(intent, null))
    }

    fun clear(context: Context) {
        shared(context).deleteRecursively()
    }
}
