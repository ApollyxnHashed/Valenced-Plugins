@file:JvmName("SearchHighlighter")

package com.axonyum.searchhighlighter

import android.content.res.Resources
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.os.Handler
import android.os.Looper
import android.text.Layout
import android.text.Spannable
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.TextPaint
import android.text.TextUtils
import android.text.style.CharacterStyle
import android.text.style.LineBackgroundSpan
import android.text.style.MetricAffectingSpan
import android.util.Log
import android.widget.TextView
import app.valenced.plugins.plugin
import app.valenced.xposed.api.registerNativeMethod
import de.robv.android.xposed.XC_MethodHook
import de.robv.android.xposed.XposedBridge
import java.lang.ref.WeakReference
import java.lang.reflect.Method
import java.util.Collections
import java.util.WeakHashMap

// Must match MARK_START and MARK_END in js/marking.ts.
private const val MARK_START = "\u2063\u2062"
private const val MARK_END = "\u2063\u2064"
private const val MARK_PREFIX = '\u2063'
private const val MARK_LENGTH = 2

private const val DRAWEE_TEXT_VIEW = "com.facebook.drawee.span.SimpleDraweeSpanTextView"

// Same shape family as Discord's own mention pills.
private const val CORNER_RADIUS_DP = 4f
private const val HORIZONTAL_PADDING_DP = 2f
private const val VERTICAL_PADDING_DP = 0.5f

/** Marks the spans added here, so that nothing else is ever removed. */
private interface SearchHighlightSpan

/** Draws a rounded pill behind the highlighted part of every line it covers. */
private class PillSpan(private val highlighter: Highlighter, view: TextView) :
    LineBackgroundSpan, SearchHighlightSpan {
    var view = WeakReference(view)

    private val fill = Paint(Paint.ANTI_ALIAS_FLAG)
    private val rect = RectF()
    private val metrics = TextPaint()

    override fun drawBackground(
        canvas: Canvas,
        paint: Paint,
        left: Int,
        right: Int,
        top: Int,
        baseline: Int,
        bottom: Int,
        text: CharSequence,
        start: Int,
        end: Int,
        lineNumber: Int,
    ) {
        // A drawing error must never take the whole screen down.
        try {
            val spanned = text as? Spanned ?: return
            var from = maxOf(spanned.getSpanStart(this), start)
            var to = minOf(spanned.getSpanEnd(this), end)
            while (from < to && text[from].isWhitespace()) from++
            while (to > from && text[to - 1].isWhitespace()) to--
            if (from >= to) return

            val layout = view.get()?.layout?.takeIf {
                lineNumber < it.lineCount &&
                    it.getLineStart(lineNumber) == start &&
                    it.text.length == text.length
            }

            val startX: Float
            val endX: Float
            if (layout != null) {
                val ellipsized = layout.getEllipsisCount(lineNumber) > 0
                val hiddenFrom = start + layout.getEllipsisStart(lineNumber)
                if (ellipsized && from >= hiddenFrom) return

                startX = layout.getPrimaryHorizontal(from)
                // The offset after the last character of a line belongs to the next line.
                val reachesEdge = to >= layout.visibleLineEnd(lineNumber) ||
                    (ellipsized && to > hiddenFrom)
                endX = when {
                    !reachesEdge -> layout.getPrimaryHorizontal(to)
                    layout.getParagraphDirection(lineNumber) > 0 -> layout.getLineRight(lineNumber)
                    else -> layout.getLineLeft(lineNumber)
                }
            } else {
                startX = left + paint.measureText(text, start, from)
                endX = startX + paint.measureText(text, from, to)
            }

            // Font size at the highlight, which headings and subtext change.
            metrics.set(paint)
            spanned.getSpans(from, from + 1, MetricAffectingSpan::class.java)
                .forEach { it.updateMeasureState(metrics) }
            val font = metrics.fontMetrics

            val density = Resources.getSystem().displayMetrics.density
            val padX = HORIZONTAL_PADDING_DP * density
            val padY = VERTICAL_PADDING_DP * density

            // Kept inside the text area, which TextView clips to.
            rect.set(
                maxOf(minOf(startX, endX) - padX, left.toFloat()),
                maxOf(baseline + font.ascent - padY, top.toFloat()),
                minOf(maxOf(startX, endX) + padX, right.toFloat()),
                minOf(baseline + font.descent + padY, bottom.toFloat()),
            )
            if (rect.isEmpty) return

            // Read while drawing, so a theme change applies on the next frame.
            fill.color = highlighter.color
            val radius = CORNER_RADIUS_DP * density
            canvas.drawRoundRect(rect, radius, radius, fill)
        } catch (error: Throwable) {
            Log.e("SearchHighlighter", "Could not draw a highlight", error)
        }
    }
}

