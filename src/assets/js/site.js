// Menuja në celular, dritarja e shërbimeve, filtri dhe formulari i kontaktit.
(function () {
  /* ---- Menuja: hap/mbyll, Escape, klik jashtë, mbyllje kur kalon në desktop ---- */
  var btn = document.querySelector('.ls-burger');
  var nav = document.getElementById('ls-nav');
  if (btn && nav) {
    var menu = nav.querySelector('.ls-services-menu');
    var trigger = menu.querySelector('summary');
    var desktop = window.matchMedia('(min-width: 900px)');
    var closeTimer;
    var hovered = false;
    function closeMenu() {
      clearTimeout(closeTimer);
      menu.open = false;
      hovered = false;
    }
    menu.addEventListener('pointerenter', function (e) {
      clearTimeout(closeTimer);
      if (desktop.matches && e.pointerType === 'mouse' && !menu.open) {
        menu.open = true;
        hovered = true;
      }
    });
    trigger.addEventListener('click', function (e) {
      if (hovered && e.detail && menu.open) e.preventDefault();
      hovered = false;
    });
    menu.addEventListener('pointerleave', function (e) {
      if (desktop.matches && e.pointerType === 'mouse') {
        closeTimer = setTimeout(closeMenu, 220);
      }
    });
    document.addEventListener('focusin', function (e) {
      if (!menu.contains(e.target)) closeMenu();
    });
    document.addEventListener('click', function (e) {
      if (!menu.contains(e.target) || e.target.closest('a')) closeMenu();
    });
    desktop.addEventListener('change', closeMenu);
    var label = btn.querySelector('.ls-sr');
    var setNav = function (open) {
      if (!open) closeMenu();
      nav.classList.toggle('is-open', open);
      btn.setAttribute('aria-expanded', String(open));
      if (label) label.textContent = btn.getAttribute(open ? 'data-close' : 'data-open');
    };
    btn.addEventListener('click', function () { setNav(btn.getAttribute('aria-expanded') !== 'true'); });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && menu.open) {
        closeMenu();
        trigger.focus({ preventScroll: true });
        return;
      }
      if (e.key === 'Escape' && nav.classList.contains('is-open')) { setNav(false); btn.focus(); }
    });
    document.addEventListener('click', function (e) {
      if (nav.classList.contains('is-open') && !nav.contains(e.target) && !btn.contains(e.target)) setNav(false);
    });
    nav.addEventListener('click', function (e) { if (e.target.closest('a')) setNav(false); });
    window.matchMedia('(min-width: 900px)').addEventListener('change', function (m) { if (m.matches) setNav(false); });
  }

  /* ---- Filtri i shërbimeve ---- */
  var list = document.querySelector('[data-filterable]');
  var fbtns = document.querySelectorAll('[data-filter]');
  if (list && fbtns.length) {
    fbtns.forEach(function (b) {
      b.addEventListener('click', function () {
        var f = b.getAttribute('data-filter');
        fbtns.forEach(function (x) { x.setAttribute('aria-pressed', String(x === b)); });
        list.querySelectorAll('[data-audience]').forEach(function (li) {
          li.hidden = f !== 'all' && li.getAttribute('data-audience').split(' ').indexOf(f) < 0;
        });
      });
    });
  }

  /* ---- Formulari: kontroll në shfletues; në staging nuk dërgohet asgjë ---- */
  var form = document.querySelector('.ls-form');
  if (form) {
    var selected = new URLSearchParams(location.search).get('service');
    var service = form.elements.namedItem('service');
    if (selected && Array.from(service.options).some(function (option) { return option.value === selected; })) {
      service.value = selected;
    }
    var sq = document.documentElement.lang === 'sq';
    var edit = form.querySelector('[data-edit]');
    var review = form.querySelector('[data-review]');
    var draft = review.querySelector('textarea');
    var status = form.querySelector('.ls-form__status');
    var fields = form.elements;
    function updateService() {
      document.querySelectorAll('[data-guide]').forEach(function (guide) {
        guide.hidden = guide.dataset.guide !== service.value;
      });
      document.querySelector('[data-general]').hidden = !!service.value;
      document.querySelectorAll('.ls-lang, .ls-foot__bottom a[hreflang]').forEach(function (link) {
        link.search = service.value ? '?service=' + encodeURIComponent(service.value) : '';
      });
    }
    updateService();
    service.addEventListener('change', updateService);
    form.querySelector('[type=submit]').disabled = false;
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      var phone = fields.phone.value.trim();
      var email = fields.email.value.trim();
      var invalid = {
        name: !fields.namedItem('name').value.trim(),
        phone: phone ? !/^[+]?[-() 0-9.]+$/.test(phone) || !/^[0-9]{6,15}$/.test(phone.replace(/[^0-9]/g,'')) : !email,
        email: email ? !fields.email.validity.valid : !phone,
        message: !fields.message.value.trim(),
        consent: !fields.consent.checked
      };
      Object.keys(invalid).forEach(function (key) {
        fields.namedItem(key).setAttribute('aria-invalid', String(invalid[key]));
      });
      fields.consent.closest('label').toggleAttribute('data-invalid', invalid.consent);
      var first = edit.querySelector('[aria-invalid="true"]');
      status.classList.toggle('is-error', !!first);
      if (first) {
        status.textContent = (phone && invalid.phone) || (email && invalid.email)
          ? (sq ? 'Kontrolloni formatin e telefonit ose të email-it.' : 'Check your phone number or email format.')
          : form.dataset.msgRequired;
        first.focus();
        return;
      }
      draft.value = Array.from(edit.querySelectorAll('.ls-field')).map(function (label) {
        var input = label.querySelector('input,select,textarea');
        var value = input.tagName === 'SELECT' ? input.selectedOptions[0].text : input.value.trim();
        return value ? label.querySelector('span').textContent.replace(' *','') + ': ' + value : '';
      }).filter(Boolean).join('\n');
      status.textContent = '';
      edit.hidden = true;
      review.hidden = false;
      draft.focus();
    });
    form.querySelector('[data-back]').addEventListener('click', function () {
      review.hidden = true;
      edit.hidden = false;
      status.textContent = '';
      service.focus();
    });
    form.querySelector('[data-copy]').addEventListener('click', async function () {
      try {
        await navigator.clipboard.writeText(draft.value);
        status.textContent = sq ? 'Teksti u kopjua.' : 'Text copied.';
      } catch {
        draft.focus();
        draft.select();
        status.textContent = sq ? 'Zgjidhni komandën Kopjo për tekstin e përzgjedhur.' : 'Use Copy on the selected text.';
      }
    });
  }
})();
