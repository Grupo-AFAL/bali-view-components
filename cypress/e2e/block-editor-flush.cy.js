// The hidden input is written 500ms after the last keystroke, and right away by `flush()`:
// on every submit of the surrounding form, and when a host that sends the form over fetch
// calls it itself (#1651). A flush that writes the value the input already holds raises no
// `input`, or a host that saves on `input` saves after every save, forever (#1648).
//
// The admin movie form: a real <form> around `block_editor_group`.
const form = () => `${new URL(Cypress.config('baseUrl')).origin}/admin/movies/new`

const editor = () => cy.get('.block-editor-component .bn-editor[contenteditable="true"]')
const output = () => cy.get('.block-editor-component input[data-block-editor-target="output"]')
const controllerOf = $editor => {
  const element = $editor[0].closest('[data-controller~="block-editor"]')
  return element.ownerDocument.defaultView.Stimulus.getControllerForElementAndIdentifier(element, 'block-editor')
}

// The `submit` event itself, not `requestSubmit()`: the form's empty required fields would
// stop that before the event. The editor's capture-phase flush runs; the listener added here
// keeps Turbo from sending the form.
const submitWithoutSending = formElement => {
  formElement.addEventListener('submit', event => event.preventDefault(), { once: true })
  formElement.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))
}

const countInputs = formElement => {
  const counter = { inputs: 0 }
  formElement.addEventListener('input', () => { counter.inputs += 1 })
  return counter
}

describe('BlockEditor: writing the hidden input', () => {
  beforeEach(() => {
    cy.viewport(1280, 900)
    cy.visit(form())
    editor().should('exist')
  })

  it('flush() writes what was just typed, before the debounce does', () => {
    editor().type('Typed just now', { delay: 0 })

    editor().then(($editor) => {
      const input = $editor[0].closest('.block-editor-component').querySelector('input[data-block-editor-target="output"]')
      const counter = countInputs(input.form)
      expect(input.value, 'the debounce has not written yet').not.to.include('Typed just now')

      controllerOf($editor).flush()

      expect(input.value, 'written on return').to.include('Typed just now')
      expect(counter.inputs, 'one input, raised before flush() returns').to.equal(1)
    })
  })

  it('a submit with nothing new to write raises no input', () => {
    editor().type('Saved words', { delay: 0 })
    output().should($output => expect($output.val()).to.include('Saved words'))

    output().then(($output) => {
      const counter = countInputs($output[0].form)

      submitWithoutSending($output[0].form)
      submitWithoutSending($output[0].form)

      expect(counter.inputs).to.equal(0)
    })
  })

  it('a submit inside the debounce writes the new words and raises input once', () => {
    editor().type('Sent at once', { delay: 0 })

    output().then(($output) => {
      const counter = countInputs($output[0].form)
      expect($output.val(), 'the debounce has not written yet').not.to.include('Sent at once')

      submitWithoutSending($output[0].form)

      expect($output.val()).to.include('Sent at once')
      expect(counter.inputs).to.equal(1)
    })
  })
})
