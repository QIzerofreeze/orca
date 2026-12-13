import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'

const SCROLL_LOAD_MORE_MARGIN_PX = 120

export function ProjectlessLoadMore({
  remaining,
  renderedCount,
  onLoadMore
}: {
  remaining: number
  renderedCount: number
  onLoadMore: () => void
}) {
  const t = useTranslate()
  const ref = useRef<HTMLButtonElement>(null)
  const triggered = useRef(false)
  const loadMoreRef = useRef(onLoadMore)
  useEffect(() => {
    loadMoreRef.current = onLoadMore
  }, [onLoadMore])

  useEffect(() => {
    triggered.current = false
    const node = ref.current
    if (!node) {
      return
    }
    const viewport = node.closest<HTMLElement>('[data-sidebar-content-viewport]')
    const fire = () => {
      if (triggered.current) {
        return
      }
      triggered.current = true
      loadMoreRef.current()
    }
    const checkNearBottom = (marginPx: number) => {
      const nodeRect = node.getBoundingClientRect()
      if (nodeRect.height <= 0) {
        return
      }
      const viewportBottom = viewport
        ? (() => {
            const vpRect = viewport.getBoundingClientRect()
            return vpRect.height > 0 ? vpRect.bottom : null
          })()
        : window.innerHeight
      if (viewportBottom !== null && nodeRect.top <= viewportBottom + marginPx) {
        fire()
      }
    }
    const onScroll = () => checkNearBottom(SCROLL_LOAD_MORE_MARGIN_PX)
    // Zero rootMargin keeps batch 2 idle until scrolled, while still filling tall viewports.
    const observer =
      typeof IntersectionObserver === 'function'
        ? new IntersectionObserver(
            (entries) => {
              if (
                entries.some((entry) => entry.isIntersecting && entry.boundingClientRect.height > 0)
              ) {
                fire()
              }
            },
            { root: viewport, rootMargin: '0px' }
          )
        : null
    observer?.observe(node)
    viewport?.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      observer?.disconnect()
      viewport?.removeEventListener('scroll', onScroll)
    }
  }, [renderedCount])

  return (
    <Button
      ref={ref}
      type="button"
      variant="ghost-muted-inset"
      size="toolbar"
      data-projectless-load-more=""
      onClick={onLoadMore}
      className="w-full"
    >
      {t('projectlessChat.loadMore', 'Show more ({{count}} more)', { count: remaining })}
    </Button>
  )
}
