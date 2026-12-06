package al.traininghub.app

import android.content.ComponentName
import android.content.Intent
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.util.Log
import android.os.Handler
import android.os.Looper
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import androidx.activity.result.ActivityResult
import androidx.core.content.ContextCompat
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.common.util.concurrent.ListenableFuture
import org.json.JSONObject
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Ura me luajtësin e Vrullit (V137; src/music-local/types.ts, me të njëjtat metoda). Skedarët zgjidhen me Storage Access
 * Framework (ACTION_OPEN_DOCUMENT me llojet audio, të shumëfishtë, ose ACTION_OPEN_DOCUMENT_TREE me skedarët audio brenda dosjes
 * pa nëndosje) dhe mbahen me `takePersistableUriPermission`, pa lejen e skedarëve. Luan `LocalMusicService` (Media3); ky
 * plugin e komandon me një `MediaController` (`SessionToken` + `buildAsync`), gjithmonë nga fija kryesore. Ngjarja `state`
 * niset sa herë ndryshon luajtësi; një skedar që nuk hapet raportohet me `missingUri` dhe radha vazhdon me tjetrin.
 * Pranon edhe `file://` brenda dosjes së app-it (prova e Android-it), pa leje të qëndrueshme.
 */
@CapacitorPlugin(name = "LocalMusic")
class LocalMusicPlugin : Plugin() {

    private val main = Handler(Looper.getMainLooper())
    private var future: ListenableFuture<MediaController>? = null
    private var controller: MediaController? = null

    // Leximi i etiketave (MediaMetadataRetriever) është i ngadaltë: bëhet jashtë fijes kryesore, një skedar në herë.
    private val io: ExecutorService = Executors.newSingleThreadExecutor()

    // Gabimet radhazi të një skedari që nuk hapet: kur arrijnë sa kishte radha, luajtësi ndalet (pa cikël pa fund).
    private var errorStreak = 0
    private var streakLimit = 0

    private val listener = object : Player.Listener {
        override fun onEvents(player: Player, events: Player.Events) {
            if (player.isPlaying) errorStreak = 0
            notifyListeners("state", describe(player, null))
        }

        override fun onPlayerError(error: PlaybackException) {
            val player = controller ?: return
            // Skedari nuk hapet (u fshi, u zhvendos, leja u hoq): JS-i e shënon "Nuk gjendet", elementi del nga radha
            // dhe vazhdon tjetri. Kur radha mbetet bosh, ose të gjithë skedarët dështuan radhazi, luajtësi ndalet.
            val uri = player.currentMediaItem?.mediaId
            Log.w("LocalMusic", "Skedari nuk luhet: ${error.errorCodeName}", error)
            val wasPlaying = player.playWhenReady
            if (errorStreak == 0) streakLimit = player.mediaItemCount
            errorStreak++
            notifyListeners("state", describe(player, uri))
            if (player.currentMediaItemIndex in 0 until player.mediaItemCount) {
                player.removeMediaItem(player.currentMediaItemIndex)
            }
            if (player.mediaItemCount == 0 || errorStreak >= streakLimit) {
                errorStreak = 0
                player.stop()
                player.clearMediaItems()
                notifyListeners("state", describe(player, null))
                return
            }
            player.prepare()
            // Pauza e përdoruesit respektohet: prepare() nuk nis luajtjen kur `playWhenReady` është false.
            if (wasPlaying) player.play()
        }
    }

    override fun handleOnDestroy() {
        io.shutdown()
        main.post {
            future?.let { MediaController.releaseFuture(it) }
            future = null
            controller = null
        }
    }

    // --- Zgjedhja e skedarëve ---

