(function () {
  'use strict';

  document.documentElement.classList.add('modern-enhanced');

  function ready(callback) {
    if (document.readyState !== 'loading') {
      callback();
      return;
    }
    document.addEventListener('DOMContentLoaded', callback);
  }

  ready(function () {
    document.body.classList.add('modern-ready');

    var revealNodes = document.querySelectorAll(
      '.sec-title, .default-portfolio-item, .single-featured-item, .service-block, .news-style-two, .sponsors-style-two .image-box, .about-section .inner-box, .sidebar-widget, .contact-section .column'
    );

    revealNodes.forEach(function (node, index) {
      node.classList.add('modern-reveal');
      node.style.transitionDelay = Math.min(index % 6, 5) * 70 + 'ms';
    });

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        });
      }, { threshold: 0.14, rootMargin: '0px 0px -8% 0px' });

      revealNodes.forEach(function (node) {
        observer.observe(node);
      });
    } else {
      revealNodes.forEach(function (node) {
        node.classList.add('is-visible');
      });
    }

    document.querySelectorAll('.single-featured-item .icon-bg, .modern-stat').forEach(function (node) {
      node.classList.add('modern-float');
    });

    document.querySelectorAll('img').forEach(function (image) {
      var applyFallback = function () {
        var holder = image.closest('figure, .image-box, .logo, .logo1');
        image.classList.add('modern-image-missing');
        if (holder) {
          holder.classList.add('modern-image-fallback');
          if (!holder.getAttribute('data-fallback-label')) {
            var title = holder.querySelector('h2, h3') || holder.closest('.inner-box')?.querySelector('h2, h3');
            holder.setAttribute('data-fallback-label', title ? title.textContent.trim() : 'Saniya Tools');
          }
        }
      };

      image.addEventListener('error', applyFallback);
      if (image.complete && image.naturalWidth === 0) {
        applyFallback();
      }
    });

    var currentPage = window.location.pathname.split('/').pop() || 'index.html';
    document.querySelectorAll('.main-menu .navigation > li').forEach(function (item) {
      var link = item.querySelector('a[href]');
      if (!link) {
        return;
      }
      var linkPage = link.getAttribute('href').split('#')[0] || 'index.html';
      var isCurrent = linkPage === currentPage || (currentPage === '' && linkPage === 'index.html');
      item.classList.toggle('current', isCurrent);
      item.classList.toggle('active', isCurrent);
    });

    var header = document.querySelector('.main-header');
    if (header) {
      var applyHeaderState = function () {
        header.classList.toggle('modern-scrolled', window.scrollY > 20);
      };
      applyHeaderState();
      window.addEventListener('scroll', applyHeaderState, { passive: true });
    }
  });
}());
