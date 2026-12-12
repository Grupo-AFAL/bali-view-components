# frozen_string_literal: true

module Bali
  # A button that submits a form of its own from inside another form. HTML has no nested
  # forms: the parser drops the inner `<form>` start tag, and the inner `</form>` closes the
  # outer form early (#1473). So the button renders on its own and names its form with the
  # `form` attribute, and the form waits in a `<template>`, the one place the parser keeps a
  # nested form, until the `detached-form` controller (`delete_link/index.js`) places it before
  # the outer form when the button is pressed.
  #
  # Shared by Bali::DeleteLink and Bali::Button, both with `in_form: true`.
  module DetachedForm
    private

    # Turbo reads `data-turbo` off the submitter's ancestors too, and this button sits in the
    # outer form: an outer `data-turbo="false"`, usual on an upload form, would send the
    # request without Turbo, and so without the confirm.
    def detached_button_options(options)
      options = prepend_controller(detach_data(options), "detached-form")
      options[:data][:turbo] = true unless options[:data].key?(:turbo)
      options = prepend_action(options, "detached-form#placeForm")
      { type: :submit, form: detached_form_id }.merge(options.except(:type, :form))
    end

    def detached_form(url, fields: nil, **form_options)
      form = form_tag(url, **form_options, id: detached_form_id, hidden: true) { fields }
      tag.template(form, data: { detached_form_target: "template" })
    end

    # `delete-link-form-…` for a DeleteLink, `button-form-…` for a Button.
    def detached_form_id
      @detached_form_id ||= "#{self.class.module_parent.name.demodulize.underscore.dasherize}-form-#{SecureRandom.hex(4)}"
    end
  end
end
