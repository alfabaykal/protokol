import { useEffect, useRef, type KeyboardEventHandler, type Ref } from 'react'
import type { Span } from '../../../shared/contract'

interface Props {
  id: string
  value: string
  onChange(value: string): void
  onKeyDown: KeyboardEventHandler<HTMLTextAreaElement>
  textareaRef: Ref<HTMLTextAreaElement>
  invalid: boolean
  describedBy: string
  placeholder: string
  /** Фраза, которую сейчас нужно показать в тексте: источник задачи, на которую смотрит пользователь. */
  highlight: Span | null
}

/**
 * Поле с текстом встречи, в котором можно подсветить фразу. Обычное поле ввода так не умеет,
 * поэтому под прозрачным полем лежит копия текста с отметкой. Обе растут по содержимому и
 * прокручиваются общим контейнером, так что отметка всегда точно под своими словами.
 */
export function TranscriptField({ id, value, onChange, onKeyDown, textareaRef, invalid, describedBy, placeholder, highlight }: Props) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const markRef = useRef<HTMLElement>(null)

  // Подсвеченная фраза может быть далеко за краем поля: подводим её к середине.
  useEffect(() => {
    const scroller = scrollRef.current
    const mark = markRef.current
    if (!highlight || !scroller || !mark) return
    const top = mark.offsetTop - (scroller.clientHeight - mark.offsetHeight) / 2
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    scroller.scrollTo({ top: Math.max(0, top), behavior: reduced ? 'auto' : 'smooth' })
  }, [highlight])

  const text = 'p-4 leading-6 whitespace-pre-wrap [overflow-wrap:anywhere] [grid-area:1/1]'

  return (
    <div
      ref={scrollRef}
      className={`mt-2 min-h-[38dvh] flex-1 overflow-y-auto lg:flex-[1_1_7rem] rounded-xl border bg-field focus-within:border-accent focus-within:outline-2 focus-within:outline-offset-0 focus-within:outline-accent lg:min-h-28 ${invalid ? 'border-danger' : 'border-line'}`}
    >
      <div className="relative grid min-h-full">
        <div aria-hidden className={`${text} pointer-events-none text-transparent`}>
          {highlight ? (
            <>
              {value.slice(0, highlight.start)}
              <mark ref={markRef} className="quote-mark">
                {value.slice(highlight.start, highlight.end)}
              </mark>
              {value.slice(highlight.end)}
            </>
          ) : (
            value
          )}
          {/* Пустая последняя строка иначе не получает высоты. */}
          {'\n'}
        </div>
        <textarea
          id={id}
          ref={textareaRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={onKeyDown}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          placeholder={placeholder}
          spellCheck={false}
          className={`${text} resize-none overflow-hidden bg-transparent outline-none placeholder:text-muted/80`}
        />
      </div>
    </div>
  )
}
