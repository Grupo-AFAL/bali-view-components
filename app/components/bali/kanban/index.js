import { Controller } from '@hotwired/stimulus'
import { interpolate } from '../../../assets/javascripts/bali/utils/interpolate.js'
import { languageOf } from '../../../assets/javascripts/bali/utils/language.js'
import { columnLabel } from './column_label.js'

const MAX_CARD_LABEL_LENGTH = 60

export class KanbanController extends Controller {
  static targets = ['liveRegion']
  static values = { announcement: String, revertAnnouncement: String, columnLabels: Object }

  // Fires on `bali:sortable-list:end`, which bubbles up from each column's
  // SortableList. A drop moves the DOM and nothing else: focus stays put and no
  // text changes, so this is the only thing a screen reader has to go on. Said
  // before the counts move, so nothing they run into can keep it unsaid.
  moved ({ detail }) {
    const { item, from, to, newIndex } = detail ?? {}
    if (!item || !isColumnList(to)) return

    this.say(interpolate(this.announcementValue, {
      card: this.cardLabel(item),
      column: to.dataset.kanbanColumnTitle || '',
      position: newIndex + 1,
      total: to.children.length
    }))
    this.carry(from, to)
  }

  // Fires on `bali:sortable-list:revert`: the server refused the move, and the
  // card went back to `from` out of `to`, the column it sat in by then. A card
  // that could not go back (its column left the page, or a turbo-stream put
  // another in its place) changed nothing on this board, and whatever replaced
  // it came with its own count.
  reverted ({ detail }) {
    const { item, from, to } = detail ?? {}
    if (!item || !isColumnList(from) || item.parentElement !== from) return

    this.say(interpolate(this.revertAnnouncementValue, {
      card: this.cardLabel(item),
      column: from.dataset.kanbanColumnTitle || ''
    }))
    this.carry(to, from)
  }

  // One card less in `from`, one more in `to`. By difference, never by counting
  // the cards: an app's `count:` may stand for more cards than it rendered, and
  // a recount would bring it down to those.
  carry (from, to) {
    if (from === to) return

    this.addToCount(from, -1)
    this.addToCount(to, 1)
  }

  addToCount (list, change) {
    const badge = countBadgeOf(list)
    if (!badge) return

    // A card a turbo-stream added after the page rendered was never counted:
    // taking it out of a column at 0 leaves 0, not -1.
    const count = Math.max(0, Number(badge.dataset.kanbanCount) + change)
    badge.dataset.kanbanCount = count
    badge.textContent = count
    badge.hidden = count === 0

    const label = columnLabel(this.columnLabels, {
      title: list.dataset.kanbanColumnTitle || '',
      count,
      lang: languageOf(this.element)
    })
    if (label) list.setAttribute('aria-label', label)
  }

  // Stimulus throws on an attribute that holds no JSON object, as a "Translation
  // missing" string once did: left to throw, one badge moved and the other not.
  get columnLabels () {
    try {
      return this.columnLabelsValue
    } catch {
      return {}
    }
  }

  // Writing the same string twice is not a change, and a live region only
  // announces changes — dropping a card back where it came from would go
  // silent. Clearing first makes every sentence a change.
  say (message) {
    if (!this.hasLiveRegionTarget) return

    this.liveRegionTarget.textContent = ''
    window.requestAnimationFrame(() => {
      this.liveRegionTarget.textContent = message
    })
  }

  cardLabel (item) {
    if (item.dataset.kanbanCardLabel) return item.dataset.kanbanCardLabel

    const text = item.textContent.replace(/\s+/g, ' ').trim()
    return text.length > MAX_CARD_LABEL_LENGTH
      ? `${text.slice(0, MAX_CARD_LABEL_LENGTH)}…`
      : text
  }
}

// A column's list of cards, and not any other list whose moves bubble up here,
// such as a checklist inside a card: those name no column and count nothing.
function isColumnList (list) {
  return list?.classList?.contains('kanban-column-list') ?? false
}

// The count in the header of the column `list` holds the cards of: the first
// in the column, as the header comes before the cards.
function countBadgeOf (list) {
  if (!isColumnList(list)) return null
  return list.closest('.kanban-column')?.querySelector('[data-kanban-count]') ?? null
}
