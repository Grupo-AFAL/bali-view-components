import { Controller } from '@hotwired/stimulus'

export default class extends Controller {
  static targets = ['field', 'list']

  add () {
    this.listTarget.append(this.fieldTarget.content.cloneNode(true))
  }

  focus (event) {
    event.target.querySelector('.ss-main').focus()
  }
}
