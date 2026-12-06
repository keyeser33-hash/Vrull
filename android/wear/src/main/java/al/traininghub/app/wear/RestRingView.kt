package al.traininghub.app.wear

import android.content.Context
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.RectF
import android.util.AttributeSet
import android.view.View

/** Rrethi i pushimit: vija e mbetur në prush mbi një gjurmë të zbehtë. */
class RestRingView @JvmOverloads constructor(context: Context, attrs: AttributeSet? = null) : View(context, attrs) {
    private val stroke = resources.displayMetrics.density * 6f
    private val track = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = stroke
        color = context.getColor(R.color.watch_track)
    }
    private val arc = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeWidth = stroke
        strokeCap = Paint.Cap.ROUND
        color = context.getColor(R.color.watch_ember)
    }
    private val box = RectF()

    /** 1 = pushimi sapo nisi, 0 = mbaroi. */
    var fraction = 1f
        set(value) {
            if (field != value) {
                field = value
                invalidate()
            }
        }

    override fun onDraw(canvas: Canvas) {
        val half = stroke / 2f
        box.set(half, half, width - half, height - half)
        canvas.drawArc(box, 0f, 360f, false, track)
        if (fraction > 0f) canvas.drawArc(box, -90f, 360f * fraction, false, arc)
    }
}
