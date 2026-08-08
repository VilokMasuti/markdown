"use client"
import { CopyCheck, CopyIcon, Upload } from 'lucide-react'
import { useRef, useState } from 'react'


import ReactMarkdown from 'react-markdown'
import rehypeHighlight from 'rehype-highlight'
import remarkGfm from 'remark-gfm'

const sampleMarkdown = `# Distributed Rate Limiting

> **Status:** Draft v2.3 · **Owner:** Platform Infrastructure

This document evaluates three candidate approaches for **distributed rate limiting** across our edge fleet. The recommendation is a **sliding-window counter** backed by Redis, with local token buckets as a degradation path.

## Key findings

- Centralized Redis adds **~1.8 ms p50** latency but is exact.
- Gossip counting is *eventually* consistent, with overshoot up to 22%.
- ~~Sticky routing~~ was rejected because it conflicts with zero-downtime deploys.

\`estimate = 31 + (84 × 0.7) = 89.8\`

| Approach | Accuracy | p50 latency |
|:--|:--:|--:|
| Centralized Redis | Exact | 1.8 ms |
| Gossip counting | ±22% | 0.1 ms |
| Sticky routing | Exact | 0.1 ms |

## Redis implementation

\`\`\`javascript
function allow(clientId, cost = 1) {
  const bucket = buckets.get(clientId) ?? new TokenBucket({
    capacity: 100,
    refillPerSecond: 10,
  })

  if (bucket.tokens < cost) return { allowed: false }
  bucket.tokens -= cost
  return { allowed: true, remaining: Math.floor(bucket.tokens) }
}
\`\`\`

The whole operation must be atomic, so it runs as a Lua script. See the [Redis documentation](https://redis.io/docs/latest/develop/interact/programmability/eval-intro/) for implementation details.`

const CLIPBOARD_STYLE_PROPS = [
  "color",
  "backgroundColor",
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "lineHeight",
  "textDecoration",
  "whiteSpace",
  "padding",
  "margin",
  "border",
  "borderLeft",
  "borderBottom",
  "borderRadius",
  "borderCollapse",
  "display",
  "width",
  "textAlign",
  "overflow",
]


