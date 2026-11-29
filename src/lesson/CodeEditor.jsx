import { javascript } from '@codemirror/lang-javascript'
import { python } from '@codemirror/lang-python'
import { basicSetup, EditorView } from 'codemirror'
import { useEffect, useRef } from 'react'

// A code editor with colors and line numbers. `value` sets the starting text.
export default function CodeEditor({ language, value, onChange }) {
  const hostRef = useRef(null)
  const viewRef = useRef(null)
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  useEffect(() => {
    const view = new EditorView({
      doc: value,
      parent: hostRef.current,
      extensions: [
        basicSetup,
        language === 'python' ? python() : javascript(),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) onChangeRef.current(update.state.doc.toString())
        }),
      ],
    })
    viewRef.current = view
    return () => view.destroy()
    // Recreate the editor only when the language changes, not on every keystroke.
  }, [language])

  // If the text is replaced from outside (e.g. a reset), show it.
  useEffect(() => {
    const view = viewRef.current
    if (view && view.state.doc.toString() !== value) {
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: value } })
    }
  }, [value])

  return <div className="code-editor" ref={hostRef} aria-label="Code editor" />
}