/** Tints opaque text backgrounds, such as inline code, which would otherwise hide the pill. */
private class TintSpan(private val highlighter: Highlighter) : CharacterStyle(), SearchHighlightSpan {
    override fun updateDrawState(paint: TextPaint) {
        // Blending never makes a background more transparent, so hidden text stays hidden.
        if (paint.bgColor != 0) paint.bgColor = blend(highlighter.color, paint.bgColor)
    }
}

/** Draws [top] over [bottom] (both ARGB). */
private fun blend(top: Int, bottom: Int): Int {
    val topAlpha = Color.alpha(top) / 255f
    val bottomAlpha = Color.alpha(bottom) / 255f * (1 - topAlpha)
    val alpha = topAlpha + bottomAlpha
    if (alpha <= 0f) return 0
    fun channel(a: Int, b: Int) = ((a * topAlpha + b * bottomAlpha) / alpha + 0.5f).toInt()
    return Color.argb(
        (alpha * 255 + 0.5f).toInt(),
        channel(Color.red(top), Color.red(bottom)),
        channel(Color.green(top), Color.green(bottom)),
        channel(Color.blue(top), Color.blue(bottom)),
    )
}

/** The end of a line, without its trailing whitespace. */
private fun Layout.visibleLineEnd(line: Int): Int {
    val start = getLineStart(line)
    var end = getLineEnd(line)
    while (end > start && text[end - 1].isWhitespace()) end--
    return end
}

private class Highlighter {
    private val unhooks = mutableListOf<XC_MethodHook.Unhook>()
    private val views: MutableMap<TextView, Boolean> = Collections.synchronizedMap(WeakHashMap())

    @Volatile
    var color = 0

    @Volatile
    var active = false
        private set

    // Nothing needs rebinding before the first highlight, which spares every other text.
    @Volatile
    private var highlighted = false

    fun start(classLoader: ClassLoader) {
        // Every TextView text update goes through this framework method.
        hook(
            TextView::class.java.getDeclaredMethod(
                "setText",
                CharSequence::class.java,
                TextView.BufferType::class.java,
            ),
        ) { param ->
            val highlighted = highlight(param.thisObject as TextView, param.args[0] as? CharSequence)
            if (highlighted != null) {
                param.args[0] = highlighted
                param.args[1] = TextView.BufferType.SPANNABLE
            }
        }
        active = true

        // Discord's chat text view. Handled before it attaches its inline images.
        try {
            val textView = classLoader.loadClass(DRAWEE_TEXT_VIEW)
            textView.declaredMethods
                .filter { it.name == "setDraweeSpanStringBuilder" && it.parameterTypes.size == 1 }
                .forEach { method ->
                    hook(method) { param ->
                        val text = param.args[0] as? SpannableStringBuilder
                        if (text != null) highlight(param.thisObject as TextView, text)
                    }
                }
        } catch (error: Throwable) {
            Log.w("SearchHighlighter", "Chat text view hook unavailable", error)
        }
    }

