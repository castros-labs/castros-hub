package pt.castroslabs.core

import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import android.media.MediaMuxer
import java.io.File
import java.nio.ByteBuffer

/**
 * Copies a video into a new MP4 with its picture and sound exactly as they were, and without the place, the
 * date or the phone of the recording (RF-HUB-15). Android writes when the copy was made and its own version.
 * Throws when the phone cannot put that kind of video in an MP4.
 */
internal object VideoCopy {
    /** Of phones that do not say how big a frame can be. */
    private const val FRAME_BYTES = 8 * 1024 * 1024

    fun copy(from: File, to: File) {
        val source = MediaExtractor()
        val target = MediaMuxer(to.path, MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4)
        try {
            source.setDataSource(from.path)
            var frameBytes = FRAME_BYTES
            // Phones also write tracks of data, with the place and the movement: those stay out.
            val tracks = (0 until source.trackCount).mapNotNull { index ->
                val format = source.getTrackFormat(index)
                val type = format.getString(MediaFormat.KEY_MIME).orEmpty()
                if (!type.startsWith("video/") && !type.startsWith("audio/")) return@mapNotNull null
                if (format.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) {
                    frameBytes = maxOf(frameBytes, format.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE))
                }
                source.selectTrack(index)
                Triple(index, target.addTrack(format), type)
            }
            require(tracks.any { it.third.startsWith("video/") })
            target.setOrientationHint(rotation(from))
            target.start()
            write(source, target, tracks.associate { it.first to it.second }, ByteBuffer.allocateDirect(frameBytes))
            target.stop()
        } finally {
            source.release()
            target.release()
        }
    }

    private fun write(source: MediaExtractor, target: MediaMuxer, tracks: Map<Int, Int>, buffer: ByteBuffer) {
        val frame = MediaCodec.BufferInfo()
        while (true) {
            val size = source.readSampleData(buffer, 0)
            if (size < 0) return
            val isKey = source.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0
            frame.set(0, size, source.sampleTime, if (isKey) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0)
            target.writeSampleData(tracks.getValue(source.sampleTrackIndex), buffer, frame)
            source.advance()
        }
    }

    private fun rotation(video: File): Int {
        val reader = MediaMetadataRetriever()
        return try {
            reader.setDataSource(video.path)
            reader.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_ROTATION)?.toIntOrNull() ?: 0
        } finally {
            reader.release()
        }
    }
}
