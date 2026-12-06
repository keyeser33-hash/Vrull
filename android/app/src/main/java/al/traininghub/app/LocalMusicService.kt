package al.traininghub.app

import android.content.Intent
import android.net.Uri
import androidx.media3.common.MediaItem
import com.google.common.util.concurrent.Futures
import com.google.common.util.concurrent.ListenableFuture
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.Player
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService

/**
 * Luajtësi i "Muzikës sime" (V137, SPEC §0.3p): ExoPlayer me një MediaSession të Media3. `MediaSessionService` jep vetë
 * njoftimin e medias (me kontrollet) dhe kontrollet në ekranin e kyçur, dhe e mban shërbimin në plan të parë sa luan.
 * Fokusi i zërit: kur nis një app tjetër, Vrulli ndalet; kur hiqen kufjet, ndalet (`setHandleAudioBecomingNoisy`).
 * Plugin-i (`LocalMusicPlugin`) e komandon me një `MediaController`; ky shërbim nuk di asgjë për JS-in.
 */
class LocalMusicService : MediaSessionService() {

    private var session: MediaSession? = null

    override fun onCreate() {
        super.onCreate()
        val attributes = AudioAttributes.Builder()
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .setUsage(C.USAGE_MEDIA)
            .build()
        val player = ExoPlayer.Builder(this)
            .setAudioAttributes(attributes, true)
            .setHandleAudioBecomingNoisy(true)
            // Muzika vazhdon me ekran të fikur: CPU-ja nuk bie në gjumë gjatë luajtjes (skedarë lokalë).
            .setWakeMode(C.WAKE_MODE_LOCAL)
            .build()
        // Lista luhet në rreth: pas të fundit kthehet te e para.
        player.repeatMode = Player.REPEAT_MODE_ALL
        // MediaController-i nuk ia dërgon sesionit URI-në e këngës (`localConfiguration` hiqet gjatë kalimit): pa këtë
        // callback, setMediaItems mbetej pa këngë. URI-ja vjen te `mediaId` (dhe te `requestMetadata.mediaUri`).
        session = MediaSession.Builder(this, player)
            .setCallback(object : MediaSession.Callback {
                override fun onAddMediaItems(
                    mediaSession: MediaSession,
                    controller: MediaSession.ControllerInfo,
                    mediaItems: MutableList<MediaItem>,
                ): ListenableFuture<MutableList<MediaItem>> = Futures.immediateFuture(
                    mediaItems.map { item ->
                        item.buildUpon().setUri(item.requestMetadata.mediaUri ?: Uri.parse(item.mediaId)).build()
                    }.toMutableList(),
                )
            })
            .build()
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = session

    /** App-i u mbyll nga lista e fundit: nëse nuk luan, shërbimi mbyllet; nëse luan, vazhdon (njoftimi mbetet). */
    override fun onTaskRemoved(rootIntent: Intent?) {
        val player = session?.player
        if (player == null || !player.playWhenReady || player.mediaItemCount == 0) stopSelf()
    }

    override fun onDestroy() {
        session?.let {
            it.player.release()
            it.release()
        }
        session = null
        super.onDestroy()
    }
}