    private fun hook(method: Method, before: (XC_MethodHook.MethodHookParam) -> Unit) {
        unhooks += XposedBridge.hookMethod(
            method,
            object : XC_MethodHook() {
                override fun beforeHookedMethod(param: MethodHookParam) {
                    try {
                        before(param)
                    } catch (error: Throwable) {
                        Log.e("SearchHighlighter", "Could not highlight a text", error)
                    }
                }
            },
        )
    }

    /** Returns the text to display, or null when [text] has no markers. */
    private fun highlight(view: TextView, text: CharSequence?): SpannableStringBuilder? {
        if (text == null) return null
        if (TextUtils.indexOf(text, MARK_PREFIX) < 0) {
            rebind(view, text)
            return null
        }
        var content = text.toString()
        if (!content.contains(MARK_START) && !content.contains(MARK_END)) {
            rebind(view, text)
            return null
        }

        // A SpannableStringBuilder is edited in place to keep its exact class.
        val result = text as? SpannableStringBuilder ?: SpannableStringBuilder(text)
        val ranges = mutableListOf<IntArray>()
        var open = -1
        var from = 0

        while (true) {
            val start = content.indexOf(MARK_START, from)
            val end = content.indexOf(MARK_END, from)
            if (start < 0 && end < 0) break
            val isStart = start >= 0 && (end < 0 || start < end)
            val at = if (isStart) start else end

            result.delete(at, at + MARK_LENGTH)
            content = result.toString()
            from = at

            if (isStart) {
                open = at
            } else {
                // A missing start or end means Discord split the text between two views.
                ranges += intArrayOf(if (open < 0) 0 else open, at)
                open = -1
            }
        }
        if (open >= 0) ranges += intArrayOf(open, result.length)

        for ((start, end) in ranges) {
            if (end > start) {
                for (span in listOf(PillSpan(this, view), TintSpan(this))) {
                    result.setSpan(span, start, end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
                }
            }
        }
        views[view] = true
        highlighted = true
        return result
    }

    /** An already highlighted text can be shown again, possibly by another view. */
    private fun rebind(view: TextView, text: CharSequence) {
        if (!highlighted || text !is Spanned) return
        val pills = text.getSpans(0, text.length, PillSpan::class.java)
        if (pills.isEmpty()) return
        pills.forEach { if (it.view.get() !== view) it.view = WeakReference(view) }
        views[view] = true
    }

    /** Redraws the highlighted texts, after the color changed. */
    fun refresh() {
        val touched = synchronized(views) { views.keys.toList() }
        Handler(Looper.getMainLooper()).post { touched.forEach { it.invalidate() } }
    }

    fun stop() {
        active = false
        unhooks.forEach { it.unhook() }
        unhooks.clear()

        val touched = synchronized(views) { views.keys.toList() }
        views.clear()
        Handler(Looper.getMainLooper()).post { touched.forEach(::clear) }
    }

    private fun clear(view: TextView) {
        val text = view.text as? Spanned ?: return
        val spans = text.getSpans(0, text.length, SearchHighlightSpan::class.java)
        if (spans.isEmpty()) return

        if (text is Spannable) {
            spans.forEach { text.removeSpan(it) }
        } else {
            val copy = SpannableStringBuilder(text)
            spans.forEach { copy.removeSpan(it) }
            view.text = copy
        }
        view.invalidate()
    }
}

private var highlighter: Highlighter? = null

@Suppress("UNUSED")
val searchHighlighter = plugin {
    start {
        val current = Highlighter()
        highlighter = current
        current.start(classLoader)

        registerNativeMethod("axonyum.search-highlighter.configure") { args ->
            // Looked up on each call so a restarted plugin never uses a stopped instance.
            val running = highlighter
            val color = (args.getOrNull(0) as? Number)?.toInt()
            if (running == null || color == null) {
                false
            } else {
                running.color = color
                running.refresh()
                running.active
            }
        }
    }

    stop {
        highlighter?.stop()
        highlighter = null
    }
}
