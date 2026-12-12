# frozen_string_literal: true

module Bali
  module Breadcrumb
    class Preview < ApplicationViewComponentPreview
      # @param show_icons toggle
      def default(show_icons: false)
        render Bali::Breadcrumb::Component.new do |c|
          c.with_item(name: 'Home', href: '/home', icon: show_icons ? 'home' : nil)
          c.with_item(name: 'Section', href: '/home/section', icon: show_icons ? 'store' : nil)
          c.with_item(name: 'Current Page', icon: show_icons ? 'camera' : nil)
        end
      end

      # A level with no page of its own has no `href`: it reads as text, and only the last crumb
      # is the current page.
      def unlinked_level
        render Bali::Breadcrumb::Component.new do |c|
          c.with_item(name: 'Settings', icon: 'settings')
          c.with_item(name: 'Warehouses', icon: 'warehouse')
        end
      end

      # Three linked levels above the current page, the trail of an admin record. Wider than a
      # 390px screen, where the current page is the part that stays in view and the cut edge
      # fades out.
      def three_levels
        render Bali::Breadcrumb::Component.new do |c|
          c.with_item(name: 'Applications', href: '/applications')
          c.with_item(name: 'Centinela', href: '/applications/centinela')
          c.with_item(name: 'Users', href: '/applications/centinela/users')
          c.with_item(name: 'Ana García López')
        end
      end

      # A record's name in the middle of the trail. A crumb wider than 40% of the screen (20rem from
      # 800px up) ends in «…» instead of pushing the crumbs before it out of the box; the whole name
      # stays in the page and in the crumb's `title`. The current page is not capped.
      #
      # @param name text
      def long_crumb(name: 'Budget 2027 for Finance and the Office of the Chief Operations Officer')
        render Bali::Breadcrumb::Component.new do |c|
          c.with_item(name: 'Budgets', href: '/budgets')
          c.with_item(name: name, href: '/budgets/2027')
          c.with_item(name: 'Review')
        end
      end
    end
  end
end
