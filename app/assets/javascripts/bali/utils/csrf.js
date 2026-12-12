// Rails' default param name, for a page where forgery protection is off and `csrf_meta_tags` renders nothing.
export const csrfParam = () => document.querySelector('meta[name="csrf-param"]')?.content ?? 'authenticity_token'
export const csrfToken = () => document.querySelector('meta[name="csrf-token"]')?.content