const MarkDownRender = () => {

  const [markdown, setMarkdown] = useState('')
  const [fileName, setFileName] = useState('')
  const [fileSize, setFileSize] = useState(0)
  const [isDragging, setIsDragging] = useState(false)
  const [copyState, setCopyState] = useState('idle')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const inputRef = useRef(null)

  const contentRef = useRef(null)


  function formatBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  }

  // Estimate reading time from word count to give users a quick sense of document length.
  function getDocumentStats(markdown) {
    const words = markdown.trim() ? markdown.trim().split(/\s+/).length : 0
    const minutes = Math.max(1, Math.ceil(words / 220))
    return `${words.toLocaleString()} words · ${minutes} min read`
  }



  // Read one Markdown file File-loading functions — Job 1, getting the file in and adding the defense against malformed input[wrong file type, too large, etc.]

  const loadfile = async (file) => {
    if (!file) return
    setError('')
    setMessage('')

    //  defense
    if (!/\.(md|markdown)$/i.test(file.name)) {
      setError('Invalid file type. choose a Markdown file with a .md or .markdown extension.')
      return
    }

    try {
      const contents = await file.text()
      setMarkdown(contents)
      setFileName(file.name)
      setFileSize(file.size)
      setCopyState('idle')
      setMessage(`"${file.name}"-The file is rendered successfully`)

    } catch (error) {
      setError('An error occurred while loading the file.')
    } finally {
      if (inputRef.current) inputRef.current.value = ''
    }
  }






  //  handleDrop  It's just a second doorway into loadFile. So, if the user drags and drops a file onto the page, we can call loadFile with the dropped file.  The handleDrop function is responsible for handling the drop event, preventing the default behavior, and calling loadFile with the dropped file.
  const handleDrop = (event) => {
    event.preventDefault()
    setIsDragging(false)
    loadfile(event.dataTransfer.files?.[0])
  }






  // Clipboard functions For the copy button, we can use the Clipboard API to copy the rendered Markdown content to the clipboard.[If it didn't exist: in a browser/context where the modern API is unavailable, the Copy button would just silently fail with no way to recover.]

  const fallbackCopy = (text) => {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.left = '-9999px'
    textarea.style.top = '0'
    document.body.appendChild(textarea)
    textarea.focus()
    textarea.select()
    textarea.setSelectionRange(0, textarea.value.length)
    const copied = document.execCommand('copy')
    textarea.remove()
    return copied

  }







  // selectDocumentText Why: this function is responsible for selecting the entire content of the rendered Markdown. It creates a range that encompasses the contents of the contentRef element and adds it to the current selection. This allows users to easily copy the entire rendered Markdown content with a single action. can't write to the clipboard (browser blocked it entirely via permissions), the app can't force a copy — so instead it highlights everything and tells the user "press Ctrl+C yourself.

  const selectDocumentText = () => {
    if (!contentRef.current) return
    const selection = window.getSelection()
    const range = document.createRange()
    range.selectNodeContents(contentRef.current)
    selection?.removeAllRanges()
    selection?.addRange(range)
  }








  // why does this function need to exist at all???  rendered markdown looks styled because of Tailwind classes like font-bold. Those classes are meaningless without  page's stylesheet attached. Copy the raw HTML and paste it into Word Word has never seen your stylesheet, so font-bold means nothing to it, and all formatting vanishes. The fix: bake the actual visual style directly onto each element as style="color: black; font-weight: 700...", because inline styles travel with the HTML — no external file needed.

  // simple words

  // If this function didn't exist:  copy raw HTML with only Tailwind class names attached. It'd look perfect on site and completely unstyled the moment it's pasted into Word or docs

  const getInlinedHtml = (root) => {
    const clone = root.cloneNode(true)
    const originals = root.querySelectorAll('*')
    const clones = clone.querySelectorAll('*')

    clones.forEach((el, i) => {
      const original = originals[i]
      const computed = window.getComputedStyle(original)


      const insideCodeBlock = original.closest('pre') !== null

      const inline = CLIPBOARD_STYLE_PROPS
        .map((prop) => {
          const kebab = prop.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())
          let value = computed[prop]

          // Force paper-safe text color for regular prose, since we can't
          // guarantee the destination has a dark background to sit on.
          if (prop === 'color' && !insideCodeBlock) {
            value = '#1a1a1a'
          }

          return `${kebab}: ${value}`
        })
        .join('; ')
      el.setAttribute('style', inline)
    })

    return clone.innerHTML
  }




  // the final boss  copyToClipboard function is responsible for copying the rendered Markdown content to the clipboard. It first checks if the Clipboard API is available and attempts to use it. If the Clipboard API is not available, it falls back to a manual copy method using a textarea element. The function also handles success and error states, providing feedback to the user.

  const copyContent = async () => {
    if (!contentRef.current || !markdown) return
    setError('')

    const html = getInlinedHtml(contentRef.current)
    const plainText = contentRef.current.innerText || contentRef.current.textContent || markdown

    try {
      // Prefer ClipboardItem when available so paste targets can choose the richest supported representation.
      if (navigator.clipboard?.write && typeof ClipboardItem !== 'undefined') {
        const clipboardData = {
          'text/html': new Blob([html], { type: 'text/html' }),
          'text/plain': new Blob([plainText], { type: 'text/plain' }),
          'text/markdown': new Blob([markdown], { type: 'text/markdown' }),
        }
        try {
          await navigator.clipboard.write([new ClipboardItem(clipboardData)])
        } catch {
          // Some browsers reject the optional Markdown MIME type, so retry with broadly supported formats.
          delete clipboardData['text/markdown']
          await navigator.clipboard.write([new ClipboardItem(clipboardData)])
        }
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(plainText)
      } else if (!fallbackCopy(plainText)) {
        throw new Error('Clipboard unavailable')
      }

      setCopyState('copied')
      setMessage('Document copied to your clipboard.')
      window.setTimeout(() => setCopyState('idle'), 1800)
    } catch {
      // A preview iframe may block clipboard permission; leave the user a usable fallback.
      selectDocumentText()
      setError('Clipboard access is blocked. The document is selected—press Ctrl/Cmd+C to copy it.')
    }
  }






  // Return to the upload state without retaining document data after the user closes the reader.
  const clearDocument = () => {
    setMarkdown('')
    setFileName('')
    setFileSize(0)
    setCopyState('idle')
    setMessage('')
    setError('')
  }

  // Provide local document so the rendering experience can be inspected without a file upload.
  const loadSample = () => {
    setMarkdown(sampleMarkdown)
    setFileName('rate-limiting-design.md')
    setFileSize(new Blob([sampleMarkdown]).size)
    setCopyState('idle')
    setError('')
    setMessage('Sample document rendered.')
  }



  return (
    <main className="min-h-[100dvh] bg-[#050505] px-4 py-6 text-foreground sm:px-8 sm:py-12">
      <div className="mx-auto max-w-5xl">
        <header className="mb-16 flex items-center justify-between gap-6 px-1">
          <div className="min-w-0  flex">
            <img className={`h-10 w-auto shrink-0 sm:block sm:h-10 `}
              src="/whitelogo.gif"
              alt='Logos'

              aria-hidden="true" />

            <div className=' flex-col'>
              <h1 className="truncate hidden sm:block text-sm font-semibold tracking-tight text-foreground sm:text-base">Markdown viewer</h1>
              <p className="hidden text-xs text-muted-foreground sm:block">A focused reading space for technical documents</p>
            </div>

          </div>
          <div className={` flex shrink-0 items-center gap-2`}>
            <input
              ref={inputRef}
              type="file"
              accept=".md,.markdown,text/markdown,text/plain"
              className="sr-only"
              onChange={(event) => loadfile(event.target.files?.[0])}
            />
            <button type="button" onClick={() => inputRef.current?.click()} className={`group ${markdown ? " " : ""}  inline-flex h-10 items-center gap-2 rounded-md border  border-dashed bg-transparent px-2 text-sm font-medium text-foreground transition-[background-color,transform] duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer`}>
              <span><Upload /></span>
            </button>
            {markdown && (
              <button type="button" onClick={copyContent} className="   inline-flex h-10 items-center gap-2  border  border-dashed bg-transparent px-2 text-sm font-medium text-foreground transition-[background-color,transform] duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-accent active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer ">
                <span>{copyState === 'copied' ? <CopyCheck height={19} className=' ' /> : <CopyIcon height={19} />}</span>
              </button>
            )}
          </div>
        </header>
        <div className="min-h-7 px-1 pt-3 text-xs" aria-live="polite" role="status">
          {isDragging && markdown && <span className="text-muted-foreground">Drop to replace the current document</span>}
          {message && !isDragging && <span className=" font-mono  mx-auto text-xs text-neutral-500">{message}</span>}
          {error && <span className="text-destructive">{error}</span>}
        </div>
        <section
          className={`overflow-hidden  border duration-1000 [border-image:linear-gradient(180deg,transparent,#2a2a2a_20%,#2a2a2a_80%,transparent)_1]  border  bg-[#0b0b0b] p-2 ${isDragging ? 'border-white/40 ring-4 ring-white/10' : ''}`}
          onDragOver={(event) => { event.preventDefault(); setIsDragging(true) }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
        >
          {markdown ? (
            <>
              <div className="flex items-center justify-between gap-4 border-b border-white/10  px-5 py-4 text-white sm:px-8 ">
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium font-mono uppercase text-white">{fileName || 'Untitled markdown'}</p>
                  <p className="mt-0.5 text-[11px] text-white/50">{fileSize ? `${formatBytes(fileSize)} · ` : ''}{getDocumentStats(markdown)}</p>
                </div>
                <button type="button" onClick={clearDocument} aria-label="Close document" className="rounded-md px-2 py-1 text-xs text-white/60 transition-[background-color,color,transform] duration-700 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-white/10 hover:text-white active:scale-[0.98] focus-visible:outline-none   cursor-pointer focus-visible:ring-2 focus-visible:ring-ring border">
                  Close
                </button>
              </div>
              <article ref={contentRef} className="markdown-body mx-auto max-w-3xl px-6 py-12 sm:px-14 sm:py-20">
                <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>{markdown}</ReactMarkdown>
              </article>
            </>
          ) : (
            <div
              role="button"
              tabIndex={0}
              onClick={() => inputRef.current?.click()}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') inputRef.current?.click()
              }}
              className="group/drop relative  border-2 duration-1000 [border-image:linear-gradient(180deg,transparent,#2a2a2a_20%,#2a2a2a_80%,transparent)_1]  flex min-h-[470px] w-full flex-col items-center   border-dashed  justify-center overflow-hidden   bg-[#000000] px-6 text-center"
            >
              <div className="mb-8 flex size-16 items-center justify-center ">
                <img className="h-full w-ful"
                  src="/logos.gif"
                  alt='Logo'

                  aria-hidden="true" />
              </div>
              <div>
                <p className="text-base font-medium tracking-[-0.01em]  font-sans">Drop a Markdown file here</p>
                <p className="mt-2 text-sm text-muted-foreground">or click anywhere to browse from your computer</p>
              </div>
              <span className="mt-7  border  border-dashed  px-3 py-1.5 text-xs text-muted-foreground">.md and .markdown files</span>
              <button
                type="button"
                onClick={(event) => { event.stopPropagation(); loadSample() }}
                className="mt-8 rounded-md px-3 py-2 text-sm font-medium text-foreground transition-[background-color,transform] duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] hover:bg-white/10 active:scale-[0.98]  border focus-visible:outline-none  cursor-pointer focus-visible:ring-2 focus-visible:ring-ring"
              >
                Try a sample document
              </button>
            </div>
          )}
        </section>


      </div>
    </main>
  )
}

export default MarkDownRender
