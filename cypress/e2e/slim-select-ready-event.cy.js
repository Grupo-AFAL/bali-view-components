// #1612 — `connect()` awaits the import of slim-select, so `.ss-main` is not there in the turn the
// select goes into the page, and a host that wants to focus it had nothing to wait on. This is
// the example in docs/guides/form-builder.md, run as written there.
describe('SlimSelect ready event', () => {
  beforeEach(() => {
    cy.visit('/bali/form/slim_select/default')
    cy.get('.ss-main').should('exist')
  })

  it('lets a host focus a select it inserts, once it has its widget', () => {
    cy.window().then(win => {
      let Controller = win.Stimulus.controllers[0].constructor
      while (Object.getPrototypeOf(Controller) !== win.Function.prototype) {
        Controller = Object.getPrototypeOf(Controller)
      }
      win.Stimulus.register('rule', class extends Controller {
        static targets = ['field', 'list']

        add () {
          this.listTarget.append(this.fieldTarget.content.cloneNode(true))
        }

        focus (event) {
          event.target.querySelector('.ss-main').focus()
        }
      })

      win.document.body.insertAdjacentHTML('beforeend', `
        <div id="rule" data-controller="rule">
          <template data-rule-target="field">
            <div data-action="bali:slim-select:ready->rule#focus:once">
              <div data-controller="slim-select">
                <select data-slim-select-target="select" aria-label="Group">
                  <option value="1">Finance</option>
                  <option value="2">Operations</option>
                </select>
              </div>
            </div>
          </template>
          <div data-rule-target="list"></div>
        </div>`)
    })

    cy.get('#rule').should($rule => {
      const win = $rule[0].ownerDocument.defaultView
      expect(win.Stimulus.getControllerForElementAndIdentifier($rule[0], 'rule')).to.not.equal(null)
    }).then($rule => {
      const win = $rule[0].ownerDocument.defaultView
      win.Stimulus.getControllerForElementAndIdentifier($rule[0], 'rule').add()
      // The turn the host inserts it in: nothing to focus yet.
      expect($rule[0].querySelector('.ss-main')).to.equal(null)
    })

    cy.get('#rule .ss-main').should('exist')
    cy.focused().should('have.class', 'ss-main').and($main => {
      expect($main[0].closest('#rule')).to.not.equal(null)
    })
  })
})
