// The hour (src/data/hours.ts). Runs before the first picture is asked for, so
// Home fetches one photograph, the one taken nearest the visitor's own minute.
// Without script the photograph in the markup stays, and says its own minute.
(function () {
  window.setHour = function (doc) {
    var img = doc.getElementById('hour-img');
    if (!img || img.dataset.set) return;
    var hours = JSON.parse(img.dataset.hours), d = new Date(), now = d.getHours() * 60 + d.getMinutes();
    var far = function (h) { var x = Math.abs(h.at - now); return Math.min(x, 1440 - x); };
    var h = hours.reduce(function (a, b) { return far(b) < far(a) ? b : a; });
    var first = [].map.call(img.closest('picture').children, function (e) { return [e, e.getAttribute('srcset'), e.getAttribute('src')]; }), alt = img.alt, said, lost = false;
    img.dataset.set = h.photo;
    // If it does not arrive, the photograph in the markup stands in.
    img.addEventListener('error', function () {
      lost = true;
      first.forEach(function (f) { if (f[1]) f[0].setAttribute('srcset', f[1]); if (f[2]) f[0].setAttribute('src', f[2]); });
      img.alt = alt;
      var a = doc.getElementById('hour');
      if (a && said) { a.textContent = said[0]; a.setAttribute('href', said[1]); }
    }, { once: true });
    img.closest('picture').querySelectorAll('source').forEach(function (s) {
      var ext = s.type === 'image/avif' ? 'avif' : 'webp', seen = {};
      if (s.media) { s.srcset = '/images/photography/portrait/' + h.photo + '.' + ext + ' ' + h.pw + 'w'; return; }
      s.srcset = ['thumb', 'mid', 'gallery', 'hero'].map(function (t, i) { return [t, h.w[i]]; })
        .filter(function (p) { return seen[p[1]] ? false : (seen[p[1]] = true); })
        .map(function (p) { return '/images/photography/' + p[0] + '/' + h.file + '.' + ext + ' ' + p[1] + 'w'; }).join(', ');
    });
    img.src = '/images/photography/hero/' + h.file + '.webp';
    img.alt = h.alt;
    var write = function () {
      var a = doc.getElementById('hour');
      if (!a || lost) return;
      said = [a.textContent, a.getAttribute('href')];
      a.textContent = h.say;
      a.setAttribute('href', '/photography/' + h.photo + '/');
    };
    // The name of the hour is further down the page than this script.
    if (doc.getElementById('hour')) write(); else doc.addEventListener('DOMContentLoaded', write);
  };
  window.setHour(document);
})();
