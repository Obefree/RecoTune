package expo.modules.recotunepiano

import android.media.AudioAttributes
import android.media.SoundPool
import android.net.Uri
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

// Decode once per visible range. The audio thread owns playback, including
// simultaneous presses on neighbouring keys backed by the same recording.
class RecoTunePianoModule : Module() {
  @Volatile private var pool: SoundPool? = null
  private val pending = mutableMapOf<Int, Promise>()

  @Synchronized
  private fun load(uri: String, promise: Promise) {
    val player = pool ?: SoundPool.Builder()
      .setMaxStreams(24)
      .setAudioAttributes(AudioAttributes.Builder()
        .setUsage(AudioAttributes.USAGE_MEDIA)
        .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
        .build())
      .build().also {
        pool = it
        it.setOnLoadCompleteListener { owner, sample, status ->
          synchronized(this) {
            if (owner === pool) {
              val task = pending.remove(sample)
              if (status == 0) task?.resolve(sample)
              else task?.reject("ERR_SAMPLE", "Could not decode piano sample", null)
            }
          }
        }
      }
    val path = requireNotNull(Uri.parse(uri).path)
    val sample = player.load(path, 1)
    if (sample == 0) promise.reject("ERR_SAMPLE", "Could not load piano sample", null)
    else pending[sample] = promise
  }

  @Synchronized
  private fun dispose() {
    pool?.setOnLoadCompleteListener(null)
    pool?.release()
    pool = null
    pending.values.forEach { it.reject("ERR_CLOSED", "Keyboard closed", null) }
    pending.clear()
  }

  override fun definition() = ModuleDefinition {
    Name("RecoTunePiano")
    AsyncFunction("load") { uri: String, promise: Promise -> load(uri, promise) }
    Function("play") { sample: Int, gain: Double, rate: Double, loop: Boolean ->
      val level = gain.toFloat().coerceIn(0f, 1f)
      pool?.play(sample, level, level, 1, if (loop) -1 else 0, rate.toFloat()) ?: 0
    }
    Function("volume") { stream: Int, gain: Double ->
      val level = gain.toFloat().coerceIn(0f, 1f)
      pool?.setVolume(stream, level, level)
    }
    Function("stop") { stream: Int -> pool?.stop(stream) }
    Function("unload") { sample: Int -> pool?.unload(sample) }
    Function("close") { dispose() }
    OnActivityEntersBackground { pool?.autoPause() }
    OnDestroy { dispose() }
  }
}