    @PluginMethod
    fun pickFiles(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "audio/*"
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
        }
        startActivityForResult(call, intent, "pickFilesResult")
    }

    @PluginMethod
    fun pickFolder(call: PluginCall) {
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).apply {
            addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION or
                    Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION or
                    Intent.FLAG_GRANT_PREFIX_URI_PERMISSION
            )
        }
        startActivityForResult(call, intent, "pickFolderResult")
    }

    @ActivityCallback
    private fun pickFilesResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val data = result.data
        val uris = ArrayList<Uri>()
        if (result.resultCode == android.app.Activity.RESULT_OK && data != null) {
            val clip = data.clipData
            if (clip != null) {
                for (i in 0 until clip.itemCount) uris.add(clip.getItemAt(i).uri)
            } else {
                data.data?.let { uris.add(it) }
            }
        }
        io.execute {
            val tracks = JSArray()
            for (uri in uris) {
                tracks.put(describeFile(uri, persist(uri)))
            }
            resolveTracks(call, tracks, null)
        }
    }

    @ActivityCallback
    private fun pickFolderResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val tree = result.data?.data
        if (result.resultCode != android.app.Activity.RESULT_OK || tree == null) {
            resolveTracks(call, JSArray(), null)
            return
        }
        io.execute {
            // Leja e dosjes mbulon skedarët brenda saj; vetëm dosja mbahet (kufiri i lejeve të qëndrueshme).
            val granted = persist(tree)
            val tracks = JSArray()
            for (uri in audioIn(tree)) tracks.put(describeFile(uri, granted))
            resolveTracks(call, tracks, tree.toString())
        }
    }

    private fun resolveTracks(call: PluginCall, tracks: JSArray, folder: String?) {
        val result = JSObject()
        result.put("tracks", tracks)
        // URI-ja e dosjes (leja e pemës), kur zgjidhet dosje.
        if (folder != null) result.put("folder", folder)
        call.resolve(result)
    }

    /** Merr lejen e qëndrueshme; false kur ofruesi nuk e jep (skedari vjen me `missing: true`). `file://` nuk ka nevojë. */
    private fun persist(uri: Uri): Boolean {
        if (uri.scheme != "content") return true
        return try {
            context.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            true
        } catch (e: SecurityException) {
            false
        }
    }

    /** Skedarët audio drejtpërdrejt brenda dosjes (pa nëndosje), sipas emrit. */
    private fun audioIn(tree: Uri): List<Uri> {
        val found = ArrayList<Pair<String, Uri>>()
        val parent = DocumentsContract.buildChildDocumentsUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
        val columns = arrayOf(
            DocumentsContract.Document.COLUMN_DOCUMENT_ID,
            DocumentsContract.Document.COLUMN_MIME_TYPE,
            DocumentsContract.Document.COLUMN_DISPLAY_NAME
        )
        try {
            context.contentResolver.query(parent, columns, null, null, null)?.use { cursor ->
                while (cursor.moveToNext()) {
                    val mime = cursor.getString(1) ?: continue
                    if (!mime.startsWith("audio/")) continue
                    found.add(Pair(cursor.getString(2) ?: "", DocumentsContract.buildDocumentUriUsingTree(tree, cursor.getString(0))))
                }
            }
        } catch (e: Exception) {
            // Dosja nuk lexohet: asnjë këngë.
        }
        return found.sortedBy { it.first.lowercase() }.map { it.second }
    }

    /** { uri, title, artist, durationMs } nga etiketat; pa titull, emri i skedarit pa prapashtesë. */
    private fun describeFile(uri: Uri, granted: Boolean): JSObject {
        var title: String? = null
        var artist: String? = null
        var duration: Long? = null
        val retriever = MediaMetadataRetriever()
        try {
            retriever.setDataSource(context, uri)
            title = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE)
            artist = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST)
            duration = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)?.toLongOrNull()
        } catch (e: Exception) {
            // Etiketat nuk lexohen: mjafton emri i skedarit.
        } finally {
            retriever.release()
        }
        val track = JSObject()
        track.put("uri", uri.toString())
        track.put("title", if (title.isNullOrBlank()) fileName(uri) else title)
        track.put("artist", if (artist.isNullOrBlank()) JSONObject.NULL else artist)
        track.put("durationMs", if (duration != null && duration > 0) duration else JSONObject.NULL)
        if (!granted) track.put("missing", true)
        return track
    }

    private fun fileName(uri: Uri): String {
        var name: String? = null
        if (uri.scheme == "content") {
            try {
                context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                    if (cursor.moveToFirst()) name = cursor.getString(0)
                }
            } catch (e: Exception) {
                // Pa emër nga ofruesi: del nga shtegu.
            }
        }
        val raw = name ?: uri.lastPathSegment ?: uri.toString()
        val base = raw.substringAfterLast('/')
        val dot = base.lastIndexOf('.')
        return if (dot > 0) base.substring(0, dot) else base
    }

    // --- Radha dhe kontrollet ---

    @PluginMethod
    fun setQueue(call: PluginCall) {
        val tracks = call.getArray("tracks")
        if (tracks == null || tracks.length() == 0) {
            call.reject("Mungojnë këngët", "INVALID")
            return
        }
        val items = ArrayList<MediaItem>()
        for (i in 0 until tracks.length()) {
            val track = tracks.getJSONObject(i)
            val uri = track.optString("uri")
            if (uri.isEmpty()) continue
            val metadata = MediaMetadata.Builder()
                .setTitle(track.optString("title"))
                .setArtist(if (track.isNull("artist")) null else track.optString("artist"))
                .build()
            items.add(MediaItem.Builder().setMediaId(uri).setUri(Uri.parse(uri)).setRequestMetadata(MediaItem.RequestMetadata.Builder().setMediaUri(Uri.parse(uri)).build()).setMediaMetadata(metadata).build())
        }
        if (items.isEmpty()) {
            call.reject("Mungojnë këngët", "INVALID")
            return
        }
        val index = call.data.optInt("index", 0).coerceIn(0, items.size - 1)
        val positionMs = call.data.optLong("positionMs", 0L)
        val play = call.data.optBoolean("play", true)
        withController(call) { player ->
            player.setMediaItems(items, index, positionMs)
            player.prepare()
            if (play) player.play() else player.pause()
        }
    }

    @PluginMethod
    fun play(call: PluginCall) = withController(call) { it.play() }

    @PluginMethod
    fun pause(call: PluginCall) = withController(call) { it.pause() }

    @PluginMethod
    fun next(call: PluginCall) = withController(call) { it.seekToNextMediaItem() }

    @PluginMethod
    fun previous(call: PluginCall) = withController(call) { it.seekToPrevious() }

    @PluginMethod
    fun seekTo(call: PluginCall) {
        val positionMs = call.data.optLong("positionMs", 0L)
        withController(call) { it.seekTo(positionMs) }
    }

    @PluginMethod
    fun skipTo(call: PluginCall) {
        val index = call.data.optInt("index", -1)
        withController(call) { player ->
            if (index in 0 until player.mediaItemCount) {
                player.seekTo(index, 0L)
                player.play()
            }
        }
    }

    @PluginMethod
    fun setShuffle(call: PluginCall) {
        val on = call.data.optBoolean("on", false)
        withController(call) { it.shuffleModeEnabled = on }
    }

    /** Ndal dhe pastron radhën; njoftimi ikën. */
    @PluginMethod
    fun stop(call: PluginCall) {
        withController(call) { player ->
            player.stop()
            player.clearMediaItems()
            notifyListeners("state", describe(player, null))
        }
    }

    @PluginMethod
    fun getState(call: PluginCall) {
        main.post {
            connect(call) { player ->
                val state = describe(player, null)
                // Pas rinisjes së WebView-së radha ndërtohet përsëri nga këtu.
                val queue = JSArray()
                for (i in 0 until player.mediaItemCount) {
                    val item = player.getMediaItemAt(i)
                    val entry = JSObject()
                    entry.put("uri", item.mediaId)
                    entry.put("title", item.mediaMetadata.title?.toString() ?: JSONObject.NULL)
                    entry.put("artist", item.mediaMetadata.artist?.toString() ?: JSONObject.NULL)
                    queue.put(entry)
                }
                state.put("queue", queue)
                call.resolve(state)
            }
        }
    }

    /** Skedarët që nuk hapen më (u fshinë ose u hoqi leja): { missing: [uri] }. */
    @PluginMethod
    fun checkFiles(call: PluginCall) {
        val uris = call.getArray("uris")
        val missing = JSArray()
        if (uris != null) {
            for (i in 0 until uris.length()) {
                val uri = uris.optString(i)
                try {
                    context.contentResolver.openFileDescriptor(Uri.parse(uri), "r")?.use { }
                        ?: missing.put(uri)
                } catch (e: Exception) {
                    missing.put(uri)
                }
            }
        }
        val result = JSObject()
        result.put("missing", missing)
        call.resolve(result)
    }

    /** Liron lejet e qëndrueshme të skedarëve të hequr; ato që s'janë lejet e veta (skedarët e dosjes) kapërcehen. */
    @PluginMethod
    fun releaseFiles(call: PluginCall) {
        val uris = call.getArray("uris")
        if (uris != null) {
            for (i in 0 until uris.length()) {
                try {
                    context.contentResolver.releasePersistableUriPermission(Uri.parse(uris.optString(i)), Intent.FLAG_GRANT_READ_URI_PERMISSION)
                } catch (e: Exception) {
                    // Nuk kishte leje të qëndrueshme për këtë lidhje.
                }
            }
        }
        call.resolve()
    }

    /** Liron çdo leje të qëndrueshme të app-it (skedarët dhe dosjet): fshirja e llogarisë. */
    @PluginMethod
    fun releaseAll(call: PluginCall) {
        for (permission in context.contentResolver.persistedUriPermissions) {
            try {
                context.contentResolver.releasePersistableUriPermission(permission.uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
            } catch (e: Exception) {
                // Leja ishte hequr tashmë.
            }
        }
        call.resolve()
    }

    // --- Lidhja me shërbimin ---

    /** Ekzekuton `block` në fijen kryesore me kontrollorin e lidhur, pastaj zgjidh thirrjen. */
    private fun withController(call: PluginCall, block: (MediaController) -> Unit) {
        main.post {
            connect(call) { player ->
                try {
                    block(player)
                    call.resolve()
                } catch (e: Exception) {
                    call.reject(e.message ?: "Luajtësi dështoi", "ERROR")
                }
            }
        }
    }

    private fun connect(call: PluginCall, use: (MediaController) -> Unit) {
        val current = controller
        if (current != null && current.isConnected) {
            use(current)
            return
        }
        val pending = future ?: run {
            val token = SessionToken(context, ComponentName(context, LocalMusicService::class.java))
            MediaController.Builder(context, token)
                .setListener(object : MediaController.Listener {
                    override fun onDisconnected(controller: MediaController) {
                        // Shërbimi u mbyll: lidhja rindërtohet në thirrjen tjetër.
                        main.post {
                            this@LocalMusicPlugin.controller = null
                            this@LocalMusicPlugin.future = null
                        }
                    }
                })
                .buildAsync()
                .also { future = it }
        }
        pending.addListener({
            try {
                val connected = pending.get()
                if (controller !== connected) {
                    controller = connected
                    connected.addListener(listener)
                }
                use(connected)
            } catch (e: Exception) {
                future = null
                call.reject("Luajtësi nuk u lidh", "NO_SERVICE")
            }
        }, ContextCompat.getMainExecutor(context))
    }

    /** Gjendja e luajtësit në formën e ngjarjes `state`; `missingUri` kur skedari aktual nuk hapet. */
    private fun describe(player: Player, missingUri: String?): JSObject {
        val state = JSObject()
        val item = player.currentMediaItem
        val status = when {
            item == null || player.mediaItemCount == 0 -> "none"
            player.playbackState == Player.STATE_ENDED -> "stopped"
            player.playbackState == Player.STATE_BUFFERING && player.playWhenReady -> "buffering"
            player.isPlaying -> "playing"
            else -> "paused"
        }
        state.put("status", status)
        state.put("index", player.currentMediaItemIndex.coerceAtLeast(0))
        state.put("uri", item?.mediaId ?: JSONObject.NULL)
        state.put("title", item?.mediaMetadata?.title?.toString() ?: JSONObject.NULL)
        state.put("artist", item?.mediaMetadata?.artist?.toString() ?: JSONObject.NULL)
        val duration = player.duration
        state.put("durationMs", if (duration > 0) duration else JSONObject.NULL)
        state.put("positionMs", player.currentPosition.coerceAtLeast(0L))
        state.put("positionAt", System.currentTimeMillis())
        state.put("shuffle", player.shuffleModeEnabled)
        if (missingUri != null) state.put("missingUri", missingUri)
        return state
    }
}
