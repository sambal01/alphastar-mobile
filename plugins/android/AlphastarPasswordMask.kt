// This display transformation leaves the real Editable, selection and native
// password input type intact. Only the explicit eye button reveals the value.
private object AlphastarPasswordMask {
  private val mask = object : android.text.method.PasswordTransformationMethod() {
    override fun getTransformation(source: CharSequence, view: android.view.View): CharSequence =
      MaskedText(source)

    // Do not create Android's temporary last-character visibility spans.
    override fun onTextChanged(s: CharSequence, start: Int, before: Int, count: Int) = Unit
  }

  private class MaskedText(private val source: CharSequence) : CharSequence {
    override val length: Int get() = source.length

    override fun get(index: Int): Char {
      if (index < 0 || index >= length) throw IndexOutOfBoundsException()
      return '\u2022'
    }

    override fun subSequence(startIndex: Int, endIndex: Int): CharSequence {
      if (startIndex < 0 || endIndex > length || startIndex > endIndex) {
        throw IndexOutOfBoundsException()
      }
      return "\u2022".repeat(endIndex - startIndex)
    }

    override fun toString(): String = "\u2022".repeat(length)
  }

  fun install(root: android.view.View) {
    val observer = root.viewTreeObserver
    val listener = android.view.ViewTreeObserver.OnPreDrawListener {
      // React Native can replace the transformation when the eye is toggled.
      // Apply before drawing, including on autofill and first mount, so no
      // frame displays a newly typed character while secure entry is enabled.
      !applyTo(root)
    }
    observer.addOnPreDrawListener(listener)
    root.addOnAttachStateChangeListener(object : android.view.View.OnAttachStateChangeListener {
      override fun onViewAttachedToWindow(view: android.view.View) = Unit
      override fun onViewDetachedFromWindow(view: android.view.View) {
        if (observer.isAlive) observer.removeOnPreDrawListener(listener)
        if (view.viewTreeObserver.isAlive) view.viewTreeObserver.removeOnPreDrawListener(listener)
        view.removeOnAttachStateChangeListener(this)
      }
    })
  }

  private fun applyTo(view: android.view.View): Boolean {
    var changed = false
    if (view is android.widget.EditText &&
        view.getTag(com.facebook.react.R.id.view_tag_native_id) == "alphastar-password" &&
        view.transformationMethod is android.text.method.PasswordTransformationMethod &&
        view.transformationMethod !== mask) {
      val start = view.selectionStart
      val end = view.selectionEnd
      view.transformationMethod = mask
      if (start >= 0 && end >= 0) {
        view.setSelection(start.coerceAtMost(view.length()), end.coerceAtMost(view.length()))
      }
      changed = true
    }
    if (view is android.view.ViewGroup) {
      for (index in 0 until view.childCount) {
        if (applyTo(view.getChildAt(index))) changed = true
      }
    }
    return changed
  }
}
