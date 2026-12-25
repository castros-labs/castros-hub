package pt.castroslabs.core

import android.app.Activity
import android.view.WindowManager
import io.flutter.embedding.engine.plugins.FlutterPlugin
import io.flutter.embedding.engine.plugins.activity.ActivityAware
import io.flutter.embedding.engine.plugins.activity.ActivityPluginBinding
import io.flutter.plugin.common.MethodCall
import io.flutter.plugin.common.MethodChannel

/**
 * SecureWindow: sets or clears FLAG_SECURE on the app's activity (RF-FIN-75, RF-TECH-60). Storage: the
 * folder that Android leaves out of its backups, for the files waiting for Google Drive.
 */
class CastrosCorePlugin : FlutterPlugin, ActivityAware, MethodChannel.MethodCallHandler {
    private lateinit var channel: MethodChannel
    private lateinit var storage: MethodChannel
    private var activity: Activity? = null

    override fun onAttachedToEngine(binding: FlutterPlugin.FlutterPluginBinding) {
        channel = MethodChannel(binding.binaryMessenger, "castros_core/secure_window")
        channel.setMethodCallHandler(this)
        val context = binding.applicationContext
        storage = MethodChannel(binding.binaryMessenger, "castros_core/storage")
        storage.setMethodCallHandler { call, result ->
            if (call.method == "noBackupDir") result.success(context.noBackupFilesDir.path) else result.notImplemented()
        }
    }

    override fun onDetachedFromEngine(binding: FlutterPlugin.FlutterPluginBinding) {
        channel.setMethodCallHandler(null)
        storage.setMethodCallHandler(null)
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
