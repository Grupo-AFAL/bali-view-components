import { Controller } from '@hotwired/stimulus'
import { get } from '@rails/request.js'

/*
  Tabs controller
  It adds open and hide content actions to the tabs with active tab property.
  Allows to load content on demand from a given source on tab click.
  Supports keyboard navigation with arrow keys.
*/
export class TabsController extends Controller {
  // `strip`: component.rb#strip_data, present only with `wrap: false`.
  static targets = ['tab', 'tabContent', 'strip']
  // component.rb#translations_json
  static values = { translations: Object }

  connect () {
    this.revealActiveTab()
    if (!this.hasTabTarget) return

    this._loadActiveTabContent()
    this.element.addEventListener('keydown', this.handleKeydown)
  }

  // A row that scrolls sideways can open with the active tab past its edge.
  // `scrollLeft` and not `scrollIntoView`, which would scroll the page as well.
  // `.tab-active` is what Trigger::Component#classes marks the active tab with.
  revealActiveTab () {
    if (!this.hasStripTarget) return

    const strip = this.stripTarget
    const active = strip.querySelector(':scope > .tab-active')
    if (!active || strip.scrollWidth <= strip.clientWidth) return

    const stripBox = strip.getBoundingClientRect()
    const tabBox = active.getBoundingClientRect()
    strip.scrollLeft += tabBox.left - stripBox.left - (strip.clientWidth - tabBox.width) / 2
  }

  disconnect () {
    this.element.removeEventListener('keydown', this.handleKeydown)
    // Cancel any pending request on disconnect
    this.pendingRequest?.abort()
  }

  handleKeydown = (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
    if (!this.tabTargets.includes(event.target)) return

    event.preventDefault()
    const currentIndex = this.tabTargets.indexOf(event.target)
    let newIndex

    switch (event.key) {
      case 'ArrowLeft':
        newIndex = currentIndex > 0 ? currentIndex - 1 : this.tabTargets.length - 1
        break
      case 'ArrowRight':
        newIndex = currentIndex < this.tabTargets.length - 1 ? currentIndex + 1 : 0
        break
      case 'Home':
        newIndex = 0
        break
      case 'End':
        newIndex = this.tabTargets.length - 1
        break
    }

    const newTab = this.tabTargets[newIndex]
    newTab.focus()
    // trigger/component.rb#disable: focused, so its reason is read, but the open panel stays.
    if (newTab.getAttribute('aria-disabled') === 'true') return

    this._hideAllTabs()
    this._openTab({ index: newIndex }, newTab)
  }

  open (event) {
    event.preventDefault()

    this._hideAllTabs()
    this._openTab(event.params, event.currentTarget)
  }

  _hideAllTabs () {
    this.tabContentTargets.forEach(tc => tc.classList.add('hidden'))
    this.tabTargets.forEach(t => {
      t.classList.remove('tab-active')
      t.setAttribute('aria-selected', 'false')
      t.setAttribute('tabindex', '-1')
    })
  }

  _openTab (params, tabElement) {
    const contentDiv = this.tabContentTargets.find(
      t => t.dataset.tabsIndexParam === params.index.toString()
    )

    contentDiv.classList.remove('hidden')
    tabElement.classList.add('tab-active')
    tabElement.setAttribute('aria-selected', 'true')
    tabElement.setAttribute('tabindex', '0')

    this._loadTabContent(tabElement, contentDiv, params)
  }

  _loadActiveTabContent () {
    const activeTab = this.tabTargets.find(t =>
      t.classList.contains('tab-active')
    )
    if (!activeTab) return

    const activeTabContent = this.tabContentTargets.find(
      t => t.dataset.tabsIndexParam === activeTab.dataset.tabsIndexParam
    )

    const src = activeTab.dataset.tabsSrcParam
    const reload = activeTab.dataset.tabsReloadParam

    this._loadTabContent(activeTab, activeTabContent, { src, reload })
  }

  async _loadTabContent (tabElement, tabContentDiv, { src, reload }) {
    if (!src) return

    const contentLoaded = tabElement.dataset.contentLoaded

    if (reload.toString() === 'false' && contentLoaded) return

    // Cancel any pending request to prevent race conditions
    this.pendingRequest?.abort()
    this.pendingRequest = new AbortController()
    const { signal } = this.pendingRequest

    // Show loading spinner
    tabContentDiv.innerHTML = `
      <div class="flex items-center justify-center py-8">
        <span class="loading loading-spinner loading-lg"></span>
      </div>
    `

    try {
      const response = await get(src, { query: { layout: false }, signal })

      // Check if request was aborted before updating DOM
      if (signal.aborted) return

      if (response.ok) {
        const body = await response.text
        // Double-check abort status before updating DOM
        if (signal.aborted) return
        tabContentDiv.innerHTML = body
        tabElement.dataset.contentLoaded = true
      } else {
        this._showLoadFailed(tabContentDiv)
      }
    } catch (error) {
      // Ignore abort errors, they're expected when switching tabs rapidly
      if (error.name === 'AbortError') return
      // A request the network dropped fails like a 500 does, instead of leaving the spinner.
      this._showLoadFailed(tabContentDiv)
    }
  }

  _showLoadFailed (tabContentDiv) {
    const alert = document.createElement('div')
    alert.className = 'alert alert-error'
    alert.setAttribute('role', 'alert')
    const message = document.createElement('span')
    message.textContent = this.translationsValue.load_failed
    alert.append(message)
    tabContentDiv.replaceChildren(alert)
  }
}
