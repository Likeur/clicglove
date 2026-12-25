// Les curseurs sont ceux de l'extension : cursor.js en est une copie, faite par scripts/site.mjs.
{
  const { BOX, tip, art, spark } = ClicgloveCursor;
  const $ = (id) => document.getElementById(id);
  const root = document.documentElement;

  function picture(kind, width) {
    const canvas = document.createElement('canvas');
    const source = kind === 'spark' ? spark : art(kind);
    canvas.width = source.width;
    canvas.height = source.height;
    canvas.getContext('2d').drawImage(source, 0, 0);
    if (width) canvas.style.width = `${width}px`;
    return canvas;
  }

  /** Forme en curseur CSS : le navigateur la déplace lui-même, donc sans retard. */
  function css(kind, fallback) {
    const width = 62;
    const scale = width / BOX.width;
    const canvas = document.createElement('canvas');
    canvas.width = width * 2;
    canvas.height = Math.round(BOX.height * scale) * 2;
    canvas.getContext('2d').drawImage(art(kind), 0, 0, canvas.width, canvas.height);
    const [x, y] = tip(kind).map((v) => Math.round(v * scale));
    const value = `image-set(url("${canvas.toDataURL()}") 2x) ${x} ${y}, ${fallback}`;
    return CSS.supports('cursor', value) ? value : fallback;
  }
  if (matchMedia('(hover:hover)').matches) {
    root.style.setProperty('--arrow', css('arrow', 'auto'));
    root.style.setProperty('--link', css('link', 'pointer'));
    root.style.setProperty('--text', css('text', 'text'));
  }
  for (const item of document.querySelectorAll('#shapes li')) {
    item.prepend(picture(item.dataset.kind));
    item.addEventListener('pointerenter', () => { item.style.cursor ||= css(item.dataset.kind, 'auto'); });
  }
  document.querySelector('.glove').append(picture('link'));

  // Bulle caméra.
  const look = () => {
    for (const name of ['layout', 'shape', 'corner']) $('frame').dataset[name] = document.querySelector(`[name=${name}]:checked`).value;
    for (const field of document.querySelectorAll('.only')) field.disabled = $('frame').dataset.layout !== 'bubble';
  };
  document.querySelector('.camera').addEventListener('change', look);
  look();

  // Vidéo : muette au départ, sinon le navigateur refuse de la lancer seule. Le son la reprend au début.
  const [film, roll, sound] = ['film', 'roll', 'sound'].map($);
  let rolling = true;
  const start = () => film.play().catch(() => {});
  for (const type of ['play', 'pause']) film.addEventListener(type, () => { roll.textContent = film.paused ? roll.dataset.play : roll.dataset.pause; });
  film.addEventListener('volumechange', () => { sound.textContent = film.muted ? sound.dataset.on : sound.dataset.off; });
  roll.addEventListener('click', () => { rolling = film.paused; if (rolling) start(); else film.pause(); });
  sound.addEventListener('click', () => {
    film.muted = !film.muted;
    if (film.muted) return;
    film.currentTime = 0;
    rolling = true;
    start();
  });
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) film.pause();
    else if (rolling) start();
  }, { threshold: 0.2 }).observe(film);

  // Animations : seulement des transformations et de l'opacité, que le navigateur calcule sans remettre en page.
  if (!matchMedia('(prefers-reduced-motion:reduce)').matches) {
    // Apparition : ce qui est sous l'écran attend d'y entrer. Sans script, tout est déjà là.
    const arrive = new IntersectionObserver((entries) => {
      entries.filter((entry) => entry.isIntersecting).forEach(({ target }, index) => {
        arrive.unobserve(target);
        target.style.transitionDelay = `${Math.min(index, 12) * 55}ms`;
        target.classList.replace('wait', 'come');
        target.addEventListener('transitionend', function done(event) {
          if (event.target !== target || event.propertyName !== 'translate') return;
          target.removeEventListener('transitionend', done);
          target.classList.remove('come');
          target.style.transitionDelay = '';
        });
      });
    }, { rootMargin: '0px 0px -10% 0px' });
    for (const item of document.querySelectorAll('main section:not(.hero) :is(.say > *, .demo, .three li, #shapes li, #frame, .privacy p, .install h2, .install h3, .install ol li, .install ul li)')) {
      if (item.closest('li') !== item && item.closest('li')) continue;
      if (item.getBoundingClientRect().top < innerHeight) continue;
      item.classList.add('wait');
      arrive.observe(item);
    }

    // Clic : les mêmes éclats que dans les vidéos.
    addEventListener('pointerdown', ({ clientX, clientY }) => {
      const burst = picture('spark', 70);
      burst.className = 'burst';
      burst.style.left = `${clientX - 35}px`;
      burst.style.top = `${clientY - 35}px`;
      document.body.append(burst);
      burst.animate([{ scale: 0.5, opacity: 1 }, { scale: 1.3, opacity: 0 }], { duration: 420, easing: 'cubic-bezier(.2,.7,.3,1)' }).finished.finally(() => burst.remove());
    });

    if (matchMedia('(hover:hover)').matches) {
      /** Au plus un calcul par image affichée, quel que soit le rythme de la souris. */
      const track = (area, move, leave) => {
        let last = null;
        area.addEventListener('pointermove', (event) => {
          if (!last) requestAnimationFrame(() => { if (last) move(last); last = null; });
          last = event;
        });
        area.addEventListener('pointerleave', () => { last = null; leave(); });
      };

      // Le bouton est attiré par la souris.
      const button = document.querySelector('.button');
      track(button, ({ clientX, clientY }) => {
        const box = button.parentElement.getBoundingClientRect();
        const [x, y] = [clientX - box.left - button.offsetWidth / 2, clientY - box.top - button.offsetHeight / 2];
        button.style.translate = `${x * 0.14}px ${y * 0.3}px`;
      }, () => { button.style.translate = ''; });

      // La vidéo se penche vers elle.
      const hero = document.querySelector('.hero');
      track(hero, ({ clientX, clientY }) => {
        const box = hero.getBoundingClientRect();
        const [x, y] = [(clientX - box.left) / box.width - 0.5, (clientY - box.top) / box.height - 0.5];
        film.style.transform = `perspective(1100px) rotateY(${x * 7}deg) rotateX(${y * -6}deg)`;
      }, () => { film.style.transform = ''; });

      // Les curseurs voisins gonflent à son approche.
      const shapes = $('shapes');
      const drawings = [...shapes.querySelectorAll('canvas')];
      track(shapes, ({ clientX, clientY }) => {
        const places = drawings.map((drawing) => drawing.parentElement.getBoundingClientRect());
        drawings.forEach((drawing, index) => {
          const { left, top, width, height } = places[index];
          const near = Math.max(0, 1 - Math.hypot(clientX - left - width / 2, clientY - top - height / 2) / 190);
          drawing.style.scale = 1 + 0.32 * near;
        });
      }, () => { for (const drawing of drawings) drawing.style.scale = ''; });

      // Le grand gant se tourne vers la souris, en pivotant sur son poignet.
      const install = document.querySelector('.install');
      const glove = document.querySelector('.glove canvas');
      track(install, ({ clientX, clientY }) => {
        const box = glove.offsetParent.getBoundingClientRect();
        const [x, y] = [box.left + glove.offsetLeft + glove.offsetWidth * 0.5, box.top + glove.offsetTop + glove.offsetHeight * 0.82];
        const angle = (Math.atan2(clientX - x, y - clientY) * 180) / Math.PI + 14;
        // Il suit de loin : à pleine amplitude, le doigt couvrirait les étapes. Et il reste penché, jamais dressé.
        glove.style.rotate = `${Math.min(Math.max(angle * 0.2 - 9, -18), 4)}deg`;
      }, () => { glove.style.rotate = ''; });
    }
  }

  // Démo : une main joue la scène, jusqu'à ce que le visiteur clique dedans.
  const [WIDTH, HEIGHT, ZOOM, HAND] = [900, 600, 1.8, 118];
  const [stage, screen, lens, hand, dialog, input, play] = ['stage', 'screen', 'lens', 'hand', 'dialog', 'name', 'play'].map($);
  new ResizeObserver(() => screen.style.setProperty('--fit', screen.clientWidth / WIDTH)).observe(screen);

  const shapes = {};
  for (const kind of ['arrow', 'link', 'text']) {
    shapes[kind] = picture(kind, HAND);
    const [x, y] = tip(kind).map((v) => (-v * HAND) / BOX.width);
    Object.assign(shapes[kind].style, { left: `${x}px`, top: `${y}px` });
    hand.append(shapes[kind]);
  }
  const burst = picture('spark', 90);
  burst.className = 'spark';
  Object.assign(burst.style, { left: '-45px', top: '-45px' });
  hand.append(burst);

  /** Cadre la page autour d'un point, sans dépasser ses bords. */
  function frame(zoom, x = WIDTH / 2, y = HEIGHT / 2) {
    const [w, h] = [WIDTH / zoom / 2, HEIGHT / zoom / 2];
    const [cx, cy] = [Math.min(Math.max(x, w), WIDTH - w), Math.min(Math.max(y, h), HEIGHT - h)];
    lens.style.transform = `scale(${zoom}) translate(${w - cx}px, ${h - cy}px)`;
  }
  const wear = (kind) => { for (const name in shapes) shapes[name].classList.toggle('on', name === kind); };
  const move = (x, y) => { hand.style.translate = `${x}px ${y}px`; };
  /** Centre d'un élément, en unités de la page filmée. */
  function centre(element) {
    let [x, y] = [element.offsetWidth / 2, element.offsetHeight / 2];
    for (let e = element; e !== lens; e = e.offsetParent) { x += e.offsetLeft; y += e.offsetTop; }
    return [x, y];
  }
  const open = (yes) => dialog.classList.toggle('open', yes);
  function reset() {
    open(false);
    input.value = '';
    $('stock').textContent = '342';
    lens.classList.remove('follow');
    frame(1);
    wear('arrow');
    move(400, 430);
  }

  let run = 0;
  let wanted = !matchMedia('(prefers-reduced-motion:reduce)').matches;
  let visible = false;
  const label = () => { play.textContent = wanted ? play.dataset.pause : play.dataset.play; };

  async function perform() {
    const mine = ++run;
    const wait = (ms) => new Promise((resolve, reject) => setTimeout(() => (mine === run ? resolve() : reject(run)), ms));
    const press = async () => { hand.classList.add('press'); await wait(160); hand.classList.remove('press'); };
    hand.classList.remove('gone', 'press');
    try {
      for (;;) {
        reset();
        await wait(1000);
        const add = centre($('add'));
        move(...add);
        await wait(700);
        wear('link');
        await wait(300);
        frame(ZOOM, ...add);
        await press();
        open(true);
        await wait(700);
        const field = centre(input);
        move(...field);
        frame(ZOOM, field[0], field[1] + 30);
        await wait(700);
        wear('text');
        await wait(250);
        await press();
        for (const letter of 'Monstera') { input.value += letter; await wait(95); }
        await wait(350);
        const save = centre($('save'));
        wear('link');
        move(...save);
        await wait(1000);
        await press();
        open(false);
        $('stock').textContent = '343';
        await wait(500);
        wear('arrow');
        const stock = centre($('stock'));
        move(stock[0] + 40, stock[1] + 40);
        frame(ZOOM, ...stock);
        await wait(1900);
        frame(1);
        await wait(1800);
      }
    } catch (reason) {
      // Interrompue : une autre scène ou le visiteur a pris la main.
      if (reason !== run) throw reason;
    }
  }
  const stop = () => { run += 1; };
  const update = () => { label(); if (wanted && visible) perform(); else stop(); };

  play.addEventListener('click', () => { wanted = !wanted; update(); });
  new IntersectionObserver(([entry]) => {
    if (entry.isIntersecting === visible) return;
    visible = entry.isIntersecting;
    if (wanted) update();
  }, { threshold: 0.2 }).observe(stage);

  // Le visiteur prend la main : même zoom, sur ses propres clics.
  let rest;
  let near = false;
  const back = () => { near = false; lens.classList.remove('follow'); frame(1); };
  const linger = () => { clearTimeout(rest); rest = setTimeout(back, 3000); };
  function aim(event) {
    const box = screen.getBoundingClientRect();
    return [((event.clientX - box.left) / box.width) * WIDTH, ((event.clientY - box.top) / box.height) * HEIGHT];
  }
  screen.addEventListener('click', (event) => {
    wanted = false;
    stop();
    label();
    hand.classList.add('gone');
    // Un clic au clavier n'a pas de position.
    if (event.detail) {
      lens.classList.remove('follow');
      frame(ZOOM, ...aim(event));
      setTimeout(() => { near = true; }, 750);
    }
    linger();
  }, true);
  screen.addEventListener('pointermove', (event) => {
    if (!near || event.pointerType !== 'mouse') return;
    lens.classList.add('follow');
    frame(ZOOM, ...aim(event));
    linger();
  });
  /** Garde le champ et son bouton dans le cadre pendant qu'on écrit. */
  function write() {
    const [x, y] = centre(input);
    lens.classList.remove('follow');
    frame(ZOOM, x, y + 30);
    linger();
  }
  input.addEventListener('input', write);
  $('add').addEventListener('click', () => { input.value = ''; open(true); input.focus({ preventScroll: true }); write(); });
  $('save').addEventListener('click', () => { open(false); $('stock').textContent = Number($('stock').textContent) + 1; });
  input.addEventListener('keydown', (event) => { if (event.key === 'Enter') $('save').click(); });

  reset();
  label();
}
