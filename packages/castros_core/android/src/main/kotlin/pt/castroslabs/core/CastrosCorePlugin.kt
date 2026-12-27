package pt.castroslabs.core

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.view.WindowManager
import io.flutter.embedding.engine.plugins.FlutterPlugin
import io.flutter.embedding.engine.plugins.activity.ActivityAware
import io.flutter.embedding.engine.plugins.activity.ActivityPluginBinding
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel

/**
 * SecureWindow: sets or clears FLAG_SECURE on the app's activity (RF-FIN-75, RF-TECH-60). Storage: the
 * folders of the app, one of them left out of the backups of Android. Links: opens one in the app that
 * handles it. Files: see [PhoneFiles].
 */
class CastrosCorePlugin : FlutterPlugin, ActivityAware, MethodChannel.MethodCallHandler {
    private lateinit var channel: MethodChannel
    private lateinit var storage: MethodChannel
    private lateinit var links: MethodChannel
    private lateinit var files: MethodChannel
    private var activity: Activity? = null

    override fun onAttachedToEngine(binding: FlutterPlugin.FlutterPluginBinding) {
        channel = MethodChannel(binding.binaryMessenger, "castros_core/secure_window")
        channel.setMethodCallHandler(this)
        val context = binding.applicationContext
        storage = MethodChannel(binding.binaryMessenger, "castros_core/storage")
        storage.setMethodCallHandler { call, result ->
            when (call.method) {
                "noBackupDir" -> result.success(context.noBackupFilesDir.path)
                "cacheDir" -> result.success(context.cacheDir.path)
                "clearShared" -> {
                    PhoneFiles.clear(context)
                    result.success(null)
                }
                else -> result.notImplemented()
            }
        }
        links = MethodChannel(binding.binaryMessenger, "castros_core/links")
        links.setMethodCallHandler { call, result ->
            val link = call.argument<String>("link")
            if (call.method == "open" && link != null) result.success(open(link)) else result.notImplemented()
        }
        files = MethodChannel(binding.binaryMessenger, "castros_core/files")
        files.setMethodCallHandler { call, result -> PhoneFiles.handle(activity, call, result) }
    }

    /** False when nothing on the phone opens it. ACTION_VIEW of a `tel:` link only opens the dialler. */
    private fun open(link: String): Boolean {
        val screen = activity ?: return false
        return runCatching { screen.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(link))) }.isSuccess
    }

    override fun onDetachedFromEngine(binding: FlutterPlugin.FlutterPluginBinding) {
        channel.setMethodCallHandler(null)
        storage.setMethodCallHandler(null)
        links.setMethodCallHandler(null)
        files.setMethodCallHandler(null)
    }

    override fun onMethodCall(call: MethodCall, result: MethodChannel.Result) {
        val window = activity?.window
        if (window == null) {
            result.error("no_activity", "No activity attached", null)
            return
        }
        when (call.method) {
            "enable" -> window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
            "disable" -> window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            "isEnabled" -> {
                result.success(window.attributes.flags and WindowManager.LayoutParams.FLAG_SECURE != 0)
                return
            }
            else -> {
                result.notImplemented()
                return
            }
        }
        result.success(null)
    }

    override fun onAttachedToActivity(binding: ActivityPluginBinding) {
        activity = binding.activity
    }

    override fun onDetachedFromActivityForConfigChanges() {
        activity = null
    }

    override fun onReattachedToActivityForConfigChanges(binding: ActivityPluginBinding) {
        activity = binding.activity
    }

    override fun onDetachedFromActivity() {
        activity = null
    }
}
